import { lootIcon } from './gear-panel.js'
import { chapters, creature } from './atlas.js'
import { BOSS, MAX_LEVEL, qualityColors, questStatus, skills, skillsFor, stages, stats, xpToLevel } from './content.js'
import { icon } from './art.js'
import { jobOf } from './jobs.js'

export const $ = selector => document.querySelector(selector)
export const $$ = selector => [...document.querySelectorAll(selector)]
export function put(el, text) {
  if (el.textContent !== String(text)) el.textContent = text
}

const menus = [
  ['bag', '背包', 'B'], ['quest', '任务', 'V'], ['map', '地图', 'M'], ['online', '伙伴', 'O'],
]
const warnings = { wave: '跳起避开地震波', chord: '三重咒印 · 躲开红光', bolt: '落雷 · 离开红色区域' }

function meter(key) {
  const el = $('.meter.' + key)
  return { fill: el.querySelector('i'), text: el.querySelector('strong'), last: '' }
}

function updateMeter(meter, value, max) {
  const text = value + ' / ' + max
  if (meter.last === text) return
  meter.last = text
  meter.fill.style.width = (100 * value / max) + '%'
  put(meter.text, text)
}

export class HUD {
  constructor(game) {
    this.game = game
    this.hp = meter('hp')
    this.mp = meter('mp')
    this.logs = []
    this.chat = false
    this.fields = Object.entries(skills).map(([key, skill]) => {
      const btn = document.createElement('button')
      btn.className = 'skill'
      btn.dataset.skill = key
      btn.setAttribute('aria-label', skill.label + ' ' + skill.key)
      btn.innerHTML = icon(skill.icon, skill.sheet) + '<kbd>' + skill.key + '</kbd><small></small><b class="cd"></b>'
      $('#hotkeys').append(btn)
      return { btn, key, cd: btn.querySelector('.cd'), count: btn.querySelector('small') }
    })
    menus.forEach(([key, name, shortcut], i) => {
      const el = document.createElement('button')
      el.dataset.panel = key
      el.dataset.tip = name + ' · ' + shortcut
      el.innerHTML = icon(8 + i) + '<span>' + name + '</span>'
      $('#menus').append(el)
    })
    const media = matchMedia('(max-width:680px),(max-height:590px),(pointer:coarse)')
    const miniMode = open => {
      $('#mini-wrap').classList.toggle('closed', !open)
      $('#mini-wrap').classList.toggle('open', open)
      $('#mini-toggle use').setAttribute('href', open ? '#minus' : '#plus')
      $('#mini-toggle').setAttribute('aria-label', open ? '收起小地图' : '展开小地图')
      $('.chat-dock').classList.toggle('offset', open)
    }
    miniMode(!media.matches)
    media.addEventListener('change', () => miniMode(!media.matches))
    $('#mini-toggle').onclick = () => miniMode(!$('#mini-wrap').classList.contains('open'))
    $('#advance').onclick = () => game.panels.open('quest')
    $('#chat-open').onclick = () => this.setChat(true)
    $('#chat-cancel').onclick = () => this.setChat(false)
    $('#chat-form').onsubmit = e => {
      e.preventDefault()
      const input = $('#chat-input')
      if (input.value.trim()) game.send('chat', { text: input.value })
      this.setChat(false)
    }
    $('#sound').onclick = () => {
      game.settings.sound = !game.settings.sound
      game.options()
      game.audio.resume()
      game.audio.play('ui')
    }
    $('#fullscreen').onclick = async () => {
      try {
        if (!document.fullscreenElement) await document.documentElement.requestFullscreen()
        else await document.exitFullscreen()
      } catch { this.toast('当前浏览器暂不支持全屏。') }
    }
    $('#fullscreen').hidden = !document.fullscreenEnabled
    document.addEventListener('fullscreenchange', () => {
      $('#fullscreen use').setAttribute('href', document.fullscreenElement ? '#compress' : '#expand')
    })
    for (const btn of $$('#hud button')) {
      btn.addEventListener('pointerenter', e => {
        if (e.pointerType === 'mouse') this.tooltip(btn)
      })
      btn.addEventListener('pointerleave', () => { $('#tooltip').hidden = true })
      btn.addEventListener('pointerdown', () => { $('#tooltip').hidden = true })
    }
  }

