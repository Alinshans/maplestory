import { GROUND, stages } from './content.js'
import { art, sprite } from './art.js'
import { box, ellipse, glow, label, plaque, sparkle, TAU } from './drawing.js'

// Each group is drawn on its own depth plane. Ledges and ladders below use
// exactly the world coordinates used by server-side collision detection.
const props = [
  [[0, 411, 57], [5, 476, 48], [2, 688, 78], [5, 966, 50], [3, 1465, 303], [5, 1335, 96],
    [1, 1575, 171], [0, 1810, 63], [0, 1925, 63], [5, 2015, 65], [2, 2020, 82], [3, 2290, 335]],
  [[4, 38, 343], [1, 316, 166], [0, 506, 60], [5, 590, 66], [2, 790, 70],
    [4, 1260, 273], [5, 1330, 69], [1, 1570, 170], [0, 1720, 67], [5, 1885, 69], [4, 2250, 380]],
  [[6, 23, 127], [1, 315, 189], [6, 520, 79], [2, 730, 68], [6, 900, 65], [1, 1300, 178],
    [6, 1392, 93], [6, 1810, 72], [1, 2100, 180], [6, 2360, 138]],
  [[7, 30, 167], [7, 288, 80], [2, 710, 80], [7, 1000, 90], [7, 1550, 120], [7, 1940, 80], [7, 2230, 184]],
  [[7, 10, 126], [7, 284, 81], [7, 1240, 77], [7, 1520, 146]],
]

export function backdrop(c, view, zone) {
  const stage = stages[zone]
  const image = art[stage.art]
  const { w, h, left, top } = view
  if (!image?.naturalWidth) {
    c.fillStyle = '#24384e'
    c.fillRect(left, top, w, h)
    return
  }
  const width = Math.max(w * 1.07, h * image.width / image.height)
  const height = width * image.height / image.width
  const x = left - (width - w) * (0.35 + 0.3 * left / Math.max(1, stage.width - w))
  const y = top - (height - h) * 0.58
  c.drawImage(image, x, y, width, height)
  if (stage.theme >= 3) {
    c.fillStyle = '#18133340'
    c.fillRect(left, top, w, h)
  }
}

function ladder(c, x, y) {
  const height = GROUND - y
  for (const offset of [-19, 13]) {
    c.fillStyle = '#42271f'
    c.fillRect(x + offset - 1, y - 10, 9, height + 12)
    c.fillStyle = '#d39244'
    c.fillRect(x + offset + 1, y - 8, 5, height + 8)
    for (let i = y; i < GROUND; i += 6) {
      c.fillStyle = '#82542d'
      c.fillRect(x + offset + 1, i, 3, 3)
    }
  }
  for (let i = y + 4; i < GROUND - 1; i += 19) {
    c.fillStyle = '#432a21'
    c.fillRect(x - 24, i, 48, 9)
    c.fillStyle = '#bf7433'
    c.fillRect(x - 22, i + 2, 44, 5)
    c.fillStyle = '#ffce78'
    c.fillRect(x - 22, i + 2, 44, 2)
    c.fillStyle = '#603417'
    c.fillRect(x - 17, i + 3, 3, 3)
    c.fillRect(x + 15, i + 3, 3, 3)
  }
}

