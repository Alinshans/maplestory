import test from 'node:test'
import assert from 'node:assert/strict'
import { createProfile, equip, optimize, reward, rollGear, upgrade } from '../server/progression.js'
import { World } from '../server/world.js'
import { stages, GROUND, BOSS, CITY, REFUGE, chapters, creature, edges, route, MAX_LEVEL } from '../public/js/atlas.js'
import { baseStats, describe, stats, setCounts, swapValue, power, setScore } from '../public/js/equipment.js'
import { jobs } from '../public/js/jobs.js'

function join(world, job = 0) {
  const key = 'test' + world.size
  const profile = { ...createProfile('玩家' + world.size), job }
  const messages = []
  const p = world.join({ key, profile }, m => {
    if (!['frame','profile','roster'].includes(m.type)) messages.push(structuredClone(m))
  }, () => {})
  const send = (type, data) => world.receive(p, { type, ...data })
  const travel = zone => send('travel', { zone })
  return { p, messages, send, travel, act: key => send('act', { key }) }
}

function step(world, seconds) {
  for (let i = 0; i < Math.round(60 * seconds); i++) world.tick()
}

test('town is safe, all exits have a return path, monster levels cover every level and final gate is server-checked', () => {
  const w = new World()
  const { p, send, travel, act } = join(w)
  const levels = new Set()
  assert.equal(p.profile.zone, CITY)
  for (const s of stages) {
    assert.equal(s.neighbors.length, s.portals.length)
    assert.deepEqual(s.neighbors.toSorted(), s.portals.map(p => p.target).sort())
    assert.ok(route({ zone: CITY, cleared: 10 }, s.zone).length)
    for (const id of s.neighbors) assert.ok(stages[id].neighbors.includes(s.zone))
    for (const [i] of s.nests.entries()) levels.add(creature(s, i).level)
  }
  assert.deepEqual([...levels], Array.from({ length: 100 }, (_, i) => i + 1))
  assert.ok(edges.length > stages.length + 5)
  assert.deepEqual(stages.filter(s => s.zone !== BOSS && s.boss).map(s => s.boss.level), [30,50,70,100])
  for (const id of [CITY,REFUGE]) assert.equal(w.areas[id].mobs.length, 0)
  for (const id of [-1, BOSS, '4', 90, null, 0.5]) travel(id)
  send('control', { dir: 900, level: 99, x: 1000 })
  send('equip', { id: 19 })
  act('__proto__')
  act('toString')
  act('nova')
  step(w, 0.1)
  assert.equal(p.x, stages[CITY].spawn)
  assert.equal(p.profile.level, 1)
  assert.equal(p.profile.zone, CITY)
  assert.equal(p.profile.equipped[0], 0)
  assert.equal(p.ready.nova, undefined)
  travel(0)
  travel(1)
  travel(8)
  assert.equal(p.profile.zone, 8)
  travel(CITY)
  travel(8)
  assert.equal(p.profile.zone, 8, 'can return directly to a visited area')
})

test('double jump, platform landing, deliberate drop and ladder', () => {
  const w = new World()
  const { p, act, travel, send } = join(w)
  travel(0)
  p.x = 1000
  act('jump')
  step(w, 0.45)
  act('jump')
  step(w, 0.1)
  const vy = p.vy
  act('jump')
  assert.equal(p.vy, vy)
  step(w, 0.9)
  assert.equal(p.floor, 0)
  send('control', { climb: 1 })
  act('jump')
  step(w, 0.6)
  assert.equal(p.y, GROUND)
  p.x = 1120
  send('control', { climb: -1 })
  step(w, 0.9)
  assert.equal(p.floor, 0)
})

test('two active players earn separate ground loot, nearby pickup is automatic and never goes through a ledge', () => {
  const w = new World()
  w.random = () => 0.2
  const a = join(w), b = join(w)
  a.travel(0)
  b.travel(0)
  a.p.x = b.p.x = 740
  b.send('chat', { text: '一起打吧！' })
  assert.equal(a.messages.at(-1).text, '一起打吧！')
  b.send('autoEquip', { on: false })
  a.act('slash')
  b.act('slash')
  step(w, 0.1)
  const loot = a.p.area.loot.byPlayer
  for (const { p } of [a,b]) {
    assert.equal(p.profile.kills, 1)
    assert.equal(p.profile.level, 2)
    assert.equal(p.profile.inventory.length, 6)
    assert.deepEqual(loot.get(p.key).map(d => d.kind).sort(), ['coins','gear','material','potion'])
  }
  b.p.y = 264
  b.p.x = 690
  step(w, 0.6)
  assert.equal(a.p.profile.inventory.length, 7)
  assert.ok(a.p.profile.potion > 10 && a.p.profile.coins > 150)
  assert.ok(a.p.profile.materials['嫩叶'].count)
  assert.equal(b.p.profile.inventory.length, 6)
  assert.equal(b.p.profile.potion, 10)
  assert.equal(b.p.profile.coins, 150)
  b.p.y = GROUND
  b.p.x = 795
  step(w, 0.1)
  assert.equal(b.p.profile.inventory.length, 7)
  assert.equal(b.p.profile.autoEquip, false)
  const item = b.p.profile.inventory.at(-1)
  b.send('equip', { id: item.id })
  assert.ok(!b.p.profile.equipped.includes(item.id))
  b.send('sell', { id: item.id })
  assert.equal(b.p.profile.inventory.length, 6)
  b.send('sell', { id: b.p.profile.equipped[0] })
  assert.equal(b.p.profile.inventory.length, 6, 'cannot sell equipped gear')
})

