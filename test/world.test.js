import { createProfile } from '../server/progression.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { World } from '../server/world.js'
import { stages, GROUND, BOSS, MAX_LEVEL } from '../public/js/content.js'

function join(world, options = {}) {
  const messages = []
  const key = 'test' + world.size
  const profile = createProfile('玩家' + world.size)
  world.saves.accounts.records.set(key, profile)
  const p = world.join({ key, profile, ...options }, m => { if (m.type !== 'frame') messages.push(structuredClone(m)) }, () => {})
  const send = (type, data) => world.receive(p, { type, ...data })
  return { p, messages, send, act: key => send('act', { key }) }
}

function step(world, seconds) {
  for (let i = 0; i < Math.round(60 * seconds); i++) world.tick()
}

test('clients send intent only, cannot skip chapters or grant stats', () => {
  const world = new World()
  const { p, send, act } = join(world)
  for (const zone of [-1, 1, 90, {}, '4', null, 0.5]) send('travel', { zone })
  send('control', { dir: 900, level: 99, x: 1000 })
  send('equip', { id: 19 })
  act('__proto__')
  act('toString')
  step(world, 0.1)
  assert.equal(p.profile.zone, 0)
  assert.equal(p.x, stages[0].spawn)
  assert.equal(p.profile.level, 1)
  assert.equal(p.profile.equipped[0], 0)
  act('gale')
  assert.equal(p.profile.level, 2)
  assert.equal(p.profile.equipped[0], 4)
  const cooldown = p.ready.gale
  step(world, 0.5)
  act('gale')
  assert.equal(p.ready.gale, cooldown)
})

test('double jump, one-way platform landing, deliberate drop and ladder', () => {
  const world = new World()
  const { p, act, send } = join(world)
  p.x = 1000
  act('jump')
  step(world, 0.45)
  act('jump')
  step(world, 0.1)
  const vy = p.vy
  act('jump')
  assert.equal(p.vy, vy)
  step(world, 0.9)
  assert.equal(p.floor, 0)
  send('control', { climb: 1 })
  act('jump')
  step(world, 0.6)
  assert.equal(p.y, GROUND)
  p.x = 1120
  send('control', { climb: -1 })
  step(world, 0.9)
  assert.equal(p.y, stages[0].ledges[0][1])
})

test('two couriers share a kill, chat and independent inventory', () => {
  const world = new World()
  const a = join(world)
  const b = join(world)
  assert.notEqual(a.p.id, b.p.id)
  b.send('chat', { text: '我们一起打吧！' })
  assert.equal(a.messages.at(-1).text, '我们一起打吧！')
  a.p.x = b.p.x = 740
  b.send('autoEquip', { on: false })
  a.act('slash')
  b.act('slash')
  step(world, 0.4)
  b.act('slash')
  for (const { p } of [a, b]) {
    assert.equal(p.profile.kills, 1)
    assert.equal(p.profile.level, 2)
    assert.ok(p.profile.inventory.includes(4))
  }
  assert.equal(a.p.profile.equipped[0], 4)
  assert.equal(b.p.profile.equipped[0], 0)
  b.send('equip', { id: 4 })
  assert.equal(b.p.profile.equipped[0], 4)
  b.send('buy', { item: 'potion' })
  assert.equal(b.p.profile.potion, 15)
  assert.equal(a.p.profile.potion, 10)
})

test('complete every chapter with movement and attack messages, then resume', () => {
  const world = new World()
  const { p, send, act, messages } = join(world, { tab: 'a' })
  send('rename', { name: '苏小风' })
  for (const [zone, stage] of stages.entries()) {
    send('travel', { zone })
    assert.equal(p.profile.zone, zone, stage.name)
    for (let i = 0; i < 300 && p.profile.cleared === zone; i++) {
      const mob = p.area.mobs.filter(m => m.hp > 0 && m.y === GROUND)
        .sort((a, b) => Math.abs(p.x - a.x) - Math.abs(p.x - b.x))[0]
      if (mob) send('go', { target: mob.id })
      if (p.hp < p.stats.health * 0.55) act('potion')
      if (i % 10 === 0) act('gale')
      if (i % 26 === 0) act('meteor')
      step(world, 0.2)
    }
    assert.equal(p.profile.cleared, zone + 1, stage.name)
    step(world, 1)
  }
  assert.ok(world.time < 120, 'easy main quest')
  assert.ok(p.profile.level >= 15 && p.profile.level <= MAX_LEVEL)
  assert.ok(p.profile.inventory.includes(20))
  assert.ok(messages.some(m => m.type === 'spell'))
  assert.equal(messages.filter(m => m.type === 'reward' && m.clear).length, stages.length)
  world.leave(p)
  const restored = join(world, { key: p.key, profile: p.profile })
  assert.equal(restored.p.profile.name, '苏小风')
  assert.equal(restored.p.profile.cleared, BOSS + 1)
})

test('boss telegraphs, dash immunity, death and automatic revive', () => {
  const world = new World()
  const { p, send, act } = join(world)
  p.profile.cleared = BOSS
  send('travel', { zone: BOSS })
  step(world, 3)
  p.x = 790
  step(world, 1.1)
  assert.equal(p.area.mobs[0].cast.kind, 'bolt')
  step(world, 1.1)
  act('dash')
  step(world, 0.4)
  assert.equal(p.hp, p.stats.health)
  p.hp = 1
  step(world, 3)
  assert.ok(p.dead)
  step(world, 3.5)
  assert.equal(p.hp, p.stats.health)
  assert.equal(p.profile.cleared, BOSS)
})

test('backtracking keeps quest progress and does not advance a locked chapter', () => {
  const world = new World()
  const { p, act, send } = join(world)
  act('meteor')
  assert.equal(p.profile.cleared, 1)
  send('travel', { zone: 1 })
  step(world, 5.1)
  send('go', { target: 0 })
  step(world, 2.5)
  const progress = p.profile.kills
  assert.ok(progress && progress < stages[1].count)
  send('travel', { zone: 0 })
  step(world, 5.1)
  act('meteor')
  assert.equal(p.profile.kills, progress)
  send('travel', { zone: 1 })
  assert.equal(p.profile.kills, progress)
})