export function landscape(c, view, zone, t, objective, interact) {
  const stage = stages[zone]
  const stone = stage.theme > 1
  const texture = stone ? 'stone' : 'terrain'
  const { left, top, w, h } = view
  if ((zone === 0 || stage.safe) && left < 500) sprite(c, 'cottage', 0, 155, GROUND + 7, 338)
  for (const [i, x, height] of props[stage.theme]) {
    if (x + height < left || x - height > left + w) continue
    sprite(c, 'scenery', i, x, GROUND + 5, height)
    if (i === 1) glow(c, x + height * 0.19, GROUND - height * 0.62, 36, '#ffb6388a')
  }

  for (const {x, y, target} of stage.portals) {
    if (x < left - 110 || x > left + w + 110) continue
    const active = objective === target
    const h = y === GROUND ? 128 : 95
    sprite(c, 'scenery', 8, x, y + 4, h)
    glow(c, x, y - h * 0.4, 81, active ? '#ffdf65d7' : '#4dbde881')
    for (let i = 0; i < 11; i++) {
      const a = (i * 571 + t * 43) % (h * 0.8)
      sparkle(c, x + Math.cos(i * 51 + t) * 32, y - a, Math.sin(a / h * Math.PI) * 5, '#edffff')
    }
    plaque(c, interact + '  ' + stages[target].name, x, y - h - 13, active ? '#ffef86' : 'white')
  }

  // The lower soil extends behind the HUD and into tall portrait viewports.
  const soil = stone ? '#141329' : '#361e20'
  c.fillStyle = soil
  c.fillRect(left - 20, GROUND + 24, w + 40, h + top - GROUND + 20)
  const tile = stone ? 1210 : 995
  for (let i = Math.floor(left / tile); i <= (left + w) / tile; i++) {
    sprite(c, texture, 0, (i + 0.5) * tile, GROUND + (stone ? 174 : 130), stone ? 184 : 193, !!(i % 2), tile + 1)
  }
  const shadow = c.createLinearGradient(0, GROUND + 12, 0, GROUND + 142)
  shadow.addColorStop(0, '#14122200')
  shadow.addColorStop(1, soil)
  c.fillStyle = shadow
  c.fillRect(left - 20, GROUND + 12, w + 40, 172)
  for (const [i, [x, y, width]] of stage.ledges.entries()) {
    if (x > left + w || x + width < left) continue
    if (zone === 0 && i === 0) sprite(c, 'scenery', 0, x + 280, y + 5, 50)
    if (zone === 1 && i === 2) sprite(c, 'scenery', 4, x + 252, y + 4, 155)
    if (zone === 2 && i % 2) sprite(c, 'scenery', 6, x + width - 54, y + 2, 58)
    const long = width >= 335
    const index = long ? 1 : 2 + i % 2
    const height = long ? 80 : 91
    const above = stone ? 7 : 22
    sprite(c, texture, index, x + width / 2, y + height - above, height, false, width + 4)
  }
  for (const [x, i] of stage.ladders) ladder(c, x, stage.ledges[i][1])
  const y = GROUND + Math.sin(t * 2.7) * 2
  ellipse(c, stage.npcX, GROUND + 1, 31, 5, '#29162c54')
  sprite(c, 'creatures', stage.guide, stage.npcX, y, 81)
  plaque(c, stage.npc, stage.npcX, GROUND + 17, '#ffe785')
  const qy = y - 105 + 3 * Math.sin(t * 3.3)
  glow(c, stage.npcX, qy, 29, '#fff68688')
  label(c, objective == null ? '✓' : '!', stage.npcX, qy, 32, '#ffde35', '#6e350b', 1000)
  if (stage.safe) {
    sprite(c, 'scenery', 1, 1023, GROUND + 2, 192)
    ellipse(c, 929, GROUND + 1, 31, 5, '#29162c54')
    sprite(c, 'creatures', stage.guide === 7 ? 8 : 7, 929, y, 82)
    plaque(c, '补给商人', 929, GROUND + 17, '#a3fff3')
    sprite(c, 'icons', 4, 929, y - 89, 34)
  }
}

export function ambience(c, view, zone, t) {
  const { left, w, top } = view
  const height = GROUND - top
  const count = Math.ceil(w / 26)
  for (let i = 0; i < count; i++) {
    const phase = i * 2321
    const speed = 14 + i % 17
    const x = left - 20 + ((phase + t * speed + Math.sin(t + i) * 8 + w * 3 - left * 0.29) % (w + 40))
    const y = top + (phase * 0.761 + t * (speed - 9)) % height
    if (i % 4 === 0 && stages[zone].theme < 2) {
      c.save()
      c.translate(x, y)
      c.rotate(t * 1.7 + i)
      c.fillStyle = stages[zone].theme === 1 ? '#ff6f2bea' : '#95cf42e6'
      c.fillRect(-5, -1, 10, 3)
      c.fillRect(-2, -3, 5, 7)
      c.restore()
    } else {
      const r = (1 + Math.sin(t * 1.9 + i * TAU / 7)) * 2.6
      sparkle(c, x, y, r, stages[zone].theme >= 3 ? '#ffdf99db' : '#fffceabe')
    }
  }
}

export function minimap(c, frame, selfId) {
  if (!frame) return
  const stage = stages[frame.zone]
  const { width: ww, height: hh } = c.canvas
  c.clearRect(0, 0, ww, hh)
  const sx = (ww - 32) / stage.width
  const sy = (hh - 46) / 320
  const X = x => 16 + x * sx
  const Y = y => hh - 21 + (y - GROUND) * sy
  for (const [x, index] of stage.ladders) {
    c.fillStyle = '#ffd89f9e'
    c.fillRect(X(x) - 2, Y(stage.ledges[index][1]), 4, (GROUND - stage.ledges[index][1]) * sy)
  }
  for (const [x, y, w] of [[0, GROUND, stage.width], ...stage.ledges]) {
    box(c, X(x), Y(y), w * sx, 7, 3, '#e7c992', '#fff6ca', 1)
  }
  for (const gate of stage.portals) box(c, X(gate.x) - 6, Y(gate.y) - 15, 12, 15, 4, '#7bfffc', '#073552', 2)
  if (stage.safe) ellipse(c, X(929), Y(GROUND) - 9, 6, 6, '#70f98a')
  for (const mob of frame.mobs) {
    if (mob.hp) ellipse(c, X(mob.x), Y(mob.y) - 7, mob.boss ? 10 : 4, mob.boss ? 10 : 4, mob.boss ? '#ff3158' : '#ff8971')
  }
  ellipse(c, X(stage.npcX), Y(GROUND) - 9, 6, 6, '#70f98a')
  for (const p of frame.players) {
    const self = p.id === selfId
    const x = X(p.x), y = Y(p.y) - 10
    ellipse(c, x, y, 10, 10, '#1c2130')
    ellipse(c, x, y, 8, 8, self ? '#ffd63b' : '#79e0ff')
    ellipse(c, x - 2, y - 2, 3, 3, '#fff9df')
  }
}
