export const TAU = Math.PI * 2
export const font = 'system-ui, "PingFang SC", "Microsoft YaHei", sans-serif'

export function ellipse(c, x, y, w, h, color) {
  c.fillStyle = color
  c.beginPath()
  c.ellipse(x, y, Math.max(0, w), Math.max(0, h), 0, 0, TAU)
  c.fill()
}

export function box(c, x, y, w, h, r, fill, stroke, line = 1) {
  c.beginPath()
  c.roundRect(x, y, w, h, r)
  if (fill) {
    c.fillStyle = fill
    c.fill()
  }
  if (stroke) {
    c.strokeStyle = stroke
    c.lineWidth = line
    c.stroke()
  }
}

export function label(c, text, x, y, size, color = 'white', stroke = '#251e29', weight = 700) {
  c.font = weight + ' ' + size + 'px ' + font
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.lineJoin = 'round'
  if (stroke) {
    c.lineWidth = Math.max(2, size / 5)
    c.strokeStyle = stroke
    c.strokeText(text, x, y)
  }
  c.fillStyle = color
  c.fillText(text, x, y)
}

export function plaque(c, text, x, y, color = '#fff', bg = 'rgba(16,26,44,.84)', size = 13) {
  c.font = 'bold ' + size + 'px ' + font
  const w = c.measureText(text).width + 17
  box(c, x - w / 2, y - (size + 8) / 2, w, size + 8, 5, bg, '#ffffff47')
  label(c, text, x, y + 0.5, size, color, null)
}

export function sparkle(c, x, y, r, fill) {
  c.fillStyle = fill
  c.beginPath()
  c.moveTo(x, y - r)
  c.lineTo(x + r * 0.21, y - r * 0.22)
  c.lineTo(x + r * 0.76, y)
  c.lineTo(x + r * 0.21, y + r * 0.22)
  c.lineTo(x, y + r)
  c.lineTo(x - r * 0.21, y + r * 0.22)
  c.lineTo(x - r * 0.76, y)
  c.lineTo(x - r * 0.21, y - r * 0.22)
  c.fill()
}

export function glow(c, x, y, radius, color) {
  const paint = c.createRadialGradient(x, y, 0, x, y, radius)
  paint.addColorStop(0, color)
  paint.addColorStop(1, color.slice(0, 7) + '00')
  c.fillStyle = paint
  c.fillRect(x - radius, y - radius, radius * 2, radius * 2)
}
