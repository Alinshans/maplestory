import { BOSS, STEP, clamp, stages } from './content.js'
import { approach, control, dash, destination, jump, motionState, move } from './movement.js'

const lerp = (a, b, mix) => a + (b - a) * mix
const copy = motionState
const MAX_REPLAY = 120

function apply(p, message, stage, mobs) {
  if (message.type === 'control') control(p, message)
  else if (message.type === 'go') destination(p, message, stage, mobs)
  else if (message.key === 'jump') return jump(p, p.input.climb === 1)
  else if (message.key === 'dash') dash(p)
  return true
}

// Replay from the last acknowledged input edge instead of from packet arrival.
// An edge's local step corresponds to the server step at which it was applied.
// A late packet therefore does not slow down the local player's clock.
export class Prediction {
  sequence = 0
  pending = []
  errorX = 0
  errorY = 0

  reset(frame, self, now) {
    this.p = frame.motion && copy(frame.motion)
    this.zone = frame.zone
    this.stage = stages[frame.zone]
    this.mobs = frame.mobs
    this.dead = !!self.dead
    this.tick = this.fraction = this.errorX = this.errorY = 0
    this.last = now
    this.pending = []
    this.anchor = { seq: frame.motion?.seq ?? 0, tick: -(frame.motion?.elapsed ?? 0) }
    this.sequence = Math.max(this.sequence, this.anchor.seq)
  }

  step(p) {
    const dir = approach(p, this.mobs, this.zone === BOSS)
    move(p, this.stage, dir)
  }

  advance(now) {
    if (!this.p || this.dead || now <= this.last) return
    const seconds = (now - this.last) / 1000
    this.last = now
    // Physical state always lands exactly on the authoritative path. Only
    // the display offset decays. Never feed smoothed coordinates into physics.
    const decay = Math.exp(-seconds / 0.083)
    this.errorX *= decay
    this.errorY *= decay
    this.fraction += Math.min(0.25, seconds)
    while (this.fraction >= STEP) {
      this.step(this.p)
      this.fraction -= STEP
      this.tick++
    }
  }

  command(message, now) {
    if (!this.p || this.dead) return false
    this.advance(now)
    const seq = ++this.sequence
    message.seq = seq
    this.pending.push({ seq, tick: this.tick, message })
    if (this.pending.length > 180) this.pending.shift()
    return apply(this.p, message, this.stage, this.mobs)
  }

  accept(frame, self, now) {
    const m = frame.motion
    if (!m || !this.p || this.zone !== frame.zone || !!self.dead !== this.dead || now - this.last > 650) {
      this.reset(frame, self, now)
      return
    }
    if (m.seq < this.anchor.seq) return
    this.advance(now)
    this.mobs = frame.mobs
    if (m.seq !== this.anchor.seq) {
      const ack = this.pending.find(edge => edge.seq === m.seq)
      if (!ack) return this.reset(frame, self, now)
      this.anchor = { seq: m.seq, tick: ack.tick }
      this.pending = this.pending.filter(edge => edge.seq > m.seq)
    }
    let start = this.anchor.tick + m.elapsed
    // The previous input may still be in force on the server while our
    // change is travelling upstream. Such a frame cannot supersede that
    // change's local timestamp. Wait for its acknowledgment.
    if (this.pending.length && start >= this.pending[0].tick) return
    if (this.tick - start > MAX_REPLAY || start > this.tick + 6) {
      // A client that was suspended or a server recovering from a pause
      // reanchors instead of replaying an unbounded backlog of old steps.
      this.anchor.tick = this.tick - m.elapsed
      start = this.tick
    }
    start = clamp(start, this.tick - MAX_REPLAY, this.tick)
    const corrected = copy(m)
    let cursor = 0
    for (let tick = start; tick <= this.tick; tick++) {
      while (cursor < this.pending.length && this.pending[cursor].tick <= tick) {
        apply(corrected, this.pending[cursor++].message, this.stage, this.mobs)
      }
      if (tick < this.tick) this.step(corrected)
    }
    const dx = this.p.x - corrected.x
    const dy = this.p.y - corrected.y
    this.p = corrected
    if (Math.hypot(dx, dy) > 225 || self.dead) {
      this.errorX = this.errorY = 0
    } else {
      this.errorX = clamp(this.errorX + dx, -100, 100)
      this.errorY = clamp(this.errorY + dy, -125, 125)
    }
  }

