import { signIn } from './signin.js'
import { test, expect } from '@playwright/test'

// Exercise the normal WebSocket, controls and renderer. Delay the two ends
// of the wire in the browser only. Keep message order, including bursts.
async function instrument(page) {
  await page.goto('/')
  await signIn(page)
  await expect(page.locator('#hud')).toBeVisible()
  await page.evaluate(async () => {
    const { Renderer } = await import('/js/renderer.js')
    const { SnapshotBuffer } = await import('/js/netcode.js')
    const originalDraw = Renderer.prototype.draw
    const originalSample = SnapshotBuffer.prototype.sample
    let configured = false, keyTime, playback
    window.samples = []
    window.addEventListener('keydown', e => {
      if (e.code === 'ArrowRight' && !e.repeat) keyTime = performance.now()
    }, true)
    SnapshotBuffer.prototype.sample = function (...args) {
      playback = originalSample.apply(this, args)
      return playback
    }
    Renderer.prototype.draw = function (now) {
      const start = performance.now()
      const { game } = this
      if (!configured) {
        configured = true
        const send = game.socket.send.bind(game.socket)
        const receive = game.receive.bind(game)
        let nextAt = 0, n = 0
        game.socket.send = bytes => setTimeout(() => send(bytes), 125)
        game.receive = data => {
          const jitter = [0, 30, 75, 0, 0, 60, 45, 0][n++ % 8]
          nextAt = Math.max(performance.now() + 125 + jitter, nextAt)
          setTimeout(() => receive(data), Math.max(0, nextAt - performance.now()))
        }
      }
      originalDraw.call(this, now)
      const peer = playback?.players.find(p => p.id !== game.id)
      if (peer) window.samples.push({
        at: performance.timeOrigin + start, frame: now, key: keyTime == null ? null : performance.timeOrigin + keyTime,
        x: this.displayed.x, server: this.self.x, peer: peer.x,
      })
    }
  })
}

function metrics(samples, field, key) {
  const initial = samples[0][field]
  const start = samples.find(row => row[field] > initial)
  const moving = samples.filter(row => row.at > start.at + 100 && row.at < start.at + 2200)
  const intervals = moving.slice(1).map((row, i) => row.frame - moving[i].frame).sort((a, b) => a - b)
  const steps = moving.slice(1).map((row, i) => row[field] - moving[i][field])
  return {
    frames: moving.length,
    fps: Math.round(1000 * intervals.length / (moving.at(-1).frame - moving[0].frame)),
    p95ms: +intervals[Math.floor(intervals.length * 0.95)].toFixed(1),
    stalls: steps.filter(dx => dx <= 0).length,
    finalX: +samples.at(-1)[field].toFixed(2),
    firstMove: +(start.at - key).toFixed(1),
  }
}

test('local input responds before the server and remote motion is continuous on a jittery link', async ({ browser }) => {
  const runner = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })
  const watcher = await browser.newPage({ viewport: { width: 960, height: 600 } })
  try {
    await Promise.all([instrument(runner), instrument(watcher)])
    await expect(runner.locator('#online')).toHaveText('2 人在线')
    await runner.waitForTimeout(1000)
    await runner.keyboard.down('ArrowRight')
    await runner.waitForTimeout(2550)
    await runner.keyboard.up('ArrowRight')
    await runner.waitForTimeout(1100)
    const self = await runner.evaluate(() => window.samples)
    const other = await watcher.evaluate(() => window.samples)
    const key = self.at(-1).key
    const local = metrics(self, 'x', key)
    const remote = metrics(other, 'peer', key)
    const confirmation = +(self.find(row => row.server > self[0].server).at - key).toFixed(1)
    console.log({ local, remote, confirmation })
    // Avoid a hard frame-rate threshold dependent on CI hardware / display.
    expect(local.firstMove).toBeLessThan(confirmation)
    expect(confirmation).toBeGreaterThanOrEqual(240)
    expect(local.stalls).toBe(0)
    expect(remote.stalls).toBe(0)
    expect(Math.abs(local.finalX - self.at(-1).server)).toBeLessThan(1)
    expect(Math.abs(remote.finalX - local.finalX)).toBeLessThan(1)
    await runner.keyboard.press('Escape')
    await expect(runner.locator('#fps')).toContainText('FPS')
    await expect(runner.locator('#rtt')).toContainText('ms')
    await expect(runner.locator('#buffer')).toContainText('ms')
  } finally {
    await Promise.all([runner.close(), watcher.close()])
  }
})
