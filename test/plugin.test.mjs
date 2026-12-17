import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import plugin from '../src/index.ts'

test('plugin exports the mobile-control id and setup function', () => {
  assert.equal(plugin.id, 'mobile-control')
  assert.equal(typeof plugin.setup, 'function')
})

test('web pages never interpolate data into innerHTML', async () => {
  const files = ['../web/index.html', '../web/opencode-mobile-overlay.user.js']
  for (const file of files) {
    const source = await readFile(new URL(file, import.meta.url), 'utf8')
    assert.doesNotMatch(
      source,
      /innerHTML\s*=\s*`[^`]*\$\{/s,
      `${file} must not build innerHTML from interpolated data`
    )
  }
})

test('standalone panel renders permission fields with textContent', async () => {
  const html = await readFile(new URL('../web/index.html', import.meta.url), 'utf8')
  assert.match(html, /action\.textContent\s*=/)
  assert.match(html, /res\.textContent\s*=/)
  assert.match(html, /localStorage\.removeItem\('mc_cfg'\)/)
  assert.match(html, /id="remember"/)
})

test('quick permission actions never offer always-allow', async () => {
  const files = ['../web/index.html', '../web/opencode-mobile-overlay.user.js']
  for (const file of files) {
    const source = await readFile(new URL(file, import.meta.url), 'utf8')
    assert.doesNotMatch(source, /\['Always',\s*'always'/, `${file} must not offer an Always decision`)
    assert.doesNotMatch(source, /'always'/, `${file} must not use the always permission decision`)
  }
})

test('agent and model pickers keep custom agents and non-active models', async () => {
  const html = await readFile(new URL('../web/index.html', import.meta.url), 'utf8')
  const overlay = await readFile(
    new URL('../web/opencode-mobile-overlay.user.js', import.meta.url),
    'utf8'
  )
  assert.match(html, /mode !== 'subagent'/)
  assert.match(overlay, /mode !== 'subagent'/)
  assert.match(html, /id="modelFilter"/)
  assert.match(html, /m\.status && m\.status !== 'active'/)
  assert.match(overlay, /m\.status && m\.status !== 'active'/)
  assert.doesNotMatch(html, /m\.status\s*===\s*'active'/)
})

test('userscript is scoped to local/private origins and does not run in frames', async () => {
  const source = await readFile(
    new URL('../web/opencode-mobile-overlay.user.js', import.meta.url),
    'utf8'
  )
  assert.match(source, /@match\s+http:\/\/localhost:\*\/\*/)
  assert.match(source, /@noframes/)
  assert.match(source, /@license\s+MIT/)
  assert.match(source, /@downloadURL\s+https:\/\/raw\.githubusercontent\.com\/Fajrizky\/opencode-mobile-control\/main\/web\/opencode-mobile-overlay\.user\.js/)
  assert.match(source, /@updateURL\s+https:\/\/raw\.githubusercontent\.com\/Fajrizky\/opencode-mobile-control\/main\/web\/opencode-mobile-overlay\.user\.js/)
  assert.ok(!source.includes('@match        *://*/*'), 'userscript must not match every site')
})
