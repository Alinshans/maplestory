import { items, stats, stages, MAX_LEVEL, xpToLevel } from '../public/js/content.js'

export function createProfile(name) {
  return {
    name, level: 1, exp: 0, coins: 150, potion: 10, ether: 10,
    zone: 0, kills: 0, cleared: 0, inventory: [0, 1, 2, 3], equipped: [0, 1, 2, 3],
    autoEquip: true, totals: stages.map(() => 0),
  }
}

export function equip(p, id) {
  if (!p.profile.inventory.includes(id)) return false
  const old = p.stats.health
  p.profile.equipped[items[id].slot] = id
  p.stats = stats(p.profile)
  p.hp = Math.min(p.stats.health, p.hp + Math.max(0, p.stats.health - old))
  return true
}

export function reward(p) {
  const q = p.profile
  const { zone } = q
  const stage = stages[zone]
  const levelBefore = q.level
  const coins = 24 * (zone + 1)
  const xp = q.level === MAX_LEVEL ? 0 : stage.xp
  q.coins += coins
  q.exp += xp
  while (q.level < MAX_LEVEL && q.exp >= xpToLevel(q.level)) {
    q.exp -= xpToLevel(q.level++)
  }
  if (q.level === MAX_LEVEL) q.exp = 0
  const levelUp = q.level > levelBefore

  // Guarantee a new weapon on entry, then cycle armor, boots and amulet.
  // Duplicate finds turn into coins so a backpack never needs cleanup.
  const slot = q.totals[zone]++ % 4
  const id = (zone + 1) * 4 + slot
  const drop = !q.inventory.includes(id)
  let equipped = false
  if (drop) {
    q.inventory.push(id)
    if (q.autoEquip && q.equipped[slot] < id) equipped = equip(p, id)
  } else q.coins += 15
  if (q.totals[zone] % 3 === 0) { q.potion++; q.ether++ }

  // "cleared" is the number of finished chapters. Only progress the
  // current frontier, so revisiting any area preserves the unfinished goal.
  const clear = q.cleared === zone && ++q.kills >= stage.count
  if (clear) {
    q.cleared++
    q.kills = 0
  }
  p.stats = stats(q)
  if (levelUp || clear) {
    p.hp = p.stats.health
    p.mp = p.stats.mana
  }
  return { type: 'reward', xp, coins: coins + (drop ? 0 : 15), item: drop ? id : null, equipped, levelUp, clear, zone }
}
