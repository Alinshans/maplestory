import { resolve } from 'node:path'
import { networkInterfaces } from 'node:os'
import { fileURLToPath } from 'node:url'
import { createGateway } from './gateway.js'
import { Saves } from './saves.js'
import { World } from './world.js'
import { STEP } from '../public/js/content.js'

const port = Number(process.env.PORT ?? 3000)
const host = process.env.HOST || '0.0.0.0'
const dir = process.env.DATA_DIR ? resolve(process.env.DATA_DIR) : fileURLToPath(new URL('../data/', import.meta.url))
const saves = new Saves(dir)
const world = new World(saves)
const gateway = createGateway(world)
const address = await gateway.listen(port, host)
console.log('冒险岛 · 非官方原创版 | 网关 童年 | 世界 童年')
console.log('本机 http://' + (host === '0.0.0.0' ? 'localhost' : host) + ':' + address.port)
if (host === '0.0.0.0') {
  for (const iface of Object.values(networkInterfaces()).flat()) {
    if (iface.family === 'IPv4' && !iface.internal && /^((192\.168|172\.(1[6-9]|2\d|3[01]))\.|10\.)/.test(iface.address)) {
      console.log('局域网 http://' + iface.address + ':' + address.port)
    }
  }
}

let last = performance.now()
let accumulated = 0
const simulation = setInterval(() => {
  const now = performance.now()
  accumulated += Math.min(0.15, (now - last) / 1000)
  last = now
  while (accumulated >= STEP) {
    world.tick()
    accumulated -= STEP
  }
}, 1000 / 90)

const persist = setInterval(() => {
  try { saves.flush() } catch (e) { console.error('写入存档失败，将重试。', e) }
}, 1500)

let closing = false
async function shutdown() {
  if (closing) return
  closing = true
  clearInterval(simulation)
  clearInterval(persist)
  await gateway.close()
  saves.flush()
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
