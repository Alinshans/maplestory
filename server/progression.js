import { BOSS, CITY, chapters, stages, MAX_LEVEL } from '../public/js/atlas.js'
import { baseStats, power, price, requiredLevel, setScore, slotNames, stats } from '../public/js/equipment.js'
import { xpToLevel } from '../public/js/content.js'

const fixed = (id, tier, slot) => ({ id, tier, slot, bonus: {}, grade: 0 })

export function createProfile(name) {
  return {
    schema: 3, name, job: 0, look: 0, level: 1, exp: 0, coins: 150, potion: 10, ether: 10,
    zone: CITY, visited: [CITY], kills: 0, cleared: 0, completedHere: false,
    inventory: slotNames.map((_, i) => fixed(i, 0, i)), equipped: slotNames.map((_, i) => i),
    nextItem: slotNames.length, materials: {}, autoEquip: true, totals: stages.map(() => 0),
  }
}

// Upgrade only after proving ownership. Preserve the four original equipment
// slots, unlocked story landmarks, names, class and key bindings.
export function upgrade(q) {
  if (q.schema === 3) return false
  const ids = [0,5,9,13,BOSS]
  const passed = [0,1,3,5,10,11][q.cleared] ?? 0
  const level = Math.max(q.level, Math.min(MAX_LEVEL, passed * 10))
  const tier = Math.floor(level / 10)
  const inventory = q.inventory.map(id => fixed(id, Math.min(tier, [0,1,3,5,7,10][Math.floor(id / 4)]), id % 4))
  let nextItem = Math.max(...q.inventory) + 1
  for (const slot of [4,5]) {
    q.equipped.push(nextItem)
    inventory.push(fixed(nextItem++, 0, slot))
  }
  const totals = stages.map(() => 0)
  for (const [index, n] of q.totals.entries()) totals[ids[index]] = n
  const zone = ids[q.zone] ?? CITY
  Object.assign(q, {
    schema: 3, inventory, level, totals, nextItem, materials: {}, cleared: passed, zone,
    kills: Math.min(q.kills, (chapters[passed]?.count ?? 1) - 1),
    visited: [...new Set([CITY, zone, ...ids.slice(0, q.cleared)])], completedHere: false,
  })
  return true
}

export function refresh(p, fill = false) {
  const old = p.stats
  p.stats = stats(p.profile)
  if (p.dead) return
  p.hp = fill ? p.stats.health : Math.min(p.stats.health, p.hp * p.stats.health / old.health)
  p.mp = fill ? p.stats.mana : Math.min(p.stats.mana, p.mp * p.stats.mana / old.mana)
}

export function equip(p, id) {
  const q = p.profile
  const item = q.inventory.find(gear => gear.id === id)
  if (!item || requiredLevel(item.tier) > q.level) return false
  q.equipped[item.slot] = id
  refresh(p)
  return true
}

export function sell(p, id) {
  const q = p.profile
  const item = q.inventory.find(gear => gear.id === id)
  if (!item || q.equipped.includes(id)) return false
  q.coins += price(item)
  q.inventory = q.inventory.filter(e => e.id !== id)
  return true
}

// Choose a complete outfit, including the 2/4/6-piece bonuses. Each set
// has at most six useful pieces after removing weaker same-slot duplicates.
// Dynamic programming over 64 slot masks also handles mixed sets exactly.
export function optimize(q) {
  const groups = new Map()
  const slots = slotNames.length
  const full = (1 << slots) - 1
  const tie = slots + 1
  for (const item of q.inventory) {
    const { tier, slot, id } = item
    if (requiredLevel(tier) > q.level) continue
    if (!groups.has(tier)) groups.set(tier,new Map())
    const group = groups.get(tier)
    const score = Math.round(power(item) * 10) * tie + Number(q.equipped[slot] === id)
    if (!group.has(slot) || score > group.get(slot).score) group.set(slot,{ score, id, slot })
  }
  let best = [{ score: 0, ids: [] }]
  for (const [tier,group] of groups) {
    const choices = [{ mask: 0, items: [], score: 0 }]
    for (const piece of group.values()) {
      for (let i = choices.length - 1; i >= 0; i--) {
        const prev = choices[i]
        choices.push({ mask: prev.mask | (1 << piece.slot), items: [...prev.items,piece], score: prev.score + piece.score })
      }
    }
    const next = best.slice()
    for (const part of choices.slice(1)) {
      const subtotal = part.score + tie * setScore(tier,part.items.length)
      for (let mask = 0; mask < best.length; mask++) {
        if (!best[mask] || (mask & part.mask)) continue
        const merged = mask | part.mask
        const score = subtotal + best[mask].score
        if (next[merged] && score <= next[merged].score) continue
        const ids = best[mask].ids.slice()
        for (const item of part.items) ids[item.slot] = item.id
        next[merged] = { score, ids }
      }
    }
    best = next
  }
  if (best[full]) q.equipped = best[full].ids
}

export function rollGear(id, tier, slot, random = Math.random) {
  const gear = fixed(id, tier, slot)
  const rate = random() * 0.42 - 0.15
  for (const [key, value] of Object.entries(baseStats(tier, slot))) {
    const strength = rate + (random() - 0.5) * 0.06
    gear.bonus[key] = Math.round(strength * Math.max(6, value))
  }
  gear.grade = rate < 0 ? 0 : rate < 0.07 ? 1 : rate < 0.15 ? 2 : rate < 0.21 ? 3 : rate < 0.25 ? 4 : 5
  return gear
}

export function reward(p, mob) {
  const q = p.profile
  const levelBefore = q.level
  const chapter = chapters[q.cleared]
  const index = q.cleared
  const eligible = chapter?.zones.includes(q.zone) && (!chapter.boss || mob.boss)
  const clear = !!eligible && ++q.kills >= chapter.count
  if (clear) {
    q.cleared++
    q.completedHere = true
    q.kills = 0
  }
  q.totals[q.zone]++
  const xp = q.level === MAX_LEVEL ? 0 : Math.round(xpToLevel(mob.level) * (mob.boss ? 3.4 : 1.03))
  q.exp += xp
  while (q.level < MAX_LEVEL && q.exp >= xpToLevel(q.level)) {
    q.exp -= xpToLevel(q.level++)
  }
  // Chapter rewards bring a first-timer up to the next region's level.
  if (clear) q.level = Math.min(MAX_LEVEL, Math.max(q.level, q.cleared * 10))
  if (q.level === MAX_LEVEL) q.exp = 0
  const levelUp = q.level > levelBefore
  if (levelUp && q.autoEquip) optimize(q)
  if (levelUp || clear) refresh(p, true)
  return { type: 'reward', xp, levelUp, clear, index, zone: q.zone }
}
