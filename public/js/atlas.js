// Permanent map ids. Fields 0..19 cover five monster levels each. Safe hubs
// and the story finale are not part of the numeric progression.
export const CITY = 20
export const REFUGE = 21
export const BOSS = 22
export const MAX_LEVEL = 100
export const GROUND = 548

// The first sixteen species use wildlife.webp. The others use creatures.webp.
export const species = [
  ['橡果兵', '橡果壳'], ['花耳兔', '花绒毛'], ['青帽蛙', '荷叶帽'], ['驿站蜗牛', '蜗牛壳'],
  ['松果鼠', '条纹尾毛'], ['赤牙野猪', '赤牙'], ['星灯水母', '星光凝胶'], ['金壳寄居蟹', '金螯'],
  ['月牙海龙', '海龙鳞'], ['发条侦察兵', '黄铜齿轮'], ['失落骑士', '头盔翎羽'], ['煤球火灵', '余烬'],
  ['雪团兽', '雪白绒毛'], ['晶尾狐', '冰晶'], ['夜游灵', '幽光碎片'], ['烬翼龙', '龙爪'],
  ['芽芽球', '嫩叶'], ['红叶狐', '红叶尾毛'], ['水手团子', '水手扣'], ['弦月蝠', '蝠翼'],
]

export const bosses = {
  5:  { name: '林冠鹿王', level: 30, sprite: 0, material: '鹿王金角', patterns: ['bolt','wave','bolt'] },
  9:  { name: '怒潮巨钳', level: 50, sprite: 1, material: '潮王蟹钳', patterns: ['wave','bolt','chord'] },
  13: { name: '熔心巨像', level: 70, sprite: 2, material: '熔岩核心', patterns: ['chord','wave','chord'] },
  19: { name: '极夜龙皇', level: 100, sprite: 3, material: '龙皇之翼', patterns: ['bolt','chord','wave','chord'] },
  [BOSS]: { name: '黑魔法师', level: 100, material: '无声指挥棒', patterns: ['bolt','wave','chord'] },
}

// Art, terrain dress, enemy roster and ground layout vary independently.
const fields = [
  ['风铃草原', 'meadow', 0, 16, 0], ['蒲公英坡', 'meadow', 0, 1, 16],
  ['萤火溪谷', 'grove', 1, 2, 3], ['苔光树洞', 'grove', 1, 3, 0],
  ['金穗山道', 'autumn', 1, 4, 17], ['琥珀林道', 'autumn', 1, 17, 5],
  ['珊瑚浅湾', 'ocean', 2, 6, 7], ['海螺沙洲', 'ocean', 2, 7, 6],
  ['旧船坞', 'harbor', 2, 18, 8], ['月汐港', 'harbor', 2, 8, 18],
  ['齿轮车站', 'tower', 3, 9, 10], ['回声长廊', 'tower', 3, 19, 9],
  ['灰烬边境', 'ember', 3, 11, 10], ['熔火铸炉', 'ember', 3, 10, 11],
  ['白松雪原', 'ice', 2, 12, 13], ['极光冰川', 'ice', 2, 13, 12],
  ['月影花园', 'astral', 3, 14, 19], ['星轨钟楼', 'tower', 3, 19, 14],
  ['暮星断崖', 'astral', 3, 14, 15], ['永夜龙巢', 'abyss', 4, 15, 11],
]
const layouts = [
  { ledges: [[865,400,385],[1290,265,300],[1610,404,345],[476,264,230]], ladders: [[1120,0],[1720,2]] },
  { ledges: [[525,412,280],[850,285,345],[1180,415,335],[1570,260,325]], ladders: [[600,0],[1425,2]] },
  { ledges: [[475,270,325],[855,410,320],[1190,255,292],[1540,404,415]], ladders: [[960,1],[1645,3]] },
  { ledges: [[530,395,325],[875,248,330],[1220,385,370],[1690,260,310]], ladders: [[605,0],[1480,2]] },
  { ledges: [[495,399,286],[817,278,354],[1210,360,303],[1610,416,333]], ladders: [[690,0],[1680,3]] },
]
const guides = [
  ['小满', 6], ['阿栎', 8], ['绒绒', 7], ['阿栎', 8], ['小满', 6],
]
const map = (zone, name, art, theme, body) => ({
  zone, name, art, theme, npc: '向导 · ' + guides[theme][0], guide: guides[theme][1],
  width: 2240, spawn: 400, npcX: 233, neighbors: [], portals: [], boss: bosses[zone], ...body,
})