test('fixed equipment tier base, independent affixes, six-piece set, tier gates and no swap healing', () => {
  const { p } = join(new World())
  const q = p.profile
  for (let tier = 1; tier <= 10; tier++) {
    const low = rollGear(501, tier, 0, () => 0)
    const high = rollGear(502, tier, 0, () => 0.99)
    assert.deepEqual(describe(low).base, describe(high).base)
    assert.ok(low.bonus.attack < 0 && high.bonus.attack > 0)
    assert.equal(describe(low).level, tier * 10)
  }
  for (let slot = 0; slot < 6; slot++) q.inventory.push(rollGear(q.nextItem++, 1, slot, () => 0.9))
  assert.equal(equip(p, 6), false)
  q.level = 10
  p.stats = stats(q)
  p.hp = 20
  const before = stats(q)
  const first = q.inventory[6]
  equip(p, 6)
  assert.equal(p.stats.attack, before.attack + baseStats(1, 0).attack - 6 + first.bonus.attack)
  equip(p, 7)
  assert.ok(Math.abs(p.stats.attack - before.attack - (baseStats(1, 0).attack + first.bonus.attack) * jobs[0].atk) <= 1)
  equip(p, 1)
  assert.ok(Math.abs(p.hp - 20) < 0.001)
  optimize(q)
  assert.equal(setCounts(q).get(1), 6)
  assert.ok(stats(q).crit > before.crit)
})

test('original anonymous and password profiles migrate exactly once without losing old equipment', () => {
  const q = { name: '老朋友', job: 4, level: 18, equipped: [20,5,6,3], inventory: [0,1,2,3,5,6,20], totals: [3,4,5,6,1],
    zone: 4, cleared: 5, kills: 0, coins: 233, potion: 31, ether: 13 }
  assert.ok(upgrade(q))
  assert.equal(q.level, 100)
  assert.equal(q.cleared, chapters.length)
  assert.equal(q.coins, 233)
  assert.equal(q.equipped[0], 20)
  assert.equal(q.zone, BOSS)
  assert.equal(q.job, 4)
  assert.ok(stats(q).health > 0)
  assert.equal(upgrade(q), false)
})

test('solo campaign from town using server-authorized controls only, all classes', t => {
  for (const [job, kit] of jobs.entries()) {
    const w = new World()
    w.random = () => 0.37
    const { p, travel, act, send, messages } = join(w, job)
    for (const [index, chapter] of chapters.entries()) {
      travel(chapter.zone)
      assert.equal(p.profile.zone, chapter.zone, chapter.title)
      for (let i = 0; i < 450 && p.profile.cleared === index; i++) {
        const targets = p.area.mobs.filter(m => m.hp && (!chapter.boss || m.boss))
        const mob = targets.sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0]
        if (mob) send('go', { target: mob.id })
        if (p.hp < p.stats.health * 0.6) act('heal')
        if (p.hp < p.stats.health * 0.4) act('potion')
        if (p.mp < 20) act('ether')
        if (mob?.cast && mob.cast.at - w.time < 0.35) act('guard')
        if (i % 4 === 0) for (const key of ['gale','special','meteor','nova']) act(key)
        step(w, 0.2)
      }
      assert.equal(p.profile.cleared, index + 1, kit.name + chapter.title)
      step(w, 0.75)
    }
    t.diagnostic(kit.name + ' ' + w.time.toFixed(1) + 's · ' + p.profile.inventory.length + ' gear pieces')
    assert.ok(w.time < 400)
    assert.ok(messages.some(m => m.type === 'spell'))
    assert.equal(p.profile.level, MAX_LEVEL)
    assert.equal(messages.filter(m => m.type === 'reward' && m.clear).length, chapters.length)
  }
})

test('boss warnings, dash immunity, death, revive and losing no progress on a detour', () => {
  const w = new World()
  const { p, act, travel } = join(w)
  travel(0)
  reward(p, p.area.mobs[0])
  travel(CITY)
  travel(0)
  assert.equal(p.profile.kills, 1)
  p.profile.cleared = chapters.length - 1
  travel(BOSS)
  step(w, 3)
  p.x = 790
  step(w, 1.1)
  assert.equal(p.area.mobs[0].cast.kind, 'bolt')
  step(w, 1.1)
  act('dash')
  step(w, 0.4)
  assert.equal(p.hp, p.stats.health)
  p.hp = 1
  step(w, 3)
  assert.ok(p.dead)
  step(w, 3.5)
  assert.equal(p.hp, p.stats.health)
  assert.equal(p.profile.cleared, chapters.length - 1)
})

