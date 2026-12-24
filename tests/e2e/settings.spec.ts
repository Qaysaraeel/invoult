import { expect, type APIRequestContext, type Page } from '@playwright/test'
import { unzipSync } from 'fflate'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { signIn, test } from '../support/app-test'
import { fixtureFiles } from '../support/fixture'
import { FAKE_PORT } from '../support/test-ids'

const toast = (page: Page, text: string | RegExp) => expect(page.locator('.toast')).toHaveText(text)
const dialog = (page: Page) => page.getByRole('dialog')
const button = (page: Page, name: string) => page.locator('.wrap').getByRole('button', { name, exact: true })
const stored = async (request: APIRequestContext, email: string) =>
  await (await request.post(`http://127.0.0.1:${FAKE_PORT}/test/storage`, { data: { email } })).json() as { files: string[]; queue: string[] }
const stats = (page: Page) => page.locator('.stat-num')
const exportZip = async (page: Page) => {
  await page.goto('/settings')
  const [download] = await Promise.all([page.waitForEvent('download'), button(page, 'Export ZIP').click()])
  return download.path()
}
const choose = (page: Page, path: string, name = 'backup.zip') =>
  page.getByLabel('Backup file').setInputFiles({ name, mimeType: '', buffer: readFileSync(path) })
const restore = (page: Page) => dialog(page).getByRole('button', { name: 'Restore', exact: true }).click()

test('widgets show live data and can be hidden, moved, resized and reset', async ({ app: page }) => {
  await page.goto('/dashboard')
  await expect(stats(page)).toHaveText(['6', '3', '3', '3'])
  await button(page, 'Customize').click()
  const box = dialog(page)
  await box.getByLabel('Show Workspace summary').click()
  await box.getByLabel('Show Pending tasks').click()
  await box.getByLabel('Pending tasks width').selectOption('half')
  // Quick clicks must not overwrite each other; the last one puts the widget first.
  const saved = page.waitForRequest((r) => r.method() === 'PATCH' && r.postDataJSON()?.prefs?.widgets[0].key === 'taskQueue').then((r) => r.response())
  await box.getByLabel('Move Pending tasks earlier').evaluate((b: HTMLElement) => { for (let i = 0; i < 4; i += 1) b.click() })
  await expect(box.getByLabel('Move Pending tasks earlier')).toBeDisabled()
  await box.getByRole('button', { name: 'Done' }).click()
  await saved
  await page.reload()
  await expect(stats(page)).toHaveCount(0)
  await expect(page.locator('.dash-module').first()).toHaveClass(/half/)
  await expect(page.locator('.dash-module').first().locator('strong')).toHaveText(['Review proposal', 'Prepare video demo', 'Draft abstract'])

  // Finishing a task from its drawer removes it from the widget.
  await page.locator('.dash-compact-row', { hasText: 'Draft abstract' }).click()
  await dialog(page).getByLabel('Task status').selectOption('Done')
  await expect(page.locator('.dash-compact-row')).toHaveCount(2)
  await page.keyboard.press('Escape')
  await button(page, 'Customize').click()
  await box.getByRole('button', { name: 'Reset layout' }).click()
  await box.getByRole('button', { name: 'Done' }).click()
  await expect(stats(page)).toHaveText(['6', '3', '2', '3'])
})

