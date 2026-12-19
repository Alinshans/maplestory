import { BOSS, GROUND, STEP, stages, skillsFor, clamp } from '../public/js/content.js'
import { approach, dash, jump, move, neutral, place } from '../public/js/movement.js'
import { Loot } from './loot.js'
import { creature } from '../public/js/atlas.js'
import { reward } from './progression.js'

function spawn(stage, id) {
  const info = creature(stage, id)
  const [home, ledge] = info.boss ? [stage.zone === BOSS ? 940 : 1250] : stage.nests[id]
  const y = ledge === undefined ? GROUND : stage.ledges[ledge][1]
  return {
    ...info, id, home, x: home, y, hp: info.maxHp, dir: -1, contributors: new Set(),
    hitUntil: 0, respawn: 0, cast: null, nextCast: 0, cycle: 0,
  }
}

export class Area {
  constructor(zone, world) {
    this.world = world
    this.zone = zone
    this.stage = stages[zone]
    this.isBoss = zone === BOSS
    this.players = new Set()
    this.loot = new Loot(this)
    this.mobs = this.spawnAll()
  }

  spawnAll() {
    return Array.from({ length: this.stage.nests.length + Number(!!this.stage.boss) }, (_, i) => spawn(this.stage, i))
  }

  get now() { return this.world.time }

  enter(p) {
    if (!this.players.size) {
      // A vacant map can sleep without replaying stale casts on re-entry.
      for (const mob of this.mobs) {
        if (!mob.hp && mob.respawn <= this.now) this.mobs[mob.id] = spawn(this.stage, mob.id)
      }
    }
    place(p, this.stage)
    p.invulnerable = this.now + 2
    this.players.add(p)
    p.area = this
    p.guardUntil = 0
    p.lootChanged = true
    if (this.players.size > 1) {
      // Stagger couriers at the post office, including simultaneous logins.
      p.x -= 58 * ((this.players.size - 1) % 3)
    }
  }

  leave(p) {
    this.players.delete(p)
    for (const mob of this.mobs) mob.contributors.delete(p.id)
    if (!this.players.size) {
      // A defeated field boss keeps its respawn clock across detours.
      this.mobs = this.mobs.map(m => m.boss && !m.hp ? m : spawn(this.stage, m.id))
    }
  }

  emit(data) {
    data.atTime = this.now
    data.zone = this.zone
    for (const p of this.players) p.send(data)
  }

  reserveRange(p) {
    const mob = this.mobs[p.goal?.target]
    if (!mob?.boss) return
    // When several players click the same boss, choose different stopping
    // points inside attack range. Never pull a player backwards or move a
    // manual fighter. This private goal is echoed in the normal motion ack.
    const side = Math.sign(p.x - mob.x)
    const taken = []
    for (const other of this.players) {
      if (other === p || other.dead || Math.sign(other.x - mob.x) !== side) continue
      const distance = Math.abs(other.x - mob.x)
      taken.push(other.goal?.target === mob.id ? Math.min(distance, other.goal.range ?? distance) : distance)
    }
    const base = Math.max(115, p.stats.reach - 65)
    let best = base, bestGap = -1
    for (const offset of [0, 90, -90, 145, -180, -270, -360]) {
      const candidate = Math.max(45, base + offset)
      const stop = Math.min(candidate, Math.abs(p.x - mob.x))
      let gap = Infinity
      for (const d of taken) gap = Math.min(gap, Math.abs(stop - d))
      if (gap > bestGap) { best = candidate; bestGap = gap }
      if (gap >= 82) break
    }
    p.goal.range = best
  }

  hit(p, mob, damage, critical) {
    mob.hp = Math.max(0, mob.hp - damage)
    mob.contributors.add(p.id)
    mob.hitUntil = this.now + 0.16
    this.emit({ type: 'hit', id: mob.id, by: p.id, x: mob.x, y: mob.y, damage, critical, kill: !mob.hp })
    if (mob.hp) return
    mob.respawn = this.now + (mob.boss ? 12 : 5)
    mob.cast = null
    for (const ally of this.players) {
      // Everyone who struck the boss gets full credit. Nearby players who are
      // actually fighting can share a normal kill without competing for last hits.
      const assist = !mob.boss && Math.abs(ally.x - mob.x) <= 470 && this.now - ally.lastAttack < 3
      if (!mob.contributors.has(ally.id) && !assist) continue
      const result = reward(ally, mob)
      this.loot.drop(ally, mob)
      this.world.changed(ally, result.clear || result.levelUp)
      ally.send(result)
      if (result.levelUp) this.emit({ type: 'level', id: ally.id, level: ally.profile.level })
    }
  }

