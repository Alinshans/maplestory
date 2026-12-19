import { $, $$, put } from './hud.js'
import { jobs } from './jobs.js'
import { icon, jobSheet } from './art.js'

export class Entry {
  constructor(game, name, legacy) {
    this.game = game
    this.legacy = legacy
    this.look = 0
    this.job = 0
    $('#login-name').value = name || ''
    $('.inherit').hidden = !legacy
    for (const button of $$('[data-entry]')) button.onclick = () => this.mode(button.dataset.entry)
    this.mode(legacy && !name ? 'register' : 'login')
    for (const button of $$('[data-look]')) button.onclick = () => {
      this.look = Number(button.dataset.look)
      this.preview()
      for (const b of $$('[data-look]')) b.setAttribute('aria-pressed', String(b === button))
    }
    $('#job-list').innerHTML = jobs.map((job, i) =>
      '<button type="button" data-job="' + i + '">' + icon(i, 'abilities') + job.name + '</button>').join('')
    for (const button of $$('[data-job]')) button.onclick = () => this.choose(Number(button.dataset.job))
    this.choose(0)
    $('#show-password').onclick = () => this.reveal($('#password').type === 'password')
    $('#login-form').onsubmit = e => {
      e.preventDefault()
      if ($('#enter-world').disabled) return
      const name = $('#login-name').value.trim().normalize('NFC')
      if (!/^[\p{L}\p{N}_]{1,10}$/u.test(name)) return this.error('角色名限 1–10 个汉字、字母、数字或下划线。')
      const password = $('#password').value
      if ([...password].length < 8) return this.error('请使用至少 8 个字符的密码。')
      $('#enter-world').disabled = true
      $('#entry-error').hidden = true
      put($('#enter-world'), '正在连接童年…')
      this.reveal(false)
      this.game.connect({ name, password, mode: this.register ? 'register' : 'login',
        job: this.job, look: this.look, legacy: this.register && $('#inherit').checked ? this.legacy : undefined })
    }
    this.refreshPopulation()
  }

  refreshPopulation() {
    fetch('/health', { cache: 'no-store' }).then(r => r.json()).then(info => {
      put($('#world-count'), info.online + ' 人在线')
    }).catch(() => {})
  }

  mode(mode) {
    if ($('#enter-world').disabled) return
    this.register = mode === 'register'
    this.preview()
    $('#entry').dataset.mode = mode
    $('#creation').hidden = !this.register
    $('#password').value = ''
    $('#password').autocomplete = this.register ? 'new-password' : 'current-password'
    $('#password').placeholder = this.register ? '设置密码，至少 8 个字符' : '请输入密码'
    $('#entry-error').hidden = true
    for (const button of $$('[data-entry]')) button.setAttribute('aria-pressed', String(mode === button.dataset.entry))
    this.resetButton()
    this.reveal(false)
    put($('#entry-note'), this.register ? '一个账号对应一个角色，请记好角色名和密码' : '用角色名和密码在不同设备上继续冒险')
  }

  reveal(open) {
    $('#password').type = open ? 'text' : 'password'
    $('#show-password').setAttribute('aria-pressed', String(open))
    put($('#show-password'), open ? '隐藏' : '显示')
  }

  choose(id) {
    this.job = id
    this.preview()
    put($('#job-role'), jobs[id].role)
    put($('#job-info'), jobs[id].description)
    for (const button of $$('[data-job]')) button.setAttribute('aria-pressed', String(Number(button.dataset.job) === id))
  }

  preview() {
    const sheet = this.register && jobSheet(this)
    for (const [i, actor] of $$('.entry-sky .adventurer, .entry-sky .companion-art').entries()) {
      const active = sheet && i === this.look
      actor.style.backgroundImage = active ? 'url(/art/' + sheet + '.webp)' : ''
      actor.style.backgroundSize = active ? '400%' : ''
    }
  }

  resetButton() {
    $('#enter-world').disabled = false
    put($('#enter-world'), this.register ? '创建并进入世界' : '进入世界')
  }

  error(message) {
    this.resetButton()
    $('#curtain').hidden = true
    $('#entry').hidden = false
    $('#entry-error').hidden = false
    put($('#entry-error'), message)
  }
}