  tooltip(btn) {
    const skill = skillsFor(this.game.profile)[btn.dataset.skill]
    const short = btn.dataset.tip || (btn.matches('#utilities button, #character, .server') && btn.getAttribute('aria-label'))
    if (!skill && !short) return
    const el = $('#tooltip')
    if (skill) {
      el.innerHTML = '<b>' + skill.label + ' · ' + this.game.controls.key(btn.dataset.skill) + '</b><p>' + skill.info + '</p><small>冷却 ' +
        skill.cd + ' 秒' + (skill.cost ? '　消耗 ' + skill.cost + ' MP' : '') + '</small>'
    } else el.textContent = short
    el.hidden = false
    const rect = btn.getBoundingClientRect()
    el.style.left = Math.min(innerWidth - el.offsetWidth - 12, Math.max(12, rect.left + (rect.width - el.offsetWidth) / 2)) + 'px'
    el.style.top = (rect.top < 100 ? rect.bottom + 14 : rect.top - el.offsetHeight - 14) + 'px'
  }

  setChat(editing) {
    this.chat = editing
    this.game.controls?.stop()
    $('.chat-dock').classList.toggle('editing', editing)
    $('#chat-form').hidden = !editing
    $('#chat-open').hidden = editing
    const field = $('#chat-input')
    if (editing) field.focus()
    else { field.value = ''; field.blur() }
    this.renderLog()
  }

  renderLog() {
    const el = $('#chat-log')
    el.replaceChildren(...this.logs.slice(this.chat ? -60 : -2))
    el.scrollTop = el.scrollHeight
  }

  log(from, text, kind = '') {
    const line = document.createElement('div')
    line.className = 'log ' + kind
    const name = document.createElement('b')
    name.textContent = from
    line.append(name, document.createTextNode(text))
    this.logs.push(line)
    if (this.logs.length > 60) this.logs.shift()
    this.renderLog()
  }

  toast(text, id = null, sheet = 'icons') {
    const node = document.createElement('div')
    node.className = 'toast'
    if (id !== null) node.innerHTML = icon(id, sheet)
    node.append(document.createTextNode(text))
    const parent = $('#toasts')
    if (parent.childElementCount >= 3) parent.firstElementChild.remove()
    parent.append(node)
    setTimeout(() => node.remove(), 2450)
  }

  reward(e) {
    const q = this.game.profile
    if (e.xp) this.log('获得', '经验 +' + e.xp, 'loot')
    if (e.clear) {
      this.game.audio.play('success')
      this.log('主线', chapters[e.index].title + '已完成！按 ' + this.game.controls.key('interact') + ' ' + (e.zone === BOSS ? '阅读结局' : '前往下一章。'))
      if (e.zone === BOSS) {
        setTimeout(() => {
          if (this.game.profile === q || this.game.profile?.zone === BOSS) this.game.panels.open('quest')
        }, 1050)
      }
    } else if (e.levelUp) this.game.audio.play('level')
  }

  picked(items) {
    const q = this.game.profile
    const lines = []
    for (const entry of items) {
      const item = lootIcon(entry, q)
      if (entry.kind === 'gear') {
        const wearing = q.equipped.includes(item.id)
        this.toast((wearing ? '已穿戴 ' : '拾取 ') + item.name, item.icon, item.sheet)
        $('#toasts').lastElementChild.style.color = qualityColors[item.grade]
        $('#menus [data-panel="bag"]').classList.add('found')
      }
      lines.push(item.name + (entry.kind === 'gear' ? '' : ' +' + entry.amount))
    }
    this.log('拾取', lines.join('　'), 'loot')
    this.game.audio.play('pickup')
  }

  showKeys() {
    const { controls, profile } = this.game
    const kit = skillsFor(profile)
    for (const field of this.fields) {
      const { btn, key } = field
      const skill = kit[key], label = controls.key(key)
      btn.setAttribute('aria-label', skill.label + ' ' + label)
      put(btn.querySelector('kbd'), label)
      if (field.icon !== skill) {
        btn.querySelector('.sprite').outerHTML = icon(skill.icon, skill.sheet)
        field.icon = skill
      }
    }
    for (const [action, label] of menus) {
      $('#menus [data-panel="' + action + '"]').dataset.tip = label + ' · ' + controls.key(action)
    }
    const keys = ['left', 'right', 'jump', 'slash', 'interact']
    $$('#tip kbd').forEach((el, i) => put(el, controls.key(keys[i])))
    put($('#chat-open strong'), controls.key('chat'))
    if (profile) this.advanceText(profile)
  }

