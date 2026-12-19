import { defaultKeys, labels } from './keymap.js'
import { $, $$ } from './hud.js'
import { icon } from './art.js'
import { jobOf } from './jobs.js'
import { GROUND, stages, skillsFor, stats, questStatus } from './content.js'
import { route } from './atlas.js'
import { attributes, bag, setOverview } from './gear-panel.js'
import { quest, worldMap } from './map-panel.js'

const titles = {
  quest: '主线任务', map: '世界地图', bag: '我的背包', profile: '角色资料', settings: '游戏设置', keys: '自定义键位',
  help: '操作指南', online: '冒险伙伴', dead: '暂时倒下了',
}

function profile(q) {
  const s = stats(q)
  const detail = [['力量', s.str], ['敏捷', s.dex], ['智力', s.int], ['幸运', s.luk],
    ['防御', s.armor], ['暴击', s.crit + '%'], ['攻击范围', s.reach]]
  return '<div class="row identity"><span class="portrait"><i></i><b>Lv. ' + q.level + '</b></span><div><h2>' +
    q.name + '</h2><p class="muted">' + jobOf(q).name + ' · 童年世界 · ' + stages[q.zone].name + '</p></div></div>' + attributes(q) +
    '<div class="details">' + detail.map(([name, value]) => '<span>' + name + ' <b>' + value + '</b></span>').join('') + '</div>' +
    setOverview(q) + '<form id="rename"><label for="new-name">冒险家名字</label><div class="row"><input id="new-name" maxlength="10" autocomplete="off" value="' +
    q.name + '"><button class="gold">保存</button></div></form><p class="muted">改名后请用新名字登录。进度自动保存在童年世界。</p>' +
    '<div class="actions"><button class="soft" data-action="logout">退出登录</button></div>'
}

function settings(s) {
  const toggles = [['sound','开启声音'],['shake','战斗震动'],['particles','飘叶与星光'],['names','显示怪物名字']]
  return '<div class="telemetry"><span>画面帧率<b id="fps">—</b></span><span>往返延迟<b id="rtt">—</b></span>' +
    '<span>队友缓冲<b id="buffer">—</b></span></div><p class="muted fine">自己的动作立即显示，队友画面随网络波动自动缓冲。</p>' +
    '<div class="setting-list">' + toggles.map(([key,name]) =>
    '<label class="row">' + name + '<input data-set="' + key + '" type="checkbox" ' + (s[key] ? 'checked' : '') + '></label>').join('') +
    [['music','音乐音量'],['effects','音效音量']].map(([key,name]) =>
      '<label class="row">' + name + ' <input type="range" data-set="' + key + '" min="0" max="100" value="' + s[key] + '"></label>').join('') +
    '</div><div class="actions"><button class="soft" data-panel="keys">键位设置</button><button class="soft" data-panel="profile">角色资料</button><button class="gold" data-panel="help">操作指南</button></div>' +
    '<p class="muted fine">冒险岛 MapleStory · 非官方原创版</p>'
}

function keyConfig(game) {
  const { controls: c } = game
  const kit = skillsFor(game.profile)
  return '<p class="hint">点击动作，按下新键。占用的键会互换，Esc 取消。自动保存到角色。</p>' +
    '<div class="bind-grid">' + Object.keys(defaultKeys).map(action => {
      const skill = kit[action]
      const listening = c.listening === action
      return '<button class="row bind" data-bind="' + action + '" aria-pressed="' + listening + '">' +
        (skill ? icon(skill.icon, skill.sheet) + skill.label : labels[action]) +
        '<kbd>' + (listening ? '请按键…' : c.key(action)) + '</kbd></button>'
    }).join('') + '</div><div class="actions"><button class="soft" data-action="default">恢复默认</button>' +
    '<button class="gold" data-panel="settings">完成</button></div>'
}

function help(game) {
  const k = key => game.controls.key(key)
  return '<button class="soft" data-panel="keys">自定义键位</button>' +
    '<p class="hint">点击怪物可走近并连续攻击。按 ' + k('interact') + ' 查看主线，任务完成后再按一次前往下一章。</p>' +
    '<div class="key-list">' + [[[k('left'),k('right'),k('up'),k('down')].join(' '),'移动、爬梯'],
      [k('jump'),'跳跃，连按二段跳'],[k('down') + ' + ' + k('jump'),'跳下平台'],[k('chat'),'世界聊天'],
      [['bag','quest','map','online'].map(k).join(' / '),'背包、任务、地图、伙伴'],[k('profile') + ' / Esc','角色资料、设置或关闭']].map(([key,label]) =>
      '<div class="row"><kbd>' + key + '</kbd><span>' + label + '</span></div>').join('') + '</div>' +
    Object.entries(skillsFor(game.profile)).map(([action, skill]) => '<div class="skill-row">' + icon(skill.icon, skill.sheet) + '<div><b>' + skill.label + '　' +
      k(action) + '</b><p>' + skill.info + '</p></div></div>').join('')
}

