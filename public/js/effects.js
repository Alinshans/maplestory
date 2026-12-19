import { GROUND } from './content.js'
import { sprite } from './art.js'
import { jobs } from './jobs.js'
import { box, ellipse, glow, label, sparkle, TAU } from './drawing.js'

function burst(c, t, radius, color, count = 10) {
  for (let i = 0; i < count; i++) {
    const a = TAU * i / count + 0.09
    const d = radius * Math.sqrt(t) * (0.7 + 0.3 * Math.sin(i * 591))
    sparkle(c, Math.cos(a) * d, Math.sin(a) * d + t * t * 40, (1 - t) * (6 + i % 8), color)
  }
}

function slash(c, t, heavy) {
  const span = Math.min(1, t * 2.7)
  const hot = heavy ? '#ffce48' : '#37eaff'
  c.translate(35, -42)
  c.scale(1.5, 0.85)
  c.rotate(-1.48 + span * 2.35)
  c.shadowColor = hot
  c.shadowBlur = 11
  for (let i = 0; i < 3; i++) {
    const outer = (heavy ? 105 : 94) - i * 9
    c.fillStyle = [hot, '#ffffee', hot + '66'][i]
    c.beginPath()
    c.arc(0, 0, outer, -2.4 * span, 0.22)
    c.quadraticCurveTo(outer * 0.54, -outer * 0.86, outer * Math.cos(-2.4 * span), outer * Math.sin(-2.4 * span))
    c.fill()
  }
}

function shot(c, t, job) {
  const { color, reach } = jobs[job]
  c.translate(24 + (reach - 24) * Math.min(1, t * 1.25), -51)
  glow(c, 0, 0, 37, color + 'c4')
  if (job === 3) {
    c.rotate(t * 19)
    sparkle(c, 0, 0, 20, color)
    c.rotate(Math.PI / 4)
    sparkle(c, 0, 0, 18, '#fffcf1')
    return
  }
  c.fillStyle = color
  c.beginPath()
  c.moveTo(-95, 0)
  c.lineTo(-4, -5)
  c.lineTo(0, 5)
  c.fill()
  if (job === 1) {
    c.fillStyle = '#f9ffdf'
    c.fillRect(-76, -1, 76, 2)
    c.beginPath()
    c.moveTo(12, 0)
    c.lineTo(-7, 7)
    c.lineTo(-1, 0)
    c.lineTo(-7, -7)
    c.fill()
  } else {
    ellipse(c, 0, 0, 12, 12, color)
    ellipse(c, 0, 0, 8, 8, '#fffaeb')
    if (job === 2) for (let i = 0; i < 4; i++) sparkle(c, -18 * i, Math.sin(i * 44 + 20 * t) * 12, 6, 'white')
  }
}

function gale(c, t) {
  c.translate(40 + 535 * (1 - (1 - t) ** 2), -53)
  glow(c, 0, 0, 108, '#40f6dbb0')
  for (let i = 0; i < 7; i++) {
    c.strokeStyle = i % 2 ? '#effffe' : '#4ffedc'
    c.lineWidth = 6 - i * 0.54
    const a = t * 18 + i * 0.92
    c.beginPath()
    c.ellipse(0, 32 - 15 * i, 48 + i * 9, 13 + i, -0.23, a, a + Math.PI * 1.52)
    c.stroke()
  }
  burst(c, t, 133, '#ecffff', 18)
}

function meteor(c, t) {
  for (let i = -3; i <= 3; i++) {
    const s = Math.min(1, Math.max(0, (t - ((i + 3) % 3) * 0.073) * 2.7))
    if (!s) continue
    c.save()
    c.translate(i * 165 + (1 - s) * 235, -29 - (1 - s) * 470)
    if (s < 1) {
      glow(c, 0, 0, 92, '#ffad29e0')
      sprite(c, 'icons', 2, 24, 29, 112)
    } else {
      glow(c, 0, 0, 120, '#ff6c14c9')
      ellipse(c, 0, 12, 87 * t, 14, '#fff19b92')
      burst(c, t, 155, '#ffffaf', 13)
    }
    c.restore()
  }
}

