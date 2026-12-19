import { GROUND, STEP, clamp } from './content.js'

const WALK_BOUNDS = 36
export const neutral = () => ({ dir: 0, climb: 0, held: false })

export function place(p, stage) {
  Object.assign(p, {
    x: stage.spawn, y: GROUND, vy: 0, dir: 1, floor: -1, jumps: 0, ladder: null,
    input: neutral(), goal: null, moving: false, dash: 0, grace: 0, drop: null,
    action: null, actionUntil: 0,
  })
}

export function jump(p, down) {
  if (down && p.floor !== null && p.floor >= 0) {
    p.drop = p.floor
    p.y += 4
    p.floor = null
    p.vy = 100
    p.grace = 0
    return true
  }
  if (p.jumps >= 2) return false
  p.ladder = null
  p.floor = null
  p.vy = p.jumps ? -635 : -765
  p.jumps++
  p.grace = 0
  return true
}

function grabLadder(p, stage) {
  if (!p.input.climb || p.dash > 0) return
  for (const [x, index] of stage.ladders) {
    const top = stage.ledges[index][1]
    if (Math.abs(p.x - x) > 21 || p.y < top - 4) continue
    if (p.input.climb < 0 ? p.y <= top : p.y >= GROUND) continue
    p.ladder = { x, top, index }
    p.goal = null
    return
  }
}

export function move(p, stage, dir) {
  if (!p.ladder) grabLadder(p, stage)
  if (p.ladder && (dir || p.dash > 0)) p.ladder = null
  if (p.ladder) {
    const { top, x, index } = p.ladder
    p.x = x
    p.y = clamp(p.y + p.input.climb * 200 * STEP, top, GROUND)
    p.vy = p.jumps = 0
    p.floor = null
    p.moving = p.input.climb !== 0
    if (p.y === top || p.y === GROUND) {
      p.ladder = null
      p.floor = p.y === top ? index : -1
    }
    return
  }
  if (dir && p.dash <= 0) p.dir = dir
  const vx = p.dash > 0 ? p.dir * 1120 : dir * p.stats.speed
  p.dash = Math.max(0, p.dash - STEP)
  p.x = clamp(p.x + vx * STEP, WALK_BOUNDS, stage.width - WALK_BOUNDS)
  p.moving = vx !== 0

  // A ledge is solid only when a player's feet cross its surface from above.
  const prev = p.y
  p.vy += 1730 * STEP
  p.y += p.vy * STEP
  const oldFloor = p.floor
  p.floor = null
  let floorY = GROUND
  let floorIndex = -1
  for (const [index, [left, top, width]] of stage.ledges.entries()) {
    if (index === p.drop || prev > top || p.x < left - 4 || p.x > left + width + 4) continue
    if (top < floorY) { floorY = top; floorIndex = index }
  }
  if (p.y >= floorY && p.vy >= 0) {
    p.floor = floorIndex
    p.y = floorY
    p.vy = p.jumps = p.grace = 0
    p.drop = null
  } else if (oldFloor !== null) {
    p.grace = 0.1
  } else if ((p.grace -= STEP) <= 0 && !p.jumps) {
    p.jumps = 1
  }
}

// Both peers step this identical movement model. A client only sends intent,
// never positions. Monster health and combat resolution remain server-only.
export function motionState(p) {
  return {
    x: p.x, y: p.y, vy: p.vy, dir: p.dir, floor: p.floor, jumps: p.jumps, ladder: p.ladder,
    dash: p.dash, grace: Math.max(0, p.grace), drop: p.drop, moving: p.moving,
    input: p.input, goal: p.goal, stats: { speed: p.stats.speed, reach: p.stats.reach },
  }
}

export function approach(p, mobs, boss) {
  const goal = p.goal
  if (!goal) return p.input.dir
  const enemy = mobs[goal.target]
  if (enemy && !enemy.hp) { p.goal = null; return 0 }
  const dx = (enemy ? enemy.x : goal.x) - p.x
  if (Math.abs(dx) > (enemy ? Math.max(115, (p.stats.reach ?? 180) - 65) : 4)) return Math.sign(dx)
  if (!enemy) { p.goal = null; return 0 }
  if (dx) p.dir = Math.sign(dx)
  if (Math.abs(p.y - enemy.y) > 80 && !boss && !enemy.boss) {
    if (p.floor !== null) jump(p, p.y < enemy.y)
    else if (p.vy > -130 && p.y > enemy.y) jump(p, false)
  }
  return 0
}

export function dash(p) {
  p.dash = 0.16
  if (p.input.dir) p.dir = p.input.dir
}

export function control(p, msg) {
  const axis = n => (n === 1 || n === -1) ? n : 0
  p.input = { dir: axis(msg.dir), climb: axis(msg.climb), held: msg.held === true }
  if (p.input.dir || p.input.climb || p.input.held || msg.stop) p.goal = null
}

export function destination(p, msg, stage, mobs) {
  const { x, target } = msg
  if (Number.isInteger(target) && mobs[target]?.hp > 0) p.goal = { target }
  else if (Number.isFinite(x)) p.goal = { x: clamp(x, 36, stage.width - 36) }
}
