import { expect } from '@playwright/test'
import { randomBytes } from 'node:crypto'

export function traveler() {
  return { name: '旅' + randomBytes(4).toString('hex'), password: randomBytes(14).toString('hex') }
}

export async function signIn(page, account = traveler(), create = true) {
  await page.locator(create ? '[data-entry=register]' : '[data-entry=login]').click()
  await page.locator('#login-name').fill(account.name)
  await page.locator('#password').fill(account.password)
  if (create) {
    await page.locator('[data-job="' + (account.job || 0) + '"]').click()
    await page.locator('[data-look="' + (account.look || 0) + '"]').click()
  }
  await page.locator('#enter-world').click()
  await expect(page.locator('#hud')).toBeVisible()
  return account
}