  advanceText(q) {
    const { done, finished, next, onSite } = questStatus(q)
    const label = finished ? '阅读结局' : '前往' + stages[next].name
    $('#advance').hidden = (onSite && !done) || (finished && q.zone !== BOSS)
    put($('#advance'), label + '  [' + this.game.controls.key('interact') + ']')
  }

  profile(q) {
    const controls = this.game.controls
    const prev = controls.keys
    controls.configure(q.keys)
    if (this.job !== q.job || prev !== controls.keys) {
      this.job = q.job
      this.showKeys()
    }
    this.attributes = stats(q)
    this.game.audio.zone = stages[q.zone].theme
    const stage = stages[q.zone]
    const { done, progress, chapter, onSite, finished, next } = questStatus(q)
    put($('#zone-name'), stage.name)
    $('.mini').style.setProperty('--image', 'url(/art/' + stage.art + '.webp)')
    put($('#coins'), q.coins.toLocaleString())
    put($('#level'), 'Lv. ' + q.level)
    put($('#name'), q.name)
    put($('#job'), jobOf(q).name)
    document.body.classList.toggle('alt-look', !!q.look)
    const maxed = q.level === MAX_LEVEL
    const xp = xpToLevel(q.level)
    const pct = maxed ? 100 : q.exp / xp * 100
    $('#exp i').style.width = pct + '%'
    put($('#exp strong'), maxed ? 'EXP  MAX' : 'EXP　' + q.exp + ' / ' + xp + '　(' + pct.toFixed(1) + '%)')
    put($('#chapter'), chapter.title)
    put($('#track-tag'), done ? '完成' : '主线')
    $('#tracker').classList.toggle('done', done)
    put($('#target'), finished ? '风铃再次响起' : done || !onSite ? '前往' + stages[next].name : '击败 ' + chapter.target)
    put($('#count'), done ? (finished ? '看结局' : '已解锁') : progress + ' / ' + chapter.count)
    $('.track-progress i').style.width = (progress / chapter.count * 100) + '%'
    $('#tip').hidden = done || q.zone !== 0 || !onSite
    this.advanceText(q)
    if (q.zone !== this.zone) {
      this.zone = q.zone
      put($('#warning'), '')
      this.bossHP = stage.boss && creature(stage,stage.nests.length).maxHp
    }
    $('#boss').hidden = !stage.boss
    if (stage.boss) put($('#boss b'), 'Lv.' + stage.boss.level + ' ' + stage.boss.name)
    put($('#zone-status'), stage.safe ? '安全区' : 'Lv.' + stage.min + (stage.min === stage.max ? '' : '–' + stage.max))
    $('#zone-status').classList.toggle('safe', !!stage.safe)
    for (const field of this.fields) {
      if (['potion', 'ether'].includes(field.key)) put(field.count, q[field.key])
    }
  }

  paint(me, frame, time) {
    if (this.game.panels.name === 'settings') {
      const { latency, renderer } = this.game
      put($('#fps'), renderer.fps == null ? '测量中' : renderer.fps + ' FPS')
      put($('#rtt'), latency == null ? '测量中' : latency + ' ms')
      put($('#buffer'), Math.round(renderer.snapshots.delay * 1000) + ' ms')
    }
    updateMeter(this.hp, me.hp, this.attributes.health)
    updateMeter(this.mp, me.mp, this.attributes.mana)
    for (const { key, cd } of this.fields) {
      const left = frame.ready[key] - time
      put(cd, left > 0 ? left.toFixed(1) : '')
    }
    const area = stages[frame.zone]
    if (area.boss) {
      const boss = frame.mobs.at(-1)
      const f = boss.hp / (this.bossHP || creature(area,boss.id).maxHp)
      const pct = (f * 100).toFixed(1) + '%'
      put($('#boss-pct'), pct)
      $('#boss .meter i').style.width = pct
      put($('#boss-phase'), !boss.hp ? '已击败' : f > 0.5 ? '第一阶段' : '第二阶段 · 狂暴')
      put($('#warning'), boss.cast ? warnings[boss.cast.kind] : boss.hp ? '' : Math.ceil(Math.max(0, boss.respawn - time)) + ' 秒后可再战')
    }
    if (me.dead) {
      if (this.game.panels.name !== 'dead') this.game.panels.open('dead')
      put($('#dead-count'), Math.max(0, Math.ceil(me.dead - time)))
    } else if (this.game.panels.name === 'dead') this.game.panels.close()
  }
}
