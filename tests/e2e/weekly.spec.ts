import { expect, type APIRequestContext, type Page } from '@playwright/test'
import { test } from '../support/app-test'
import { FAKE_PORT, FAKE_REMINDER_SECRET } from '../support/test-ids'

const SERVER = `http://127.0.0.1:${FAKE_PORT}`
const ENDPOINT = `${SERVER}/functions/v1/weekly`
const widget = (page: Page) => page.locator('.section', { has: page.getByRole('heading', { name: 'Weekly summary', exact: true }) })
const make = (page: Page) => widget(page).getByRole('button', { name: 'Make summary' })
const schedule = (request: APIRequestContext) => request.post(ENDPOINT, { headers: { 'x-reminder-secret': FAKE_REMINDER_SECRET } })

async function turnOn(page: Page) {
  await page.goto('/settings')
  await Promise.all([page.waitForResponse((r) => r.request().method() === 'PATCH' && r.request().postDataJSON()?.prefs?.assistant === true),
    page.getByRole('switch', { name: 'AI assistant' }).click()])
}
async function saveTask(page: Page, task: string, change: () => Promise<unknown>) {
  await page.goto('/tasks')
  await page.getByRole('button', { name: new RegExp(task) }).first().click()
  await Promise.all([page.waitForResponse((r) => r.request().method() === 'PATCH' && r.url().includes('/tasks')), change()])
}

test('is offered with the assistant, made once, opened from Home and the bell, and cleared with the workspace', async ({ app: page }) => {
  await page.goto('/dashboard')
  await expect(page.locator('.stats')).toBeVisible()
  await expect(widget(page)).toHaveCount(0)
  await saveTask(page, 'Draft abstract', () => page.getByRole('dialog').getByLabel('Task status').selectOption('Done'))
  await turnOn(page)
  await page.goto('/dashboard')
  await make(page).click()
  // The sentence with a made-up number is gone, and so is a reason with one.
  await expect(widget(page).locator('p')).toHaveText(/^Finished: Draft abstract\. Start with .+\.$/)
  await expect(widget(page).locator('dd').first()).toHaveText('1')
  await expect(widget(page).locator('.weekly-row small')).toHaveText(['It is already late.', ''])
  await expect(make(page)).toHaveCount(0)
  await expect(widget(page).getByRole('button', { name: 'Earlier weeks' })).toHaveCount(0)

  await page.reload()
  const bell = page.getByRole('button', { name: /^Notifications/ })
  await bell.click()
  await page.getByRole('dialog').getByRole('button', { name: /^Weekly summary/ }).click()
  const row = page.getByRole('dialog').locator('.weekly-row').first()
  const name = await row.locator('strong').textContent()
  await row.click()
  await expect(page.getByRole('dialog').or(page.locator('.wrap')).filter({ hasText: name!.split(/ · |: /)[0]! }).first()).toBeVisible()

  await page.goto('/settings')
  await page.locator('.wrap').getByRole('button', { name: 'Clear all data' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Clear all data' }).click()
  await expect(page).toHaveURL('/dashboard')
  await make(page).click()
  await expect(page.locator('.toast')).toContainText('nothing to summarize yet')
})

test('can be tried again after the AI service was busy', async ({ app: page }) => {
  await turnOn(page)
  const rename = async (name: string) => {
    await page.getByRole('button', { name: 'Edit task' }).click()
    await page.getByRole('dialog').getByLabel('Task name').fill(name)
    await page.getByRole('button', { name: 'Save changes' }).click()
  }
  await saveTask(page, 'Review proposal', () => rename('overload'))
  await page.goto('/dashboard')
  await make(page).click()
  await expect(page.locator('.toast')).toHaveText('The AI service is busy. Try again in a few minutes.')
  await saveTask(page, 'overload', () => rename('Review proposal'))
  await page.goto('/dashboard')
  await make(page).click()
  await expect(widget(page).locator('p')).toContainText('Start with')
})

test('Monday sends it to Telegram once', async ({ app: page, request }) => {
  const chat = Date.now() * 100 + 77
  await turnOn(page)
  await page.getByRole('button', { name: 'Connect Telegram' }).click()
  const code = new URL((await page.getByRole('link', { name: 'Open Telegram' }).getAttribute('href'))!).searchParams.get('start')
  await request.post(`${SERVER}/test/telegram/send`, { data: { message: { text: `/start ${code}`, chat: { id: chat, type: 'private' } } } })
  for (let i = 0; i < 2; i += 1) expect((await schedule(request)).status()).toBe(200)
  const sent = await (await request.get(`${SERVER}/test/telegram?chat=${chat}`)).json() as string[]
  expect(sent.filter((m) => m.startsWith('Invoult weekly summary'))).toEqual([expect.stringMatching(/Done: 0 · Overdue: \d+ · Next 7 days: 0\n\nFOCUS\n• .+ \(\d+ \w+\): It is already late\./)])
  await page.goto('/dashboard')
  await expect(widget(page).locator('p')).toContainText('Start with')
})

test('answers nobody without the secret or a session', async ({ request }) => {
  for (const headers of [{ 'x-reminder-secret': '' }, { 'x-reminder-secret': 'guess' }, {}]) {
    expect((await request.post(ENDPOINT, { headers: headers as Record<string, string>, data: {} })).status()).toBe(401)
  }
})

for (const width of [375, 1440]) for (const dark of [false, true]) test(`screens at ${width}px, ${dark ? 'dark' : 'light'}`, async ({ app: page }) => {
  await page.setViewportSize({ width, height: 900 })
  await turnOn(page)
  await page.goto('/dashboard')
  if (dark) await page.getByLabel('Toggle appearance').click()
  const shot = (name: string) => page.screenshot({ path: `test-results/weekly/${width}-${dark ? 'dark' : 'light'}-${name}.png`, animations: 'disabled' })
  await make(page).waitFor()
  await shot('none')
  await make(page).click()
  await widget(page).locator('.weekly-row').first().waitFor()
  await shot('made')
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  await page.getByRole('button', { name: /^Notifications/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: /^Weekly summary/ }).click()
  await page.locator('.ws-drawer .weekly').waitFor()
  await shot('drawer')
})