  hurt(p, damage) {
    if (p.invulnerable > this.now || p.dead) return
    damage = Math.max(1, Math.round(damage * 100 / (100 + p.stats.armor)))
    p.hp = Math.max(0, p.hp - damage)
    p.invulnerable = this.now + 1.15
    p.lastHurt = this.now
    if (!p.hp) {
      p.dead = this.now + 3
      p.goal = null
      p.input = neutral()
    }
    this.emit({ type: 'hurt', id: p.id, damage, x: p.x, y: p.y })
  }

  revive(p) {
    if (!p.dead) return
    place(p, this.stage)
    p.hp = p.stats.health
    p.mp = p.stats.mana
    p.dead = 0
    p.invulnerable = this.now + 3
    p.send({ type: 'notice', text: '风铃为你恢复了全部体力，进度已保留。' })
  }

  act(p, key, quiet = false) {
    if (p.dead) return
    if (this.stage.safe && !['jump','dash','guard','heal','potion','ether'].includes(key)) return
    if (key === 'jump') {
      if (jump(p, p.input.climb === 1)) this.emit({ type: 'act', id: p.id, key, x: p.x, y: p.y })
      return
    }
    const skills = skillsFor(p.profile)
    if (!Object.hasOwn(skills, key) || p.ready[key] > this.now) return
    const skill = skills[key]
    if (skill.cost > p.mp) {
      if (!quiet) p.notice('魔法值不足，喝一瓶蓝药水吧。')
      return
    }
    if (key === 'potion' || key === 'ether') {
      const hp = key === 'potion'
      if (!p.profile[key]) return p.notice('药水用完了，可以在背包补充。')
      if (hp ? p.hp === p.stats.health : p.mp === p.stats.mana) return p.notice(hp ? '生命值已满' : '魔法值已满')
      if (hp) p.hp = Math.min(p.stats.health, p.hp + Math.ceil(p.stats.health * 0.6))
      else p.mp = p.stats.mana
      p.profile[key]--
      this.world.changed(p)
    } else if (key === 'dash') {
      dash(p)
      p.invulnerable = Math.max(p.invulnerable, this.now + 0.34)
    } else if (key === 'guard') {
      p.mp -= skill.cost
      p.guardUntil = this.now + 2
      p.invulnerable = Math.max(p.invulnerable, p.guardUntil)
    } else if (key === 'heal') {
      p.mp -= skill.cost
      for (const ally of this.players) {
        if (ally.dead || Math.hypot(ally.x - p.x, ally.y - p.y) > 450) continue
        ally.hp = Math.min(ally.stats.health, ally.hp + Math.ceil(ally.stats.health * 0.35))
      }
    } else {
      p.lastAttack = this.now
      p.action = key
      p.actionUntil = this.now + 0.29
      p.mp -= skill.cost
      if (p.input.dir) p.dir = p.input.dir
      if (key === 'slash') {
        p.combo = this.now < p.comboUntil ? (p.combo % 3) + 1 : 1
        p.comboUntil = this.now + 1
      }
    }
    p.ready[key] = this.now + skill.cd
    this.emit({ type: 'act', id: p.id, key, x: p.x, y: p.y, dir: p.dir, combo: p.combo, auto: quiet })
    if (!skill.reach) return
    const crit = key === 'slash' && (p.combo === 3 || this.world.random() * 100 < p.stats.crit)
    const reach = key === 'slash' ? p.stats.reach : skill.reach
    for (const mob of this.mobs) {
      if (!mob.hp) continue
      const halfWidth = mob.boss ? 92 : 24
      const dx = (mob.x - p.x) * p.dir
      if (Math.abs(dx) > reach + halfWidth || (!skill.radial && dx < -halfWidth)) continue
      if (Math.abs(mob.y - p.y) > skill.height + (mob.boss ? 180 : 0)) continue
      this.hit(p, mob, Math.round(p.stats.attack * skill.factor * (crit ? 2 : 1)), crit)
    }
  }

