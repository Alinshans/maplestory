import { unpack } from './wire.js'
import { Entry } from './entry.js'
import { load, areaArt } from './art.js'
import { stages, chapters } from './atlas.js'
import { Renderer } from './renderer.js'
import { HUD, $, put } from './hud.js'
import { Panels } from './panels.js'
import { Controls } from './controls.js'
import { AudioEngine } from './audio.js'

function storage(kind, key, value) {
  try {
    const store = window[kind]
    const k = 'childhood.' + key
    if (value !== undefined) store.setItem(k, JSON.stringify(value))
    return JSON.parse(store.getItem(k))
  } catch { return null }
}
const local = (k, v) => storage('localStorage', k, v)
const session = (k, v) => storage('sessionStorage', k, v)

class Game {
  constructor() {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    this.settings = { music: 35, effects: 65, sound: true, shake: !reduced, particles: !reduced, names: false, ...local('settings') }
    this.audio = new AudioEngine(this.settings)
    this.ui = new HUD(this)
    this.panels = new Panels(this)
    this.renderer = new Renderer($('#scene'), $('#minimap'), this)
    this.controls = new Controls(this)
    this.options()
    this.entry = new Entry(this, local('name'), session('guest') || local('token'))
    this.online = []
    this.lastZone = -1
    this.retries = 0
    this.assets = Promise.all(['meadow', 'creatures', 'terrain', 'hero', 'ranger', 'icons', 'cottage', 'scenery'].map(load))
      .catch(() => false)
    const revision = document.body.dataset.revision
    if (revision) {
      const check = async () => {
        if (document.hidden || !$('#refresh').hidden) return
        try {
          const response = await fetch('/version.json', { cache: 'no-store' })
          const { commit } = await response.json()
          if (commit && commit !== revision) $('#refresh').hidden = false
        } catch { /* A transient deployment must never interrupt combat. */ }
      }
      setInterval(check, 45000)
      document.addEventListener('visibilitychange', check)
      $('#refresh').onclick = () => location.reload()
    }
    setInterval(() => this.send('ping', { t: performance.now() }), 5000)
    $('#retry').onclick = () => location.reload()
  }

  send(type, payload = {}) {
    if (this.socket?.readyState !== WebSocket.OPEN) return
    const msg = { ...payload, type }
    if (this.ready) this.renderer.input(msg)
    this.socket.send(JSON.stringify(msg))
  }

  prefetch() {
    const q = this.profile
    const zone = chapters[q.cleared]?.zone
    if (zone == null || zone === q.zone || this.prefetched === zone) return
    this.prefetched = zone
    for (const name of areaArt(stages[zone])) load(name).catch(() => {})
  }

  async travel(zone) {
    const socket = this.socket
    const request = this.travelRequest = {}
    const hint = setTimeout(() => this.ui.toast('正在准备 ' + stages[zone].name + '…', 10), 300)
    try {
      await Promise.all(areaArt(stages[zone]).map(load))
      if (this.ready && socket === this.socket && request === this.travelRequest) {
        this.controls.stop()
        this.send('travel', { zone })
      }
    } catch {
      this.ui.toast('场景加载失败，请重试。')
    } finally { clearTimeout(hint) }
  }

  connect(credentials) {
    const url = new URL('/gateway', location.href)
    url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
    const ws = new WebSocket(url)
    this.socket = ws
    ws.onopen = () => {
      this.send('hello', { ...credentials, protocol: 4, compact: 1 })
      credentials = null
    }
    ws.onmessage = event => {
      if (ws === this.socket) this.receive(unpack(JSON.parse(event.data), this.profile))
    }
    ws.onclose = e => {
      if (ws !== this.socket) return
      this.ready = false
      this.controls.stop()
      if (e.code === 4001) return this.signOut('此角色已在另一台设备登录。')
      if (e.code === 4002) return this.signOut()
      if (!this.token) return this.entry.error('无法连接到世界，请重试。')
      $('#curtain').classList.add('disconnect')
      this.error('与童年世界断开，正在重新连接…')
      setTimeout(() => this.connect({ mode: 'resume', name: this.profile.name, token: this.token }),
        Math.min(6000, 650 * 1.6 ** this.retries++))
    }
  }

