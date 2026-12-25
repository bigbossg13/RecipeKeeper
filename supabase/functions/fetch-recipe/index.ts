// fetch-recipe: reads a recipe web page and returns the recipe details it finds,
// so the "Add a recipe" form can fill itself in from a link.
// Based on fetch-product from christmas-wishlist-website.
//
// Install: Supabase dashboard > Edge Functions > Deploy a new function >
// Via Editor, name it fetch-recipe, paste this whole file, Deploy. Then in the
// function's settings turn OFF "Verify JWT with legacy secret" (RecipeKeeper
// has no sign-in, so there is no token to verify).
//
// Safety:
//  * Browsers can only use it from the RecipeKeeper site, and each visitor gets
//    a limited number of lookups a minute.
//  * Only public https web pages: no IP addresses, local or internal names,
//    or anything that resolves to a private network address, checked again
//    on every redirect.
//  * Time and size limits on everything it downloads. It returns only the
//    page's title, description, picture address and recipe data, never the raw page.

const ALLOWED_ORIGINS = ['https://bigbossg13.github.io', 'http://localhost:5173'];
const PAGE_LIMIT = 4_000_000;   // bytes of HTML to read
const TIMEOUT_MS = 9000;
const LOOKUPS_PER_MINUTE = 15;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

class Refused extends Error {}

/* ---------------------------------------------------------------- address checks */
export function isPrivateIp(ip: string): boolean {
  ip = ip.toLowerCase().replace(/^\[|\]$/g, '');
  if (ip.includes(':')) {
    if (ip.startsWith('::ffff:')) return isPrivateIp(ip.slice(7));
    return ip === '::' || ip === '::1' || /^f[cd]/.test(ip) || /^fe[89ab]/.test(ip) || ip.startsWith('ff') || ip.startsWith('64:ff9b') || ip.startsWith('2001:db8');
  }
  const p = ip.split('.').map(Number);
  if (p.length !== 4 || p.some(n => !(n >= 0 && n <= 255))) return true;
  return p[0] === 0 || p[0] === 10 || p[0] === 127 || p[0] >= 224 ||
    (p[0] === 100 && p[1] >= 64 && p[1] <= 127) ||
    (p[0] === 169 && p[1] === 254) ||
    (p[0] === 172 && p[1] >= 16 && p[1] <= 31) ||
    (p[0] === 192 && p[1] === 168) ||
    (p[0] === 192 && p[1] === 0 && p[2] === 0) ||
    (p[0] === 198 && (p[1] === 18 || p[1] === 19));
}

export async function checkUrl(raw: string): Promise<URL> {
  let u: URL;
  try { u = new URL(raw); } catch { throw new Refused("That doesn't look like a web address."); }
  if (u.protocol !== 'https:') throw new Refused('Only https:// links can be read.');
  if (u.username || u.password) throw new Refused('Links with a username or password are not allowed.');
  if (u.port && u.port !== '443') throw new Refused('Only normal web pages can be read.');
  const h = u.hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (/^[\d.]+$/.test(h) || h.includes(':') || /^0x/i.test(h)) throw new Refused('Links to IP addresses are not allowed.');
  if (!h.includes('.') || /(^|\.)(localhost|local|internal|intranet|lan|home|corp|arpa)$/.test(h)) throw new Refused('Only public websites can be read.');
  if (typeof Deno !== 'undefined' && typeof Deno.resolveDns === 'function') {
    const ips: string[] = [];
    for (const t of ['A', 'AAAA'] as const) {
      try { ips.push(...await Deno.resolveDns(h, t)); } catch { /* no records of this type */ }
    }
    if (!ips.length) throw new Refused("Couldn't find that website.");
    if (ips.some(isPrivateIp)) throw new Refused('Only public websites can be read.');
  }
  return u;
}

// Fetch with manual redirects so every hop is checked, and a size limit.
export async function safeFetch(raw: string, accept: string, limit: number): Promise<{url: URL, type: string, bytes: Uint8Array}> {
  let url = await checkUrl(raw);
  for (let hop = 0; hop < 5; hop++) {
    const res = await fetch(url, {
      redirect: 'manual',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {'user-agent': UA, accept, 'accept-language': 'en-US,en;q=0.9'}
    });
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
      await res.body?.cancel();
      url = await checkUrl(new URL(res.headers.get('location')!, url).href);
      continue;
    }
    if (!res.ok) { await res.body?.cancel(); throw new Refused(`The website answered with an error (${res.status}). Some websites block this.`); }
    const reader = res.body!.getReader();
    const parts: Uint8Array[] = []; let n = 0;
    while (n <= limit) {
      const {done, value} = await reader.read();
      if (done) break;
      n += value.length;
      parts.push(value);
    }
    if (n > limit) await reader.cancel();
    const bytes = new Uint8Array(n); let o = 0;
    for (const p of parts) { bytes.set(p, o); o += p.length; }
    return {url, type: res.headers.get('content-type') || '', bytes: bytes.subarray(0, limit)};
  }
  throw new Refused('That link redirects too many times.');
}

