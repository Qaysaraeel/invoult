import { expect } from '@playwright/test'
import { test } from '../support/app-test'

const w = (n: number) => 'W'.repeat(n)
const result = { placement: w(150), award: w(150), certificateUrl: `https://example.com/${w(200)}`, feedback: w(300), evaluation: w(300) }
const common = { status: 'Preparing', team: w(200), notes: w(300), gaps: w(300), result, requirements: [{ id: 'r', text: w(160), done: false }],
  resources: [{ id: 'x', kind: 'link', name: w(160), url: `https://${w(60)}.example.com/${w(200)}` }] }
/** Every text field filled with one long word. */
const longWorkspace = { format: 'invoult-backup', version: 1, exportedAt: '2026-06-15T00:00:00.000Z', state: {
  folders: [{ id: 'f', name: w(80), description: w(240), color: 'blue', pinned: true }],
  projects: [{ id: 'p', name: w(79), desc: w(120), folder: 'f', status: 'Active', color: '#4e956b', pinned: true, workspace: {
    files: [{ id: 'x', kind: 'link', name: w(160), url: `https://example.com/${w(200)}` }], sections: [
      { id: 'a', type: 'text', title: w(80), text: w(400) }, { id: 'b', type: 'links', title: w(80), items: [{ id: 'l', label: w(120), url: `https://example.com/${w(200)}` }] },
      { id: 'c', type: 'checklist', title: w(80), items: [{ id: 'i', text: w(200), done: false }] }, { id: 'd', type: 'table', title: w(80), columns: [w(60), w(60)], rows: [[w(200), w(200)]] },
      { id: 'e', type: 'files', title: w(80), fileIds: ['x'] }] } }],
  contests: [{ ...common, id: 'c', name: w(150), organizer: w(150), field: w(100), date: '2026-06-26', timeline: [{ id: 'm', name: w(150), date: '2026-06-20' }],
    entries: [{ ...common, id: 'e', projectId: 'p' }] }],
  tasks: [{ id: 't', name: w(160), description: w(400), competitionId: 'c', entryId: 'e', deadline: '2026-06-18', status: 'In Progress', subtasks: [{ id: 's', text: w(160), done: false }] }],
  achievements: [{ id: 'a', name: w(160), result: w(150), organizer: w(150), award: w(150), notes: w(300), competitionId: 'c', entryId: 'e', date: '2026-06-01' }],
  prefs: { expanded: ['f', 'p', 'p-competitions'], profile: { name: w(60), workspace: w(60) },
    widgets: { taskQueue: true, pinned: true, awards: true }, widgetWidths: { deadlines: 'half', taskQueue: 'half', pinned: 'half', awards: 'half' } },
} }

for (const width of [375, 768, 1440]) test(`long text fits, controls have names and nothing logs an error at ${width}px`, async ({ app: page }) => {
  test.slow()
  const problems: string[] = []
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.push(m.text()) })
  page.on('pageerror', (e) => problems.push(e.message))
  await page.setViewportSize({ width, height: 900 })
  await page.goto('/settings')
  await page.getByLabel('Backup file').setInputFiles({ name: 'b.json', mimeType: '', buffer: Buffer.from(JSON.stringify(longWorkspace)) })
  await page.getByRole('dialog').getByRole('button', { name: 'Restore', exact: true }).click()
  await expect(page.locator('.toast')).toHaveText('Workspace restored.')

  const check = async (where: string) => {
    problems.push(...await page.evaluate((at) => {
      const found: string[] = []
      for (const el of [document.documentElement, ...document.querySelectorAll('.content, .dialog, .drawer, .sidebar')]) {
        if (el.scrollWidth > el.clientWidth + 1) found.push(`${at}: ${el.className || 'page'} is ${el.scrollWidth - el.clientWidth}px too wide`)
        const limit = el.getBoundingClientRect().right
        const widest = [...el.querySelectorAll('*')].filter((e) => e.checkVisibility() && e.getBoundingClientRect().right > limit + 1)[0]
        if (widest && el.scrollWidth > el.clientWidth + 1) found.push(widest.outerHTML.slice(0, 300))
      }
      for (const el of document.querySelectorAll<HTMLElement>('button, a, input:not([type=hidden]), select, textarea, [role=button]')) {
        if (!el.checkVisibility()) continue
        const labels = 'labels' in el ? [...(el as HTMLInputElement).labels ?? []].map((l) => l.textContent).join('') : ''
        if (!(el.getAttribute('aria-label') || el.textContent || el.title || labels).trim()) found.push(`${at}: unnamed ${el.outerHTML.slice(0, 120)}`)
      }
      const ids = [...document.querySelectorAll('[id]')].map((el) => el.id)
      for (const id of new Set(ids.filter((id, i) => ids.indexOf(id) !== i))) found.push(`${at}: duplicate id ${id}`)
      for (const img of document.images) if (!img.hasAttribute('alt')) found.push(`${at}: image without alt`)
      return found
    }, where))
  }
  const open = async (path: string, tabs = ['']) => {
    for (const tab of tabs) {
      await page.goto(path + tab)
      await page.locator('.wrap').waitFor()
      await check(path.replace(/[0-9a-f-]{36}/g, '#') + tab)
    }
  }
  const hrefOf = async (from: string, text: string) => {
    await page.goto(from)
    await page.locator('.wrap').getByText(text, { exact: true }).first().click()
    return new URL(page.url()).pathname
  }
  await open('/dashboard', [''])
  await open('/innovations')
  const innovation = await hrefOf('/innovations', w(79))
  await open(innovation, ['', '/competitions', '/tasks', '/files', '/achievements'])
  const competition = await hrefOf('/competitions', w(150))
  await open(competition, ['', '/requirements', '/entries', '/tasks', '/resources', '/results'])
  await open(`${innovation}/competitions`)
  await open('/tasks')
  for (const view of ['Kanban', 'Calendar', 'List']) {
    await page.locator('.wrap').getByRole('button', { name: view, exact: true }).click()
    await check(`/tasks ${view}`)
  }
  await page.locator('.wrap').getByText(w(160), { exact: true }).first().click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await check('task drawer')
  await open('/calendar')
  for (const view of ['Week', 'Agenda']) {
    await page.locator('.wrap').getByRole('button', { name: view, exact: true }).click()
    await check(`/calendar ${view}`)
  }
  await page.getByRole('button', { name: /^Notifications/ }).click()
  await check('notifications')
  await page.keyboard.press('Escape')
  await open('/achievements')
  await page.locator('.ach-open').first().click()
  await check('achievement dialog')
  await open('/plan')
  await page.locator('.plan-card').first().waitFor()
  await check('plans')
  await open('/settings')
  await page.getByRole('button', { name: 'Edit profile' }).click()
  await check('profile dialog')
  await page.keyboard.press('Escape')
  await page.keyboard.press('ControlOrMeta+k')
  await page.getByRole('dialog').locator('input').fill('WWW')
  await check('search dialog')
  expect(problems).toEqual([])
})

test('a server error while loading offers another try', async ({ app: page }) => {
  await page.route('**/rest/v1/folders*', (r) => r.fulfill({ status: 500, json: { message: 'internal detail' } }))
  await page.goto('/dashboard')
  await expect(page.getByText('Could not load your workspace')).toBeVisible({ timeout: 20_000 })
  await expect(page.getByText('internal detail')).toHaveCount(0)
  await page.unroute('**/rest/v1/folders*')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.locator('.stat-num').first()).toHaveText('6')
})