test('profile and preferences are saved, and resetting preferences keeps name and records', async ({ app: page }) => {
  await page.goto('/settings')
  await button(page, 'Edit profile').click()
  await dialog(page).getByLabel('Display name').fill('Ana')
  await dialog(page).getByLabel('Workspace label').fill('Lab')
  await dialog(page).getByRole('button', { name: 'Save profile' }).click()
  await toast(page, 'Profile updated.')
  await page.getByLabel('Dark mode').click()
  await page.getByLabel('Default task view').selectOption('board')
  const saved = page.waitForRequest((r) => r.method() === 'PATCH' && r.postDataJSON()?.prefs?.view === 'list').then((r) => r.response())
  await page.getByLabel('Repository view').selectOption('list')
  await saved
  await page.reload()
  await expect(page.locator('.profile')).toContainText('AnaLab')
  await expect(page.locator('body')).toHaveClass(/dark/)
  await page.goto('/tasks')
  await expect(page.getByRole('region', { name: 'In Progress' })).toBeVisible()
  await page.goto('/settings')
  await button(page, 'Reset settings').click()
  const reset = page.waitForResponse((r) => r.request().method() === 'PATCH')
  await dialog(page).getByRole('button', { name: 'Reset settings' }).click()
  await toast(page, 'Default settings restored. Records retained.')
  await reset
  await page.reload()
  await expect(page.locator('body')).not.toHaveClass(/dark/)
  await expect(page.getByLabel('Default task view')).toHaveValue('list')
  await expect(page.locator('.profile')).toContainText('AnaLab')
  await page.goto('/dashboard')
  await expect(stats(page)).toHaveText(['6', '3', '3', '3'])
})

