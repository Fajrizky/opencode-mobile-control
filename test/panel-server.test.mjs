import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createPanelServer } from '../scripts/serve-panel.mjs'

test('panel server serves the app with CSP headers and blocks traversal', async () => {
  const server = createPanelServer()
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const { port } = server.address()
  try {
    const root = await fetch(`http://127.0.0.1:${port}/`)
    assert.equal(root.status, 200)
    assert.match(root.headers.get('content-type') || '', /text\/html/)
    const csp = root.headers.get('content-security-policy') || ''
    assert.match(csp, /script-src 'self'/)
    assert.match(csp, /connect-src http: https:/)
    assert.equal(root.headers.get('x-content-type-options'), 'nosniff')
    assert.match(await root.text(), /OpenCode Mobile Control/)

    const app = await fetch(`http://127.0.0.1:${port}/app.js`)
    assert.equal(app.status, 200)
    assert.match(app.headers.get('content-type') || '', /javascript/)

    const manifest = await fetch(`http://127.0.0.1:${port}/manifest.webmanifest`)
    assert.equal(manifest.status, 200)
    assert.match(manifest.headers.get('content-type') || '', /manifest\+json/)

    const sw = await fetch(`http://127.0.0.1:${port}/sw.js`)
    assert.equal(sw.status, 200)

    const overlay = await fetch(`http://127.0.0.1:${port}/opencode-mobile-overlay.user.js`)
    assert.equal(overlay.status, 200)

    const traversal = await fetch(`http://127.0.0.1:${port}/..%2Fpackage.json`)
    assert.equal(traversal.status, 404)

    const missing = await fetch(`http://127.0.0.1:${port}/nope`)
    assert.equal(missing.status, 404)
  } finally {
    server.close()
  }
})