function online(game) {
  const q = game.profile
  return '<div class="row"><h2>童年 · ' + game.online.length + ' 人在线</h2><button class="soft" id="invite">复制邀请链接</button></div>' +
    '<p class="hint">分享链接给朋友，在同一地图一起战斗就能共享奖励。挑战黑魔法师时，每人都要击中一次。</p>' +
    game.online.map(p => '<div class="row companion">' + icon(7, 'creatures') + '<span><b>' + p.name +
    (p.id === game.id ? '（我）' : '') + '</b><small>Lv. ' + p.level + '　' + stages[p.zone].name + '</small></span>' +
    (p.zone === q.zone ? '<strong>同地图</strong>' : '<button class="soft" data-zone="' + p.zone + '" ' +
    (route(q,p.zone).length !== 2 ? 'disabled>路途较远' : '>前往') + '</button>') + '</div>').join('')
}

export class Panels {
  constructor(game) {
    this.game = game
    this.name = null
    document.addEventListener('click', event => {
      const btn = event.target.closest('button')
      if (event.target === $('#shade') || btn?.matches('.close')) this.close()
      if (!btn) return
      const { panel, zone, action, item, buy } = btn.dataset
      if (btn.dataset.bind) {
        game.controls.listening = btn.dataset.bind
        this.render()
      } else if (action === 'default') game.controls.rebind()
      else if (panel) this.open(panel)
      else if (btn.dataset.focus !== undefined) {
        this.mapFocus = Number(btn.dataset.focus)
        this.render()
      } else if (btn.dataset.tab) {
        this.bagTab = btn.dataset.tab
        this.render()
      } else if (btn.dataset.gear !== undefined) {
        this.gearId = Number(btn.dataset.gear)
        this.render()
      } else if (btn.dataset.sell !== undefined) game.send('sell', { id: Number(btn.dataset.sell) })
      else if (btn.dataset.use) game.send('act', { key: btn.dataset.use })
      else if (action === 'sortGear') game.send('sortGear')
      else if (zone !== undefined) this.travel(Number(zone))
      else if (action === 'continue') this.proceed()
      else if (action === 'revive') game.send('revive')
      else if (action === 'logout') game.send('logout')
      else if (item !== undefined) game.send('equip', { id: Number(item) })
      else if (buy) game.send('buy', { item: buy })
    })
  }

  open(name) {
    if (!this.game.ready || (this.name === 'dead' && name !== 'dead')) return
    if (this.name === name) return this.close()
    this.game.controls.stop()
    $('#toasts').replaceChildren()
    if (this.game.ui.chat) this.game.ui.setChat(false)
    this.game.audio.play('ui')
    this.game.controls.listening = null
    this.name = name
    $('#tooltip').hidden = true
    $('#shade').hidden = false
    if (name === 'map') this.mapFocus = this.game.profile.zone
    if (name === 'bag') {
      this.bagTab = 'gear'
      this.gearId = null
    }
    if (name === 'bag') $('#menus [data-panel="bag"]').classList.remove('found')
    this.render()
    $('#panel-body').scrollTop = 0
  }

  close() {
    if (this.name === 'dead' && this.game.renderer.self?.dead) return
    this.game.controls.listening = null
    this.name = null
    $('#shade').hidden = true
    $('#scene').focus({ preventScroll: true })
  }

  travel(zone) {
    this.close()
    this.game.travel(zone)
  }

  interact() {
    if (this.name === 'quest') this.proceed()
    else if (!this.name) {
      const q = this.game.profile
      if (q.completedHere) return this.open('quest')
      const stage = stages[q.zone]
      const me = this.game.renderer.displayed
      const near = (x,y) => me && Math.abs(x-me.x) < 60 && Math.abs(y-me.y) < 74
      const gate = stage.portals.find(g => near(g.x,g.y))
      if (gate) this.travel(gate.target)
      else if (stage.safe && near(929,GROUND)) this.shop()
      else this.open('quest')
    }
  }

  shop() {
    this.open('bag')
    this.bagTab = 'supplies'
    this.render()
  }

  proceed() {
    const q = this.game.profile
    const { done, next, onSite } = questStatus(q)
    if ((done || !onSite) && q.zone !== next) this.travel(next)
    else this.close()
  }

  render() {
    const { profile: q, settings: prefs } = this.game
    const views = {
      quest: () => quest(q), map: () => worldMap(q, this.mapFocus, this.game.online), profile: () => profile(q), settings: () => settings(prefs),
      bag: () => bag(q, this), online: () => online(this.game), help: () => help(this.game), keys: () => keyConfig(this.game),
      dead: () => '<p class="hint">进度不会丢失，<span id="dead-count">3</span> 秒后自动复活。</p><button class="gold" data-action="revive">立即复活</button>',
    }
    $('#panel-title').textContent = titles[this.name]
    $('#modal').dataset.name = this.name
    const scroll = $('.equipment-items')?.scrollTop
    $('#panel-body').innerHTML = views[this.name]()
    if (scroll && $('.equipment-items')) $('.equipment-items').scrollTop = scroll
    if ($('#rename')) $('#rename').onsubmit = e => {
      e.preventDefault()
      this.game.send('rename', { name: $('#new-name').value })
    }
    if ($('#auto-equip')) $('#auto-equip').onchange = e => this.game.send('autoEquip', { on: e.target.checked })
    for (const el of $$('[data-set]')) el.oninput = () => {
      prefs[el.dataset.set] = el.type === 'checkbox' ? el.checked : Number(el.value)
      this.game.options()
      this.game.audio.resume()
    }
    if ($('#invite')) $('#invite').onclick = async () => {
      try {
        await navigator.clipboard.writeText(location.origin)
        $('#invite').textContent = '已复制'
      } catch { $('#invite').textContent = location.origin }
    }
  }
}