test('a backup with files survives clearing and restoring', async ({ app: page, request, email }) => {
  const first = await exportZip(page)
  const before = await stored(request, email)
  const zipped = unzipSync(readFileSync(first))
  expect(Object.keys(zipped)).toHaveLength(4)
  const text = Buffer.from(zipped['workspace.json']!).toString()
  expect(text).not.toMatch(/owner_id|storage_path/)

  await button(page, 'Clear all data').click()
  await dialog(page).getByRole('button', { name: 'Clear all data' }).click()
  await toast(page, 'Empty workspace ready.')
  await expect(page).toHaveURL('/dashboard')
  await expect(stats(page)).toHaveText(['0', '0', '0', '0'])
  await expect.poll(() => stored(request, email)).toEqual({ files: [], queue: [] })

  await page.goto('/settings')
  await choose(page, first)
  await expect(dialog(page).locator('.cw-meta')).toHaveText(['Folders4', 'Innovations6', 'Competitions3', 'Entries2', 'Tasks3', 'Achievements3', 'Files3'])
  await restore(page)
  await toast(page, 'Workspace restored.')
  await expect(stats(page)).toHaveText(['6', '3', '3', '3'])
  const after = await stored(request, email)
  expect(after.queue).toEqual([])
  expect(after.files).toHaveLength(3)
  expect(after.files.some((f) => before.files.includes(f))).toBe(false)

  // A second export holds the same content once ids are left out.
  const second = unzipSync(readFileSync(await exportZip(page)))
  const plain = (json: Uint8Array) => {
    const data = JSON.parse(Buffer.from(json).toString())
    const ids = /[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8?[0-9a-f]{3,4}-[0-9a-f]{12}/g
    return Object.fromEntries(Object.entries(data.workspace as Record<string, object[]>).map(([k, rows]) =>
      [k, rows.map((r) => JSON.stringify({ ...r, position: 0 }).replace(ids, '#')).sort()]))
  }
  expect(plain(second['workspace.json']!)).toEqual(plain(zipped['workspace.json']!))
  const contents = Object.entries(second).filter(([k]) => k.startsWith('files/')).map(([, v]) => Buffer.from(v).toString('base64')).sort()
  expect(contents).toEqual(Object.values(fixtureFiles).map((b) => b.toString('base64')).sort())

  // The restored text file opens from its section.
  await page.getByLabel('Innovations').first().click()
  await page.locator('.project-table').getByText('Stiq').click()
  await page.getByText('interviews.txt').first().click()
  await expect(dialog(page)).toContainText('Users want faster capture.')
})

test('a failed restore changes nothing and can be tried again', async ({ app: page, request, email }) => {
  const zip = await exportZip(page)
  const before = await stored(request, email)
  const attempt = async () => { await choose(page, zip); await restore(page) }

  await page.route('**/rpc/replace_workspace', (r) => r.abort())
  await attempt()
  await toast(page, 'Could not reach the server. Your workspace was not changed.')
  await page.unroute('**/rpc/replace_workspace')
  await page.route('**/rpc/replace_workspace', (r) => r.fulfill({ status: 400, json: { code: '23514', message: 'violates check' } }))
  await restore(page)
  await toast(page, 'This data could not be saved. Your workspace was not changed.')
  await page.unroute('**/rpc/replace_workspace')
  let uploads = 0
  await page.route('**/storage/v1/object/attachments/**', (r) => (r.request().method() === 'POST' && ++uploads === 2 ? r.abort() : r.continue()))
  await restore(page)
  await toast(page, 'Could not reach the server. Your workspace was not changed.')
  await page.unroute('**/storage/v1/object/attachments/**')
  expect(await stored(request, email)).toEqual(before)

  // The change is made but the reply is lost.
  await page.route('**/rpc/replace_workspace', async (r) => { await r.fetch(); await r.abort() })
  await restore(page)
  await toast(page, 'Workspace restored.')
  await expect(stats(page)).toHaveText(['6', '3', '3', '3'])
  expect((await stored(request, email)).files).toHaveLength(3)
})

test('an incomplete export and an unrelated file are refused', async ({ app: page }) => {
  await page.goto('/settings')
  await page.route('**/storage/v1/object/attachments/**', (r) => r.abort())
  await button(page, 'Export ZIP').click()
  await toast(page, 'Could not create a complete backup. Check your connection and try again.')
  await page.getByLabel('Backup file').setInputFiles({ name: 'x.json', mimeType: '', buffer: Buffer.from('{}') })
  await toast(page, 'Choose a backup exported by Invoult.')
  await expect(dialog(page)).toHaveCount(0)
})

test('a backup exported by the prototype is imported with its files', async ({ app: page, browser }) => {
  const other = await browser.newPage()
  await other.goto(pathToFileURL(resolve('invoult.html')).href)
  const json = await other.evaluate(`(() => {
    const w = ensureWorkspace(getProject('p5'))
    w.files.push({ id: 'x', kind: 'local', name: 'note.txt', size: 5, mime: 'text/plain', data: 'data:text/plain;base64,aGVsbG8=', createdAt: Date.now() })
    w.sections.push({ id: 'docs', type: 'files', title: 'Papers', fileIds: ['x'] })
    return serializeBackup()
  })()`) as string
  await other.close()
  await page.goto('/settings')
  await page.getByLabel('Backup file').setInputFiles({ name: 'invoult-backup.json', mimeType: '', buffer: Buffer.from(json) })
  await expect(dialog(page).locator('.cw-meta')).toHaveText(['Folders4', 'Innovations6', 'Competitions3', 'Entries2', 'Tasks3', 'Achievements3', 'Files1'])
  await restore(page)
  await toast(page, 'Workspace restored.')
  await expect(page.locator('.repository-root')).toContainText('6')
  await page.locator('.project-table').getByText('Loyalin').click()
  await expect(page.locator('.wrap')).toContainText('Digital loyalty cards for food and beverage SMEs.')
  await page.goto('/innovations')
  await page.locator('.project-table').getByText('Stiq').click()
  await page.getByText('note.txt').first().click()
  await expect(dialog(page)).toContainText('hello')
})

test('sample data loads only after confirmation, and a new account starts empty', async ({ page, email }) => {
  await page.goto('/login')
  await signIn(page, `new-${email}`)
  await expect(stats(page)).toHaveText(['0', '0', '0', '0'])
  await expect(page.getByText('No folders yet')).toBeVisible()
  await page.goto('/settings')
  await button(page, 'Reset sample data').click()
  await dialog(page).getByRole('button', { name: 'Cancel' }).click()
  await button(page, 'Reset sample data').click()
  await dialog(page).getByRole('button', { name: 'Replace with sample data' }).click()
  await toast(page, 'Sample data restored.')
  await expect(stats(page)).toHaveText(['6', '3', '3', '3'])
  await expect(page.locator('.tree').getByTitle('VibeIT 2026')).toBeVisible()
  await page.goto('/achievements')
  await expect(page.locator('.ach-open strong')).toHaveText(['MOYI 2025', 'JH Infra Competition 2025', 'FIKSI 2024'])
})
