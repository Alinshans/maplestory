import { art, frameHeight, jobSheet, sprite } from './art.js'

const strikeOffset = [-4, -5, -1, 5, 6, 4, 1, -3]
const runLift = [1, 0, 0, 8, 5, 0, 0, 3]
const jumpLift = [0, 0, 6, 9, 5, 0, 0, 0]
const flight = [2, 3, 4, 5, 5, 6, 6, 7]
const strideLift = [1, 0, 1, 3, 1, 0, 1, 3]
const release = [0, 34, 65, 91, 122, 163, 211, 268]
const jumpIndex = v => v < -620 ? 0 : v < -405 ? 1 : v < -135 ? 2 :
  v < 130 ? 3 : v < 350 ? 4 : v < 560 ? 5 : 6

// Every actor has an independent animation phase. Distance drives the feet,
// vertical speed drives the jump, and a landing always has a recovery pose.
export class Animation {
  stride = 0
  landUntil = 0

  pose(p, now, attackStart) {
    const gap = now - this.lastTime
    const continuous = gap > 0 && gap < 200
    const dx = continuous ? p.x - this.x : 0
    const dy = continuous ? p.y - this.y : 0
    const airborne = p.air && !p.ladder
    if (this.air && !airborne && !p.ladder && continuous) this.landUntil = now + 75
    this.x = p.x
    this.y = p.y
    this.lastTime = now
    this.air = airborne
    if (p.moving && !airborne) this.stride += Math.min(40, Math.abs(p.ladder ? dy : dx))
    else if (!p.moving) this.stride = 0

    const elapsed = Math.max(0, now - attackStart)
    let name = 'hero', index = 0, lift = 0, h = 90, offset = -3
    if (p.dead) {
      index = 8
      h = 76
    } else if (p.dash) {
      name = 'run'
      index = 3
      lift = 4
    } else if (elapsed < 335) {
      name = 'strike'
      index = Math.min(7, Math.floor(elapsed / 42))
      offset = strikeOffset[index]
    } else if (airborne || now < this.landUntil) {
      name = 'jump'
      index = airborne ? jumpIndex(p.vy ?? (continuous ? dy * 1000 / gap : 0)) : 7
      lift = jumpLift[index]
    } else if (p.moving || p.ladder) {
      name = 'run'
      index = Math.floor(this.stride / 16) % 8
      lift = runLift[index]
    } else if (now % 3800 < 135) index = 1
    const sheet = jobSheet(p)
    if (sheet && art[sheet]?.complete && art[sheet].naturalWidth) {
      if (p.dead) index = 7
      else if (name === 'run') {
        lift = p.dash ? 4 : strideLift[index]
        index += 8
      } else if (name === 'jump') index = flight[index]
      else if (name === 'strike') {
        index = release.findLastIndex(ms => elapsed >= ms)
        offset = [-3, -3, -2, 2, 3, 2, -2, -3][index]
        index += 16
      }
      const height = 90 * frameHeight(sheet,index) / frameHeight(sheet,0)
      return { name: sheet, index, h: height, offset: offset - (p.look ? 2 : 0), lift }
    }
    if (name !== 'hero') {
      if (art[name]?.complete && art[name].naturalWidth) {
        // A shorter silhouette has bent legs. Keep the pixel scale constant.
        h = frameHeight(name, index) * 0.233
      } else {
        index = name === 'jump' ? 2 : name === 'strike' ? (index < 3 ? 6 : 7) : 3 + (index % 3)
        name = 'hero'
        h = 84
      }
    }
    if (p.look) {
      const alt = name === 'hero' ? 'ranger' : 'ranger-' + name
      if (art[alt]?.complete && art[alt]?.naturalWidth) {
        name = alt
        h = frameHeight(alt, index) * 0.23
        offset -= 2
      }
    }
    return { name, index, h, offset, lift }
  }
}

export function drawActor(c, p, pose, opacity) {
  const { name, index, offset, lift, h } = pose
  const flip = p.dir === -1
  const x = p.x + offset * p.dir
  if (p.dash) {
    for (let i = 3; i > 0; i--) {
      c.globalAlpha = opacity * 0.45 / i
      sprite(c, name, index, x - i * p.dir * 31, p.y - lift, h, flip)
    }
  }
  c.globalAlpha = p.dead ? 0.55 : opacity
  sprite(c, name, index, x, p.y - lift, h, flip)
  c.globalAlpha = 1
}
