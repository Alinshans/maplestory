import { createProfile } from '../server/progression.js'
import assert from 'node:assert/strict'
import test from 'node:test'
import { World } from '../server/world.js'
import { Prediction, SnapshotBuffer } from '../public/js/netcode.js'
import { GROUND, stages } from '../public/js/content.js'

function simulate({ until, edges, delay, hz = 120, skip = () => false }) {
  const world = new World()
  const prediction = new Prediction()
  const buffer = new SnapshotBuffer()
  const up = [], down = [], trace = []
  let i = 0, frame, self, previous = 0, peer
  const deliver = data => {
    frame = data
    self = frame.players[0]
    if (prediction.p) {
      buffer.push(frame, i * 1000 / hz)
      prediction.accept(frame, self, i * 1000 / hz)
    } else {
      buffer.reset(frame, 0)
      prediction.reset(frame, self, 0)
    }
  }
  const queue = (pipe, payload, latency) => {
    const due = Math.max(i + Math.round(latency * hz / 1000), pipe.at(-1)?.due ?? 0)
    pipe.push({ payload, due })
  }
  peer = world.join({ key: 'runner', profile: { ...createProfile('晨星'), zone: 0 } }, data => {
    if (data.type !== 'frame' || skip(data.at)) return
    if (!i) deliver(data)
    else queue(down, structuredClone(data), delay(i, 'down'))
  }, () => {})
  let held = null
  for (i = 0; i <= until * hz; i++) {
    const now = i * 1000 / hz
    if (edges[i]) {
      const message = { ...edges[i] }
      prediction.command(message, now)
      queue(up, message, delay(i, 'up'))
      if (message.type === 'control') held = message
    } else if (held && i % (hz / 4) === 0) {
      queue(up, { ...held, seq: undefined, heartbeat: true }, delay(i, 'up'))
    }
    while (up.length && up[0].due <= i) world.receive(peer, up.shift().payload)
    if (i && i % (hz / 60) === 0) world.tick()
    while (down.length && down[0].due <= i) deliver(down.shift().payload)
    const p = prediction.sample(now, self)
    const remote = buffer.sample(now).players[0]
    trace.push({ x: p.x, y: p.y, dx: p.x - previous, remote: remote.x, trueX: peer.x, trueY: peer.y, lag: buffer.delay })
    previous = p.x
  }
  return trace
}

const right = { type: 'control', dir: 1 }
const stop = { type: 'control', dir: 0 }
const jump = { type: 'act', key: 'jump' }
const uneven = tick => 125 + [0, 35, 70, 10, 5, 55, 50, 0][Math.floor(tick / 6) % 8]

test('250ms RTT: local motion begins one display frame after input; steady run never waits for a snapshot', t => {
  const trace = simulate({ until: 4, edges: { 60: right, 300: stop }, delay: () => 125 })
  const speed = 278 / 120
  assert.ok(trace[61].dx > 0)
  assert.equal(trace[61].trueX, stages[0].spawn)
  const run = trace.slice(62, 299)
  const error = Math.max(...run.map(p => Math.abs(p.dx - speed)))
  t.diagnostic('120Hz, max step error = ' + error.toFixed(3) + ' px')
  assert.ok(error < 0.5)
  assert.ok(Math.abs(trace.at(-1).x - trace.at(-1).trueX) < 0.02)
})

test('jittered snapshots play continuously, including a delayed batch and dropped updates', t => {
  const trace = simulate({
    until: 6, edges: { 60: right, 540: stop },
    delay: uneven, skip: time => time >= 2.2 && time < 2.3,
  })
  const run = trace.slice(160, 538)
  const strides = run.slice(1).map((p, i) => p.remote - run[i].remote)
  const frozen = strides.filter(dx => dx === 0).length
  const big = Math.max(...strides)
  t.diagnostic('Remote: ' + frozen + ' frozen frames of ' + strides.length + ', max step ' + big.toFixed(2) + ' px')
  assert.ok(frozen <= 3)
  assert.ok(big < 4)
  assert.ok(strides.every(dx => dx >= 0))
  assert.ok(Math.abs(trace.at(-1).x - trace.at(-1).trueX) < 0.02)
})

test('jump, jump again and dash locally before acknowledgment; reconcile to a real platform', () => {
  const trace = simulate({
    until: 4, edges: { 60: right, 104: jump, 155: jump, 166: { type: 'act', key: 'dash' }, 220: stop },
    delay: uneven,
  })
  assert.ok(trace[105].y < GROUND && trace[105].trueY === GROUND)
  assert.ok(trace[168].dx > 6)
  const end = trace.at(-1)
  assert.equal(end.trueY, stages[0].ledges[0][1])
  assert.ok(Math.abs(end.y - end.trueY) < 0.01)
  assert.ok(Math.abs(end.x - end.trueX) < 0.01)
})

test('prediction follows click-to-attack, clears on map transitions and uses bounded histories', () => {
  const trace = simulate({ until: 4, edges: { 36: { type: 'go', target: 0 } }, delay: uneven })
  assert.ok(trace[37].dx > 0)
  assert.ok(Math.abs(trace.at(-1).x - trace.at(-1).trueX) < 0.02)
  const buffer = new SnapshotBuffer()
  for (let i = 0; i < 130; i++) buffer.push({ zone: 0, at: i * 0.05, players: [], mobs: [] }, i * 50)
  assert.ok(buffer.frames.length <= 40)
  buffer.enqueue({ atTime: 8 })
  buffer.push({ zone: 1, at: 7, players: [], mobs: [] }, 7000)
  assert.equal(buffer.frames.length, 1)
  assert.equal(buffer.events.length, 0)
})