test('clicking on a drop reaches every high platform and walking back down works for each job', () => {
  for (const [job] of jobs.entries()) {
    const w = new World()
    const { p, send } = join(w,job)
    p.invulnerable = Infinity
    for (const s of stages) {
      p.area.leave(p)
      p.profile.zone = s.zone
      w.areas[s.zone].enter(p)
      p.invulnerable = Infinity
      for (const [left,y,width] of s.ledges) {
        const x = left + Math.round(width / 2)
        const before = p.profile.coins
        p.area.loot.byPlayer.set(p.key, [{ kind: 'coins', id: 9, amount: 19, x, y, at: w.time }])
        send('go',{ kind: 'loot', drop: 9, x, y })
        for (let n = 0; n < 600 && p.goal; n++) w.tick()
        assert.equal(p.y,y,s.name + ' ' + x)
        assert.ok(Math.abs(p.x - x) < 5)
        assert.equal(p.profile.coins,before + 19)
        send('go',{ x, y: GROUND })
        step(w,1)
        assert.equal(p.y,GROUND)
        assert.equal(p.goal,null)
      }
    }
  }
})

test('ranged click combat approaches the platform and lands next to the drop', () => {
  const w = new World()
  const { p, travel, send } = join(w,1)
  travel(0)
  const mob = p.area.mobs[6]
  send('go',{ target: mob.id })
  step(w,6)
  assert.equal(mob.hp,0)
  assert.equal(p.floor,1)
  assert.ok(p.profile.coins > 150)
})

test('a defeated field boss does not reset while the last player takes a portal', () => {
  const w = new World()
  const { p, travel } = join(w)
  p.profile.visited.push(5)
  travel(5)
  const boss = p.area.mobs.at(-1)
  p.area.hit(p,boss,boss.hp,false)
  travel(CITY)
  step(w,3)
  travel(5)
  assert.equal(p.area.mobs.at(-1).hp,0)
  travel(CITY)
  step(w,10)
  travel(5)
  assert.equal(p.area.mobs.at(-1).hp,boss.maxHp)
})

test('auto equip respects strong sets, combines partial sets, and includes affixes in single-slot comparisons', () => {
  const q = createProfile('搭配')
  q.level = 30
  const item = rollGear(q.nextItem++,1,2,() => 0.5)
  q.inventory.push(item)
  assert.ok(power(item) > power(q.inventory[2]))
  assert.ok(swapValue(q,item) < 0, 'breaking the starter set loses more than the new boots provide')
  optimize(q)
  assert.deepEqual(q.equipped,[0,1,2,3,4,5])
  for (const tier of [1,2,3]) for (let slot = 0; slot < 6; slot++) {
    if (tier === 3 && slot > 1) continue
    q.inventory.push(rollGear(q.nextItem++,tier,slot,() => slot * 0.16))
  }
  q.inventory.push(rollGear(q.nextItem++,10,0,() => 0.99))
  const score = () => q.inventory.filter(e => q.equipped.includes(e.id)).reduce((sum,e) => sum + Math.round(power(e) * 10),0)
    + [...setCounts(q)].reduce((sum,[tier,n]) => sum + setScore(tier,n),0)
  const original = score()
  optimize(q)
  const result = score()
  assert.ok(result > original)
  assert.deepEqual([...setCounts(q).values()].sort(),[2,4])
  const chosen = [...q.equipped]
  for (const gear of q.inventory) {
    const diff = swapValue(q,gear)
    q.equipped[gear.slot] = gear.id
    assert.equal(score() - result,Math.round(diff * 10))
    q.equipped = [...chosen]
  }
  // Exhaustive reference only for this small bag.
  function exhaustive(slot) {
    if (slot === 6) return score()
    let max = 0
    for (const gear of q.inventory.filter(e => e.slot === slot && e.tier <= 3)) {
      q.equipped[slot] = gear.id
      max = Math.max(max,exhaustive(slot + 1))
    }
    return max
  }
  assert.equal(result,exhaustive(0))
})

test('same-class boss approaches spread out without changing attack credit, manual controls still override', () => {
  const w = new World()
  const group = [join(w),join(w),join(w)]
  for (const { p,travel } of group) {
    p.profile.visited.push(5)
    travel(5)
  }
  const mob = w.areas[5].mobs.at(-1)
  for (const { send } of group) send('go', { target: mob.id })
  step(w,4)
  const positions = group.map(({p}) => p.x).sort((a,b) => a-b)
  for (let i = 1; i < positions.length; i++) assert.ok(positions[i] - positions[i-1] > 60)
  for (const { p } of group) assert.ok(mob.contributors.has(p.id))
  group[1].send('control',{ dir: -1 })
  assert.equal(group[1].p.goal,null)
})