  signOut(message) {
    const wasPlaying = !!this.token
    this.ready = false
    this.socket = null
    this.token = null
    if (wasPlaying) {
      // The network can be congested when another device takes over. Never
      // block the sign-out message on a reload of the artwork and modules.
      this.id = this.profile = this.renderer.next = this.renderer.self = null
      this.online = []
      this.ui.logs = []
      this.ui.setChat(false)
      this.panels.close()
      this.renderer.lastSlash = -2000
      this.renderer.combo = 0
      this.renderer.snapshots.frames = []
      this.renderer.snapshots.events = []
      this.renderer.prediction.p = null
      this.renderer.prediction.pending = []
      $('#panel-body').replaceChildren()
      $('#toasts').replaceChildren()
      $('#hud').hidden = $('#tooltip').hidden = $('#curtain').hidden = true
      $('#curtain').classList.remove('disconnect')
      $('#entry').hidden = false
      $('#login-name').value = local('name') || ''
      this.entry.resetButton()
      this.entry.mode('login')
      this.entry.refreshPopulation()
    }
    if (message) this.entry.error(message)
  }

  error(text) {
    put($('.loading p'), text)
    $('#curtain').hidden = false
    $('#retry').hidden = false
  }

  options() {
    local('settings', this.settings)
    this.audio.update()
    $('#sound use').setAttribute('href', this.settings.sound ? '#volume' : '#mute')
    $('#sound').setAttribute('aria-pressed', String(this.settings.sound))
  }

  async welcome(data) {
    const ws = this.socket
    this.id = data.id
    this.token = data.token
    local('name', data.profile.name)
    if (this.entry.legacy && this.entry.register && $('#inherit').checked) {
      local('token', null)
      session('guest', null)
      this.entry.legacy = null
      $('.inherit').hidden = true
    }
    $('#password').value = ''
    $('#entry').hidden = true
    $('#curtain').hidden = false
    this.profile = data.profile
    this.ui.profile(this.profile)
    this.ui.log('系统', this.retries ? '已重新连接到童年世界。' : '欢迎来到「童年」世界！')
    this.lastZone = this.profile.zone
    this.retries = 0
    this.latency = null
    this.send('ping', { t: performance.now() })
    this.renderer.recenter = true
    try {
      const stage = stages[this.profile.zone]
      const needed = [...areaArt(stage), 'wildlife', 'abilities', 'supplies']
      const [assets] = await Promise.all([this.assets, ...needed.map(load)])
      if (this.socket !== ws || ws.readyState !== WebSocket.OPEN) return
      if (!assets) return this.error('素材加载失败，请刷新页面重试。')
      this.ready = true
      $('#hud').hidden = false
      this.renderer.resize()
      $('#curtain').hidden = true
      $('#retry').hidden = true
      for (const name of ['run','jump','strike','ranger-run','ranger-jump','ranger-strike']) load(name).catch(() => {})
      this.prefetch()
    } catch { this.error('地图加载失败，请刷新重试。') }
  }

  receive(data) {
    switch (data.type) {
      case 'denied': this.signOut(data.text); break
      case 'welcome': this.welcome(data); break
      case 'roster':
        this.online = data.online
        put($('#online'), data.online.length + ' 人在线')
        if (this.panels.name === 'online') this.panels.render()
        break
      case 'profile':
        this.profile = data.profile
        this.prefetch()
        this.ui.profile(data.profile)
        if (this.lastZone !== data.profile.zone) {
          this.lastZone = data.profile.zone
          this.audio.play('travel')
          this.panels.close()
          const stage = stages[this.lastZone]
          this.ui.toast('抵达 ' + stage.name, 10)
          this.ui.log('地图', stage.name + (stage.safe ? ' · 安全区，自动恢复' : ' · Lv.' + stage.min + (stage.max === stage.min ? '' : '–' + stage.max)))
        }
        if (['quest','bag','map'].includes(this.panels.name)) this.panels.render()
        break
      case 'renamed': local('name', data.name); this.panels.close(); this.ui.toast('名字已更新为 ' + data.name); break
      case 'frame': this.renderer.frame(data); break
      case 'drops':
        if (this.renderer.next?.zone === data.zone) this.renderer.drops = data.items
        break
      case 'picked':
        this.renderer.collect(data.items)
        this.ui.picked(data.items)
        break
      case 'reward': this.ui.reward(data); break
      case 'chat':
        this.ui.log(data.name, data.text, 'talk')
        this.renderer.event(data)
        break
      case 'notice': this.ui.toast(data.text); break
      case 'pong':
        this.latency = Math.max(0, Math.round(performance.now() - data.t))
        $('.signal').title = '往返延迟 ' + this.latency + ' ms'
        break
      case 'act':
      case 'hit':
      case 'hurt':
      case 'level':
      case 'spell':
        this.renderer.event(data)
        break
    }
  }

  paint(me, frame, time) { this.ui.paint(me, frame, time) }
}

new Game()
