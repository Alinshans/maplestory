import { jobs, jobOf } from './jobs.js'

// Shared presentation and simulation constants. All times are seconds.
// Coordinates use a player's feet, positive y points down the screen.
export const WORLD = '童年'
export const STEP = 1 / 60
export const GROUND = 548
export const MAX_LEVEL = 30
export const BOSS = 4

export const stages = [
  {
    name: '风铃草原', art: 'meadow', color: '#78df85', npc: '邮差 · 小满', guide: 6,
    chapter: '消失的铃声', enemy: '芽芽球', count: 3, hp: 42, power: 6, xp: 32,
    story: '今早镇上的风铃只摇不响。快递箱里多了一封黑色的信，落款是黑魔法师。几只芽芽球正叼着碎掉的铃舌往林子里跑！',
    after: '铃舌拼好了！风一吹，铃声里传来一个孩子的笑声。信纸上也慢慢浮出一行字，指向琥珀林深处的老橡树。',
    width: 2240, spawn: 557, npcX: 340,
    ledges: [[865, 400, 385], [1290, 265, 300], [1610, 404, 345], [476, 264, 230]],
    ladders: [[1120, 0], [1720, 2]],
    nests: [[795], [1240], [1540], [1950], [1010, 0], [1430, 1], [1830, 2], [600, 3]],
  },
  {
    name: '琥珀林道', art: 'autumn', color: '#ffb663', npc: '林间信使 · 阿栎', guide: 8,
    chapter: '树洞里的回声', enemy: '红叶狐', count: 4, hp: 96, power: 10, xp: 53,
    story: '老橡树的年轮里藏着每年秋天的歌。黑魔法师抽走了歌里的音符，红叶狐误把它们当作果子藏起来了。帮我把它们找回来吧。',
    after: '最后一枚音符落下时，树洞里响起一声汽笛。原来那是黑魔法师小时候，在月汐港送别朋友时听见的声音。',
    width: 2160, spawn: 415, npcX: 210,
    ledges: [[525, 412, 280], [850, 285, 345], [1180, 415, 335], [1570, 260, 325]],
    ladders: [[600, 0], [1425, 2]],
    nests: [[650], [930], [1290], [1680], [1870], [716, 0], [930, 1], [1290, 2], [1760, 3]],
  },
  {
    name: '月汐港', art: 'harbor', color: '#69cdff', npc: '领航员 · 绒绒', guide: 7,
    chapter: '最后一班渡船', enemy: '水手团子', count: 5, hp: 168, power: 14, xp: 80,
    story: '汽笛唤醒了海上的雾，渡船却停在昨天。那些裹着黑墨的水手团子把潮汐钟的发条拧反了。驱散墨迹，我就能把船开到星轨钟楼。',
    after: '夜船又动起来了。一张旧船票从钟里飘出来，背面有一行歪歪扭扭的字——长大以后，我们还在这儿见。',
    width: 2340, spawn: 400, npcX: 195,
    ledges: [[475, 270, 325], [855, 410, 320], [1090, 255, 292], [1540, 404, 415]],
    ladders: [[960, 1], [1645, 3]],
    nests: [[610], [875], [1180], [1590], [1950], [680, 0], [1030, 1], [1210, 2], [1850, 3]],
  },
  {
    name: '星轨钟楼', art: 'tower', color: '#c49aff', npc: '守钟人 · 阿栎', guide: 8,
    chapter: '倒转的指针', enemy: '弦月蝠', count: 6, hp: 258, power: 18, xp: 114,
    story: '黑魔法师等了许多年，没等到朋友回来。他想停下所有钟声，把岛留在那天傍晚。解开弦月蝠缠在齿轮上的黑线，才能进王座厅。',
    after: '指针重新向前。钟摆底下，藏着一封信。邮戳是今天，收件人是黑魔法师。把信送给他吧，小邮差。',
    width: 2240, spawn: 408, npcX: 191,
    ledges: [[530, 395, 325], [800, 240, 330], [1220, 385, 370], [1690, 244, 310]],
    ladders: [[605, 0], [1480, 2]],
    nests: [[600], [810], [1050], [1280], [1530], [1830], [755, 0], [930, 1], [1330, 2], [1800, 3]],
  },
  {
    name: '无声王座', art: 'throne', color: '#fe93a4', npc: '邮差 · 小满', guide: 6,
    chapter: '写给明天的信', enemy: '黑魔法师', count: 1, hp: 9600, power: 52, xp: 560,
    story: '黑魔法师张开了发条双翼，遮住最后一缕晨光。先打破他的静音咒，再把那封信送到他手里。看好地上的红色预警，用冲刺或跳跃躲开！',
    after: '「老朋友，我回来了。明早，老地方见。」他读了两遍，收起指挥棒。晨光流过钟楼，岛上所有风铃一齐响起来。小满笑着盖下了最后一个邮戳。',
    width: 1560, spawn: 385, npcX: 125,
    ledges: [[310, 401, 245], [1080, 401, 245]],
    ladders: [], nests: [[940]],
  },
]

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

export const slotNames = ['武器', '防具', '鞋子', '饰品']
export const grades = ['普通', '精良', '稀有', '史诗', '传说', '星耀']
export const qualityColors = ['#d8e5eb', '#8bedaa', '#77ccff', '#d4a4ff', '#ffc35c', '#ff898e']
const prefixes = ['旅人', '风铃', '琥珀', '月潮', '星轨', '晨曦']
const suffixes = ['短剑', '轻甲', '飞靴', '吊坠']
export const items = prefixes.flatMap((prefix, tier) => suffixes.map((suffix, slot) => ({
  id: tier * 4 + slot, name: prefix + suffix, slot, tier, icon: 12 + slot,
  attack: [4 + tier * 7, 0, 0, 2 + tier * 3][slot],
  health: [0, 16 + tier * 26, 0, 6 + tier * 10][slot],
  speed: slot === 2 ? 8 + tier * 9 : 0,
})))

export const xpToLevel = level => 24 + (level - 1) * 6
export const clamp = (n, min, max) => Math.max(min, Math.min(n, max))

export function stats(profile) {
  const { level, equipped } = profile
  const job = jobOf(profile)
  const result = { health: 104 + 12 * level, mana: 76 + 4 * level, attack: 10 + 3 * level, speed: 270 }
  for (const id of equipped) {
    for (const key of ['health', 'attack', 'speed']) result[key] += items[id][key]
  }
  result.health = Math.round(result.health * job.hp)
  result.mana = Math.round(result.mana * job.mp)
  result.attack = Math.round(result.attack * job.atk)
  result.speed += job.speed
  result.reach = job.reach
  result.crit = job.crit
  result.armor = job.armor + Math.floor(level / 4)
  for (const key of ['str', 'dex', 'int', 'luk']) result[key] = 4 + (job.main === key ? 4 : 1) * level
  return result
}

export function questStatus(profile) {
  const { zone, cleared, kills } = profile
  const done = zone < cleared
  return { done, progress: done ? stages[zone].count : kills, finished: cleared > BOSS }
}
