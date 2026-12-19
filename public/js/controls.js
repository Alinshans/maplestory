import { $, $$ } from './hud.js'
import { BOSS } from './content.js'

import { defaultKeys, keyLabel, resolveKey, swapKey, validBindings } from './keymap.js'

const shortcuts = ['map', 'quest', 'bag', 'online', 'profile', 'help']
const motion = ['left', 'right', 'up', 'down', 'slash']

export class Controls {
  down = new Map()
  keys = defaultKeys

  key(action) { return keyLabel(this.keys[action]) }

  configure(keys) {
    const next = validBindings(keys) ? keys : defaultKeys
    if (Object.keys(next).some(action => next[action] !== this.keys[action])) this.keys = next
  }

  rebind(action, code) {
    const next = action ? swapKey(this.keys, action, code) : { ...defaultKeys }
    if (!next) return this.game.ui.toast('请选择字母、数字、方向键或常用功能键。')
    this.keys = next
    this.listening = null
    this.game.ui.showKeys()
    this.game.panels.render()
    this.game.send('bindings', { keys: next })
  }


  constructor(game) {
    this.game = game
    const unlock = () => game.audio.resume()
    window.addEventListener('pointerdown', unlock, true)
    window.addEventListener('keydown', e => {
      unlock()
      if (e.isComposing || e.metaKey || !game.ready) return
      if (this.listening && game.panels.name === 'keys') {
        e.preventDefault()
        if (e.code === 'Escape') {
          this.listening = null
          game.panels.render()
        } else if (!e.repeat) this.rebind(this.listening, e.code)
        return
      }
      const typing = e.target.matches('input, textarea')
      if (e.key === 'Escape') {
        if (game.ui.chat) game.ui.setChat(false)
        else if (game.panels.name) game.panels.close()
        else game.panels.open('settings')
        return
      }
      if (typing || e.repeat) return
      const key = resolveKey(this.keys, e.code)
      if (!key || e.ctrlKey && !e.code.startsWith('Control')) return
      if (shortcuts.includes(key)) {
        e.preventDefault()
        game.panels.open(key)
        return
      }
      if (key === 'interact') {
        e.preventDefault()
        game.panels.interact()
        return
      }
      if (game.panels.name) return
      e.preventDefault()
      if (key === 'chat') game.ui.setChat(true)
      else this.press(key, e.code)
    })
    window.addEventListener('keyup', e => this.release(e.code))
    window.addEventListener('blur', () => this.stop())
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.stop() })
    for (const el of $$('[data-control],[data-skill]')) {
      const key = el.dataset.skill || el.dataset.control
      el.addEventListener('pointerdown', e => {
        if (e.button !== 0) return
        e.preventDefault()
        el.setPointerCapture(e.pointerId)
        this.press(key, e.pointerId)
      })
      for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
        el.addEventListener(event, e => this.release(e.pointerId))
      }
      el.onclick = e => {
        if (!e.detail && !e.pointerType) {
          this.press(key, 'keyboard')
          this.release('keyboard')
        }
      }
      el.oncontextmenu = event => event.preventDefault()
    }
    const canvas = $('#scene')
    canvas.addEventListener('pointermove', e => {
      const focus = game.renderer.at(e.clientX, e.clientY)
      if (!focus) return
      canvas.style.cursor = focus.kind === 'walk' ? 'default' : 'pointer'
      game.renderer.focus = focus
    })
    canvas.addEventListener('pointerleave', () => { game.renderer.focus = null })
    canvas.addEventListener('pointerdown', e => {
      if (game.ui.chat) { game.ui.setChat(false); return }
      if (!game.ready || e.button !== 0) return
      const target = game.renderer.at(e.clientX, e.clientY)
      if (!target) return
      const { zone, cleared } = game.profile
      if (target.kind === 'npc') game.panels.open('quest')
      else if (target.kind === 'portal') {
        if (zone < cleared && zone < BOSS) game.panels.travel(zone + 1)
        else game.panels.open('quest')
      } else {
        game.send('go', target)
        game.renderer.focus = { ...target, start: performance.now() }
      }
    })
    setInterval(() => {
      if (this.down.size && game.ready) this.send(false, true)
    }, 260)
  }

  press(key, id) {
    if (this.down.has(id) || !this.game.ready || this.game.panels.name) return
    if (this.game.ui.chat) this.game.ui.setChat(false)
    this.down.set(id, key)
    this.mark(key, true)
    if (motion.includes(key)) this.send()
    if (!motion.includes(key) || key === 'slash') this.game.send('act', { key })
  }

  release(id) {
    const key = this.down.get(id)
    if (!key) return
    this.down.delete(id)
    if (![...this.down.values()].includes(key)) this.mark(key, false)
    if (motion.includes(key)) this.send()
  }

  mark(key, on) {
    const button = $('[data-skill="' + key + '"],[data-control="' + key + '"]')
    button?.classList.toggle('pressed', on)
  }

  send(stop = false, heartbeat = false) {
    const keys = new Set(this.down.values())
    this.game.send('control', {
      dir: keys.has('right') - keys.has('left'), climb: keys.has('down') - keys.has('up'), held: keys.has('slash'), stop, heartbeat,
    })
  }

  stop() {
    for (const key of this.down.values()) this.mark(key, false)
    this.down.clear()
    this.send(true)
  }
}