  sample(now, authoritative) {
    if (!this.p || this.dead) return authoritative
    this.advance(now)
    const p = this.p
    // Fractional lookahead keeps 90/120/144 Hz displays smooth even though
    // collision and movement are stepped at the same fixed rate as the server.
    const next = copy(p)
    this.step(next)
    const blend = this.fraction / STEP
    return {
      ...authoritative,
      x: lerp(p.x, next.x, blend) + this.errorX,
      y: lerp(p.y, next.y, blend) + this.errorY,
      dir: next.dir, moving: next.moving, air: p.floor === null, ladder: !!p.ladder, dash: p.dash > 0, vy: p.vy,
    }
  }
}

function interpolate(a, b, k) {
  if (!a || !b || Math.abs(b.x - a.x) > 172 || Math.abs(b.y - a.y) > 198 || a.dead !== b.dead) return b
  return { ...(k < 0.5 ? a : b), x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k) }
}

// One playback clock for all remote entities. It runs behind the latest
// simulation time, gradually adapting to packet jitter rather than restarting
// a new tween whenever WebSocket delivers a burst of messages.
export class SnapshotBuffer {
  frames = []
  events = []
  jitter = 0
  delay = 0.13

  reset(frame, now) {
    this.frames = [frame]
    this.events = []
    this.lastArrival = this.lastRender = now
    this.playhead = frame.at - this.delay
    this.jitter = 0
  }

  push(frame, now) {
    const last = this.frames.at(-1)
    if (!last || frame.zone !== last.zone || now - this.lastArrival > 1000) return this.reset(frame, now)
    const elapsed = frame.at - last.at
    if (elapsed <= 0) return
    const jitter = Math.abs((now - this.lastArrival) / 1000 - elapsed)
    this.jitter += (Math.min(jitter, 0.32) - this.jitter) * 0.09
    const target = clamp(0.12 + 2.8 * this.jitter, 0.12, 0.3)
    this.delay += (target - this.delay) * (target > this.delay ? 0.25 : 0.04)
    this.lastArrival = now
    this.frames.push(frame)
    if (this.frames.length > 40) this.frames.shift()
  }

  enqueue(event) {
    if (this.events.length > 300) this.events.shift()
    this.events.push(event)
  }

  sample(now, onEvent = () => {}) {
    const { frames } = this
    const newest = frames.at(-1)
    if (!newest) return null
    const dt = Math.max(0, (now - this.lastRender) / 1000)
    this.lastRender = now
    const error = newest.at - this.playhead - this.delay
    if (dt > 0.45 || Math.abs(error) > 0.8) {
      this.playhead = newest.at - this.delay
    } else {
      const rate = clamp(1 + error * 0.85, 0.88, 1.12)
      this.playhead = Math.min(newest.at + 0.1, this.playhead + dt * rate)
    }
    while (this.events.length && this.events[0].atTime <= this.playhead) onEvent(this.events.shift())
    while (frames.length > 2 && frames[1].at <= this.playhead) frames.shift()
    const a = frames[0], b = frames[1]
    if (!b || this.playhead < a.at) return a
    const duration = b.at - a.at
    // Extrapolate briefly, decelerating to a halt by 100 ms. Never continue
    // a lost peer's movement through a portal or across the entire map.
    const ahead = clamp(this.playhead - b.at, 0, 0.1)
    const k = ahead > 0 ? 1 + (ahead - ahead * ahead * 5) / duration : (this.playhead - a.at) / duration
    const byId = new Map(a.players.map(p => [p.id, p]))
    const players = b.players.map(p => interpolate(byId.get(p.id), p, k))
    const mobs = b.mobs.map(m => interpolate(a.mobs[m.id], m, k))
    return { ...b, at: this.playhead, players, mobs }
  }
}
