import { jobs } from './jobs.js'

// Shared presentation and simulation constants. All times are seconds.
// Coordinates use a player's feet, positive y points down the screen.
export const WORLD = '童年'
export const STEP = 1 / 60
export { GROUND, MAX_LEVEL, BOSS, stages, questStatus } from './atlas.js'

export const skills = {
  slash: { label: '破风斩', icon: 0, key: 'A', cd: 0.36, cost: 0, factor: 1, reach: 166, height: 83,
    info: '向前挥剑，连续第三击造成双倍伤害。按住持续攻击。' },
  gale: { label: '旋风刃', icon: 1, key: 'S', cd: 1.7, cost: 10, factor: 2.3, reach: 585, height: 115,
    info: '沿朝向释放旋风，横扫前方一整排敌人。' },
  meteor: { label: '流星雨', radial: true, icon: 2, key: 'D', cd: 5, cost: 25, factor: 4.2, reach: 540, height: 365,
    info: '召唤流星，同时轰击身边和平台上的敌人。' },
  dash: { label: '疾风步', icon: 3, key: 'F', cd: 1.25, cost: 0,
    info: '朝面向方向突进，短暂免疫伤害。空中也能用。' },
  special: { label: '回旋重斩', icon: 9, sheet: 'abilities', key: 'Q', cd: 2.5, cost: 12, factor: 3.7, reach: 338, height: 159, radial: true,
    info: '挥出一道火焰斧光，同时打击前后两侧。' },
  guard: { label: '守护之翼', icon: 5, sheet: 'abilities', key: 'W', cd: 9, cost: 10,
    info: '展开护盾，2 秒内免疫伤害。' },
  heal: { label: '复苏之风', icon: 6, sheet: 'abilities', key: 'E', cd: 8, cost: 12,
    info: '为自己和周围 450 范围的伙伴恢复 35% 生命。' },
  nova: { label: '破晓之星', icon: 8, sheet: 'abilities', key: 'R', cd: 12, cost: 36, factor: 7.8, reach: 750, height: 460, radial: true,
    info: '引爆星辉，对周围大范围的敌人造成强力伤害。' },
  potion: { label: '红药水', icon: 4, key: '1', cd: 3, cost: 0, info: '立即恢复 60% 生命值。可在背包中补充。' },
  ether: { label: '蓝药水', icon: 5, key: '2', cd: 3, cost: 0, info: '立即回满魔法值。可在背包中补充。' },
}
const classKits = [
  ['破风斩', '旋风刃', '流星雨', '回旋重斩', '破晓之星'],
  ['追风箭', '穿云箭', '落星箭雨', '三连齐射', '苍穹星瀑'],
  ['奥术弹', '霜火风暴', '流星雨', '冰雷交响', '星界崩落'],
  ['飞刃', '夜幕回旋', '影刃雨', '回旋手里剑', '幻夜流星'],
  ['火枪射击', '飓风炮', '火炮弹幕', '爆裂炮弹', '舰队齐射'],
]
const specials = [
  {},
  { reach: 765, height: 112, radial: false, factor: 4.3, info: '前方 765 范围齐射，穿透途经的敌人。' },
  { reach: 480, height: 305, factor: 3.5, info: '从目标上空召唤雷电，打击周围多层平台。' },
  { reach: 360, height: 190, cd: 1.9, factor: 3.8, info: '投出巨型手里剑，扫过身前身后的敌人。' },
  { reach: 650, height: 160, radial: false, factor: 4.8, cd: 3, info: '向前发射重炮，伤害前方一大片敌人。' },
]
const kits = jobs.map((job, i) => {
  const [basic, line, rain, power, ult] = classKits[i]
  return {
    ...skills,
    slash: { ...skills.slash, label: basic, icon: i, sheet: 'abilities', reach: job.reach,
      info: '向前攻击，范围 ' + job.reach + '。第三次连击必暴击，按住可连续使用。' },
    gale: { ...skills.gale, label: line, info: '沿朝向贯穿前方一排敌人。' },
    meteor: { ...skills.meteor, label: rain, info: '从天而降，轰击身边和平台上的敌人。' },
    special: { ...skills.special, label: power, icon: 9 + i, ...specials[i] },
    nova: { ...skills.nova, label: ult },
  }
})
export const skillsFor = q => kits[q?.job] ?? kits[0]

export { grades, qualityColors, slotNames, stats } from './equipment.js'
export const xpToLevel = level => 24 + (level - 1) * 6
export const clamp = (n, min, max) => Math.max(min, Math.min(n, max))
