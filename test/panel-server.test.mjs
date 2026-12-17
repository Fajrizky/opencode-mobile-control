import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createPanelServer } from '../scripts/serve-panel.mjs'

test('panel server serves index.html and blocks traversal', async () => {
  const server = createPanelServer()
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const { port } = server.address()
  try {
    const root = await fetch(`http://127.0.0.1:${port}/`)
    assert.equal(root.status, 200)
    assert.match(root.headers.get('content-type') || '', /text\/html/)
    assert.match(await root.text(), /OpenCode Mobile Control/)

    const script = await fetch(`http://127.0.0.1:${port}/opencode-mobile-overlay.user.js`)
    assert.equal(script.status, 200)

    const traversal = await fetch(`http://127.0.0.1:${port}/..%2Fpackage.json`)
    assert.equal(traversal.status, 404)

    const missing = await fetch(`http://127.0.0.1:${port}/nope`)
    assert.equal(missing.status, 404)
  } finally {
    server.close()
  }
})
