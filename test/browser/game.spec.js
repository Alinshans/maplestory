import { chapters, stages, BOSS } from '../../public/js/atlas.js'
import { signIn, traveler } from './signin.js'
import { test, expect } from '@playwright/test'

const accounts = new WeakMap()
async function enter(page) {
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('response', response => {
    if (response.status() >= 400) errors.push(response.status() + ' ' + response.url())
  })
  await page.goto('/')
  accounts.set(page, await signIn(page))
  await expect(page.locator('#hud')).toBeVisible()
  await expect(page.locator('#zone-name')).toHaveText('风铃城')
  return errors
}

async function proceed(page, target) {
  await page.locator('#advance').click()
  await expect(page.locator('#panel-title')).toHaveText('主线任务')
  await page.locator('[data-action=continue]').click()
  await expect(page.locator('#zone-name')).toHaveText(target)
}

test('two browser sessions see one another, exchange chat and keep separate saves', async ({ browser, page }) => {
  const errors = await enter(page)
  const friend = await browser.newPage()
  try {
    const friendErrors = await enter(friend)
    await expect(page.locator('#online')).toHaveText('2 人在线')
    await page.keyboard.press('c')
    await page.locator('#new-name').fill('旅人甲')
    await page.locator('#rename button').click()
    accounts.get(page).name = '旅人甲'
    await expect(page.locator('#name')).toHaveText('旅人甲')
    await friend.keyboard.press('o')
    await expect(friend.locator('#panel-body')).toContainText('旅人甲')
    await friend.keyboard.press('Escape')
    await page.keyboard.press('Enter')
    await page.locator('#chat-input').fill('一起去钟楼！')
    await page.keyboard.press('Enter')
    await expect(friend.locator('#chat-log')).toContainText('一起去钟楼！')
    await proceed(page, '风铃草原')
    await page.keyboard.press('r')
    await expect(page.locator('#level')).toHaveText('Lv. 10')
    await expect(friend.locator('#level')).toHaveText('Lv. 1')
    await page.keyboard.press('b')
    await page.locator('#auto-equip').uncheck()
    await page.locator('[data-tab=supplies]').click()
    await page.locator('[data-buy=potion]').click()
    await expect(page.locator('[data-skill=potion] small')).toHaveText('15')
    await page.reload()
    await signIn(page, accounts.get(page), false)
    await expect(page.locator('#name')).toHaveText('旅人甲')
    await expect(page.locator('#level')).toHaveText('Lv. 10')
    await page.keyboard.press('b')
    await expect(page.locator('#auto-equip')).not.toBeChecked()
    expect(errors.concat(friendErrors)).toEqual([])
  } finally {
    await friend.close()
  }
})

test('mouse targeting and progression work without a keyboard', async ({ page }) => {
  const errors = await enter(page)
  await proceed(page, '风铃草原')
  await page.mouse.click(782, 495)
  await expect(page.locator('#count')).toHaveText('1 / 5')
  await page.locator('[data-skill="nova"]').click()
  await expect(page.locator('#advance')).toBeVisible()
  await proceed(page, '萤火溪谷')
  await page.locator('#menus [data-panel="map"]').click()
  await expect(page.locator('[data-focus]')).toHaveCount(23)
  await page.locator('[data-focus="22"]').click()
  await expect(page.locator('[data-zone="22"]')).toBeDisabled()
  await page.locator('[data-focus="0"]').click()
  await page.locator('[data-zone="0"]').click()
  await expect(page.locator('#zone-name')).toHaveText('风铃草原')
  expect(errors).toEqual([])
})

test('mobile touch controls, travel and settings work in both orientations', async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  try {
    const errors = await enter(page)
    await proceed(page, '风铃草原')
    await page.locator('#jump-btn').tap()
    await page.locator('[data-skill="nova"]').tap()
    await expect(page.locator('#advance')).toBeVisible()
    await page.locator('#advance').tap()
    await page.locator('[data-action="continue"]').tap()
    await expect(page.locator('#zone-name')).toHaveText('萤火溪谷')
    await page.setViewportSize({ width: 844, height: 390 })
    await page.locator('[data-panel="settings"]').tap()
    await page.locator('[data-set="sound"]').tap()
    await page.locator('.close').tap()
    await expect(page.locator('#sound')).toHaveAttribute('aria-pressed', 'false')
    await page.reload()
    await signIn(page, accounts.get(page), false)
    await expect(page.locator('#zone-name')).toHaveText('萤火溪谷')
    await expect(page.locator('#sound')).toHaveAttribute('aria-pressed', 'false')
    expect(errors).toEqual([])
  } finally { await page.close() }
})

