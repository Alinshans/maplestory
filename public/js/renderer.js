import { creature, chapters } from './atlas.js'
import { drawLoot } from './loot-view.js'
import { stages, BOSS, GROUND, clamp, skillsFor } from './content.js'
import { art, load, areaArt, actorArt, sprite } from './art.js'
import { box, ellipse, label, plaque, glow, font } from './drawing.js'
import { backdrop, landscape, ambience, minimap } from './scenery.js'
import { Effects, danger } from './effects.js'
import { Prediction, SnapshotBuffer } from './netcode.js'
import { Animation, drawActor } from './animation.js'

function player(c, p, mine, t, now, speech, zone, animation, attackStart, tagShift) {
  const { x, y } = p
  const pose = animation.pose(p, now, attackStart)
  if (!p.air) ellipse(c, x, y + 2, 32, 6, '#24172a56')
  drawActor(c, p, pose, tagShift ? 0.55 : 1)
  if (p.guarded) {
    glow(c, x, y - 46, 77, '#4ebaff77')
    c.beginPath()
    c.arc(x, y - 46, 53, 0, Math.PI * 2)
    c.strokeStyle = '#a8edff'
    c.lineWidth = 2
    c.stroke()
    sprite(c, 'abilities', 5, x - 41, y - 58, 31)
  }
  const name = p.name
  plaque(c, name, x, y + 18 + tagShift, mine ? '#ffffff' : '#91f4ff', mine ? 'rgba(23,35,55,.89)' : '#153852e6', 14)
  if (mine) {
    const fy = y - 104 + Math.sin(t * 4) * 2
    for (const [dy, fill] of [[1.6, '#563a1b'], [0, '#ffde49']]) {
      c.beginPath()
      c.moveTo(x - 7, fy + dy - 4)
      c.lineTo(x, fy + dy + 3)
      c.lineTo(x + 7, fy + dy - 4)
      c.closePath()
      c.fillStyle = fill
      c.fill()
    }
  } else if (zone === BOSS || p.hp < p.maxHp) {
    box(c, x - 25, y + 31 + tagShift, 50, 5, 2, '#1c2130')
    box(c, x - 24, y + 32 + tagShift, 48 * p.hp / p.maxHp, 3, 1, '#7ff473')
  }
  if (speech && now - speech.start < 4700) {
    c.font = 'bold 14px ' + font
    const parts = [...speech.text]
    const lines = []
    while (parts.length) lines.push(parts.splice(0, 14).join(''))
    const w = Math.max(...lines.map(line => c.measureText(line).width)) + 22
    const y1 = y - 124 - lines.length * 20
    box(c, x - w / 2, y1, w, lines.length * 20 + 9, 10, '#fffaf0f7', '#503d35', 1.5)
    lines.forEach((line, i) => label(c, line, x, y1 + 15 + i * 20, 14, '#413440', null))
  }
}

