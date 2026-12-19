import { encoder } from './wire.js'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'
import { WebSocket, WebSocketServer } from 'ws'

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
}
const root = new URL('../public/', import.meta.url)

async function serve(req, res, world) {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('Content-Security-Policy',
    "default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'")
  res.setHeader('Cache-Control', 'no-cache')
  if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405).end()
  const path = req.url.split('?')[0]
  if (path === '/health') {
    return res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' })
      .end(JSON.stringify({ status: 'ok', gateway: world.name, world: world.name, online: world.size }))
  }
  const file = path === '/' ? 'index.html' : path.slice(1)
  const type = types[extname(file)]
  if (!type || !/^(?:[\w-]+\/)*[\w.-]+$/.test(file)) return res.writeHead(404).end()
  try {
    const body = await readFile(new URL(file, root))
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': body.length }).end(body)
  } catch {
    res.writeHead(404).end()
  }
}

// One process, one listening socket and one world. No room IDs supplied by clients.
export function createGateway(world) {
  const http = createServer((req, res) => serve(req, res, world))
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 2048, perMessageDeflate: false })

  http.on('upgrade', (req, socket, head) => {
    const { origin, host } = req.headers
    if (req.url !== '/gateway' || (origin && origin !== 'http://' + host && origin !== 'https://' + host)) {
      return socket.destroy()
    }
    sockets.handleUpgrade(req, socket, head, ws => sockets.emit('connection', ws, req))
  })

  sockets.on('connection', (ws, req) => {
    const address = process.env.NODE_ENV === 'production' && req.socket.remoteAddress === '127.0.0.1' ?
      req.headers['x-real-ip'] || req.socket.remoteAddress : req.socket.remoteAddress
    let encode = encoder(false)
    let signingIn = false, changingPassword = false
    let peer
    let budget = 120
    let last = performance.now()
    const timeout = setTimeout(() => ws.close(1008, 'hello required'), 8000)
    const send = data => {
      if (ws.readyState !== WebSocket.OPEN) return
      if (ws.bufferedAmount > 512 * 1024) return ws.terminate()
      if (data.type === 'frame' && ws.bufferedAmount > 64 * 1024) return
      ws.send(encode(data))
    }
    ws.alive = true
    ws.on('error', () => ws.terminate())
    ws.on('pong', () => { ws.alive = true })
    ws.on('message', async (bytes, binary) => {
      if (binary || ws.readyState !== WebSocket.OPEN) return
      const now = performance.now()
      budget = Math.min(120, budget + (now - last) * 0.06) - 1
      last = now
      if (budget < 0) return ws.close(1008, 'slow down')
      let msg
      try { msg = JSON.parse(bytes.toString()) } catch { return }
      if (!msg || typeof msg.type !== 'string') return
      if (!peer) {
        if (msg.type !== 'hello' || signingIn) return
        signingIn = true
        try {
          const save = await world.authenticate(msg, address)
          if (ws.readyState !== WebSocket.OPEN) return
          if (save.error) {
            send({ type: 'denied', text: save.error })
            return ws.close(4003, 'login required')
          }
          clearTimeout(timeout)
          encode = encoder(msg.compact === 1)
          peer = world.join(save, send, (code = 4001) => ws.close(code, 'session ended'))
        } catch {
          send({ type: 'denied', text: '登录服务暂时不可用，请稍后再试。' })
          ws.close(1011, 'unable to sign in')
        }
      } else if (msg.type === 'changePassword') {
        if (changingPassword) return
        changingPassword = true
        try {
          const result = await world.changePassword(peer, msg)
          send({ type: 'passwordResult', ...result })
        } catch {
          send({ type: 'passwordResult', error: '暂时无法保存新密码，请稍后再试。' })
        } finally { changingPassword = false }
      } else if (msg.type === 'ping') {
        send({ type: 'pong', t: Number(msg.t) || 0 })
      } else {
        world.receive(peer, msg)
      }
    })
    ws.once('close', () => {
      clearTimeout(timeout)
      if (peer) world.leave(peer)
    })
  })
  const heartbeat = setInterval(() => {
    for (const ws of sockets.clients) {
      if (!ws.alive) ws.terminate()
      else {
        ws.alive = false
        ws.ping()
      }
    }
  }, 15000)
  heartbeat.unref()

  return {
    listen(port, host) {
      return new Promise((resolve, reject) => {
        http.once('error', reject)
        http.listen(port, host, () => {
          http.off('error', reject)
          resolve(http.address())
        })
      })
    },
    close() {
      clearInterval(heartbeat)
      for (const ws of sockets.clients) ws.terminate()
      sockets.close()
      return new Promise(resolve => http.close(resolve))
    },
  }
}
