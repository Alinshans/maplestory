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