function monster(c, m, zone, t, targeted, names) {
  if (!m.hp) return
  const stage = stages[zone]
  const info = creature(stage,m.id)
  const frac = m.hp / info.maxHp
  if (m.boss && zone !== BOSS) {
    const { sprite: frame } = stage.boss
    const h = [196,155,192,211][frame]
    const y = m.y - (m.cast ? 2 : 0)
    ellipse(c, m.x, m.y + 1, 90, 10, '#181329aa')
    glow(c, m.x, y - 91, 167, m.cast ? '#ff366dae' : '#f7bf554d')
    sprite(c, 'guardians', frame, m.x, y, h, m.dir === 1)
    if (m.hit) glow(c, m.x, y - 95, 92, '#ffeb9980')
    plaque(c, 'Lv.' + info.level + ' ' + info.name, m.x, y - h - 22, '#ffdd86', '#421829e8', 14)
    return
  }
  if (zone === BOSS) {
    const enraged = frac <= 0.5
    const y = m.y - 11 + 8 * Math.cos(t * 2.1)
    ellipse(c, m.x, m.y, 118, 12, '#170f24a0')
    glow(c, m.x, y - 130, 220, enraged ? '#ff217f88' : '#6d4cff77')
    if (enraged || !art.conductor?.complete) sprite(c, 'mage', enraged ? 2 : 1, m.x, y, 305, m.dir === 1)
    else {
      const flip = m.dir === 1
      sprite(c, 'conductor', 0, m.x, y, 256, flip)
      const cx = m.x + (flip ? -91 : 91)
      const cy = y - 205
      glow(c, cx, cy, (m.cast ? 112 : 55) + Math.cos(t * 6) * 7, '#33f4ffac')
      if (m.cast) for (let i = 0; i < 7; i++) {
        const a = t * 3 + i * Math.PI * 2 / 7
        ellipse(c, cx + Math.cos(a) * 56, cy + Math.sin(a) * 56, 3, 3, '#aefaff')
      }
    }
    if (m.hit) glow(c, m.x, y - 100, 99, '#ffe5ae85')
    return
  }
  const time = t + m.id * 1.914
  const flying = [6,11,14,18,19].includes(info.kind)
  const cycle = time % 2.4
  const hop = cycle < 0.55 ? Math.sin(cycle / 0.55 * Math.PI) * 15 : 0
  const lift = flying ? 20 + 7 * Math.sin(time * 3) : hop
  const kind = info.kind
  const index = kind === 16 ? m.hit || cycle > 2.15 ? 1 : hop > 4 ? 2 : 0 : kind >= 17 ? kind - 14 : kind
  const y = m.y - lift
  const h = kind === 16 && index === 1 ? 47 : 55 + Math.floor(info.level / 10)
  ellipse(c, m.x, m.y + 1, 25 - lift * 0.2, 5, '#32232f57')
  if (m.hit) c.globalAlpha = 0.72
  sprite(c, kind < 16 ? 'wildlife' : 'creatures', index, m.x, y, h, m.dir === 1)
  c.globalAlpha = 1
  if (targeted || m.hit || frac < 1) {
    box(c, m.x - 27, y - h - 11, 54, 7, 2, '#212133', '#fff9e8ae')
    box(c, m.x - 25, y - h - 9, 50 * frac, 3, 1, '#ff6b5c')
  }
  if (names || targeted) plaque(c, 'Lv.' + info.level + ' ' + info.name, m.x, m.y + 15, '#fff9e6', 'rgba(31,35,48,.73)', 12)
}

