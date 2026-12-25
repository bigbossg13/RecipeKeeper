// family-recipes: keeps a family's recipes and recipe photos saved online, so they
// survive a lost phone and appear on every device that opened the family link.
//
// Install: run supabase/family-recipes.sql in the SQL Editor first. Then Edge
// Functions > Deploy a new function > Via Editor, name it family-recipes, paste
// this whole file, Deploy. In the function's settings turn OFF "Verify JWT with
// legacy secret" (the family code is the sign-in, and it is checked below).
//
// Safety:
//  * Every request needs a family code. Codes are made by the SQL file, not by
//    this function, so strangers can't start using the database.
//  * It only touches the "recipekeeper" schema.
//  * Size limits on everything, so it can't fill a database it shares.

import postgres from 'npm:postgres@^3';

const ALLOWED_ORIGINS = ['https://bigbossg13.github.io', 'http://localhost:5173'];
const MAX_BODY = 4_000_000;
const MAX_CHANGES = 100;              // recipes in one request
const MAX_RECIPE = 100_000;           // characters in one recipe
const MAX_RECIPES = 5000;             // for the whole family
const MAX_PHOTO = 1_500_000;          // bytes in one photo
const MAX_PHOTO_TOTAL = 200_000_000;  // bytes for the whole family
const PAGE = 200;
const REQUESTS_PER_MINUTE = 240;

class Refused extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, {prepare: false, max: 3, idle_timeout: 20, connect_timeout: 10});

const hits = new Map<string, number[]>();
function overLimit(who: string): boolean {
  const now = Date.now();
  const recent = (hits.get(who) || []).filter(t => now - t < 60_000);
  recent.push(now);
  if (hits.size > 5000) hits.clear();
  hits.set(who, recent);
  return recent.length > REQUESTS_PER_MINUTE;
}

const isId = (v: unknown): v is string => typeof v === 'string' && /^[\w-]{1,100}$/.test(v);

async function findFamily(code: unknown): Promise<string> {
  if (typeof code !== 'string' || !/^[0-9A-Z]{16}$/.test(code)) throw new Refused(401, 'Unknown family code.');
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code));
  const hash = [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
  const [family] = await sql`select id from recipekeeper.families where code_hash = ${hash}`;
  if (!family) throw new Refused(401, 'Unknown family code.');
  return family.id;
}

// Takes this device's changes (the newest version of a recipe wins) and returns
// everything that changed since the device last asked.
async function sync(family: string, body: any) {
  const cursor = Number.isSafeInteger(body.cursor) && body.cursor > 0 ? body.cursor : 0;
  const list = Array.isArray(body.changes) ? body.changes : [];
  if (list.length > MAX_CHANGES) throw new Refused(413, 'Too many recipes at once.');
  const changes = new Map<string, {id: string, stamp: string, deleted: boolean, data: unknown}>();
  for (const c of list) {
    if (!isId(c?.id) || typeof c.stamp !== 'string' || c.stamp.length > 40) throw new Refused(400, 'A recipe was not readable.');
    const data = c.data && typeof c.data === 'object' && !Array.isArray(c.data) ? c.data : {};
    if (JSON.stringify(data).length > MAX_RECIPE) throw new Refused(413, 'A recipe is too long to save online.');
    changes.set(c.id, {id: c.id, stamp: c.stamp, deleted: c.deleted === true, data});
  }
  const ids = [...changes.keys()];

  return await sql.begin(async tx => {
    // One change at a time per family, so no device can miss one.
    await tx`select 1 from recipekeeper.families where id = ${family} for update`;

    let accepted: string[] = [];
    if (ids.length) {
      const [{count}] = await tx`select count(*)::int as count from recipekeeper.recipes where family_id = ${family} and not id = any(${ids})`;
      if (count + ids.length > MAX_RECIPES) throw new Refused(413, 'There are too many recipes to save online.');
      const rows = await tx`
        insert into recipekeeper.recipes as r (family_id, id, data, stamp, deleted)
        select ${family}, c.id, c.data, c.stamp, c.deleted
        from jsonb_to_recordset(${tx.json([...changes.values()] as any)}) as c(id text, data jsonb, stamp text, deleted boolean)
        on conflict (family_id, id) do update set
          data = case when excluded.deleted then r.data else excluded.data end,
          stamp = excluded.stamp,
          deleted = excluded.deleted,
          change_number = nextval('recipekeeper.change_number')
        where r.stamp < excluded.stamp
        returning r.id`;
      accepted = rows.map(r => r.id);
    }

    const rejected = ids.filter(id => !accepted.includes(id));
    const page = await tx`
      select id, stamp, deleted, change_number::float8 as n, case when deleted then null else data end as data
      from recipekeeper.recipes where family_id = ${family} and change_number > ${cursor}
      order by change_number limit ${PAGE}`;
    const newer = rejected.length ? await tx`
      select id, stamp, deleted, case when deleted then null else data end as data
      from recipekeeper.recipes where family_id = ${family} and id = any(${rejected})` : [];
    const [{latest}] = await tx`select coalesce(max(change_number), 0)::float8 as latest from recipekeeper.recipes where family_id = ${family}`;

    const mine = new Set(accepted);
    const rows = [...page.filter(r => !mine.has(r.id)), ...newer].map(({id, stamp, deleted, data}) => ({id, stamp, deleted, data}));
    return {accepted, rows, cursor: page.length ? page[page.length - 1].n : cursor, more: page.length === PAGE, latest};
  });
}