/* ---------------------------------------------------------------- page reading */
function attrs(tag: string): Record<string, string> {
  const a: Record<string, string> = {};
  for (const m of tag.matchAll(/([a-zA-Z_:.-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/g)) a[m[1].toLowerCase()] = m[3] ?? m[4] ?? m[5] ?? '';
  return a;
}

type Found = {title: string, description: string, image: string, ld: string[]};

// Text is passed on as the page wrote it; the site decodes it and works out the recipe.
export function readPage(html: string, pageUrl: string): Found {
  const meta: Record<string, string> = {};
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    const a = attrs(m[0]);
    const k = (a.property || a.name || '').toLowerCase();
    if (k && a.content !== undefined && !(k in meta)) meta[k] = a.content;
  }
  const ld = [...html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)]
    .map(m => m[1].trim())
    .filter(block => /"Recipe"/.test(block));
  let image = (meta['og:image'] || meta['twitter:image'] || '').replace(/&amp;/g, '&');
  if (image) { try { image = new URL(image, pageUrl).href; } catch { image = ''; } }
  return {
    title: meta['og:title'] || html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim() || '',
    description: meta['og:description'] || meta['description'] || '',
    image,
    ld
  };
}

// Robot checks and "access denied" pages: better to say so than fill in junk.
export const looksBlocked = (f: Found) => !f.ld.length && (!f.title
  || /robot check|robot or human|verify you are (a )?human|captcha|access denied|just a moment|attention required|are you a human|page not found/i.test(f.title));

/* ---------------------------------------------------------------- the endpoint */
const recent = new Map<string, number[]>();
export function overLimit(who: string, now = Date.now()): boolean {
  if (recent.size > 5000) recent.clear();
  const times = (recent.get(who) || []).filter(t => now - t < 60_000);
  if (times.length >= LOOKUPS_PER_MINUTE) return true;
  recent.set(who, [...times, now]);
  return false;
}

function cors(req: Request): Record<string, string> {
  const o = req.headers.get('origin') || '';
  return {
    'access-control-allow-origin': ALLOWED_ORIGINS.includes(o) ? o : ALLOWED_ORIGINS[0],
    'access-control-allow-headers': 'content-type',
    'access-control-allow-methods': 'POST, OPTIONS',
    'vary': 'origin'
  };
}
const json = (req: Request, status: number, body: unknown) =>
  new Response(JSON.stringify(body), {status, headers: {...cors(req), 'content-type': 'application/json', 'cache-control': 'no-store'}});

export async function handler(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, {status: 204, headers: cors(req)});
  if (req.method !== 'POST') return json(req, 405, {error: 'Use POST.'});
  if (!ALLOWED_ORIGINS.includes(req.headers.get('origin') || '')) return json(req, 403, {error: 'Only RecipeKeeper can use this.'});
  if (overLimit(req.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown')) return json(req, 429, {error: 'Too many lookups. Wait a minute and try again.'});

  let url = '';
  try { url = String((await req.json())?.url || '').trim().slice(0, 2000); } catch { /* bad body */ }
  if (!url) return json(req, 400, {error: 'Send a link.'});

  try {
    const page = await safeFetch(url, 'text/html,application/xhtml+xml', PAGE_LIMIT);
    if (!/html|xml/i.test(page.type)) throw new Refused("That link isn't a web page.");
    const charset = page.type.match(/charset=([\w-]+)/i)?.[1] || 'utf-8';
    let html: string;
    try { html = new TextDecoder(charset).decode(page.bytes); } catch { html = new TextDecoder().decode(page.bytes); }
    const found = readPage(html, page.url.href);
    if (looksBlocked(found)) throw new Refused('That website blocked the lookup.');
    return json(req, 200, found);
  } catch (e) {
    const msg = e instanceof Refused ? e.message
      : (e as Error)?.name === 'TimeoutError' ? 'That website took too long to answer.'
      : "Couldn't read that page. Some websites block this.";
    return json(req, 422, {error: msg});
  }
}

if (!Deno.env.get('FETCH_RECIPE_TEST')) Deno.serve(handler);