export class Renderer {
  constructor(canvas, mini, game) {
    this.canvas = canvas
    this.c = canvas.getContext('2d', { alpha: false })
    this.mini = mini.getContext('2d')
    this.game = game
    this.fx = new Effects()
    this.prediction = new Prediction()
    this.snapshots = new SnapshotBuffer()
    this.cooldowns = {}
    this.combo = 0
    this.lastSlash = -2000
    this.view = { left: 0, top: 0, w: 1280, h: 720 }
    this.speech = new Map()
    this.actions = new Map()
    this.animations = new Map()
    this.sheets = new Set()
    this.lastPaint = 0
    this.fps = null
    this.frameCount = 0
    this.measureFrom = 0
    this.focus = null
    this.resize()
    addEventListener('resize', () => this.resize())
    requestAnimationFrame(now => this.draw(now))
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas
    this.dpr = Math.min(devicePixelRatio || 1, 1.6, 2250 / Math.max(w, h))
    this.canvas.width = Math.round(w * this.dpr)
    this.canvas.height = Math.round(h * this.dpr)
    const narrow = w / h < 1
    this.scale = Math.min(h / 720, w / (narrow ? 525 : 845))
    this.view.w = w / this.scale
    this.view.h = h / this.scale
    // Reserve space for both the label under the character and the hints.
    const dock = document.getElementById('dock').offsetHeight
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize)
    const touch = getComputedStyle(document.getElementById('dpad')).display !== 'none'
    const gap = touch ? (narrow ? 9.4 : 1.55) : 3.68
    const floor = Math.min(h * (narrow ? 0.675 : 0.761), h - dock - gap * rem - 35 * this.scale)
    this.baseY = GROUND - floor / this.scale
    this.recenter = true
  }

  frame(data) {
    const time = performance.now()
    const self = data.players.find(p => p.id === this.game.id)
    if (!self) return
    if (this.next?.zone !== data.zone || this.self?.id !== self.id) {
      this.recenter = true
      this.fx.active = []
      this.actions.clear()
      this.animations.clear()
      this.speech.clear()
      this.focus = null
      this.prediction.reset(data, self, time)
      this.snapshots.reset(data, time)
      this.cooldowns = {}
      this.drops = []
      this.collected = []
      const stage = stages[data.zone]
      // Input can arrive before the first animation frame of this map. Never
      // interpret its coordinates through the previous map's camera.
      this.center(self, stage, 1)
      this.displayed = self
      for (const name of areaArt(stage)) if (!art[name]) load(name).catch(() => this.game.error('场景加载失败，请刷新重试'))
    } else {
      this.prediction.accept(data, self, time)
      this.snapshots.push(data, time)
    }
    for (const p of data.players) {
      const appearance = p.job * 2 + p.look
      if (this.sheets.has(appearance)) continue
      this.sheets.add(appearance)
      for (const name of actorArt(p)) load(name).catch(() => {
        // Retain the shared fallback poses and allow a retry after a temporary outage.
        setTimeout(() => this.sheets.delete(appearance), 15000)
      })
    }
    this.next = data
    this.received = time
    this.serverTime = data.at
    this.self = self
    if (this.focus?.target != null && !data.mobs[this.focus.target]?.hp) this.focus = null
    minimap(this.mini, data, this.game.id)
  }

  collect(items) {
    const time = performance.now()
    for (const d of items) this.collected.push({ ...d, time })
  }

  input(msg) {
    if (!this.prediction.p || this.self.dead) return
    const now = performance.now()
    const { key, type } = msg
    if (type === 'control' || type === 'go') {
      if (!msg.heartbeat) this.prediction.command(msg, now)
      return
    }
    if (type === 'act' && stages[this.next.zone].safe && ['slash','gale','meteor','special','nova'].includes(key)) return
    if (type !== 'act' || key === 'potion' || key === 'ether') return
    const skills = skillsFor(this.self)
    if (key !== 'jump' && (this.cooldowns[key] > now || this.self.mp < skills[key].cost ||
      this.next.ready[key] > this.serverTime + 0.1)) return
    if (key === 'jump' || key === 'dash') {
      if (!this.prediction.command(msg, now)) return
    }
    this.localAction(key, now)
  }

  localAction(key, now) {
    const p = this.prediction.sample(now, this.self)
    if (key === 'slash') {
      this.combo = now - this.lastSlash < 1000 ? this.combo % 3 + 1 : 1
      this.lastSlash = now
    }
    this.cooldowns[key] = now + (skillsFor(p)[key]?.cd ?? 0) * 1000
    this.play({ type: 'act', id: p.id, key, x: p.x, y: p.y, dir: p.dir, combo: this.combo })
  }

  event(e) {
    if (e.type === 'chat') {
      this.speech.set(e.id, { start: performance.now(), text: e.text })
      return
    }
    if (!this.next || (e.zone !== undefined && e.zone !== this.next.zone)) return
    const mine = e.id === this.game.id || e.by === this.game.id
    if (!mine && e.type !== 'spell' && e.atTime !== undefined) {
      this.snapshots.enqueue(e)
      return
    }
    if (e.type === 'act' && this.prediction.p && !['potion', 'ether'].includes(e.key)) {
      // The initial pose, sound and trail have already been played locally.
      // An automatic approach can also initiate melee without a keypress.
      if (!e.auto || e.key !== 'slash' || performance.now() - this.lastSlash < 305) return
      return this.localAction('slash', performance.now())
    }
    this.play(e)
  }

  play(e) {
    if (e.type === 'act' && ['gale', 'slash', 'meteor', 'special', 'nova'].includes(e.key)) this.actions.set(e.id, performance.now())
    if (e.type === 'spell' || e.id === this.game.id || e.by === this.game.id) this.game.audio.play(e.key || e.type)
    this.fx.add(e, this.next, this.game.id)
  }

  center(me, stage, ease) {
    const { view } = this
    const left = view.w > stage.width ? (stage.width - view.w) / 2 :
      clamp(me.x - view.w * 0.46, 0, stage.width - view.w)
    const top = this.baseY + Math.min(0, me.y - this.baseY - 170)
    view.left += (left - view.left) * ease
    view.top += (top - view.top) * ease
  }

  at(clientX, clientY) {
    if (!this.next || this.next.zone !== this.game.profile?.zone) return null
    if (this.recenter) this.center(this.displayed ?? this.self, stages[this.next.zone], 1)
    const x = this.view.left + clientX / this.scale
    const y = this.view.top + clientY / this.scale
    const { zone, mobs } = this.next
    const stage = stages[zone]
    if (Math.abs(x - stage.npcX) < 47 && y > GROUND - 131 && y < GROUND + 32) return { kind: 'npc' }
    if (stage.safe && Math.abs(x - 929) < 50 && y > GROUND - 132 && y < GROUND + 27) return { kind: 'shop' }
    const gate = stage.portals.find(g => Math.abs(x - g.x) < 47 && y > g.y - (g.y === GROUND ? 155 : 120) && y < g.y + 16)
    if (gate) return { kind: 'portal', zone: gate.target }
    for (const drop of this.drops) {
      if (Math.abs(x - drop.x) < 17 && y >= drop.y - 35 && y <= drop.y + 4) return { kind: 'loot', drop: drop.id, x: drop.x, y: drop.y }
    }
    for (let i = mobs.length - 1; i >= 0; i--) {
      const m = mobs[i]
      if (!m.hp) continue
      const boss = m.boss
      if (Math.abs(x - m.x) < (boss ? 158 : 46) && y > m.y - (boss ? 302 : 106) && y < m.y + 28) {
        return { kind: 'enemy', target: m.id }
      }
    }
    const ledge = stage.ledges.find(([left, top, width]) => x >= left && x <= left + width && y >= top - 34 && y <= top + 24)
    return { kind: 'walk', x, y: ledge ? ledge[1] : y > GROUND - 40 ? GROUND : undefined }
  }

  draw(now) {
    requestAnimationFrame(at => this.draw(at))
    if (!this.next || !this.self || !this.game.ready) return
    if (!this.measureFrom || now - this.lastPaint > 500) {
      this.measureFrom = now
      this.frameCount = 0
      this.fps = null
    } else this.frameCount++
    if (now - this.measureFrom >= 1000) {
      this.fps = Math.round(1000 * this.frameCount / (now - this.measureFrom))
      this.frameCount = 0
      this.measureFrom = now
    }
    const delta = Math.min(0.1, (now - this.lastPaint) / 1000)
    this.lastPaint = now
    const t = now / 1000
    const { view, c, next: frame, fx, game } = this
    const { zone } = frame
    const stage = stages[zone]
    const dt = (now - this.received) / 1000
    this.serverTime = frame.at + Math.min(0.15, dt)
    const playback = this.snapshots.sample(now, e => this.play(e))
    const players = playback.players.filter(p => p.id !== game.id)
    const me = this.prediction.sample(now, this.self)
    if (this.prediction.p && !stage.safe && !me.dead && this.prediction.p.input.held && now - this.lastSlash >= 365) {
      this.localAction('slash', now)
    }
    this.displayed = me
    this.center(me, stage, this.recenter ? 1 : 1 - Math.exp(-delta * 11))
    this.recenter = false

    const scale = this.scale * this.dpr
    c.setTransform(scale, 0, 0, scale, -view.left * scale, -view.top * scale)
    c.imageSmoothingEnabled = true
    c.imageSmoothingQuality = 'low'
    backdrop(c, view, zone)
    if (game.settings.shake && fx.shake > 0.1) c.translate(fx.shake * Math.sin(now), fx.shake * Math.cos(now * 0.34))
    fx.shake *= Math.exp(-delta * 17)
    landscape(c, view, zone, t, chapters[game.profile.cleared]?.zone, game.controls.key('interact'))
    if (game.settings.particles) ambience(c, view, zone, t)
    for (const mob of playback.mobs) {
      // Motion is buffered, but HP, boss tells and targeting use the latest
      // authority so players get the full warning time to dodge.
      const m = { ...frame.mobs[mob.id], x: mob.x, y: mob.y, dir: mob.dir }
      if (m.x >= view.left - 225 && m.x <= view.left + view.w + 225) {
        monster(c, m, zone, t, this.focus?.target === m.id, game.settings.names)
      }
      if (m.cast) danger(c, m, this.serverTime, stage.width)
    }
    fx.behindActors(c, now)
    drawLoot(c, this, me, now)
    const seen = new Set()
    const tags = [me]
    for (const p of [...players, me]) {
      if (p.x < view.left - 180 || p.x > view.left + view.w + 180) continue
      seen.add(p.id)
      if (!this.animations.has(p.id)) this.animations.set(p.id, new Animation())
      let tagShift = 0
      if (p !== me) {
        for (const prior of tags) {
          if (Math.abs(p.x - prior.x) < 21 + (p.name.length + prior.name.length) * 7 &&
              Math.abs(p.y - prior.y) < 27) tagShift += 31
        }
        tags.push(p)
      }
      player(c, p, p === me, t, now, this.speech.get(p.id), zone, this.animations.get(p.id), this.actions.get(p.id), tagShift)
    }
    for (const id of this.animations.keys()) if (!seen.has(id)) this.animations.delete(id)
    fx.draw(c, now)
    if (this.focus?.kind === 'walk' && now - this.focus.start < 600) {
      const k = (now - this.focus.start) / 600
      c.strokeStyle = 'rgba(254,247,167,' + (1 - k) + ')'
      c.lineWidth = 3
      c.beginPath()
      c.ellipse(this.focus.x, this.focus.y ?? GROUND, 12 + 27 * k, 5 + 9 * k, 0, 0, Math.PI * 2)
      c.stroke()
    }
    game.paint(this.self, frame, this.serverTime)
  }
}
