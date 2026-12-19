import test from 'node:test'
import assert from 'node:assert/strict'
import { World } from '../server/world.js'
import { createProfile, rollGear } from '../server/progression.js'
import { encoder } from '../server/wire.js'
import { unpack } from '../public/js/wire.js'

const plain = value => JSON.parse(JSON.stringify(value))
function seat(world, key, zone) {
  const profile = { ...createProfile('玩家' + key), job: key % 5, zone }
  const compact = encoder(true)
  const legacy = encoder(false)
  const messages = []
  let current
  const player = world.join({ key, profile }, m => {
    const bytes = compact(m)
    const data = unpack(JSON.parse(bytes), current)
    assert.deepEqual(data, plain(m))
    assert.deepEqual(JSON.parse(legacy(m)), plain(m))
    if (data.profile) current = data.profile
    messages.push({ bytes, data })
  })
  return { player, messages, at: type => messages.findLast(m => m.data.type === type) }
}

test('compact snapshots isolate private state, preserve jumping, guard, spell and respawn, and decode without prior frames', () => {
  const w = new World()
  const a = seat(w,1,5), b = seat(w,2,5)
  const request = (p,key,seq) => w.receive(p,{ type: 'act', key, seq })
  a.player.x = 1050
  request(a.player,'guard',200)
  request(a.player,'slash',201)
  request(b.player,'jump',105)
  for (let n = 0; n < 18; n++) w.tick()
  const fa = a.at('frame'), fb = b.at('frame')
  assert.deepEqual(fa.data.players, fb.data.players)
  assert.ok(fa.data.mobs.at(-1).cast)
  assert.ok(fa.data.players[0].guarded && fa.data.players[1].air)
  assert.equal(fb.data.motion.seq,105)
  assert.equal(fa.data.motion.seq,201)
  assert.equal(fb.data.ready.guard,undefined)
  assert.ok(fa.data.ready.guard > w.time)
  assert.deepEqual(unpack(JSON.parse(fb.bytes)), fb.data)
  assert.ok(Buffer.byteLength(fa.bytes) < Buffer.byteLength(JSON.stringify(fa.data)) * 0.42)
  const area = a.player.area
  area.hit(a.player,area.mobs[0],200000,false)
  for (let n = 0; n < 3; n++) w.tick()
  assert.ok(a.at('frame').data.mobs[0].respawn > w.time)
  assert.ok(a.at('frame').data.mobs[0].hit)
})

test('unchanged gear stays on device, additions and sales resync, reconnect always gets a full backpack', () => {
  const w = new World()
  const a = seat(w,1,0)
  const p = a.player
  w.receive(p,{ type: 'buy', item: 'potion' })
  assert.ok(!JSON.parse(a.at('profile').bytes).profile.inventory)
  const item = rollGear(6,1,0)
  p.area.loot.byPlayer.set(p.key, [{ id: 1, kind: 'gear', item, x: p.x, y: p.y, at: -1 }])
  w.tick()
  assert.equal(JSON.parse(a.at('profile').bytes).profile.inventory.length,7)
  w.receive(p,{ type: 'sell', id: 6 })
  assert.equal(JSON.parse(a.at('profile').bytes).profile.inventory.length,6)
  w.receive(p,{ type: 'travel', zone: 1 })
  assert.equal(a.at('profile').data.profile.inventory.length,6)
  const fresh = encoder(true)
  assert.equal(JSON.parse(fresh({ type: 'welcome', profile: p.profile })).profile.inventory.length,6)
})

test('a burst of level and map updates produces a single up-to-date public roster', () => {
  const w = new World()
  const peers = Array.from({ length: 5 }, (_,i) => seat(w,i,0))
  for (const { player, messages } of peers) {
    messages.length = 0
    player.profile.level += 5
    w.changed(player,true)
  }
  for (let i = 0; i < 6; i++) w.tick()
  for (const peer of peers) {
    assert.equal(peer.messages.filter(m => m.data.type === 'roster').length,1)
    assert.ok(peer.at('roster').data.online.every(p => p.level === 6))
  }
})
