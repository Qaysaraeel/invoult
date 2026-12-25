import { expect, type Page } from '@playwright/test'
import { test } from '../support/app-test'
import { FAKE_PORT } from '../support/test-ids'

test.use({ plan: 'free' })
const SERVER = `http://127.0.0.1:${FAKE_PORT}`
const now = (page: Page) => page.locator('.plan-now')
const card = (page: Page, name: string) => page.getByRole('region', { name, exact: true })
const credits = (page: Page) => page.locator('.ai-credits')

const token = (page: Page) => page.evaluate(() => (JSON.parse(Object.entries(localStorage).find(([k]) => k.endsWith('-auth-token'))![1] as string) as { access_token: string }).access_token)
/** Pays without asking the AI, so a test can use up credits quickly. */
async function spend(page: Page, messages: number) {
  const headers = { authorization: `Bearer ${await token(page)}` }
  for (let i = 0; i < messages; i += 1) expect(await (await page.request.post(`${SERVER}/rest/v1/rpc/start_ai_message`, { headers, data: { p_image: true } })).json()).toHaveProperty('owner')
}
async function turnOn(page: Page) {
  await page.goto('/settings')
  await Promise.all([page.waitForResponse((r) => r.request().method() === 'PATCH' && r.request().postDataJSON()?.prefs?.assistant === true),
    page.getByRole('switch', { name: 'AI assistant' }).click()])
}
async function say(page: Page, text: string) {
  await page.getByLabel('Message to the assistant').fill(text)
  await page.getByLabel('Message to the assistant').press('Enter')
}

/** Through the simulated payment in the dialog. Nothing to fill in, besides the choice of method. */
async function pay(page: Page, price: string, method = 'QRIS') {
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('Demo mode: no money is charged.')
  await expect(dialog.locator('input:not([type=radio])')).toHaveCount(0)
  await dialog.getByRole('radio', { name: new RegExp(`^${method}`) }).check()
  await dialog.getByRole('button', { name: `Pay ${price}` }).click()
  await dialog.getByRole('button', { name: 'I have paid' }).click()
  await expect(dialog.getByRole('heading', { name: 'Payment successful' })).toBeVisible()
  await expect(dialog).toContainText(method)
  await dialog.getByRole('button', { name: 'Done' }).click()
}

test('credits are used, run out without losing the message, and are topped up', async ({ app: page }) => {
  await turnOn(page)
  await page.goto('/chat')
  await expect(credits(page)).toHaveText('30 credits left')
  await say(page, 'What is next?')
  await expect(credits(page)).toHaveText('29 credits left')
  // No answer, no cost.
  await say(page, 'overload')
  await expect(page.locator('.ai-problem')).toContainText('busy')
  await expect(credits(page)).toHaveText('29 credits left')
  await spend(page, 14)
  await page.reload()
  await expect(credits(page)).toContainText('1 credit left')
  await page.locator('.ai-composer input[type=file]').setInputFiles({ name: 'p.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') })
  await expect(credits(page)).toContainText('This message uses 2 credits')
  await say(page, 'hello poster')
  await expect(page.locator('.ai-out')).toContainText('It has not been sent. Refills on')
  await expect(page.getByLabel('Message to the assistant')).toHaveValue('hello poster')
  await page.locator('.ai-out').getByRole('button', { name: 'Top up' }).click()
  await pay(page, 'Rp7.000')
  await page.getByRole('button', { name: 'Send' }).click()
  await expect(credits(page)).toHaveText('49 credits left')
  await expect(page.locator('.ai-out')).toHaveCount(0)
  // Simulated payments cannot refill credits again and again.
  await page.goto('/plan')
  await page.locator('.setting-row').getByRole('button', { name: 'Top up' }).click()
  await expect(page.getByRole('dialog')).toContainText('once per 30 days')
  await expect(page.getByRole('dialog').getByRole('button', { name: /^Pay/ })).toHaveCount(0)
})

