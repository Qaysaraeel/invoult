import { expect, type APIRequestContext, type Page } from '@playwright/test'
import { test } from '../support/app-test'
import { FAKE_PORT } from '../support/test-ids'

type Sent = { message_id: number; text: string; reply_markup?: { inline_keyboard: { text: string; callback_data: string }[][] } }
const SERVER = `http://127.0.0.1:${FAKE_PORT}`
let chat = 0
let next = 0
test.beforeEach(({ }, info) => { chat = Date.now() * 100 + 50 + info.parallelIndex; next = 0 })

const update = async (request: APIRequestContext, data: object) => expect((await request.post(`${SERVER}/test/telegram/send`, { data })).status()).toBe(200)
const incoming = (content: object) => ({ message_id: (next += 1), chat: { id: chat, type: 'private' }, ...content })
const send = async (request: APIRequestContext, content: object) => {
  const message = incoming(content)
  await update(request, { message })
  return message
}
const messages = async (request: APIRequestContext) => await (await request.get(`${SERVER}/test/telegram/messages?chat=${chat}`)).json() as Sent[]
const last = async (request: APIRequestContext) => (await messages(request)).at(-1)!
const labels = (m: Sent) => (m.reply_markup?.inline_keyboard.flat() ?? []).map((b) => b.text)
/** Presses a button and returns the text that pops up, if any. */
async function press(request: APIRequestContext, on: Sent, label: string, reply_to_message?: object) {
  const id = `${chat}-${(next += 1)}`
  const data = on.reply_markup!.inline_keyboard.flat().find((b) => b.text === label)!.callback_data
  expect(data.length).toBeLessThanOrEqual(64)
  await update(request, { callback_query: { id, data, message: { ...on, chat: { id: chat, type: 'private' }, reply_to_message } } })
  return (await (await request.get(`${SERVER}/test/telegram/alert?id=${id}`)).json() as { text?: string }).text
}
async function connect(page: Page, request: APIRequestContext, assistant = true) {
  await page.goto('/settings')
  if (assistant) await Promise.all([page.waitForResponse((r) => r.request().method() === 'PATCH' && r.request().postDataJSON()?.prefs?.assistant === true), page.getByRole('switch', { name: 'AI assistant' }).click()])
  await page.getByRole('button', { name: 'Connect Telegram' }).click()
  await send(request, { text: `/start ${new URL((await page.getByRole('link', { name: 'Open Telegram' }).getAttribute('href'))!).searchParams.get('start')}` })
}

test('a poster becomes a draft that is corrected, saved once, and shown on the website', async ({ app: page, request }) => {
  await connect(page, request)
  const poster = await send(request, { caption: 'Hackathon ABC', photo: [{ file_id: 's', width: 90, height: 90 }, { file_id: 'l', width: 1280, height: 900 }] })
  const first = await last(request)
  expect(first.text).toBe(`NEW COMPETITION
Hackathon ABC

Organizer: ABC
Deadline: 12 Feb 2027

Milestones
• 5 Jan 2027: Registration

Requirements
• Proposal
• Video

Notes
Fee: Rp50.000

Registration: https://example.com/join

Unreadable date: Final`)
  expect(labels(first)).toEqual(['Save', 'Edit', 'Discard'])
  // Telegram repeating a message changes nothing.
  const count = (await messages(request)).length
  await update(request, { message: poster })
  expect(await messages(request)).toHaveLength(count)

  await press(request, first, 'Edit')
  expect((await last(request)).text).toContain('Write what should change')
  await send(request, { text: 'fix the deadline' })
  const second = await last(request)
  expect(second.text).toContain('Deadline: 14 Feb 2027')
  // The old message holds an old version.
  expect(await press(request, first, 'Save')).toContain('has changed')
  const shown = (await messages(request)).find((m) => m.message_id === first.message_id)!
  expect(shown.text).toContain('14 Feb 2027')
  expect(await press(request, second, 'Save')).toBeUndefined()
  await press(request, shown, 'Save')
  for (const m of (await messages(request)).filter((x) => [first.message_id, second.message_id].includes(x.message_id))) {
    expect(m.text).toMatch(/^SAVED IN INVOULT\nHackathon ABC/)
    expect(labels(m)).toEqual([])
  }
  await page.goto('/competitions')
  await expect(page.locator('.wrap').getByText('Hackathon ABC')).toHaveCount(1)
  await page.goto('/chat')
  await page.getByRole('link', { name: /Telegram/ }).or(page.getByRole('button', { name: /^Telegram/ })).first().click()
  await expect(page.locator('.wrap')).toContainText('fix the deadline')
})

test('answers questions, reads hidden links, and discards', async ({ app: page, request }) => {
  await connect(page, request)
  await send(request, { text: 'What is due?', entities: [{ type: 'text_link', url: 'https://example.com/x' }] })
  expect((await last(request)).text).toContain('Image: false. Earlier: 0. Competitions: ')
  await send(request, { text: 'And then?' })
  expect((await last(request)).text).toContain('Earlier: 2.')
  await send(request, { text: 'todo' })
  const draft = await last(request)
  expect(draft.text).toMatch(/^NEW TASK\nMake slides\n\nFor: Traspac 2027\nDeadline: 20 Jun 2026\nPriority: High$/)
  await press(request, draft, 'Discard')
  expect((await last(request)).text).toMatch(/^DISCARDED/)
  // An update without a competition cannot be saved.
  await send(request, { text: 'foreign' })
  const [unclear] = (await messages(request)).slice(-2)
  expect(unclear!.text).toContain('Which one?')
  expect(labels(unclear!)).toEqual(['Edit', 'Discard'])
  await send(request, { document: {} })
  expect((await last(request)).text).toContain('only read text and photos')
})

test('a failure can be tried again once, and nothing is read while the assistant is off', async ({ app: page, request }) => {
  await connect(page, request)
  const busy = await send(request, { text: 'overload' })
  const failed = await last(request)
  expect(failed.text).toContain('busy')
  // The same message, edited meanwhile so that it now works.
  await press(request, failed, 'Try again', { ...busy, text: 'hackathon' })
  expect((await last(request)).text).toContain('NEW COMPETITION')
  const count = (await messages(request)).length
  await press(request, failed, 'Try again', { ...busy, text: 'hackathon' })
  expect(await messages(request)).toHaveLength(count)
  await send(request, { photo: [{ file_id: 'broken', width: 90, height: 90 }] })
  expect((await last(request)).text).toContain('could not be read')
  await press(request, await last(request), 'Try again')
  expect((await last(request)).text).toContain('Send it again')

  await page.goto('/settings')
  await Promise.all([page.waitForResponse((r) => r.request().method() === 'PATCH' && r.request().postDataJSON()?.prefs?.assistant === false), page.getByRole('switch', { name: 'AI assistant' }).click()])
  await send(request, { text: 'hackathon' })
  expect((await last(request)).text).toContain('Turn on the AI assistant')
})