test('HUD controls do not overlap across common viewport sizes', async ({ page }) => {
  await enter(page)
  for (const [width, height] of [[1280,720],[1024,768],[900,600],[844,390],[667,375],[390,844],[320,568],[2560,1080]]) {
    await page.setViewportSize({ width, height })
    const issues = await page.evaluate(() => {
      const rect = s => document.querySelector(s).getBoundingClientRect()
      const issues = []
      for (const s of ['#menus','#character','#hotkeys','#utilities','#tracker','#mini-wrap']) {
        const r = rect(s)
        if (r.left < -1 || r.right > innerWidth + 1 || r.top < 0 || r.bottom > innerHeight + 1) issues.push(s)
      }
      for (const [a, b] of [['#menus','#hotkeys'],['#tip','.chat-dock'],['#hotkeys','#character'],['#tip','#dock'],['#mini-wrap','#utilities'],['#tracker','#utilities'],['#advance','#dpad'],['#advance','#jump-btn']]) {
        const x = rect(a), y = rect(b)
        if (x.bottom > y.top && x.top < y.bottom && x.right > y.left && x.left < y.right) issues.push(a + ' overlaps ' + b)
      }
      return issues
    })
    expect(issues, width + ' by ' + height).toEqual([])
  }
})

test('two players clear the open world bosses and finale together using public controls', async ({ page, browser }, info) => {
  test.setTimeout(260000)
  const friend = await browser.newPage()
  const both = fn => Promise.all([page, friend].map(fn))
  const capture = name => page.screenshot({ path: info.outputPath(name + '.png') })
  try {
    const errors = await both(enter)
    await expect(page.locator('#online')).toHaveText('2 人在线')
    for (const [index, chapter] of chapters.entries()) {
      const area = stages[chapter.zone]
      await test.step(area.name, async () => {
        await both(p => proceed(p, area.name))
        if (!chapter.boss) {
          for (let sweep = 0; sweep < 5; sweep++) {
            const direction = sweep % 2 ? 'ArrowLeft' : 'ArrowRight'
            await both(p => p.keyboard.down('a'))
            await both(p => p.keyboard.down(direction))
            await both(p => p.keyboard.press('r'))
            for (let i = 0; i < 13; i++) {
              if (i % 4 === 0) await both(p => p.keyboard.press('s'))
              if (i % 5 === 0) await both(p => p.keyboard.press('d'))
              if (i % 6 === 0) await both(p => p.keyboard.press('q'))
              if (i % 10 === 8) await both(p => p.keyboard.press('2'))
              await page.waitForTimeout(420)
              if ((await both(p => p.locator('#advance').isVisible())).every(Boolean)) break
            }
            await both(p => p.keyboard.up(direction))
            await both(p => p.keyboard.up('a'))
            if ((await both(p => p.locator('#advance').isVisible())).every(Boolean)) break
          }
        } else {
          await both(p => expect(p.locator('#boss')).toBeVisible())
          await both(p => p.mouse.click(chapter.zone === BOSS ? 940 : 1230, 448))
          await both(p => expect(p.locator('#warning')).toHaveText(/震波|落雷|咒印/, { timeout: 7000 }))
          await both(p => expect(p.locator('#zone-name')).toHaveText(area.name))
          await capture('boss-' + chapter.zone)
          for (let i = 0; i < 40; i++) {
            if (i % 3 === 0) await both(p => p.keyboard.press('s'))
            if (i % 4 === 0) await both(p => p.keyboard.press('q'))
            if (i % 5 === 0) await both(p => p.keyboard.press('d'))
            if (i % 10 === 0) await both(p => p.keyboard.press('r'))
            if (i % 4 === 3) await both(p => p.keyboard.press('1'))
            if (i % 7 === 2) await both(p => p.keyboard.press('2'))
            if (i % 9 === 0) await both(p => p.keyboard.press('w'))
            await page.waitForTimeout(620)
            if ((await both(p => p.locator('#advance').isVisible())).every(Boolean)) break
          }
        }
        await both(p => expect(p.locator('#advance')).toBeVisible())
        if (index === 0) await capture('rewards')
        console.log(area.name, await page.locator('#level').innerText())
      })
    }
    await both(p => expect(p.locator('#level')).toHaveText('Lv. 100'))
    await both(p => expect(p.locator('#panel-body')).toContainText('主线通关'))
    await capture('ending')
    await page.reload()
    await signIn(page, accounts.get(page), false)
    await expect(page.locator('#advance')).toContainText('阅读结局')
    await proceed(page, '风铃城')
    expect(errors.flat()).toEqual([])
  } finally { await friend.close() }
})

