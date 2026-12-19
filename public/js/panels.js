import { defaultKeys, labels } from './keymap.js'
import { $, $$ } from './hud.js'
import { icon } from './art.js'
import { jobOf } from './jobs.js'
import { BOSS, stages, items, grades, qualityColors, slotNames, skills, skillsFor, stats, questStatus } from './content.js'

const titles = {
  quest: '主线任务', map: '世界地图', bag: '我的背包', profile: '角色资料', settings: '游戏设置', keys: '自定义键位',
  help: '操作指南', online: '冒险伙伴', dead: '暂时倒下了',
}

function attributes(q) {
  const s = stats(q)
  return '<div class="attributes"><span>攻击 <b>' + s.attack + '</b></span><span>生命 <b>' + s.health +
    '</b></span><span>魔法 <b>' + s.mana + '</b></span><span>速度 <b>' + s.speed + '</b></span></div>'
}

function quest(q) {
  const stage = stages[q.zone]
  const { done, progress } = questStatus(q)
  const final = q.zone === BOSS
  const ending = final && done
  const action = !done ? '继续冒险' : final ? '回到风铃草原' : '前往' + stages[q.zone + 1].name
  return '<div class="chapter-art" style="background-image:url(/art/' + stage.art + '.webp)"><span>' +
    (ending ? '主线通关' : '第 ' + (q.zone + 1) + ' 章　·　' + stage.name) + '</span><h2>' +
    (ending ? '明天见，冒险家！' : stage.chapter) + '</h2></div>' +
    '<section class="dialogue">' + icon(stage.guide, 'creatures') + '<div><b>' + stage.npc + '</b><p>' +
    (done ? stage.after : stage.story) + '</p></div></section>' +
    '<div class="row objective"><strong>' + (done ? '✓ 已完成' : '当前目标') + '</strong> 击败' + stage.enemy +
    ' <b>' + progress + ' / ' + stage.count + '</b></div><div class="actions"><button data-panel="map" class="soft">世界地图</button>' +
    '<button class="gold" data-action="continue">' + action + '</button></div>'
}

function map(q) {
  return '<div class="area-list">' + stages.map((s, i) => {
    const here = i === q.zone
    const locked = i > q.cleared
    const status = here ? '当前位置' : locked ? '未解锁' : '前往 ›'
    return '<button data-zone="' + i + '" class="area-row ' + (here ? 'here' : '') + '" ' +
      (locked ? 'disabled' : '') + '><i style="background-image:url(/art/' + s.art + '.webp)"></i>' +
      '<span><strong>' + s.name + '</strong><small>' + (i < q.cleared ? '✓ ' : '') + s.chapter + '</small></span><b>' + status + '</b></button>'
  }).join('') + '</div><p class="muted">完成当前主线后开放下一张地图，可随时返回已解锁区域。</p>'
}

function itemRow(q, id) {
  const item = items[id]
  const wearing = q.equipped.includes(id)
  const values = [['攻击',item.attack],['生命',item.health],['速度',item.speed]].filter(([, n]) => n > 0)
  return '<button class="gear ' + (wearing ? 'equipped' : '') + '" style="--tint:' + qualityColors[item.tier] +
    '" data-item="' + id + '" title="' + grades[item.tier] + ' · ' + slotNames[item.slot] + '">' + icon(item.icon) +
    '<span><b>' + item.name + '</b><small>' + values.map(([label,n]) => label + '+' + n).join(' ') + '</small></span>' +
    '<strong>' + (wearing ? '已装备' : '穿戴') + '</strong></button>'
}

function bag(q) {
  return attributes(q) + '<div class="row bag-heading"><h2>装备</h2><label><input id="auto-equip" type="checkbox" ' +
    (q.autoEquip ? 'checked' : '') + '> 自动穿戴更好的装备</label></div><div class="inventory">' +
    [...q.inventory].reverse().map(id => itemRow(q, id)).join('') +
    '</div><div class="row bag-heading"><h2>补给</h2><span>' + icon(6) + ' ' + q.coins + '</span></div><div class="inventory">' +
    ['potion', 'ether'].map(key => '<button class="gear" data-buy="' + key + '">' + icon(skills[key].icon) + '<span><b>' +
      skills[key].label + ' × 5</b><small>持有 ' + q[key] + ' 瓶</small></span><strong>50 金币</strong></button>').join('') + '</div>'
}

function profile(q) {
  const s = stats(q)
  const detail = [['力量', s.str], ['敏捷', s.dex], ['智力', s.int], ['幸运', s.luk],
    ['防御', s.armor], ['暴击', s.crit + '%'], ['攻击范围', s.reach]]
  return '<div class="row identity"><span class="portrait"><i></i><b>Lv. ' + q.level + '</b></span><div><h2>' +
    q.name + '</h2><p class="muted">' + jobOf(q).name + ' · 童年世界 · ' + stages[q.zone].name + '</p></div></div>' + attributes(q) +
    '<div class="details">' + detail.map(([name, value]) => '<span>' + name + ' <b>' + value + '</b></span>').join('') + '</div>' +
    '<form id="rename"><label for="new-name">冒险家名字</label><div class="row"><input id="new-name" maxlength="10" autocomplete="off" value="' +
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
    (p.zone > q.cleared ? 'disabled>未解锁' : '>前往') + '</button>') + '</div>').join('')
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
    this.game.send('travel', { zone })
  }

  interact() {
    if (this.name === 'quest') this.proceed()
    else if (!this.name) this.open('quest')
  }

  proceed() {
    const q = this.game.profile
    if (q.cleared > q.zone) this.travel(q.zone < BOSS ? q.zone + 1 : 0)
    else this.close()
  }

  render() {
    const { profile: q, settings: prefs } = this.game
    const views = {
      quest: () => quest(q), map: () => map(q), profile: () => profile(q), settings: () => settings(prefs),
      bag: () => bag(q), online: () => online(this.game), help: () => help(this.game), keys: () => keyConfig(this.game),
      dead: () => '<p class="hint">进度不会丢失，<span id="dead-count">3</span> 秒后自动复活。</p><button class="gold" data-action="revive">立即复活</button>',
    }
    $('#panel-title').textContent = titles[this.name]
    $('#modal').dataset.name = this.name
    $('#panel-body').innerHTML = views[this.name]()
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
