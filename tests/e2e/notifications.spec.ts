import { expect, type Page } from '@playwright/test'
import { test } from '../support/app-test'

const inJune = (page: Page) => page.clock.setFixedTime('2026-06-15T12:00:00Z')
const bell = (page: Page) => page.getByRole('button', { name: /^Notifications/ })

test('the bell counts new items once, lists them by urgency and opens them', async ({ app: page, id }) => {
  await inJune(page)
  await page.goto('/dashboard')
  await expect(bell(page)).toHaveAccessibleName('Notifications, 3 new')
  await Promise.all([page.waitForResponse((r) => r.request().method() === 'PATCH' && !!r.request().postDataJSON()?.prefs?.notificationsSeen), bell(page).click()])
  const list = page.getByRole('dialog', { name: 'Notifications' })
  await expect(list.locator('h3')).toHaveText(['Overdue', 'Next 7 days'])
  await expect(list.locator('.due-row')).toHaveText([/Review proposal.*6 days late/, /Prepare video demo.*In 3 days/, /Loyalin · VibeIT 2026.*In 3 days/])
  await expect(list.getByLabel('New')).toHaveCount(3)
  await page.keyboard.press('Escape')
  await expect(bell(page)).toBeFocused()
  await expect(bell(page)).toHaveAccessibleName('Notifications')
  await page.reload()
  await expect(bell(page)).toHaveAccessibleName('Notifications')

  await bell(page).click()
  await expect(list.getByLabel('New')).toHaveCount(0)
  await list.getByRole('button', { name: /Review proposal/ }).click()
  await page.getByRole('dialog', { name: 'Task details' }).getByLabel('Task status').selectOption('Done')
  await page.keyboard.press('Escape')
  await bell(page).click()
  await expect(list.locator('.due-row')).toHaveCount(2)
  await list.getByRole('button', { name: /^Loyalin/ }).click()
  await expect(page).toHaveURL(`/competitions/${id('c1')}/entries/${id('e1')}`)
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

for (const width of [375, 1440]) for (const dark of [false, true]) test(`screens at ${width}px, ${dark ? 'dark' : 'light'}`, async ({ app: page }) => {
  await page.setViewportSize({ width, height: 900 })
  await inJune(page)
  await page.goto('/dashboard')
  if (dark) { await page.getByLabel('Toggle appearance').click(); await expect(page.locator('body')).toHaveClass(/dark/) }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  const name = `test-results/notifications/${width}-${dark ? 'dark' : 'light'}`
  await bell(page).click()
  await page.getByRole('dialog').waitFor()
  await page.screenshot({ path: `${name}-bell.png`, animations: 'disabled' })
})