  tickPlayer(p) {
    if (p.dead) {
      if (this.now >= p.dead) this.revive(p)
      return
    }
    if (this.now - p.lastInput > 1.2) p.input = neutral()
    const dir = approach(p, this.mobs, this.isBoss)
    const target = this.mobs[p.goal?.target]
    if (dir === 0 && target && Math.abs(target.y - p.y) <= (target.boss ? 263 : 83)) this.act(p, 'slash', true)
    move(p, this.stage, dir)
    if (p.input.held) this.act(p, 'slash', true)
    if (p.actionUntil < this.now) p.action = null
    p.mp = Math.min(p.stats.mana, p.mp + 8 * STEP)
    if (this.stage.safe) {
      p.hp = Math.min(p.stats.health, p.hp + p.stats.health * 0.28 * STEP)
      p.mp = Math.min(p.stats.mana, p.mp + p.stats.mana * 0.28 * STEP)
    }
    if (this.now - p.lastHurt > 4) p.hp = Math.min(p.stats.health, p.hp + 10 * STEP)
  }

  tickBoss(boss) {
    const targets = [...this.players].filter(p => !p.dead && (boss.contributors.has(p.id) || Math.abs(p.x - boss.x) < 450))
    if (!targets.length) {
      boss.cast = null
      boss.nextCast = this.now + 1
      return
    }
    const rage = boss.hp <= boss.maxHp * 0.5
    if (boss.cast) {
      if (this.now < boss.cast.at) return
      const { kind, centers, radius } = boss.cast
      this.emit({ type: 'spell', ...boss.cast })
      for (const p of this.players) {
        const hit = kind === 'wave' ? p.y > GROUND - 85 : centers.some(x => Math.abs(p.x - x) < radius)
        if (hit && (this.isBoss || Math.abs(p.x - boss.x) < 820)) this.hurt(p, boss.power + (rage ? 26 : 0))
      }
      boss.cast = null
      boss.nextCast = this.now + (rage ? 1 : 1.7)
    } else if (this.now >= boss.nextCast) {
      const target = targets[boss.cycle % targets.length]
      boss.dir = target.x < boss.x ? -1 : 1
      const { patterns } = this.stage.boss
      const kind = patterns[boss.cycle++ % patterns.length]
      const centers = kind === 'bolt' ? [target.x] : kind === 'wave' ? [] :
        [target.x - 340, target.x, target.x + 340].map(x => clamp(x, 0, this.stage.width))
      const duration = rage ? 1.05 : 1.4
      boss.cast = { kind, centers, radius: kind === 'chord' ? 90 : 128, at: this.now + duration, duration }
    }
  }

  tick() {
    if (!this.players.size) return
    for (const p of this.players) this.tickPlayer(p)
    for (const mob of this.mobs) {
      if (!mob.hp) {
        if (mob.respawn <= this.now) this.mobs[mob.id] = spawn(this.stage, mob.id)
        continue
      }
      if (mob.boss) { this.tickBoss(mob); continue }
      if (mob.hitUntil < this.now) {
        const radius = mob.y === GROUND ? 72 : 48
        mob.x += mob.dir * STEP * (25 + (mob.id % 4) * 5)
        if (Math.abs(mob.x - mob.home) >= radius) mob.dir = Math.sign(mob.home - mob.x)
      }
      for (const p of this.players) {
        if (Math.abs(p.x - mob.x) < 43 && Math.abs(p.y - mob.y) < 53) this.hurt(p, mob.power)
      }
    }
    for (const p of this.players) this.loot.tick(p)
  }

  snapshot() {
    return {
      zone: this.zone,
      players: [...this.players].map(p => ({
        id: p.id, name: p.profile.name, level: p.profile.level, job: p.profile.job ?? 0, look: p.profile.look ?? 0,
        x: Math.round(p.x), y: Math.round(p.y), dir: p.dir, hp: Math.ceil(p.hp), maxHp: p.stats.health,
        mp: Math.floor(p.mp), moving: p.moving, air: p.floor === null, ladder: !!p.ladder,
        action: p.action, combo: p.combo, dash: p.dash > 0, guarded: p.guardUntil > this.now, dead: p.dead,
      })),
      mobs: this.mobs.map(m => ({
        id: m.id, boss: m.boss, x: Math.round(m.x), y: m.y, hp: m.hp, dir: m.dir, hit: m.hitUntil > this.now,
        cast: m.cast, respawn: m.respawn,
      })),
    }
  }
}