test('a plan opens its features at once and shows up in the history', async ({ app: page }) => {
  await turnOn(page)
  await expect(page.getByRole('button', { name: 'Connect Telegram' })).toHaveCount(0)
  await page.goto('/dashboard')
  await expect(page.locator('.weekly-none')).toContainText('On the Ambis plan')
  await page.locator('.weekly-none').getByRole('button', { name: 'See plans' }).click()
  await expect(page).toHaveURL('/plan')
  await expect(now(page)).toContainText('30 of 30 credits left')
  await expect(card(page, 'Free').getByText('Your plan')).toBeVisible()
  await card(page, 'Student').getByRole('button', { name: 'Choose Student' }).click()
  await pay(page, 'Rp19.000', 'Bank transfer')
  await expect(now(page)).toContainText('150 of 150 credits left')
  await expect(now(page)).toContainText('then Free')
  await expect(card(page, 'Free').getByRole('button')).toHaveCount(0)
  await page.getByLabel('Main navigation').getByRole('button', { name: 'Settings' }).click()
  await expect(page.getByRole('button', { name: 'Connect Telegram' })).toBeVisible()
  await page.locator('.settings-group', { hasText: '150 of 150' }).getByRole('button', { name: 'See plans' }).click()
  await card(page, 'Ambis').getByRole('button').click()
  await pay(page, 'Rp49.000', 'E-wallet')
  await expect(page.locator('.setting-row', { hasText: 'Rp49.000 · Demo' })).toBeVisible()
  await expect(page.locator('.setting-row', { hasText: 'Rp19.000 · Demo' })).toBeVisible()
  await page.goto('/dashboard')
  await page.getByRole('button', { name: 'Make summary' }).click()
  await expect(page.locator('.weekly-text')).toBeVisible()
})

test('the server refuses what the plan does not include', async ({ app: page }) => {
  await turnOn(page)
  const headers = { authorization: `Bearer ${await token(page)}` }
  for (const [name, data] of [['weekly', {}], ['telegram', { action: 'link' }], ['telegram', { action: 'sample' }]] as const) {
    expect(await (await page.request.post(`${SERVER}/functions/v1/${name}`, { headers, data })).json()).toEqual({ problem: 'plan' })
  }
  // Credits can only be given back by the server.
  expect((await page.request.post(`${SERVER}/rest/v1/rpc/refund_ai_message`, { headers, data: { p_charge: {} } })).ok()).toBe(false)
})

for (const width of [375, 1440]) for (const dark of [false, true]) test(`screens at ${width}px, ${dark ? 'dark' : 'light'}`, async ({ app: page }) => {
  await page.setViewportSize({ width, height: 900 })
  await turnOn(page)
  if (dark) await page.getByLabel('Toggle appearance').click()
  await page.getByLabel('Language', { exact: true }).selectOption('id')
  await page.waitForTimeout(300)
  const shot = async (name: string) => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), name).toBeLessThanOrEqual(0)
    await page.screenshot({ path: `test-results/plan/${width}-${dark ? 'dark' : 'light'}-${name}.png`, animations: 'disabled', fullPage: name === 'plan' })
  }
  await spend(page, 13)
  await page.goto('/plan')
  await expect(now(page)).toContainText('4 dari 30 kredit tersisa')
  await page.locator('.setting-row').getByRole('button', { name: 'Isi ulang' }).click()
  await shot('dialog')
  await page.getByRole('button', { name: 'Bayar Rp7.000' }).click()
  await shot('dialog-qris')
  await page.getByRole('button', { name: 'Saya sudah bayar' }).click()
  await page.getByRole('button', { name: 'Selesai' }).click()
  await expect(page.locator('.setting-row', { hasText: '· Demo' })).toBeVisible()
  await page.reload()
  await expect(now(page)).toContainText('+ 50 kredit isi ulang')
  await shot('plan')
  await page.goto('/chat/new')
  await expect(credits(page)).toHaveText('54 kredit tersisa')
  await shot('chat')
})

test('low and empty in the chat', async ({ app: page }) => {
  await turnOn(page)
  await spend(page, 15)
  await page.goto('/chat/new')
  await expect(credits(page)).toContainText('0 credits left')
  await say(page, 'hello')
  await expect(page.locator('.ai-out')).toBeVisible()
  await page.screenshot({ path: 'test-results/plan/out.png' })
})
