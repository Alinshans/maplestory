// Opt-in wire format. Each frame is self-contained, so skipping an obsolete
// frame under backpressure never invalidates the following one. Only the
// public part is cached and shared by spectators of the same area snapshot.
const shared = new WeakMap()

function packPlayer(p) {
  const flags = +p.moving | p.air << 1 | p.ladder << 2 | p.dash << 3 | p.guarded << 4
  return [p.id, p.name, p.level, p.job, p.look, p.x, p.y, p.dir, p.hp, p.maxHp, p.mp, flags, p.action, p.combo, p.dead]
}

function unpackPlayer([id, name, level, job, look, x, y, dir, hp, maxHp, mp, flags, action, combo, dead]) {
  return { id, name, level, job, look, x, y, dir, hp, maxHp, mp, moving: !!(flags & 1), air: !!(flags & 2),
    ladder: !!(flags & 4), dash: !!(flags & 8), guarded: !!(flags & 16), action, combo, dead }
}

function packMob(m) {
  return [m.id, +m.boss, m.x, m.y, m.hp, m.dir, +m.hit, m.cast, m.respawn]
}

function unpackMob([id, boss, x, y, hp, dir, hit, cast, respawn]) {
  return { id, boss: !!boss, x, y, hp, dir, hit: !!hit, cast, respawn }
}

function packMotion(p) {
  return [p.x, p.y, p.vy, p.dir, p.floor, p.jumps, p.ladder, p.dash, p.grace, p.drop, +p.moving,
    p.input.dir, p.input.climb, +p.input.held, p.goal, p.stats.speed, p.stats.reach, p.seq, p.elapsed]
}

function unpackMotion([x, y, vy, dir, floor, jumps, ladder, dash, grace, drop, moving, inputDir, climb, held,
  goal, speed, reach, seq, elapsed]) {
  return { x, y, vy, dir, floor, jumps, ladder, dash, grace, drop, moving: !!moving,
    input: { dir: inputDir, climb, held: !!held }, goal, stats: { speed, reach }, seq, elapsed }
}

export function encodeFrame(frame) {
  let common = shared.get(frame.players)
  if (!common) {
    common = JSON.stringify([frame.at, frame.zone, frame.players.map(packPlayer), frame.mobs.map(packMob)])
    shared.set(frame.players, common)
  }
  return '[' + common + ',' + JSON.stringify(packMotion(frame.motion)) + ',' + JSON.stringify(frame.ready) + ']'
}

export function unpack(data, current) {
  if (Array.isArray(data)) {
    const [[at, zone, players, mobs], local, ready] = data
    return { type: 'frame', at, zone, players: players.map(unpackPlayer), mobs: mobs.map(unpackMob), motion: unpackMotion(local), ready }
  }
  if (data.type === 'profile' && !data.profile.inventory) {
    // This channel is reliable and ordered. A new connection always starts
    // with a complete welcome, even after moving to a different device.
    data.profile.inventory = current.inventory
  }
  return data
}
