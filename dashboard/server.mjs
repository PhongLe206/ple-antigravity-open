import http from 'node:http'
import path from 'node:path'
import { generateDashboard, collectDashboardSnapshot } from './generator.mjs'
import { planStatus } from '../core/plans.mjs'
import { AgkError } from '../core/errors.mjs'
import manifest from '../manifest.json' with { type: 'json' }

const ALLOWED_LOOPBACK = new Set(['127.0.0.1', 'localhost', '::1'])

function listenWithPortFallback(server, host, candidatePorts) {
  return new Promise((resolve, reject) => {
    let idx = 0
    function tryNext() {
      const p = candidatePorts[idx]
      const onErr = (err) => {
        if ((err.code === 'EADDRINUSE' || err.code === 'EACCES') && idx + 1 < candidatePorts.length) {
          idx++
          tryNext()
        } else {
          reject(err)
        }
      }
      server.once('error', onErr)
      server.listen(p, host, () => {
        server.removeListener('error', onErr)
        resolve(server.address())
      })
    }
    tryNext()
  })
}

export async function startDashboardServer({ workspace = process.cwd(), host = '127.0.0.1', port = 3456 } = {}) {
  if (!ALLOWED_LOOPBACK.has(host)) {
    throw new AgkError(`Refusing non-loopback dashboard host: ${host}`, 2, 'UNSAFE_HOST')
  }
  const ws = path.resolve(workspace)
  const server = http.createServer((req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    if (req.method !== 'GET') {
      res.writeHead(405, { 'Content-Type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify({ error: 'Method not allowed; dashboard is read-only' }))
      return
    }
    const urlPath = (req.url || '/').split('?')[0]
    try {
      if (urlPath === '/api/health') {
        const addr = server.address()
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' })
        res.end(JSON.stringify({
          ok: true,
          service: 'plans-dashboard',
          product: manifest.displayName,
          version: manifest.version,
          host,
          port: typeof addr === 'object' && addr ? addr.port : port
        }))
        return
      }
      if (urlPath === '/api/plans') {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' })
        res.end(JSON.stringify(planStatus({ workspace: ws })))
        return
      }
      if (urlPath === '/api/snapshot') {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' })
        res.end(JSON.stringify(collectDashboardSnapshot(ws)))
        return
      }
      if (urlPath === '/' || urlPath === '/plans' || urlPath === '/index.html') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
        res.end(generateDashboard(ws))
        return
      }
      res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify({ error: 'Not found' }))
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify({ error: e.message }))
    }
  })

  const candidates = port === 3456 ? [3456, 3457, 3458, 3459, 3460] : [port]
  const addr = await listenWithPortFallback(server, host, candidates)
  return { server, host, port: typeof addr === 'object' && addr ? addr.port : port }
}
