import { randomUUID } from 'node:crypto'
import { stages, stats, STEP, WORLD, BOSS, clamp } from '../public/js/content.js'
import { Saves } from './saves.js'
import { Area } from './area.js'
import { createProfile, equip } from './progression.js'

const names = ['小风铃', '晴空', '夏橙', '星野', '小栗子', '风筝', '阿桃', '雨点', '半夏', '小满月', '阿枫', '椰子糖']
const axis = n => (n === 1 || n === -1) ? n : 0
const clean = s => typeof s === 'string' ? s.normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu, '').trim() : ''

export class World {
  constructor(saves = new Saves()) {
    this.name = WORLD
    this.saves = saves
    this.peers = new Map()
    this.time = 0
    this.ticks = 0
    this.areas = stages.map((_, i) => new Area(i, this))
  }

  get size() { return this.peers.size }

  availableName(base, except) {
    const used = new Set([...this.peers.values()].filter(p => p !== except).map(p => p.profile.name))
    if (base) return !used.has(base)
    const name = names.find(name => !used.has(name))
    if (name) return name
    let i = 1
    while (used.has('旅人' + i)) i++
    return '旅人' + i
  }

  join(msg, send, replace) {
    const fresh = () => createProfile(this.availableName())
    let save = this.saves.open(msg.token, fresh)
    const other = this.peers.get(save.key)
    const tab = typeof msg.tab === 'string' ? msg.tab.slice(0, 48) : ''
    let guest = false
    if (other) {
      if (tab && other.tab === tab) {
        this.leave(other)
        other.replace()
      } else {
        // A second open tab gets an independent, tab-scoped character.
        save = this.saves.open(null, fresh)
        guest = true
      }
    }
    const profile = save.profile
    if (!this.availableName(profile.name)) {
      profile.name = this.availableName()
      this.saves.touch()
    }
    const attributes = stats(profile)
    const p = {
      id: randomUUID().slice(0, 10), key: save.key, profile, stats: attributes, send, replace, tab,
      hp: attributes.health, mp: attributes.mana, dead: 0, lastInput: this.time, lastHurt: -10,
      lastAttack: -10, lastChat: -10, lastTravel: -10, lastNotice: -10, combo: 0, comboUntil: 0, ready: {},
      notice: text => {
        if (this.time - p.lastNotice < 0.45) return
        p.lastNotice = this.time
        send({ type: 'notice', text })
      },
    }
    this.peers.set(p.key, p)
    this.areas[profile.zone].enter(p)
    send({ type: 'welcome', id: p.id, token: save.token, guest, world: WORLD, gateway: WORLD, profile })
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
    this.broadcast({
      type: 'roster',
      online: [...this.peers.values()].map(({ id, profile }) => ({
        id, name: profile.name, zone: profile.zone, level: profile.level,
      })),
    })
  }

  changed(p, publicChange = false) {
    this.saves.touch()
    p.send({ type: 'profile', profile: p.profile })
    if (publicChange) this.roster()
  }

  travel(p, zone) {
    if (!Number.isInteger(zone) || zone < 0 || zone > BOSS || p.dead) return
    if (zone > p.profile.cleared) return p.notice('完成前一章主线后开启。')
    if (zone === p.profile.zone || this.time - p.lastTravel < 0.55) return
    p.lastTravel = this.time
    p.area.leave(p)
    p.profile.zone = zone
    this.areas[zone].enter(p)
    this.changed(p, true)
    this.frame(p)
  }

  receive(p, message) {
    if (this.peers.get(p.key) !== p) return
    const q = p.profile
    switch (message.type) {
      case 'control': {
        const { dir, climb, held } = message
        p.input = { dir: axis(dir), climb: axis(climb), held: held === true }
        p.lastInput = this.time
        if (p.input.dir || p.input.climb || p.input.held || message.stop) p.goal = null
        break
      }
      case 'go': {
        if (p.dead) break
        const { x, target } = message
        if (Number.isInteger(target) && p.area.mobs[target]?.hp > 0) p.goal = { target }
        else if (Number.isFinite(x)) p.goal = { x: clamp(x, 36, p.area.stage.width - 36) }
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
        if (!/^[\p{L}\p{N}_]{1,10}$/u.test(name)) return p.notice('请使用 1–10 个汉字、字母、数字或下划线。')
        if (!this.availableName(name, p)) return p.notice('这个名字已有冒险家使用了。')
        q.name = name
        this.changed(p, true)
        p.send({ type: 'renamed', name })
        break
      }
      case 'equip':
        if (equip(p, message.id)) this.changed(p)
        break
      case 'autoEquip':
        q.autoEquip = !!message.on
        if (q.autoEquip) for (const id of q.inventory) {
          if (q.equipped[id % 4] < id) equip(p, id)
        }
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
    p.send({ type: 'frame', at: this.time, ...snapshot, ready: p.ready })
  }

  tick() {
    this.time = ++this.ticks * STEP
    for (const area of this.areas) {
      if (!area.players.size) continue
      area.tick()
      if (this.ticks % 3 === 0) {
        const snapshot = area.snapshot()
        for (const p of area.players) this.frame(p, snapshot)
      }
    }
  }
}
