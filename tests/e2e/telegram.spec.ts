import { expect, type APIRequestContext, type Page } from '@playwright/test'
import { test } from '../support/app-test'
import { FAKE_PORT, FAKE_REMINDER_SECRET } from '../support/test-ids'

const SERVER = `http://127.0.0.1:${FAKE_PORT}`
const ENDPOINT = `${SERVER}/functions/v1/telegram`
let chat = 0
let lastId = 0
test.beforeEach(({ }, info) => { chat = Date.now() * 100 + info.parallelIndex })

const message = (text: string, id = chat, type = 'private') => ({ message: { message_id: (lastId += 1), text, chat: { id, type }, from: { language_code: 'id' } } })
const write = (request: APIRequestContext, data: object) => request.post(`${SERVER}/test/telegram/send`, { data })
const sent = async (request: APIRequestContext, id = chat) => await (await request.get(`${SERVER}/test/telegram?chat=${id}`)).json() as string[]
const daily = (request: APIRequestContext) => request.post(ENDPOINT, { headers: { 'x-reminder-secret': FAKE_REMINDER_SECRET } })

/** Presses Connect and returns what Telegram would send for the link. */
async function startCode(page: Page) {
  await page.goto('/settings')
  await page.getByRole('button', { name: 'Connect Telegram' }).click()
  const open = page.getByRole('link', { name: 'Open Telegram' })
  await expect(open).toHaveAttribute('href', /^https:\/\/t\.me\/invoult_test_bot\?start=[0-9a-f]{32}$/)
  return `/start ${new URL((await open.getAttribute('href'))!).searchParams.get('start')}`
}
const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' })
async function setDeadline(page: Page, offset: number) {
  await page.goto('/tasks')
  await page.getByRole('button', { name: /Draft abstract/ }).first().click()
  await page.getByRole('button', { name: 'Edit task' }).click()
  await page.getByRole('dialog').getByLabel('Deadline').fill(day(offset))
  await Promise.all([page.waitForResponse((r) => r.request().method() === 'PATCH' && r.url().includes('/tasks')), page.getByRole('button', { name: 'Save changes' }).click()])
}

test('connects, sends a sample and one reminder a day, and disconnects', async ({ app: page, request }) => {
  await setDeadline(page, 1)
  const start = await startCode(page)
  await write(request, message(start, -chat, 'group'))
  await write(request, message(start))
  await expect(page.getByRole('switch', { name: 'Daily reminder' })).toBeChecked({ timeout: 6_000 })
  await page.getByRole('button', { name: 'Send sample' }).click()
  await expect(page.locator('.toast')).toHaveText('Sample sent. Check Telegram.')
  expect(await sent(request)).toEqual([expect.stringContaining('Connected.'), expect.stringMatching(/^Invoult sample reminder[^]*TOMORROW\n• Draft abstract: task/)])

  const reminders = async () => (await sent(request)).filter((m) => m.startsWith('Invoult reminder'))
  const toggle = page.getByRole('switch', { name: 'Daily reminder' })
  await Promise.all([page.waitForResponse((r) => r.request().method() === 'PATCH' && r.url().includes('telegram_links')), toggle.click()])
  expect((await daily(request)).status()).toBe(200)
  expect(await reminders()).toEqual([])
  await Promise.all([page.waitForResponse((r) => r.request().method() === 'PATCH' && r.url().includes('telegram_links')), toggle.click()])
  await daily(request)
  await daily(request)
  await expect.poll(reminders).toEqual([expect.stringMatching(/TOMORROW\n• Draft abstract: task$/)])

  await page.getByRole('button', { name: 'Disconnect' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Disconnect' }).click()
  await expect(page.getByRole('button', { name: 'Connect Telegram' })).toBeVisible()
  await write(request, message('halo'))
  expect((await sent(request)).at(-1)).toContain('belum terhubung')
})

test('refuses used codes, stops from Telegram, and explains a blocked bot', async ({ app: page, request }) => {
  const start = await startCode(page)
  await write(request, message(start))
  await write(request, message(start, chat + 50))
  expect(await sent(request, chat + 50)).toEqual([expect.stringContaining('kedaluwarsa')])
  await write(request, message('/hello'))
  await write(request, message('/stop'))
  expect(await sent(request)).toEqual([expect.stringContaining('Connected.'), expect.stringContaining('Send a poster'), expect.stringContaining('Disconnected.')])
  await write(request, message(await startCode(page), -chat))
  await page.getByRole('button', { name: 'Send sample' }).click({ timeout: 6_000 })
  await expect(page.locator('.toast')).toHaveText('The bot is blocked in Telegram. Open it and press Start.')
})

test('answers nobody without the right secret or a session', async ({ request }) => {
  const calls = [{ 'x-telegram-bot-api-secret-token': '' }, { 'x-telegram-bot-api-secret-token': 'guess' }, { 'x-reminder-secret': '' }, { 'x-reminder-secret': 'guess' }, {}]
  for (const headers of calls) expect((await request.post(ENDPOINT, { headers: headers as Record<string, string>, data: message('/stop') })).status()).toBe(401)
  expect(await sent(request)).toEqual([])
})

for (const width of [375, 1440]) test(`settings at ${width}px`, async ({ app: page, request }) => {
  await page.setViewportSize({ width, height: 900 })
  const group = page.locator('.settings-group', { has: page.getByRole('heading', { name: 'Telegram', exact: true }) })
  const start = await startCode(page)
  await group.screenshot({ path: `test-results/telegram/${width}-code.png` })
  await write(request, message(start))
  await expect(page.getByRole('switch', { name: 'Daily reminder' })).toBeVisible({ timeout: 6_000 })
  await group.screenshot({ path: `test-results/telegram/${width}-linked.png` })
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
})
