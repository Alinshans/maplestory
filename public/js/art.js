import { classFrames } from './class-frames.js'

export const art = {}
// Sprite rectangles stay in the original artboard coordinates. A client
// with a previously cached, higher-density WebP can use the same layout.
const boardWidths = { supplies: 1254, wildlife: 1254, guardians: 1254, abilities: 1254, hero: 1254, creatures: 1254, icons: 1254, scenery: 1254, cottage: 1536 }
Object.assign(boardWidths, {
  conductor: 1254, run: 1774, strike: 1774, jump: 1774, ranger: 1254,
  'ranger-run': 1774, 'ranger-strike': 1774, 'ranger-jump': 1774,
})
const frames = {
  // Source x, y, width, height in original sheets, trimmed to the feet.
  hero: [
    [29, 0, 362, 388], [438, 0, 357, 388], [857, 0, 373, 346],
    [15, 425, 379, 375], [435, 420, 375, 380], [857, 425, 383, 375],
    [5, 845, 378, 366], [416, 850, 419, 361], [845, 885, 390, 332],
  ],
  run: [
    [33,38,381,372], [481,39,376,371], [929,42,371,368], [1376,42,368,327],
    [43,484,372,344], [481,485,376,369], [927,485,372,369], [1364,484,380,361],
  ],
  strike: [
    [45,32,318,373], [492,32,328,370], [935,16,345,384], [1369,51,398,348],
    [40,494,359,358], [481,524,360,330], [915,500,353,354], [1356,473,376,381],
  ],
  jump: [
    [66,50,303,358], [518,24,291,374], [945,21,311,330], [1380,13,322,305],
    [43,464,347,347], [495,466,335,372], [944,491,328,350], [1372,534,344,314],
  ],
  conductor: [[0,0,1254,1254]],
  ranger: [
    [5,10,374,379], [423,10,374,379], [837,0,387,343],
    [5,430,370,372], [423,430,370,371], [841,430,389,372],
    [11,844,352,370], [418,850,398,364], [838,871,402,350],
  ],
  'ranger-run': [
    [48,19,370,388], [492,27,369,380], [932,27,373,380], [1375,23,373,353],
    [45,467,373,366], [488,470,373,384], [932,470,373,384], [1377,470,371,359],
  ],
  'ranger-strike': [
    [46,33,314,371], [499,33,320,369], [943,29,324,375], [1389,57,376,348],
    [56,488,342,363], [498,515,360,340], [939,488,361,363], [1374,470,377,384],
  ],
  'ranger-jump': [
    [51,58,316,368], [497,40,328,369], [939,22,340,341], [1379,6,349,308],
    [35,458,360,359], [489,463,347,390], [932,487,345,367], [1377,515,336,341],
  ],
  creatures: [
    [41, 22, 334, 369], [434, 78, 349, 314], [844, 4, 373, 375],
    [0, 427, 402, 341], [405, 422, 385, 350], [772, 443, 482, 328],
    [0, 788, 417, 456], [419, 830, 361, 357], [814, 796, 418, 448],
  ],
  mage: [[18, 106, 590, 586], [619, 0, 800, 692], [1420, 4, 752, 688]],
  scenery: [
    [16, 177, 379, 205], [495, 0, 267, 386], [920, 90, 290, 292],
    [0, 392, 418, 400], [419, 390, 427, 405], [848, 456, 406, 326],
    [3, 871, 407, 341], [420, 819, 379, 394], [800, 794, 454, 419],
  ],
  terrain: [[12, 55, 1510, 256], [40, 407, 1455, 283], [47, 731, 664, 250], [819, 722, 669, 259]],
  stone: [[11, 94, 1514, 220], [78, 435, 1380, 237], [55, 755, 640, 237], [840, 754, 640, 236]],
  cottage: [[0, 0, 1536, 977]],
  icons: Array.from({ length: 16 }, (_, i) => [i % 4 * 313.5, Math.floor(i / 4) * 313.5, 313.5, 313.5]),
}

Object.assign(frames, classFrames)
for (const name of Object.keys(classFrames)) boardWidths[name] = 1024
const roles = ['', 'archer', 'wizard', 'rogue', 'pirate']
export function jobSheet({ job, look }) {
  if (!job) return null
  const name = (look ? 'ranger-' : 'hero-') + roles[job]
  return classFrames[name] ? name : null
}

export function actorArt(p) {
  const sheet = jobSheet(p)
  return sheet ? [sheet] : p.look ? ['ranger-run','ranger-jump','ranger-strike'] : ['run','jump','strike']
}

frames.abilities = frames.supplies = frames.icons
frames.guardians = [[2,0,566,595],[584,86,670,504],[0,599,578,633],[578,596,676,641]]
frames.wildlife = [
  [16,10,281,300],[316,13,292,298],[633,32,278,279],[943,28,307,281],
  [10,337,300,275],[311,335,304,270],[619,330,307,278],[930,328,318,286],
  [19,626,292,299],[329,623,273,300],[634,619,279,310],[946,649,296,270],
  [3,947,307,294],[312,942,306,301],[621,942,315,302],[939,938,315,302],
]

export function frameHeight(name, index) {
  return frames[name][index][3]
}

const pending = new Map()
export function load(name) {
  if (pending.has(name)) return pending.get(name)
  if (art[name]?.complete && art[name].naturalWidth) return Promise.resolve()
  const image = new Image()
  image.src = '/art/' + name + '.webp'
  art[name] = image
  const promise = image.decode().catch(err => { delete art[name]; throw err })
    .finally(() => pending.delete(name))
  pending.set(name, promise)
  return promise
}

export function areaArt(stage) {
  const list = [stage.art]
  if (stage.theme > 1) list.push('stone')
  if (stage.boss) list.push(...(stage.art === 'throne' ? ['mage','conductor'] : ['guardians']))
  return list
}

export function sprite(ctx, name, index, x, y, height, flip = false, width) {
  const sheet = art[name]
  if (!sheet?.naturalWidth) return
  const [sx, sy, sw, sh] = frames[name][index]
  width ??= height * sw / sh
  if (flip) {
    ctx.save()
    ctx.scale(-1, 1)
    x = -x
  }
  const ratio = sheet.naturalWidth / (boardWidths[name] ?? sheet.naturalWidth)
  ctx.drawImage(sheet, sx * ratio, sy * ratio, sw * ratio, sh * ratio, x - width / 2, y - height, width, height)
  if (flip) ctx.restore()
}

// UI icons use the same art as in-world effects. CSS percentages are
// calculated relative to the remaining area after scaling the sheet.
export function icon(id, name = 'icons') {
  const [x, y, w, h] = frames[name][id]
  const dim = Math.max(w, h)
  const size = 1254 / dim * 100
  const pos = (v, len) => (v - (dim - len) / 2) / (1254 - dim) * 100
  return '<i aria-hidden="true" class="sprite ' + name + '" style="background-size:' + size + '%;background-position:' +
    pos(x, w) + '% ' + pos(y, h) + '%"></i>'
}
