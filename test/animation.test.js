import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { Animation } from '../public/js/animation.js'
import { actorArt, art, frameHeight, jobSheet } from '../public/js/art.js'
import { jobs } from '../public/js/jobs.js'
import { classFrames } from '../public/js/class-frames.js'

test('each appearance has a complete, separate set of eight running and eight attack poses per class', () => {
  const names = new Set()
  for (const look of [0,1]) for (const job of jobs.keys()) {
    const p = { x: 40, y: 548, moving: true, look, job }
    const sheets = actorArt(p)
    const sheet = jobSheet(p)
    for (const key of sheets) {
      assert.ok(existsSync(new URL('../public/art/' + key + '.webp', import.meta.url)))
      assert.ok(!names.has(key))
      names.add(key)
      art[key] = { complete: true, naturalWidth: 768 }
    }
    if (job) {
      assert.equal(classFrames[sheet].length,24)
      for (const [x,y,w,h] of classFrames[sheet]) {
        assert.ok(x >= 0 && y >= 0 && x + w <= 1024 && y + h <= 1536)
        assert.ok(h >= 180 && h <= 256 && w > 160 && w <= 256)
      }
    }
    const anim = new Animation()
    const strides = new Set(), attacks = new Set()
    for (let i = 0; i < 8; i++) {
      p.x += 16
      const pose = anim.pose(p,1000 + 55*i)
      assert.equal(pose.name, sheet || (look ? 'ranger-run' : 'run'))
      strides.add(pose.index)
    }
    for (let i = 0; i < 335; i += 10) {
      const pose = anim.pose(p,2000 + i,2000)
      assert.equal(pose.name,sheet || (look ? 'ranger-strike' : 'strike'))
      assert.ok(frameHeight(pose.name,pose.index) > 0)
      attacks.add(pose.index)
    }
    assert.equal(strides.size,8)
    assert.equal(attacks.size,8)
  }
})

test('clicking the final boss before the first repaint never hits the return portal using an old camera', async () => {
  const { Renderer } = await import('../public/js/renderer.js')
  const { BOSS, GROUND, stages } = await import('../public/js/atlas.js')
  // Dragon auto-approach stops at x=1135. Its old camera maps a click at
  // x=940 to x=1486, inside the destination map's return gate.
  const view = { w: 1280, h: 720, left: 1135 - 1280 * 0.46, top: 0 }
  const renderer = Object.assign(Object.create(Renderer.prototype), {
    view, scale: 1, baseY: 0, recenter: true, game: { profile: { zone: BOSS } },
    next: { zone: 19, mobs: [] }, drops: [], self: { x: stages[BOSS].spawn, y: GROUND },
  })
  assert.equal(renderer.at(940,448), null, 'profile received but the new simulation state is still on the way')
  renderer.next = { zone: BOSS, mobs: [{ id: 0, boss: true, hp: 100, x: 940, y: GROUND }] }
  assert.deepEqual(renderer.at(940,448), { kind: 'enemy', target: 0 })
  assert.equal(renderer.view.left,0)
  assert.deepEqual(renderer.at(1472,448), { kind: 'portal', zone: 19 })
})