async function putPhoto(family: string, body: any) {
  const match = typeof body.image === 'string' && /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(body.image);
  if (!isId(body.id) || !match) throw new Refused(400, 'That photo was not readable.');
  const [, type, base64] = match;
  if (base64.length * 0.75 > MAX_PHOTO) throw new Refused(413, 'That photo is too big.');
  return await sql.begin(async tx => {
    await tx`select 1 from recipekeeper.families where id = ${family} for update`;
    const [{total}] = await tx`select coalesce(sum(octet_length(bytes)), 0)::float8 as total from recipekeeper.photos where family_id = ${family} and id <> ${body.id}`;
    if (total + base64.length * 0.75 > MAX_PHOTO_TOTAL) throw new Refused(413, 'There is no more room for photos.');
    await tx`
      insert into recipekeeper.photos (family_id, id, type, bytes)
      values (${family}, ${body.id}, ${type}, decode(${base64}, 'base64'))
      on conflict do nothing`;
    return {saved: true};
  });
}

async function getPhoto(family: string, body: any) {
  if (!isId(body.id)) throw new Refused(400, 'That photo was not readable.');
  const [photo] = await sql`
    select type, translate(encode(bytes, 'base64'), E'\n', '') as base64
    from recipekeeper.photos where family_id = ${family} and id = ${body.id}`;
  return {image: photo ? `data:${photo.type};base64,${photo.base64}` : null};
}

const ACTIONS: Record<string, (family: string, body: any) => Promise<unknown>> = {sync, putPhoto, getPhoto};

function cors(req: Request): Record<string, string> {
  const o = req.headers.get('origin') || '';
  return {
    'access-control-allow-origin': ALLOWED_ORIGINS.includes(o) ? o : ALLOWED_ORIGINS[0],
    'access-control-allow-headers': 'content-type',
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-max-age': '86400',
    'vary': 'origin'
  };
}
const json = (req: Request, status: number, body: unknown) =>
  new Response(JSON.stringify(body), {status, headers: {...cors(req), 'content-type': 'application/json', 'cache-control': 'no-store'}});

async function handler(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, {status: 204, headers: cors(req)});
  if (req.method !== 'POST') return json(req, 405, {error: 'Use POST.'});
  if (overLimit(req.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown')) return json(req, 429, {error: 'Too many requests. Wait a minute.'});
  try {
    if (Number(req.headers.get('content-length')) > MAX_BODY) throw new Refused(413, 'That is too much at once.');
    const text = await req.text();
    if (text.length > MAX_BODY) throw new Refused(413, 'That is too much at once.');
    let body: any;
    try { body = JSON.parse(text); } catch { throw new Refused(400, 'That was not readable.'); }
    const action = Object.hasOwn(ACTIONS, body?.action) ? ACTIONS[body.action] : null;
    if (!action) throw new Refused(400, 'Unknown action.');
    return json(req, 200, await action(await findFamily(body.code), body));
  } catch (e) {
    if (e instanceof Refused) return json(req, e.status, {error: e.message});
    console.error(e);
    return json(req, 500, {error: 'Online saving is not working right now.'});
  }
}

Deno.serve(handler);