test('one password-protected character follows the player between separate devices', async ({ page, browser }) => {
  const other = await browser.newPage()
  const account = { ...traveler(), job: 1, look: 1 }
  try {
    await page.goto('/')
    await expect(page.locator('#hud')).toBeHidden()
    await signIn(page, account)
    await expect(page.locator('#job')).toHaveText('射手')
    await proceed(page, '风铃草原')
    await page.keyboard.press('r')
    await expect(page.locator('#level')).toHaveText('Lv. 10')
    await other.goto('/')
    await other.locator('#login-name').fill(account.name)
    await other.locator('#password').fill('incorrect-test-password')
    await other.locator('#enter-world').click()
    await expect(other.locator('#entry-error')).toContainText('角色名或密码')
    await expect(other.locator('#hud')).toBeHidden()
    await expect(page.locator('#hud')).toBeVisible()
    await signIn(other, account, false)
    await expect(other.locator('#job')).toHaveText('射手')
    await expect(other.locator('#level')).toHaveText('Lv. 10')
    await expect(other.locator('#online')).toHaveText('1 人在线')
    await expect(page.locator('#entry-error')).toContainText('另一台设备')
    await other.keyboard.press('c')
    await other.locator('[data-action=logout]').click()
    await expect(other.locator('#entry')).toBeVisible()
    await expect(other.locator('#password')).toHaveValue('')
    await signIn(page, account, false)
    await expect(page.locator('#level')).toHaveText('Lv. 10')
    await page.keyboard.press('Escape')
    await expect(page.locator('#rtt')).toContainText('ms')
  } finally { await other.close() }
})

test('hotkeys swap on conflict and follow the character after switching devices', async ({ browser, page }) => {
  const other = await browser.newPage()
  try {
    await enter(page)
    await expect(page.locator('.skill kbd')).toHaveText(['A','S','D','F','Q','W','E','R','1','2'])
    await page.keyboard.press('Escape')
    await page.locator('[data-panel=keys]').click()
    await page.locator('[data-bind=meteor]').click()
    await page.keyboard.press('q')
    await expect(page.locator('[data-bind=special] kbd')).toHaveText('D')
    await page.locator('[data-bind=interact]').click()
    await page.keyboard.press('x')
    await page.keyboard.press('Escape')
    await expect(page.locator('[data-skill=meteor] kbd')).toHaveText('Q')
    await proceed(page, '风铃草原')
    await page.keyboard.press('r')
    await expect(page.locator('#advance')).toContainText('[X]')
    await other.goto('/')
    await signIn(other, accounts.get(page), false)
    await expect(other.locator('[data-skill=meteor] kbd')).toHaveText('Q')
    await other.keyboard.press('x')
    await expect(other.locator('#panel-title')).toHaveText('主线任务')
    await other.keyboard.press('Escape')
    await other.keyboard.press('h')
    await other.locator('[data-panel=keys]').click()
    await other.locator('[data-action=default]').click()
    await expect(other.locator('[data-bind=meteor] kbd')).toHaveText('D')
  } finally { await other.close() }
})
