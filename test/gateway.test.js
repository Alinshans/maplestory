import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { WebSocket } from 'ws'
import { createGateway } from '../server/gateway.js'
import { Saves } from '../server/saves.js'

test('one HTTP port serves world status and JSON WebSocket messages', async t => {
  const gateway = createGateway({
    name: '童年', size: 0,
    join(msg, send) { send({ type: 'welcome' }); return { send } },
    receive(peer, msg) { peer.send(msg) },
    leave() {},
  })
  const { port } = await gateway.listen(0, '127.0.0.1')
  t.after(() => gateway.close())
  const origin = 'http://127.0.0.1:' + port
  assert.deepEqual(await (await fetch(origin + '/health')).json(), {
    status: 'ok', gateway: '童年', world: '童年', online: 0,
  })
  assert.equal((await fetch(origin + '/server/gateway.js')).status, 404)
  const ws = new WebSocket('ws://127.0.0.1:' + port + '/gateway', { origin })
  await once(ws, 'open')
  ws.send('bad JSON')
  ws.send('null')
  ws.send('{"type":"hello"}')
  assert.equal(JSON.parse((await once(ws, 'message'))[0]).type, 'welcome')
  ws.send('{"type":"ping","t":123}')
  assert.deepEqual(JSON.parse((await once(ws, 'message'))[0]), { type: 'pong', t: 123 })
  ws.close()
  await once(ws, 'close')
})

test('profiles survive restart without storing the private resume token', t => {
  const dir = mkdtempSync(join(tmpdir(), 'childhood-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const saves = new Saves(dir)
  const { token, profile } = saves.open(null, () => ({ level: 1 }))
  profile.level = 8
  saves.flush()
  assert.ok(!readFileSync(join(dir, 'players.json'), 'utf8').includes(token))
  const restored = new Saves(dir)
  assert.equal(restored.open(token).profile.level, 8)
  assert.notEqual(restored.open('unknown', () => ({})).token, token)
})