export const stages = fields.map(([name, art, theme, primary, secondary], zone) => {
  const { ledges, ladders } = layouts[zone % layouts.length]
  const ground = zone === 0 ? [795,1240,1540,1950,1050] : [607,923,1265,1575,1920]
  const nests = ground.map(x => [x])
  for (const [i, [x,,w]] of ledges.entries()) nests.push([Math.round(x + w / 2), i])
  return map(zone, name, art, theme, {
    min: zone * 5 + 1, max: zone * 5 + 5, ledges, ladders, nests, species: [primary,secondary],
    npcX: zone ? 216 : 340, spawn: zone ? 404 : 557, width: 2230 + (zone % 3) * 66,
  })
})
stages.push(
  map(CITY,'风铃城','capital',0, {
    safe: true, npc: '邮差 · 小满', width: 1740, spawn: 696, npcX: 501,
    ledges: [[265,365,305],[1195,360,318]], ladders: [[379,0],[1430,1]], nests: [],
  }),
  map(REFUGE,'星月驿站','harbor',2, {
    safe: true, npc: '领航员 · 绒绒', width: 1660, spawn: 690, npcX: 495,
    ledges: [[303,384,236],[1160,385,340]], ladders: [[405,0],[1310,1]], nests: [],
  }),
  map(BOSS,'无声王座','throne',4, {
    min: 100, max: 100, width: 1560, spawn: 385, npcX: 190,
    ledges: [[310,401,245],[1080,401,245]], ladders: [], nests: [],
  }),
)

export const rows = [
  [CITY,0,1,2,3,4], [10,9,8,7,6,5], [REFUGE,11,12,13,14,15], [BOSS,19,18,17,16],
]
export const edges = []
function link(a,b) {
  edges.push([a,b])
  stages[a].neighbors.push(b)
  stages[b].neighbors.push(a)
}
for (let r = 0; r < rows.length; r++) {
  for (const [col, id] of rows[r].entries()) {
    stages[id].point = [col, r]
    const prev = rows[r][col - 1]
    if (prev !== undefined) link(prev, id)
  }
}
for (const [a,b] of [[CITY,10],[0,9],[1,8],[2,7],[3,6],[4,5],
  [10,REFUGE],[9,11],[8,12],[7,13],[6,14],[5,15],
  [11,19],[12,18],[13,17],[14,16],[15,16]]) link(a,b)

for (const stage of stages) {
  // The two edge gates go along the path, elevated gates take side routes.
  const [col] = stage.point
  const exits = [[], []]
  const branches = []
  for (const id of stage.neighbors) {
    const [x, row] = stages[id].point
    const k = row === stage.point[1] ? (x < col ? 0 : 1) : -1
    if (k < 0) branches.push(id)
    else exits[k].push(id)
  }
  // Avoid a ladder being the only way onto the main route at a bend.
  for (const exit of exits) if (!exit.length && branches.length) exit.push(branches.shift())
  if (exits[0].length) stage.portals.push({ target: exits[0][0], x: 82, y: GROUND })
  if (exits[1].length) stage.portals.push({ target: exits[1][0], x: stage.width - 88, y: GROUND })
  branches.forEach((target, i) => {
    const [x, y, w] = stage.ledges[i ? stage.ledges.length - 1 : 0]
    stage.portals.push({ target, x: x + w - 60, y })
  })
}

export function openMap(q, id) {
  return Number.isInteger(id) && !!stages[id] && (id !== BOSS || q.cleared >= chapters.length - 1)
}

// Shortest walk from the current map. Previously visited maps, the active
// quest site and home also function as direct travel destinations.
export function route(q, target) {
  if (!openMap(q, target)) return []
  if (target === q.zone) return [q.zone]
  if (target === CITY || q.visited?.includes(target) || chapters[q.cleared]?.zones.includes(target)) return [q.zone, target]
  const queue = [[q.zone]]
  const visited = new Set([q.zone])
  for (const path of queue) {
    for (const id of stages[path.at(-1)].neighbors) {
      if (visited.has(id) || !openMap(q, id)) continue
      const next = [...path, id]
      if (id === target) return next
      visited.add(id)
      queue.push(next)
    }
  }
  return []
}

