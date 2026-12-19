import { jobOf } from './jobs.js'

export const slotNames = ['武器','防具','靴子','项链','头盔','手套']
export const sets = ['旅人','风铃','萤石','琥珀','珊瑚','潮汐','齿轮','熔心','霜雪','星轨','晨曦']
export const grades = ['普通','精良','稀有','史诗','传说','星耀']
export const qualityColors = ['#e7eaf5','#86eba9','#7ddfff','#dca8ff','#ffd06b','#ff8e9b']
export const statLabels = { attack: '攻击', health: '生命', mana: '魔法', speed: '速度', armor: '防御', crit: '暴击',
  str: '力量', dex: '敏捷', int: '智力', luk: '幸运' }
const weaponNames = ['长剑','长弓','法杖','双刃','火枪']
export const requiredLevel = tier => Math.max(1, 10 * tier)
export const icons = [12,13,14,15,0,1]

export function baseStats(tier, slot) {
  return [
    { attack: 6 + tier * 15 },
    { health: 16 + tier * 48, armor: 3 + tier * 3 },
    { speed: 8 + tier * 4, armor: 2 + tier },
    { attack: 2 + tier * 5, mana: 4 + tier * 12 },
    { health: 6 + tier * 21, armor: 2 + tier * 2 },
    { attack: 2 + tier * 6, crit: 1 + Math.floor(tier / 2) },
  ][slot]
}

export function describe(item, job = 0) {
  const { slot, tier } = item
  const name = sets[tier] + (slot === 0 ? weaponNames[job] : slotNames[slot])
  const level = requiredLevel(tier)
  const base = baseStats(tier, slot)
  const icon = slot === 0 ? job : icons[slot]
  const sheet = slot === 0 ? 'abilities' : slot > 3 ? 'supplies' : 'icons'
  return { ...item, level, name, base, icon, sheet }
}

export function setCounts(q) {
  const counts = new Map()
  for (const item of q.inventory) if (q.equipped[item.slot] === item.id) {
    counts.set(item.tier, (counts.get(item.tier) || 0) + 1)
  }
  return counts
}

export function setEffects(tier) {
  return [
    { pieces: 2, stat: 'attack', amount: 3 + tier * 3 },
    { pieces: 4, stat: 'health', amount: 24 + tier * 33 },
    { pieces: 6, stat: 'crit', amount: 5 + Math.floor(tier / 2) },
  ]
}

export function stats(q) {
  const { level } = q
  const job = jobOf(q)
  const s = { health: 93 + level * 10, mana: 64 + level * 2, attack: 6 + level * 2, speed: 270,
    armor: job.armor, crit: job.crit, reach: job.reach }
  for (const key of ['str','dex','int','luk']) s[key] = 4 + (job.main === key ? 4 : 1) * level
  s.attack += Math.floor(s[job.main] * 0.55)
  s.health += s.str * 3
  s.mana += s.int * 2
  s.armor += Math.floor(s.dex / 5)
  s.crit += Math.floor(s.luk / 24)
  for (const item of q.inventory) {
    if (q.equipped[item.slot] !== item.id) continue
    for (const [key, value] of Object.entries(baseStats(item.tier, item.slot))) s[key] += value + (item.bonus[key] || 0)
  }
  for (const [tier, count] of setCounts(q)) {
    for (const effect of setEffects(tier)) if (count >= effect.pieces) s[effect.stat] += effect.amount
  }
  s.health = Math.round(s.health * job.hp)
  s.mana = Math.round(s.mana * job.mp)
  s.attack = Math.round(s.attack * job.atk)
  s.speed += job.speed
  s.crit = Math.min(80, s.crit)
  return s
}

const weight = { attack: 3, health: 0.3, mana: 0.15, speed: 1.1, armor: 2, crit: 7 }
export function power(item) {
  return Math.round(Object.entries(baseStats(item.tier, item.slot))
    .reduce((n, [key, base]) => n + (base + (item.bonus[key] || 0)) * weight[key], 0) * 10) / 10
}
export const price = item => 15 + item.tier * 20 + item.grade * 10

// Score set effects with the same weights as individual stats, in tenths.
const tierScores = sets.map((_,tier) => Array.from({ length: slotNames.length + 1 }, (_,count) =>
  Math.round(10 * setEffects(tier).reduce((score, effect) =>
    score + (effect.pieces <= count ? weight[effect.stat] * effect.amount : 0), 0))))
export const setScore = (tier,count) => tierScores[tier][count]

export function swapValue(q, item, counts = setCounts(q)) {
  const current = q.inventory.find(e => e.id === q.equipped[item.slot])
  const diff = Math.round((power(item) - power(current)) * 10)
  if (current.tier === item.tier) return diff / 10
  const gain = counts.get(item.tier) ?? 0
  const lose = counts.get(current.tier)
  return (diff + setScore(item.tier,gain + 1) - setScore(item.tier,gain) +
    setScore(current.tier,lose - 1) - setScore(current.tier,lose)) / 10
}
