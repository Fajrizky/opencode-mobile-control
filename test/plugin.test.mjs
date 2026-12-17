import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, stat } from 'node:fs/promises'
import plugin from '../src/index.ts'

const read = (rel) => readFile(new URL(rel, import.meta.url), 'utf8')

test('plugin exports the mobile-control id and setup function', () => {
  assert.equal(plugin.id, 'mobile-control')
  assert.equal(typeof plugin.setup, 'function')
})

test('web pages never interpolate data into innerHTML', async () => {
  for (const file of ['../web/index.html', '../web/app.js', '../web/opencode-mobile-overlay.user.js']) {
    const source = await read(file)
    assert.doesNotMatch(
      source,
      /innerHTML\s*=\s*`[^`]*\$\{/s,
      `${file} must not build innerHTML from interpolated data`
    )
  }
})

test('standalone panel uses external app.js under a strict CSP and has no inline script', async () => {
  const html = await read('../web/index.html')
  assert.match(html, /<script src="app\.js" defer><\/script>/)
  assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(html), 'index.html must not contain inline scripts')
  assert.ok(!/<style[\s>]/i.test(html), 'styles must live in app.css')
  assert.match(html, /Content-Security-Policy/)
  assert.match(html, /script-src 'self'/)
  assert.match(html, /rel="manifest" href="manifest\.webmanifest"/)
  assert.match(html, /id="remember"/)
  assert.match(html, /id="modelFilter"/)
})

test('app.js renders permission fields with textContent and full details', async () => {
  const app = await read('../web/app.js')
  assert.match(app, /el\('div', 'action',/)
  assert.match(app, /el\('div', 'res',/)
  assert.match(app, /p\.message/)
  assert.match(app, /p\.metadata/)
  assert.match(app, /localStorage\.removeItem\('mc_cfg'\)/)
})

test('quick permission actions never offer always-allow', async () => {
  for (const file of ['../web/app.js', '../web/opencode-mobile-overlay.user.js']) {
    const source = await read(file)
    assert.doesNotMatch(source, /\['Always',\s*'always'/, `${file} must not offer an Always decision`)
    assert.doesNotMatch(source, /'always'/, `${file} must not use the always permission decision`)
  }
})

test('agent and model pickers keep custom agents and non-active models', async () => {
  const app = await read('../web/app.js')
  const overlay = await read('../web/opencode-mobile-overlay.user.js')
  assert.match(app, /mode !== 'subagent'/)
  assert.match(overlay, /mode !== 'subagent'/)
  assert.match(app, /m\.status && m\.status !== 'active'/)
  assert.match(overlay, /m\.status && m\.status !== 'active'/)
  assert.doesNotMatch(app, /m\.status\s*===\s*'active'/)
})

test('forms/questions support is wired in panel, overlay and plugin tool docs', async () => {
  const app = await read('../web/app.js')
  const overlay = await read('../web/opencode-mobile-overlay.user.js')
  for (const source of [app, overlay]) {
    assert.match(source, /\/form'\)/)
    assert.match(source, /\/form\/' \+ encodeURIComponent\(form\.id\) \+ '\/reply'/)
    assert.match(source, /field\.type|type === 'boolean'/)
    assert.match(source, /type === 'multiselect'/)
    assert.match(source, /JSON\.stringify\(\{ answer \}\)/)
  }
})

test('session status and SSE event stream replace pure polling', async () => {
  const app = await read('../web/app.js')
  const overlay = await read('../web/opencode-mobile-overlay.user.js')
  for (const source of [app, overlay]) {
    assert.match(source, /\/api\/session\/active/)
    assert.match(source, /\/api\/event\?/)
    assert.match(source, /text\/event-stream/)
    assert.match(source, /permission\.asked/)
    assert.match(source, /form\.created/)
    assert.match(source, /read\(\)/)
  }
})

test('PWA manifest, service worker and icons are present and valid', async () => {
  const manifest = JSON.parse(await read('../web/manifest.webmanifest'))
  assert.equal(manifest.display, 'standalone')
  assert.ok(manifest.icons.some((i) => i.sizes === '192x192'))
  assert.ok(manifest.icons.some((i) => i.sizes === '512x512'))
  for (const rel of ['index.html', 'app.js', 'app.css', 'manifest.webmanifest', 'sw.js', 'icon.svg', 'icon-192.png', 'icon-512.png']) {
    const info = await stat(new URL(`../web/${rel}`, import.meta.url))
    assert.ok(info.size > 0, `${rel} should exist and be non-empty`)
  }
  const app = await read('../web/app.js')
  assert.match(app, /serviceWorker.*register\('sw\.js'\)|register\('sw\.js'\)/)
  assert.match(app, /requestPermission\(\)/)
  assert.match(app, /showNotification\(/)
  assert.match(app, /visibilityState === 'hidden'/)
  const sw = await read('../web/sw.js')
  assert.match(sw, /caches\.open\(CACHE\)/)
  assert.match(sw, /notificationclick/)
  assert.match(sw, /url\.origin !== self\.location\.origin/)
})

test('userscript is scoped to local/private origins and does not run in frames', async () => {
  const source = await read('../web/opencode-mobile-overlay.user.js')
  assert.match(source, /@match\s+http:\/\/localhost:\*\/\*/)
  assert.match(source, /@noframes/)
  assert.match(source, /@license\s+MIT/)
  assert.match(source, /@downloadURL\s+https:\/\/raw\.githubusercontent\.com\/Fajrizky\/opencode-mobile-control\/main\/web\/opencode-mobile-overlay\.user\.js/)
  assert.match(source, /@updateURL\s+https:\/\/raw\.githubusercontent\.com\/Fajrizky\/opencode-mobile-control\/main\/web\/opencode-mobile-overlay\.user\.js/)
  assert.ok(!source.includes('@match        *://*/*'), 'userscript must not match every site')
})
