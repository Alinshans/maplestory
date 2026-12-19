import { World } from '../server/world.js'
import { createProfile } from '../server/progression.js'
import { encoder } from '../server/wire.js'

// In-memory only. No sockets, rendering or production traffic. Compare the
// application bytes required for the same five seconds of area snapshots.
function simulate(users, compact) {
  const world = new World()
  let bytes = 0, frames = 0
  const peers = Array.from({ length: users }, (_, i) => {
    const key = String(i)
    const profile = { ...createProfile('冒险家' + key), zone: 5, job: i % 5, look: i % 2 }
    const encode = encoder(compact)
    const p = world.join({ key, profile }, data => {
      if (data.type === 'frame') {
        bytes += Buffer.byteLength(encode(data))
        frames++
      }
    })
    p.invulnerable = Infinity
    return p
  })
  const start = performance.now()
  bytes = frames = 0
  for (let tick = 0; tick < 300; tick++) {
    if (tick % 60 === 0) {
      for (const [i,p] of peers.entries()) {
        world.receive(p, { type: 'control', dir: (i + tick / 60) % 2 ? -1 : 1, seq: tick + 1 })
        if (i % 3 === 0) world.receive(p, { type: 'act', key: 'jump' })
      }
    }
    world.tick()
  }
  const ms = performance.now() - start
  return { ms: +ms.toFixed(1), bytes: Math.round(bytes / frames), rate: +(bytes / users / 5 / 1024).toFixed(1) }
}

simulate(10,false)
simulate(10,true)
const results = []
for (const actors of [1, 10, 30, 60, 100]) {
  const before = simulate(actors, false)
  const after = simulate(actors, true)
  results.push({ actors, 'original KiB/s/client': before.rate, 'compact KiB/s/client': after.rate,
    'bytes saved': ((1 - after.bytes / before.bytes) * 100).toFixed(1) + '%', 'original ms': before.ms, 'compact ms': after.ms })
}
console.table(results)
