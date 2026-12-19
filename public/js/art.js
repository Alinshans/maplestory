export const art = {}
// Sprite rectangles stay in the original artboard coordinates. A client
// with a previously cached, higher-density WebP can use the same layout.
const boardWidths = { hero: 1254, creatures: 1254, icons: 1254, scenery: 1254, cottage: 1536 }
const frames = {
  // Source x, y, width, height in original sheets, trimmed to the feet.
  hero: [
    [29, 0, 362, 388], [438, 0, 357, 388], [857, 0, 373, 346],
    [15, 425, 379, 375], [435, 420, 375, 380], [857, 425, 383, 375],
    [5, 845, 378, 366], [416, 850, 419, 361], [845, 885, 390, 332],
  ],
  creatures: [
    [41, 22, 334, 369], [434, 78, 349, 314], [844, 4, 373, 375],
    [0, 427, 402, 341], [405, 422, 385, 350], [772, 443, 482, 328],
    [0, 788, 417, 456], [419, 830, 361, 357], [814, 796, 418, 448],
  ],
  mage: [[18, 106, 590, 586], [619, 0, 800, 692], [1420, 4, 752, 688]],
  scenery: [
    [16, 177, 379, 205], [495, 0, 267, 386], [920, 90, 290, 292],
    [0, 392, 418, 400], [419, 390, 427, 405], [848, 456, 406, 326],
    [3, 871, 407, 341], [420, 819, 379, 394], [800, 794, 454, 419],
  ],
  terrain: [[12, 55, 1510, 256], [40, 407, 1455, 283], [47, 731, 664, 250], [819, 722, 669, 259]],
  stone: [[11, 94, 1514, 220], [78, 435, 1380, 237], [55, 755, 640, 237], [840, 754, 640, 236]],
  cottage: [[0, 0, 1536, 977]],
  icons: Array.from({ length: 16 }, (_, i) => [i % 4 * 313.5, Math.floor(i / 4) * 313.5, 313.5, 313.5]),
}

export function load(name) {
  if (art[name]) return art[name].decode()
  const image = new Image()
  image.src = '/art/' + name + '.webp'
  art[name] = image
  return image.decode().catch(err => { delete art[name]; throw err })
}

export function sprite(ctx, name, index, x, y, height, flip = false, width) {
  const sheet = art[name]
  if (!sheet?.naturalWidth) return
  const [sx, sy, sw, sh] = frames[name][index]
  width ??= height * sw / sh
  if (flip) {
    ctx.save()
    ctx.scale(-1, 1)
    x = -x
  }
  const ratio = sheet.naturalWidth / (boardWidths[name] ?? sheet.naturalWidth)
  ctx.drawImage(sheet, sx * ratio, sy * ratio, sw * ratio, sh * ratio, x - width / 2, y - height, width, height)
  if (flip) ctx.restore()
}

// UI icons use the same art as in-world effects. CSS percentages are
// calculated relative to the remaining area after scaling the sheet.
export function icon(id, name = 'icons') {
  const [x, y, w, h] = frames[name][id]
  const dim = Math.max(w, h)
  const size = 1254 / dim * 100
  const pos = (v, len) => (v - (dim - len) / 2) / (1254 - dim) * 100
  return '<i aria-hidden="true" class="sprite ' + name + '" style="background-size:' + size + '%;background-position:' +
    pos(x, w) + '% ' + pos(y, h) + '%"></i>'
}
