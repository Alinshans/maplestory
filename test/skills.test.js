import test from 'node:test'
import assert from 'node:assert/strict'
import { World } from '../server/world.js'
import { createProfile } from '../server/progression.js'
import { defaultKeys, resolveKey, swapKey, validBindings } from '../public/js/keymap.js'
import { jobs } from '../public/js/jobs.js'
import { skillsFor } from '../public/js/content.js'

test('defaults, swapping, reserved and duplicate bindings', () => {
  assert.ok(validBindings(defaultKeys))
  const keys = swapKey(defaultKeys, 'left', 'KeyA')
  assert.ok(validBindings(keys))
  assert.equal(resolveKey(keys, 'ArrowLeft'), 'slash')
  assert.equal(resolveKey(keys, 'KeyA'), 'left')
  assert.equal(resolveKey(keys, 'KeyJ'), null)
  assert.equal(swapKey(keys, 'jump', 'Escape'), null)
  assert.equal(validBindings({ ...keys, right: keys.left }), false)
  assert.equal(validBindings({ ...keys, left: '<b>' }), false)
})

function join(world, id, job) {
  return world.join({ key: id, profile: { ...createProfile(id), zone: 0, job } }, () => {}, () => {})
}

test('all five classes have distinct basic ranges and Q attacks, guard and heal work on the server', () => {
  const ranges = new Set(), attacks = new Set()
  for (const [index, job] of jobs.entries()) {
    const w = new World()
    const p = join(w, '新星', index), ally = join(w, '风铃', 0)
    const act = key => w.receive(p, { type: 'act', key })
    const kit = skillsFor(p.profile)
    attacks.add(kit.special.label)
    ranges.add(p.stats.reach)
    assert.equal(p.stats.reach, job.reach)
    p.hp = ally.hp = 1
    act('heal')
    assert.ok(p.hp > 1 && ally.hp > 1)
    const hp = p.hp
    act('heal')
    assert.equal(p.hp, hp, 'heal respects the cooldown')
    p.invulnerable = 0
    act('guard')
    p.area.hurt(p, 50)
    assert.equal(p.hp, hp)
    assert.equal(p.guardUntil, 2)
    act('special')
    assert.ok(p.ready.special > 0)
    assert.ok(p.area.mobs[0].hp < p.area.mobs[0].maxHp)
    act('nova')
    assert.ok(p.ready.nova > 0)
  }
  assert.equal(attacks.size, 5)
  assert.equal(ranges.size, 5)
})
