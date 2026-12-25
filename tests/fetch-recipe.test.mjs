import test from 'node:test'
import assert from 'node:assert/strict'

const dns = { 'good.com': ['93.184.216.34'], 'evil.com': ['10.0.0.5'] }
globalThis.Deno = {
  env: { get: key => (key === 'FETCH_RECIPE_TEST' ? '1' : undefined) },
  resolveDns: async (host, type) => (type === 'A' ? dns[host] || [] : []),
}
const { checkUrl, handler, isPrivateIp, looksBlocked, overLimit, readPage } = await import('../supabase/functions/fetch-recipe/index.ts')

const ask = (url, headers = {}) => handler(new Request('https://helper.test/', {
  method: 'POST',
  headers: { origin: 'https://bigbossg13.github.io', 'x-forwarded-for': crypto.randomUUID(), ...headers },
  body: JSON.stringify({ url }),
}))

test('refuses private and non-web addresses', async () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '169.254.169.254', '192.168.0.1', '172.20.0.1', '::1', '::ffff:10.0.0.1', 'fd00::1']) assert.ok(isPrivateIp(ip), ip)
  assert.ok(!isPrivateIp('93.184.216.34'))
  for (const url of ['http://good.com', 'https://127.0.0.1/', 'https://localhost/', 'https://a.internal/', 'https://u:p@good.com/', 'https://good.com:8080/', 'https://evil.com/', 'file:///etc/passwd']) {
    await assert.rejects(checkUrl(url), url)
  }
  assert.equal((await checkUrl('https://good.com/pie')).hostname, 'good.com')
})

test('a redirect to a private address is refused', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 302, headers: { location: 'https://evil.com/' } }))
  assert.equal((await ask('https://good.com/')).status, 422)
  assert.equal(globalThis.fetch.mock.callCount(), 1)
})

test('returns only the recipe data, never the page', async t => {
  const html = `<title>Pie</title><meta property="og:image" content="/pie.jpg"><p>secret page text</p>
    <script type="application/ld+json">{"@type":"WebSite"}</script>
    <script type="application/ld+json">{"@type":["Recipe","NewsArticle"],"name":"Pie"}</script>`
  t.mock.method(globalThis, 'fetch', async () => new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } }))
  const body = await (await ask('https://good.com/pie')).json()
  assert.deepEqual(Object.keys(body).sort(), ['description', 'image', 'ld', 'title'])
  assert.equal(body.image, 'https://good.com/pie.jpg')
  assert.equal(body.ld.length, 1)
  assert.ok(!JSON.stringify(body).includes('secret'))
})

test('only the RecipeKeeper site may call it, and not too often', async () => {
  assert.equal((await ask('https://good.com/', { origin: 'https://other.site' })).status, 403)
  for (let i = 0; i < 15; i++) assert.equal(overLimit('me', 1000), false)
  assert.equal(overLimit('me', 1000), true)
  assert.equal(overLimit('me', 62_000), false)
})

test('robot-check pages are recognised', () => {
  assert.ok(looksBlocked(readPage('<title>Just a moment...</title>', 'https://good.com/')))
  assert.ok(!looksBlocked(readPage('<title>Apple pie</title>', 'https://good.com/')))
})