function effect(c, e, t) {
  c.save()
  c.translate(e.x, e.y)
  c.globalAlpha = Math.min(1, (1 - t) * 3.2) * (e.ally ? 0.64 : 1)
  if (e.type === 'hit' || e.type === 'hurt') {
    const hurt = e.type === 'hurt'
    c.translate(0, -e.height)
    burst(c, Math.min(1, t * 1.7), 64, hurt ? '#ff657d' : '#fffa97')
    const size = (e.ally ? 18 : e.critical ? 34 : 25) * (1 + 0.3 * Math.sin(Math.min(1, t * 5) * Math.PI))
    const color = hurt ? '#ff8291' : e.ally ? '#aeffff' : e.critical ? '#ffb539' : '#fff58a'
    const y = -20 - 68 * t
    c.translate(e.lane, e.ally ? -37 : 0)
    c.rotate(-0.08)
    label(c, (e.critical ? '✦ ' : '') + e.damage, 0, y, size, color, '#4a2331', 1000)
    if (e.kill && t < 0.94) sprite(c, 'icons', 6, 32, 15 - 38 * Math.sin(t * Math.PI), 24)
  } else if (e.type === 'level') {
    c.translate(0, -65)
    glow(c, 0, 0, 143, '#ffeb6c92')
    const r = 40 + t * 49
    for (let i = 0; i < 15; i++) {
      const angle = i * (TAU / 15) + t * 3
      sparkle(c, r * Math.cos(angle), 60 - ((i * 49 + t * 190) % 180), 4 + i % 9, '#fff9af')
    }
    c.strokeStyle = '#fffcaf'
    c.lineWidth = 3
    c.beginPath()
    c.ellipse(0, 56 - t * 130, r, 16, 0, 0, TAU)
    c.stroke()
    if (!e.ally) label(c, '升级！ Lv.' + e.level, 0, -77 - t * 34, 23, '#ffed71', '#6a361b', 900)
  } else if (e.type === 'act') {
    c.scale(e.dir || 1, 1)
    if (e.key === 'slash' && e.job) shot(c, t, e.job)
    else if (e.key === 'slash') slash(c, Math.max(0, (t - 0.12) / 0.88), e.combo === 3)
    else if (e.key === 'gale') gale(c, t)
    else if (e.key === 'meteor') meteor(c, t)
    else if (e.key === 'dash') {
      for (let i = 0; i < 9; i++) {
        c.fillStyle = i % 2 ? '#eef8ff' : '#8cffff'
        c.fillRect(155 * t + 13 * (i % 3), -9 - i * 8, (1 - t) * (50 + i * 5), 2)
      }
    } else if (e.key === 'jump') {
      ellipse(c, 0, 0, 33 + t * 36, 4, '#f8fcff91')
      burst(c, t, 35, 'white', 6)
    } else {
      c.translate(0, -51)
      const color = e.key === 'potion' ? '#ff7189' : '#799cff'
      glow(c, 0, 0, 88, color + 'bc')
      burst(c, t, 78, color)
      for (let j = -1; j <= 1; j++) label(c, '+', j * 27, -49 * t - j * j * 15, 25, 'white', color)
    }
  } else if (e.type === 'spell') {
    if (e.kind === 'wave') {
      const fill = c.createLinearGradient(0, GROUND - 94, 0, GROUND)
      fill.addColorStop(0, '#f2009400')
      fill.addColorStop(1, '#ff3383ce')
      c.fillStyle = fill
      c.fillRect(0, GROUND - 94, 1560, 96)
      for (let i = 0; i < 72; i++) {
        sparkle(c, (i * 167) % 1560, GROUND - t * (85 + i % 12 * 6), 10, '#ffccf0')
      }
    } else {
      for (const x of e.centers) {
        const r = e.radius * (1 - t)
        glow(c, x, GROUND - 70, r * 1.7, '#ff33b9f0')
        for (const [color, scale] of [['#be2ffe7a', 1], ['#ff337d9a', 0.6], ['#fffbdf', 0.15]]) {
          c.fillStyle = color
          c.fillRect(x - r * scale, -250, r * 2 * scale, GROUND + 250)
        }
        c.save()
        c.translate(x, GROUND - 38)
        burst(c, t, 180, '#ffa9f8', 24)
        c.restore()
      }
    }
  }
  c.restore()
}

export function danger(c, mob, time, width) {
  if (!mob.cast) return
  const { centers, radius, kind, at, duration } = mob.cast
  const k = Math.max(0, Math.min(1, 1 - (at - time) / duration))
  c.save()
  if (kind === 'wave') {
    box(c, 0, GROUND - 85, width, 85, 0, '#fc244855', '#ff5871', 2)
    c.fillStyle = '#ff4d8380'
    c.fillRect(0, GROUND - 85 * k, width, 85 * k)
    for (let i = 55; i < width; i += 125) label(c, '↑', i, GROUND - 30 - (k * 100) % 35, 29, '#ffc5ba')
  } else {
    for (const x of centers) {
      c.fillStyle = '#ec1e543f'
      c.fillRect(x - radius, -240, radius * 2, GROUND + 240)
      c.fillStyle = '#ff6270db'
      c.fillRect(x - radius, GROUND - 7, radius * 2, 9)
      c.fillStyle = '#fff5ae'
      c.fillRect(x - radius * k, GROUND - 6, radius * 2 * k, 5)
      label(c, '!', x, GROUND - 143, 38, '#fff5b4', '#e13263', 1000)
    }
  }
  c.restore()
}

export class Effects {
  active = []
  shake = 0

  add(event, frame, selfId) {
    const ally = event.type !== 'spell' && (event.by ?? event.id) !== selfId
    let lane = 0
    let x = event.x ?? 0, y = event.y ?? 0, height = 47
    let life = 0.74
    if (event.type === 'level') {
      this.active = this.active.filter(e => e.type !== 'level' || e.id !== event.id)
      const p = frame.players.find(p => p.id === event.id)
      if (!p) return
      x = p.x
      y = p.y
      life = 1.15
    } else if (event.type === 'hit') {
      if (frame.zone === 4) height = 172
      const last = this.active.findLast(e => e.type === 'hit' && e.id === event.id && e.ally === ally)
      lane = ally ? (last?.lane > 0 ? -56 : 56) : (last?.lane < 0 ? 28 : -18)
      if (!ally && (event.critical || event.kill)) this.shake = 3
    } else if (event.type === 'hurt') {
      if (!ally) this.shake = 5
      height = 88
    } else if (event.type === 'spell') {
      this.shake = 9
      life = 0.58
    } else {
      life = { slash: 0.29, dash: 0.24, gale: 0.51, meteor: 0.76, jump: 0.3 }[event.key] || 0.65
    }
    const job = event.type === 'act' ? frame.players.find(p => p.id === event.id)?.job : 0
    this.active.push({ ...event, x, y, life, height, lane, ally, job, start: performance.now() })
    if (this.active.length > 140) this.active.shift()
  }

  draw(c, now) {
    this.active = this.active.filter(e => {
      const progress = Math.max(0, (now - e.start) / (1000 * e.life))
      if (progress >= 1) return false
      effect(c, e, progress)
      return true
    })
  }
}
