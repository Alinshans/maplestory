import { randomUUID } from 'node:crypto'
import { stages, stats, STEP, WORLD, BOSS } from '../public/js/content.js'
import { control, destination, motionState } from '../public/js/movement.js'
import { Saves } from './saves.js'
import { Area } from './area.js'
import { route } from '../public/js/atlas.js'
import { upgrade, createProfile, equip, optimize, sell, refresh } from './progression.js'
import { jobs } from '../public/js/jobs.js'
import { validName } from './accounts.js'
import { validBindings } from '../public/js/keymap.js'

const clean = s => typeof s === 'string' ? s.normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu, '').trim() : ''

export class World {
  constructor(saves = new Saves()) {
    this.name = WORLD
    this.random = Math.random
    this.saves = saves
    this.peers = new Map()
    this.time = 0
    this.ticks = 0
    this.areas = stages.map((_, i) => new Area(i, this))
  }

  get size() { return this.peers.size }

  async authenticate(msg, address) {
    if (msg.protocol !== 4) return { error: '游戏已更新，请刷新后登录。' }
    if (msg.mode === 'register' && (!Number.isInteger(msg.job) || !jobs[msg.job])) return { error: '请选择职业。' }
    return this.saves.accounts.open(msg, address, (name, legacy) => {
      const profile = legacy ?? createProfile(name)
      Object.assign(profile, { name, job: msg.job, look: msg.look === 1 ? 1 : 0 })
      return profile
    })
  }

  changePassword(peer, message) {
    return this.saves.accounts.change(peer.key, message, () => this.peers.get(peer.key) === peer)
  }

  join(save, send, replace) {
    const other = this.peers.get(save.key)
    if (other) {
      this.leave(other)
      other.replace()
    }
    const profile = save.profile
    if (upgrade(profile)) this.saves.touch()
    const attributes = stats(profile)
    const p = {
      id: randomUUID().slice(0, 10), key: save.key, profile, stats: attributes, send, replace,
      seq: 0, ackTick: this.ticks,
      hp: attributes.health, mp: attributes.mana, dead: 0, lastInput: this.time, lastHurt: -10,
      lastAttack: -10, lastChat: -10, lastNotice: -10, combo: 0, comboUntil: 0, ready: {},
      notice: text => {
        if (this.time - p.lastNotice < 0.45) return
        p.lastNotice = this.time
        send({ type: 'notice', text })
      },
    }
    this.peers.set(p.key, p)
    this.areas[profile.zone].enter(p)
    send({ type: 'welcome', id: p.id, token: save.token, world: WORLD, gateway: WORLD, profile })
    this.roster()
    this.frame(p)
    return p
  }

  leave(p) {
    if (this.peers.get(p.key) !== p) return
    this.peers.delete(p.key)
    p.area.leave(p)
    this.roster()
  }

  broadcast(data) {
    for (const peer of this.peers.values()) peer.send(data)
  }

  roster() {
    this.rosterDirty = false
    this.broadcast({
      type: 'roster',
      online: [...this.peers.values()].map(({ id, profile }) => ({
        id, name: profile.name, zone: profile.zone, level: profile.level, job: profile.job,
      })),
    })
  }

  changed(p, publicChange = false) {
    this.saves.touch()
    p.send({ type: 'profile', profile: p.profile })
    if (publicChange) this.rosterDirty = true
  }

  travel(p, zone) {
    if (!Number.isInteger(zone) || zone < 0 || zone > BOSS || p.dead) return
    const path = route(p.profile, zone)
    if (!path.length) return p.notice('击败极夜龙皇后，无声王座才会开启。')
    if (path.length > 2) return p.notice('请先前往' + stages[path[1]].name + '。')
    if (zone === p.profile.zone) return
    p.area.leave(p)
    p.profile.zone = zone
    p.profile.completedHere = false
    if (!p.profile.visited.includes(zone)) p.profile.visited.push(zone)
    p.ackTick = this.ticks
    this.areas[zone].enter(p)
    this.changed(p, true)
    this.frame(p)
  }

  receive(p, message) {
    if (this.peers.get(p.key) !== p) return
    const q = p.profile
    // Acknowledge the last input edge, even if a cooldown or a platform
    // prevents the predicted action. Heartbeats never move this anchor.
    if (Number.isSafeInteger(message.seq) && message.seq > p.seq) {
      p.seq = message.seq
      p.ackTick = this.ticks
    }
    switch (message.type) {
      case 'control': {
        control(p, message)
        p.lastInput = this.time
        break
      }
      case 'go': {
        if (p.dead) break
        destination(p, message, p.area.stage, p.area.mobs)
        p.area.reserveRange(p)
        break
      }
      case 'act':
        if (typeof message.key === 'string') p.area.act(p, message.key)
        break
      case 'travel':
        this.travel(p, message.zone)
        break
      case 'chat': {
        const text = [...clean(message.text)].slice(0, 80).join('')
        if (!text || this.time - p.lastChat < 0.65) break
        p.lastChat = this.time
        this.broadcast({ type: 'chat', id: p.id, name: q.name, text })
        break
      }
      case 'rename': {
        const name = clean(message.name)
        if (!validName(name)) return p.notice('请使用 1–10 个汉字、字母、数字或下划线。')
        if (!this.saves.accounts.rename(p.key, name)) return p.notice('这个名字已有冒险家使用了。')
        this.changed(p, true)
        p.send({ type: 'renamed', name })
        break
      }
      case 'logout':
        this.saves.accounts.logout(p.key)
        this.saves.flush()
        this.leave(p)
        p.replace(4002)
        break
      case 'bindings':
        if (validBindings(message.keys)) {
          q.keys = { ...message.keys }
          this.changed(p)
        }
        break
      case 'equip':
        if (equip(p, message.id)) this.changed(p)
        break
      case 'autoEquip':
        q.autoEquip = !!message.on
        if (q.autoEquip) { optimize(q); refresh(p) }
        this.changed(p)
        break
      case 'sell':
        if (sell(p, message.id)) this.changed(p)
        break
      case 'sortGear':
        optimize(q)
        refresh(p)
        this.changed(p)
        break
      case 'buy':
        if (!['potion', 'ether'].includes(message.item)) return
        if (q.coins < 50) return p.notice('需要 50 金币。')
        q.coins -= 50
        q[message.item] += 5
        this.changed(p)
        break
      case 'revive': p.area.revive(p); break
    }
  }

  frame(p, snapshot = p.area.snapshot()) {
    const motion = { ...motionState(p), seq: p.seq, elapsed: this.ticks - p.ackTick }
    p.send({ type: 'frame', at: this.time, ...snapshot, ready: p.ready, motion })
  }

  tick() {
    this.time = ++this.ticks * STEP
    for (const area of this.areas) {
      if (this.ticks % 60 === 0) area.loot.sweep()
      if (!area.players.size) continue
      area.tick()
      if (this.ticks % 3 === 0) {
        const snapshot = area.snapshot()
        for (const p of area.players) this.frame(p, snapshot)
      }
    }
    // A shared kill can level many players at once. Publish the final roster
    // once for all changes in this interval.
    if (this.rosterDirty && this.ticks % 3 === 0) this.roster()
  }
}
