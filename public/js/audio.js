// Original looping two-part score. Each step is an eighth note.
// Negative entries leave space for a chime to ring out.
const themes = [
  [76,-1,79,81,-1,79,76,74, 72,-1,67,-1,69,-1,71,72, 74,-1,76,79,74,-1,71,67, 69,-1,-1,-1,-1,-1,67,72,
    76,79,84,-1,83,79,76,-1, 81,-1,79,76,77,-1,76,72, 74,-1,71,67,69,71,74,79, 76,-1,-1,74,72,-1,-1,-1],
  [69,-1,76,-1,74,72,71,-1, 67,-1,74,76,-1,79,76,74, 72,-1,69,67,65,-1,69,72, 71,-1,-1,-1,67,-1,-1,-1,
    69,-1,71,72,76,79,81,-1, 79,76,74,-1,67,-1,74,71, 72,-1,69,65,64,-1,65,69, 71,-1,-1,67,69,-1,-1,-1],
]
const chords = [
  [[48,55,60,64],[41,48,53,57],[43,50,55,59],[45,52,57,60],[48,55,60,64],[41,48,53,57],[43,50,55,59],[48,55,60,64]],
  [[45,52,57,60],[43,50,55,59],[41,48,53,57],[40,47,52,56],[45,52,57,60],[43,50,55,59],[41,48,53,57],[40,47,52,56]],
]
const hz = note => 440 * 2 ** ((note - 69) / 12)

export class AudioEngine {
  constructor(settings) {
    this.settings = settings
    this.zone = 0
    this.n = 0
    this.next = 0
    // Opening the audio device can block the main thread for hundreds of
    // milliseconds on a cold start. Do it while loading, never on a first jump.
    if (this.settings.sound) this.prepare()
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.ctx?.suspend()
      else if (this.unlocked) this.resume()
    })
  }

  prepare() {
    if (this.ctx || !window.AudioContext) return
    try {
      this.ctx = new AudioContext()
      this.music = this.ctx.createGain()
      this.sfx = this.ctx.createGain()
      this.music.connect(this.ctx.destination)
      this.sfx.connect(this.ctx.destination)
      this.next = this.ctx.currentTime + 0.1
      this.update()
      if (this.ctx.state === 'running') this.ctx.suspend().catch(() => {})
      setInterval(() => this.schedule(), 90)
    } catch { this.ctx = null }
  }

  resume() {
    if (!this.settings.sound || document.hidden) return
    if (!this.ctx) this.prepare()
    if (!this.ctx) return
    this.unlocked = true
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {})
  }

  update() {
    if (!this.ctx) return
    const { sound, music, effects } = this.settings
    this.music.gain.setTargetAtTime(sound ? music / 220 : 0, this.ctx.currentTime, 0.02)
    this.sfx.gain.setTargetAtTime(sound ? effects / 140 : 0, this.ctx.currentTime, 0.02)
  }

  tone(bus, time, pitch, duration, volume, type = 'sine', endPitch = pitch) {
    const source = this.ctx.createOscillator()
    const volumeNode = this.ctx.createGain()
    source.type = type
    source.frequency.setValueAtTime(hz(pitch), time)
    if (pitch !== endPitch) source.frequency.exponentialRampToValueAtTime(hz(endPitch), time + duration)
    volumeNode.gain.setValueAtTime(0.0001, time)
    volumeNode.gain.exponentialRampToValueAtTime(volume, time + Math.min(0.017, duration / 8))
    volumeNode.gain.exponentialRampToValueAtTime(0.0001, time + duration)
    source.connect(volumeNode)
    volumeNode.connect(bus)
    source.start(time)
    source.stop(time + duration + 0.03)
  }

  schedule() {
    if (!this.unlocked || this.ctx.state !== 'running' || !this.settings.sound || !this.settings.music) return
    const time = this.ctx.currentTime
    const mode = this.zone >= 2 ? 1 : 0
    const shift = [0, 5, 3, -2, -5][this.zone]
    this.next = Math.max(time + 0.01, this.next)
    while (this.next < time + 0.24) {
      const chord = chords[mode][Math.floor(this.n / 8)]
      const note = themes[mode][this.n]
      const beat = this.n % 8
      const interval = [0.31,0.275,0.365,0.31,0.202][this.zone]
      const arp = [0,1,2,3,1,2,3,2][beat]
      this.tone(this.music, this.next, chord[arp] + shift, interval * 4.3, beat === 0 ? 0.16 : 0.07, 'triangle')
      if (note > 0) {
        this.tone(this.music, this.next, note + shift, 1.2, 0.12)
        this.tone(this.music, this.next, note + shift + 12, 0.45, 0.024)
        this.tone(this.music, this.next + 0.22, note + shift, 0.97, 0.023)
      }
      if (this.zone === 4 && beat % 2 === 0) this.tone(this.music, this.next, 48, 0.26, 0.22, 'sine', 23)
      this.n = (this.n + 1) % 64
      this.next += interval
    }
  }

  play(key) {
    if (!this.ctx || !this.settings.sound || !this.settings.effects || document.hidden) return
    const t = this.ctx.currentTime
    const sequence = {
      jump: [[56,0.17,0.085,'triangle',75]],
      slash: [[67,0.105,0.062,'triangle',28]],
      hit: [[58,0.09,0.07,'triangle',38]],
      hurt: [[52,0.2,0.125,'sawtooth',28]],
      gale: [[52,0.32,0.09,'triangle',87],[79,0.32,0.06,'sine',48]],
      meteor: [[80,0.38,0.09,'triangle',31],[49,0.42,0.15,'sine',24]],
      dash: [[63,0.13,0.087,'triangle',89]],
      special: [[57,0.26,0.096,'triangle',87],[80,0.19,0.036,'triangle',61]],
      guard: [[74,0.42,0.08,'sine',79],[81,0.55,0.05,'sine',84]],
      heal: [[72,0.28,0.065],[76,0.33,0.065],[79,0.48,0.06]],
      nova: [[52,0.37,0.096,'triangle',93],[86,0.55,0.08,'triangle',35],[43,0.7,0.11,'sine',22]],
      spell: [[45,0.45,0.15,'triangle',28]],
    }[key]
    if (sequence) sequence.forEach((args, i) => this.tone(this.sfx, t + i * 0.14, ...args))
    else {
      const notes = {
        pickup: [88,96], level: [72,76,79,84], success: [67,72,76,79,84,88,91],
        ui: [77], potion: [71,76], ether: [72,79], travel: [79,83,86,91],
      }[key]
      notes?.forEach((note, i) => this.tone(this.sfx, t + i * 0.077, note, key === 'ui' ? 0.13 : 0.56, 0.073))
    }
  }
}
