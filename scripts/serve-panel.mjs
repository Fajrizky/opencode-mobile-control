#!/usr/bin/env node
// Local static server for the standalone mobile control panel (web/).
// Defaults to 127.0.0.1:8080, which the OpenCode server allows via CORS.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const WEB_DIR = resolve(fileURLToPath(new URL('../web/', import.meta.url)))

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
}

const CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; " +
  "img-src 'self' data:; connect-src http: https:; manifest-src 'self'; " +
  "worker-src 'self'; base-uri 'none'"

const SECURITY_HEADERS = {
  'Content-Security-Policy': CSP,
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
}

export function createPanelServer() {
  return createServer(async (req, res) => {
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain' })
        res.end('Method Not Allowed')
        return
      }
      const url = new URL(req.url ?? '/', 'http://localhost')
      let rel = decodeURIComponent(url.pathname)
      if (rel === '/') rel = '/index.html'
      const file = resolve(WEB_DIR, '.' + rel)
      // Never serve anything outside web/.
      if (file !== WEB_DIR && !file.startsWith(WEB_DIR + sep)) {
        res.writeHead(404, { 'Content-Type': 'text/plain' })
        res.end('Not Found')
        return
      }
      const data = await readFile(file)
      res.writeHead(200, {
        ...SECURITY_HEADERS,
        'Content-Type': MIME[extname(file).toLowerCase()] || 'application/octet-stream',
        'Cache-Control': 'no-cache',
      })
      res.end(req.method === 'HEAD' ? undefined : data)
    } catch {
      res.writeHead(404, { 'Content-Type': 'text/plain' })
      res.end('Not Found')
    }
  })
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  const port = Number(process.argv[2] || process.env.PORT || 8080)
  const host = process.env.HOST || '127.0.0.1'
  const server = createPanelServer()
  server.listen(port, host, () => {
    const shown = host === '127.0.0.1' || host === '0.0.0.0' ? 'localhost' : host
    console.log(`OpenCode Mobile Control panel: http://${shown}:${port}/index.html`)
    if (host === '0.0.0.0') {
      console.log('Listening on all interfaces. Start OpenCode with --cors http://<this-host>:<port> if the panel origin is not localhost.')
    }
  })
}
