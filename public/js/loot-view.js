import { sprite } from './art.js'
import { lootIcon } from './gear-panel.js'
import { ellipse, glow, plaque, sparkle } from './drawing.js'
import { qualityColors } from './equipment.js'

export function drawLoot(c, renderer, me, now) {
  const { drops, collected, serverTime, game, focus, view } = renderer
  const t = now / 1000
  for (const d of drops) {
    if (d.x < view.left - 64 || d.x > view.left + view.w + 64) continue
    const age = Math.max(0, serverTime - d.at)
    if (age > 86 && Math.floor(age * 7) % 2) continue
    const k = Math.min(1, age / 0.42)
    const x = d.from + (d.x - d.from) * k
    const drift = Math.sin(t * 3 + d.id * 0.56)
    const y = d.y - 4 - Math.sin(k * Math.PI) * 74 + 2 * drift
    const gear = d.kind === 'gear'
    const info = lootIcon(d, game.profile)
    const color = gear ? qualityColors[d.item.grade] : '#ffdb72'
    ellipse(c, x, d.y, 12, 3, '#11152d76')
    if (gear) {
      glow(c, x, y - 13, 32, color + 'c9')
      sparkle(c, x + 13, y - 28 - 5 * drift, 5, color)
    }
    sprite(c, info.sheet, info.icon, x, y, gear ? 32 : 24)
    if (focus?.drop === d.id) plaque(c, info.name + (d.amount > 1 ? ' × ' + d.amount : ''), x, y - 48, color)
  }
  renderer.collected = collected.filter(d => {
    const k = Math.max(0, (now - d.time) / 270)
    if (k >= 1) return false
    const x = d.x + (me.x - d.x) * k
    const y = d.y + (me.y - 35 - d.y) * k - Math.sin(k * Math.PI) * 43
    const info = lootIcon(d, game.profile)
    c.globalAlpha = Math.min(1, (1 - k) * 3.5)
    sprite(c, info.sheet, info.icon, x, y, 26 * (1 - 0.6 * k))
    c.globalAlpha = 1
    return true
  })
}
