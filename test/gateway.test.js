import { World } from '../server/world.js'
import { digest } from '../server/accounts.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { writeFileSync, mkdtempSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { WebSocket } from 'ws'
import { createGateway } from '../server/gateway.js'
import { Saves } from '../server/saves.js'

test('one HTTP port serves world status and JSON WebSocket messages', async t => {
  const gateway = createGateway({
    name: '童年', size: 0,
    authenticate() { return {} },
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

const credentials = { protocol: 4, mode: 'register', name: '红杉', password: 'local-only-test-password', job: 1, look: 1 }
test('legacy save is claimable only once and the new password profile survives restart', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'childhood-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const legacy = '1'.repeat(48)
  const path = join(dir, 'players.json')
  writeFileSync(path, JSON.stringify({ version: 1, records: [[digest(legacy), { level: 8 }]] }))
  const world = new World(new Saves(dir))
  const first = await world.authenticate({ ...credentials, legacy })
  assert.equal(first.profile.level, 8)
  assert.equal(first.profile.job, 1)
  const raw = readFileSync(path, 'utf8')
  assert.ok(!raw.includes(first.token) && !raw.includes(credentials.password))
  const restored = new World(new Saves(dir))
  assert.ok((await restored.authenticate({ ...credentials, legacy, name: '树' })).error)
  assert.ok((await restored.authenticate({ ...credentials, mode: 'login', password: 'bad-pass-000' })).error)
  const login = await restored.authenticate({ ...credentials, mode: 'login' })
  assert.equal(login.profile.level, 8)
  assert.notEqual(login.token, first.token)
  const resume = { ...credentials, mode: 'resume', token: first.token }
  assert.ok((await restored.authenticate(resume)).error)
  assert.equal((await restored.authenticate({ ...resume, token: login.token })).key, first.key)
  restored.saves.accounts.logout(login.key)
  assert.ok((await restored.authenticate({ ...resume, token: login.token })).error)
})

test('simultaneous account creation admits one owner, never sends credentials to players', async () => {
  const world = new World()
  const result = await Promise.all([world.authenticate(credentials), world.authenticate(credentials)])
  assert.equal(result.filter(r => r.error).length, 1)
  const save = result.find(r => r.key)
  const messages = []
  const peer = world.join(save, msg => messages.push(structuredClone(msg)), () => {})
  assert.equal(peer.profile.name, credentials.name)
  assert.ok(!/salt|password|hash/.test(JSON.stringify(messages)))
  assert.ok(!JSON.stringify(messages.slice(1)).includes(save.token))
  world.receive(peer, { type: 'rename', name: '雨夜' })
  assert.ok((await world.authenticate({ ...credentials, mode: 'login' })).error)
  assert.equal((await world.authenticate({ ...credentials, name: '雨夜', mode: 'login' })).key, save.key)
})

test('unauthenticated clients cannot enter the world or recover profiles with protocol 2', async () => {
  const world = new World()
  assert.ok((await world.authenticate({ protocol: 2, token: '0'.repeat(48) })).error)
  assert.ok((await world.authenticate({ ...credentials, password: '' })).error)
  assert.ok((await world.authenticate({ ...credentials, name: '<a>' })).error)
  assert.ok((await world.authenticate({ ...credentials, job: 5 })).error)
  assert.equal(world.size, 0)
})

test('password update requires the current password, keeps one save, rotates reconnect credentials and survives restart', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'childhood-change-'))
  t.after(() => rmSync(dir,{ recursive: true, force: true }))
  const w = new World(new Saves(dir))
  const save = await w.authenticate(credentials)
  const player = w.join(save,() => {},() => {})
  player.profile.coins = 321
  const request = { current: credentials.password, next: 'local-only-next-password' }
  assert.ok((await w.changePassword(player,{ ...request, current: 'incorrect-test-password' })).error)
  assert.ok((await w.changePassword(player,{ ...request, next: 'short' })).error)
  const changed = await w.changePassword(player,request)
  assert.ok(changed.token && changed.token !== save.token)
  const body = readFileSync(join(dir,'players.json'),'utf8')
  assert.ok(!body.includes(request.current) && !body.includes(request.next) && !body.includes(changed.token))
  const restored = new World(new Saves(dir))
  assert.ok((await restored.authenticate({ ...credentials, mode: 'login' })).error)
  const resume = { mode: 'resume', name: credentials.name, protocol: 4 }
  assert.ok((await restored.authenticate({ ...resume, token: save.token })).error)
  assert.equal((await restored.authenticate({ ...resume, token: changed.token })).profile.coins,321)
  const fresh = await restored.authenticate({ ...credentials, mode: 'login', password: request.next })
  assert.equal(fresh.key,save.key)
  assert.equal(fresh.profile.coins,321)
})

test('closing the original session cancels a pending password change', async () => {
  const w = new World()
  const save = await w.authenticate(credentials)
  const p = w.join(save,() => {},() => {})
  const pending = w.changePassword(p,{ current: credentials.password, next: 'local-only-new-password' })
  w.leave(p)
  assert.ok((await pending).error)
  assert.equal((await w.authenticate({ ...credentials, mode: 'login' })).key,save.key)
})
