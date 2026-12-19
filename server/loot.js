import { clamp } from '../public/js/content.js'
import { slotNames } from '../public/js/equipment.js'
import { optimize, refresh, rollGear } from './progression.js'

const LIFE = 90
const MAX_BAG = 120
const range = (min, max, rng) => min + Math.floor(rng() * (max - min + 1))

export function dropsFor(q, mob, rng = Math.random) {
  const loot = [{ kind: 'coins', amount: range(13, 32, rng) * (mob.boss ? 9 : 1) + mob.level }]
  if (mob.boss || rng() < 0.79) {
    loot.push({ kind: 'material', material: mob.material, sprite: mob.kind ?? 20 + Math.floor(mob.level / 30), amount: range(1, 3, rng) })
  }
  if (mob.boss || rng() < 0.42) loot.push({ kind: rng() < 0.57 ? 'potion' : 'ether', amount: range(1, 3, rng) })
  // Common monsters in a ten-level region can drop its capstone set early.
  // Higher-level items wait in the bag until their required level is reached.
  const tier = Math.min(10, Math.ceil(mob.level / 10))
  if (mob.boss || q.totals[q.zone] === 1 || rng() < 0.64) {
    const count = mob.boss ? 4 : 1
    const missing = slotNames.map((_, i) => i).filter(slot => !q.inventory.some(e => e.tier === tier && e.slot === slot))
    for (let i = 0; i < count; i++) {
      const slot = missing.length ? missing.splice(range(0, missing.length - 1, rng), 1)[0] : range(0, slotNames.length - 1, rng)
      loot.push({ kind: 'gear', item: rollGear(q.nextItem++, tier, slot, rng), amount: 1 })
    }
  }
  return loot
}

// Personal loot gives both participants a full independent roll. The server
// is the only source of item ids, pickup distance, time and ownership.
export class Loot {
  constructor(area) {
    this.area = area
    this.byPlayer = new Map()
    this.serial = 0
  }

  drop(p, mob) {
    const items = this.byPlayer.get(p.key) ?? []
    const created = dropsFor(p.profile, mob, this.area.world.random)
    const platform = this.area.stage.ledges.find(([x, y, w]) => mob.y === y && mob.x >= x && mob.x <= x + w)
    const min = platform ? platform[0] + 12 : 34
    const max = platform ? platform[0] + platform[2] - 12 : this.area.stage.width - 34
    const span = (created.length - 1) * 34
    const start = clamp(mob.x - span / 2, min, max - span)
    created.forEach((entry, i) => items.push({
      ...entry, id: ++this.serial, x: start + i * 34, y: mob.y, from: mob.x, at: this.area.now,
    }))
    this.byPlayer.set(p.key, items)
    p.lootChanged = true
  }

  sync(p) {
    p.send({ type: 'drops', zone: this.area.zone, items: this.byPlayer.get(p.key) ?? [] })
    p.lootChanged = false
  }

  sweep() {
    for (const [id, items] of this.byPlayer) {
      const valid = items.filter(item => item.at + LIFE > this.area.now)
      if (valid.length === items.length) continue
      if (valid.length) this.byPlayer.set(id, valid)
      else this.byPlayer.delete(id)
      const p = this.area.world.peers.get(id)
      if (p?.area === this.area) p.lootChanged = true
    }
  }

  tick(p) {
    const q = p.profile
    const items = this.byPlayer.get(p.key)
    const picked = []
    let gear = false
    if (items && !p.dead) {
      const remaining = []
      for (const d of items) {
        if (this.area.now - d.at < 0.53 || Math.abs(p.x - d.x) > 155 || Math.abs(p.y - d.y) > 73) {
          remaining.push(d)
          continue
        }
        if (d.kind === 'gear' && q.inventory.length >= MAX_BAG) {
          remaining.push(d)
          if (!p.bagWarn || this.area.now - p.bagWarn > 8) {
            p.bagWarn = this.area.now
            p.notice('背包已满，请先出售未穿戴的装备。')
          }
          continue
        }
        if (d.kind === 'gear') {
          gear = true
          q.inventory = [...q.inventory, d.item]
        } else if (d.kind === 'material') {
          const mat = q.materials[d.material] ??= { count: 0, sprite: d.sprite }
          mat.count += d.amount
        } else q[d.kind] += d.amount
        picked.push(d)
      }
      if (picked.length) {
        if (remaining.length) this.byPlayer.set(p.key, remaining)
        else this.byPlayer.delete(p.key)
        if (gear && q.autoEquip) {
          optimize(q)
          refresh(p)
        }
        this.area.world.changed(p)
        p.send({ type: 'picked', items: picked })
        p.lootChanged = true
      }
    }
    if (p.lootChanged) this.sync(p)
  }
}