export function creature(stage, index) {
  const boss = index === stage.nests.length ? stage.boss : null
  const level = boss ? boss.level : stage.min + index % 5
  const kind = boss ? undefined : stage.species[index % 3 === 2 ? 1 : 0]
  const [name, material] = boss ? [boss.name, boss.material] : species[kind]
  const health = boss ? (level * 6 + 40) * (stage.zone === BOSS ? 96 : 35) : Math.round((24 + level * 5.2) * (1.45 + level * 0.013))
  return { name, material, kind, level, maxHp: health, boss: !!boss,
    power: Math.round(boss ? level * 5 + 58 : 4 + level * 1.15) }
}

function hunt(zone, count, title, story, after) {
  const zones = count === 1 ? [zone] : [zone, zone + 1]
  return { zone, zones, count, title, story, after, boss: count === 1, target: count === 1 ? stages[zone].boss.name : '当地怪物' }
}

export const chapters = [
  hunt(0,5,'消失的铃声','今早，风铃城的铃铛只摇不响。邮筒里多了一封黑色的信，落款是黑魔法师。草原上有几只小家伙正叼着铃舌跑呢！',
    '小满把铜片嵌回风铃。叮当！铃声里传来孩子的笑声，信纸上浮出一枝发光的树杈。'),
  hunt(2,7,'夜里的树邮局','森林里的树洞是萤火虫开的邮局。上千封信卡在了停转的树轮里，快帮它们驱散守在溪谷的怪物。',
    '一封盖着橡果印章的旧信掉了出来。信封上有一对金色的鹿角。'),
  hunt(5,1,'林冠上的邮戳','林冠鹿王认得这枚邮戳，可它中了静音咒。去琥珀林道，躲开落雷，再击破它身上的咒印。',
    '鹿王低下头，用金角点亮邮戳。树林里响起一声长长的汽笛，指向南方的海岸。'),
  hunt(6,7,'潮水中的路标','潮汐钟的发条被拧反了，每到傍晚，渡船又退回早晨出发的地方。来帮我把挡路的海兽赶走。',
    '浅湾的海水慢慢退去，沙滩上露出一排巨大的钳印，一直延伸到月汐港。'),
  hunt(9,1,'停泊在昨天','怒潮巨钳用钳子夹住了大船的锚链。先跳过震波，等它放下钳子时一起进攻！',
    '轮船重新启航。船底有张泛黄的旧船票，背面写着「长大以后，我们还在这儿见」。'),
  hunt(10,8,'错过的列车','车站的报时钟每天都会慢一秒。拆掉暴走的发条，看看那班迟到多年的列车究竟载着谁的信。',
    '最后一节车厢里坐着一只空信箱。箱底那封信的蜡封，和熔炉里淌出的红光一样亮。'),
  hunt(13,1,'不会熄灭的炉火','熔心巨像用炉火护着一封寄不出去的信。避开它的三重咒印，别让最后一行字被烧掉。',
    '「我会回来的。」信上只剩五个字。随着炉火暗下，远方雪山上的灯塔亮了。'),
  hunt(14,8,'雪落之前','长夜就要降临，老邮差的足迹一点点被雪盖住了。穿过冰川，替他把最后一趟邮路走完吧。',
    '洁白的羽毛从包裹里飘出来。原来黑魔法师以前也曾是个送信的孩子。'),
  hunt(16,9,'倒转的指针','黑魔法师等了许多年，没等到朋友回来。他想停下所有钟声，把整座岛留在那天傍晚。请解开缠住指针的黑线。',
    '钟摆底下藏着一封信。邮戳是今天，收件人是黑魔法师。它需要一双能穿过黑夜的翅膀。'),
  hunt(19,1,'穿越永夜','极夜龙皇盘踞在去王座的路上。拿下它的王冠，让夜空重新露出北极星。',
    '龙皇收起火焰，背负着你们飞过云海。无声王座的大门缓缓敞开。'),
  hunt(BOSS,1,'写给明天的信','黑魔法师举起了指挥棒。半血时他会化身发条夜枭，遮住最后一缕晨光。击破静音咒，把那封信送到他手里。',
    '「老朋友，我回来了。明早，老地方见。」他读了两遍，收起指挥棒。晨光流过钟楼，岛上所有风铃一齐响起来。小满笑着盖下了最后一个邮戳。'),
]

export function questStatus(q) {
  const finished = q.cleared >= chapters.length
  const done = finished || (q.cleared > 0 && q.completedHere)
  const index = finished ? chapters.length - 1 : q.cleared - Number(!!done)
  const chapter = chapters[index]
  const onSite = chapter.zones.includes(q.zone)
  const next = finished ? CITY : chapters[q.cleared].zone
  return { chapter, index, done: !!done, progress: done ? chapter.count : q.kills, onSite, finished, next }
}
