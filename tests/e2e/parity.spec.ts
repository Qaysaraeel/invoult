// Compares the React shell with invoult.html pixel by pixel. The prototype is rendered live, so it stays the source of truth.
import { expect, type Page, type TestInfo } from '@playwright/test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { test } from '../support/app-test'
import type { Attachment, Requirement } from '../../src/data/types'
import { fixtureFiles, fixtureWorkspace } from '../support/fixture'

const prototypeUrl = pathToFileURL(resolve('invoult.html')).href
const inter = readFileSync('node_modules/@fontsource-variable/inter/files/inter-latin-opsz-normal.woff2').toString('base64')

type Id = (key: string) => string
type Screen = {
  name: string; app: (id: Id) => string; proto: string
  /** Compare the whole page. Otherwise only the headings. */
  body?: boolean
  /** Viewport height, for pages longer than one screen. */
  height?: number
  /** Steps after opening, on the prototype and on the app. */
  act?: [proto: (page: Page) => Promise<unknown>, app: (page: Page) => Promise<unknown>]
}
const button = (name: string) => (page: Page) => page.locator('.wrap').getByRole('button', { name, exact: true }).click()
const both = (step: (page: Page) => Promise<unknown>): Screen['act'] => [step, step]
const menu = (item?: string) => async (page: Page) => {
  await page.locator('.wrap').getByLabel('Actions for Digital Business').click()
  if (item) await page.getByRole('menuitem', { name: item }).click()
}

const protoFiles = (match: (f: Attachment) => boolean) => fixtureWorkspace.attachments.filter(match).map((f) => ({
  id: f.id, kind: f.kind === 'link' ? 'link' : 'local', name: f.name, size: f.size_bytes, mime: f.mime_type, url: f.external_url,
  data: f.kind === 'file' ? `data:${f.mime_type};base64,${fixtureFiles[f.id]!.toString('base64')}` : undefined,
}))
const protoRequirements = (match: (r: Requirement) => boolean) => fixtureWorkspace.requirements.filter(match).map((r) => ({ id: r.id, text: r.text, done: r.is_done }))
const c1 = fixtureWorkspace.competitions[0]!
const e1 = fixtureWorkspace.entries[0]!
/** Gives VibeIT and its Loyalin entry the fixture's content, in the prototype's own format. */
const fillVibeIT = `Object.assign(ensureCompetition(getContest('c1')),${JSON.stringify({
  organizer: c1.organizer, date: c1.deadline, guidebookUrl: c1.guidebook_url, team: c1.team, notes: c1.notes,
  requirements: protoRequirements((r) => r.competition_id === 'c1'), resources: protoFiles((f) => f.competition_id === 'c1'),
  timeline: fixtureWorkspace.milestones.map((m) => ({ id: m.id, name: m.name, date: m.milestone_date })),
  result: { placement: c1.result_placement, award: c1.result_award, certificateUrl: c1.result_certificate_url, feedback: c1.result_feedback, evaluation: '' },
})});Object.assign(getEntry(getContest('c1'),'entry-c1-p1'),${JSON.stringify({
  deadline: e1.deadline_override, team: e1.team, notes: e1.notes, requirements: protoRequirements((r) => r.entry_id === 'e1'), resources: protoFiles((f) => f.entry_id === 'e1'),
})});`
/** Gives the prototype the fixture's tasks and achievements. */
const [t1, t2, t3] = fixtureWorkspace.tasks
const a1 = fixtureWorkspace.achievements[0]!
const fillTasks = `state.tasks.forEach((t,i)=>Object.assign(t,${JSON.stringify([t1, t2, t3].map((t) => ({
  description: t!.description, status: t!.status, priority: t!.priority, deadline: t!.deadline ?? '',
  subtasks: fixtureWorkspace.subtasks.filter((x) => x.task_id === t!.id).map((x) => ({ id: x.id, text: x.text, done: x.is_done })),
})))}[i]));Object.assign(state.achievements[0],${JSON.stringify({
  date: a1.achieved_date, level: a1.level, organizer: a1.organizer, certificateUrl: a1.evidence_url, projectId: 'p1',
})});`
const contest = (tab: string) => ({
  app: (id: Id) => `/competitions/${id('c1')}/${tab.toLowerCase()}`, proto: `${fillVibeIT}${fillTasks}navigate('contest','c1','${tab}')`, body: true, height: 1100,
})
const entry = (tab: string) => ({
  app: (id: Id) => `/competitions/${id('c1')}/entries/${id('e1')}/${tab.toLowerCase()}`, proto: `${fillVibeIT}${fillTasks}navigateEntry('c1','entry-c1-p1','${tab}')`, body: true, height: 1100,
})
const contests = { app: () => '/competitions', proto: `${fillVibeIT}${fillTasks}navigate('competitions')`, body: true, height: 1100 }
const linkedTo = { app: (id: Id) => `/innovations/${id('p1')}/competitions`, proto: `${fillVibeIT}${fillTasks}navigate('project','p1','Competitions')`, body: true }
const pick = (action: string, item: string) => async (page: Page) => {
  await button(action)(page)
  await page.getByRole('menuitem', { name: item }).click()
}
const home = { app: () => '/dashboard', proto: `${fillVibeIT}${fillTasks}navigate('home')`, body: true, height: 1200 }
const customize = button('Customize')
/** Turns on the optional widgets, with something pinned. */
const showWidgets = (width: string) => async (page: Page) => {
  await page.locator('.wrap').getByLabel('Actions for Animation').click()
  await page.getByRole('menuitem', { name: 'Pin to favorites' }).click()
  await page.locator('.wrap').getByLabel('Actions for Loyalin').click()
  await page.getByRole('menuitem', { name: 'Pin to favorites' }).click()
  await customize(page)
  for (const name of ['Pending tasks', 'Pinned items', 'Recent achievements']) await page.getByLabel(`Show ${name}`).click()
  for (const name of ['Upcoming competitions', 'Pending tasks', 'Pinned items', 'Recent achievements']) await page.getByLabel(`${name} width`).selectOption(width)
  await page.getByRole('button', { name: 'Done' }).click()
}
/** Leaves out the groups whose text had to change with cloud storage, the new Account group and the new Language row. */
const settingsOnly = (page: Page) => page.evaluate(() => {
  document.querySelector('.heading p')!.textContent = ''
  document.querySelectorAll('.settings-group').forEach((g, i) => { if (i > 2) g.remove() })
  document.querySelector('.settings-file-help')!.remove()
  document.querySelector('[aria-label=Language]')?.closest('.setting-row')!.remove()
})
const tasks = { app: () => '/tasks', proto: `${fillVibeIT}${fillTasks}navigate('tasks')`, body: true }
const calendar = { app: () => '/calendar', proto: `${fillVibeIT}${fillTasks}navigate('calendar')`, body: true, height: 1000 }
const achievements = { app: () => '/achievements', proto: `${fillTasks}navigate('achievements')`, body: true }
const openTask = (page: Page) => page.locator('.wrap').getByText('Prepare video demo').first().click()
const openAward = (page: Page) => page.locator('.wrap').getByText('MOYI 2025').click()

/** Stiq's sections and files from the fixture, in the prototype's own format. */
const stiq = {
  sections: fixtureWorkspace.sections.map(({ id, type, title, payload }) =>
    ({ id, type, title, ...payload, fileIds: fixtureWorkspace.sectionFiles.filter((f) => f.section_id === id).map((f) => f.attachment_id) })),
  files: protoFiles((f) => f.innovation_id === 'p5'),
}
const openStiq = (tab = 'Overview') => `getProject('p5').workspace=${JSON.stringify(stiq)};navigate('project','p5','${tab}')`
const sections = { app: (id: Id) => `/innovations/${id('p5')}`, proto: openStiq(), body: true, height: 1900 }
const files = { app: (id: Id) => `/innovations/${id('p5')}/files`, proto: openStiq('Files'), body: true }
const inSection = (title: string, name: string) => (page: Page) =>
  page.locator('.ws-block', { hasText: title }).getByRole('button', { name, exact: true }).first().click()
const sectionMenu = (title: string, item: string) => async (page: Page) => {
  await inSection(title, 'Section actions')(page)
  await page.getByRole('menuitem', { name: item }).click()
}

const innovations = { app: () => '/innovations', proto: `navigate('innovations')`, body: true }
const SCREENS: Screen[] = [
  { name: 'home', ...home },
  { name: 'home-all', ...home, height: 1900, act: both(showWidgets('full')) },
  { name: 'home-half', ...home, height: 1700, act: both(showWidgets('half')) },
  { name: 'home-none', ...home, act: both(async (p) => { await customize(p); for (const t of await p.locator('.toggle').all()) if (await t.getAttribute('aria-checked') === 'true') { await t.click(); await expect(t).toHaveAttribute('aria-checked', 'false') } await p.getByRole('button', { name: 'Done' }).click() }) },
  { name: 'customize', ...home, act: both(customize) },
  { name: 'settings', app: () => '/settings', proto: `navigate('settings')`, body: true, height: 1100, act: both(settingsOnly) },
  { name: 'profile-edit', app: () => '/settings', proto: `navigate('settings')`, body: true, act: both(async (p) => { await settingsOnly(p); await button('Edit profile')(p) }) },
  { name: 'innovation', app: (id) => `/innovations/${id('p1')}`, proto: `getProject('p1').about='Digital loyalty platform';navigate('project','p1')`, body: true },
  ...['Overview', 'Entries', 'Requirements', 'Timeline', 'Resources'].map((tab) => ({ name: `competition-${tab.toLowerCase()}`, ...contest(tab) })),
  ...['Overview', 'Requirements', 'Resources'].map((tab) => ({ name: `entry-${tab.toLowerCase()}`, ...entry(tab) })),
  { name: 'competition-results', ...contest('Results') },
  { name: 'entry-results', ...entry('Results') },
  { name: 'competitions', ...contests },
  { name: 'competitions-filter', ...contests, act: both((p) => p.getByLabel('Filter by status').selectOption('Planning')) },
  { name: 'competitions-none', ...contests, act: both((p) => p.getByPlaceholder('Search competitions').fill('zzz')) },
  { name: 'competition-new', ...contests, act: both(button('New competition')) },
  { name: 'competition-edit', ...contest('Overview'), act: both(pick('Competition actions', 'Edit competition')) },
  { name: 'competition-delete', ...contest('Overview'), act: both(pick('Competition actions', 'Delete competition')) },
  { name: 'entry-edit', ...entry('Overview'), act: both(pick('Entry actions', 'Edit entry')) },
  { name: 'entry-menu', ...entry('Overview'), act: both(button('Entry actions')) },
  { name: 'entry-unlink', ...entry('Overview'), act: both(pick('Entry actions', 'Unlink innovation')) },
  { name: 'link-innovations', ...contest('Entries'), act: both(button('Link innovations')) },
  { name: 'requirement-new', ...contest('Requirements'), act: both(button('Add requirement')) },
  { name: 'milestone-edit', ...contest('Timeline'), act: both(button('Edit milestone')) },
  { name: 'result-edit', ...contest('Results'), act: both(button('Edit result')) },
  { name: 'resource-link', ...contest('Resources'), act: both(button('Add document link')) },
  { name: 'innovation-competitions', ...linkedTo },
  { name: 'link-competitions', ...linkedTo, act: both(button('Link competition')) },
  { name: 'competition-tasks', ...contest('Tasks'), act: both((p) => p.getByLabel('Include entry tasks').check()) },
  { name: 'entry-tasks', ...entry('Tasks') },
  { name: 'innovation-tasks', app: (id) => `/innovations/${id('p1')}/tasks`, proto: `${fillVibeIT}${fillTasks}navigate('project','p1','Tasks')`, body: true },
  { name: 'innovation-achievements', app: (id) => `/innovations/${id('p1')}/achievements`, proto: `${fillVibeIT}${fillTasks}navigate('project','p1','Achievements')`, body: true },
  { name: 'record-achievement', ...entry('Results'), proto: `${fillVibeIT}${fillTasks}getEntry(getContest('c1'),'entry-c1-p1').result.placement='x';navigate('contest','c1','Results')`,
    app: (id) => `/competitions/${id('c1')}/results`, act: both(button('Record achievement')) },
  { name: 'tasks', ...tasks },
  { name: 'tasks-none', ...tasks, act: both((p) => p.getByPlaceholder('Search tasks').fill('zzz')) },
  { name: 'tasks-board', ...tasks, act: both(button('Kanban')) },
  { name: 'tasks-calendar', ...tasks, height: 1000, act: both(button('Calendar')) },
  { name: 'task-menu', ...tasks, act: both((p) => p.getByLabel('Task actions').first().click()) },
  { name: 'task-new', ...tasks, act: both(button('New task')) },
  { name: 'task-edit', ...tasks, act: both(async (p) => { await openTask(p); await p.getByRole('button', { name: 'Edit task' }).click() }) },
  { name: 'task-delete', ...tasks, act: both(async (p) => { await openTask(p); await p.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click() }) },
  { name: 'task-drawer', ...tasks, act: both(openTask) },
  { name: 'calendar', ...calendar },
  { name: 'calendar-week', ...calendar, act: both(button('Week')) },
  { name: 'calendar-agenda', ...calendar, act: both(button('Agenda')) },
  { name: 'calendar-empty', ...calendar, act: both(async (p) => { await button('Agenda')(p); await button('Previous period')(p) }) },
  { name: 'calendar-day', ...calendar, act: both(button('View 18 Jun 2026')) },
  { name: 'calendar-new', ...calendar, act: both(button('New task')) },
  { name: 'achievements', ...achievements },
  { name: 'achievement', ...achievements, act: both(openAward) },
  { name: 'achievement-edit', ...achievements, act: both(async (p) => { await openAward(p); await p.getByRole('dialog').getByRole('button', { name: 'Edit', exact: true }).click() }) },
  { name: 'achievement-new', ...achievements, act: both(button('New achievement')) },
  { name: 'innovations', ...innovations },
  { name: 'innovations-list', ...innovations, act: both((p) => p.getByLabel('List view').click()) },
  { name: 'innovations-no-match', ...innovations, act: both((p) => p.getByPlaceholder('Search this view').fill('zzz')) },
  { name: 'folder', app: (id) => `/folders/${id('f1')}`, proto: `navigate('folder','f1')`, body: true },
  { name: 'new-folder', ...innovations, act: both((p) => p.locator('.heading').getByRole('button', { name: 'New folder' }).click()) },
  { name: 'new-innovation', ...innovations, act: both(button('New innovation')) },
  { name: 'folder-menu', ...innovations, act: both(menu()) },
  { name: 'move-folder', ...innovations, act: both(menu('Move to…')) },
  { name: 'delete-folder', ...innovations, act: both(menu('Delete folder')) },
  { name: 'sections', ...sections },
  { name: 'section-inline', ...sections, act: both(inSection('About this innovation', 'Edit About this innovation')) },
  { name: 'section-menu', ...sections, act: both(inSection('Launch steps', 'Section actions')) },
  { name: 'section-new', ...sections, act: both(button('Add custom section')) },
  { name: 'section-delete', ...sections, act: both(sectionMenu('Documents', 'Delete section')) },
  { name: 'edit-text', ...sections, act: both(sectionMenu('About this innovation', 'Edit section')) },
  { name: 'edit-links', ...sections, act: both(inSection('Quick links', 'Add link')) },
  { name: 'edit-checklist', ...sections, act: both(inSection('Launch steps', 'Add item')) },
  { name: 'edit-table', ...sections, act: both(inSection('Competitors', 'Edit table')) },
  { name: 'attach-existing', ...sections, act: both(inSection('Documents', 'Choose existing')) },
  { name: 'files', ...files },
  { name: 'file-link', ...files, act: both(button('Add document link')) },
  { name: 'file-delete', ...files, act: both((p) => p.getByRole('button', { name: 'Delete file' }).first().click()) },
  { name: 'preview-image', ...files, act: both((p) => p.locator('.ws-file-open').nth(0).click()) },
  { name: 'preview-text', ...files, act: both((p) => p.locator('.ws-file-open').nth(1).click()) },
  { name: 'preview-link', ...files, act: both((p) => p.locator('.ws-file-open').nth(2).click()) },
]

async function openPrototype(page: Page, dark: boolean, script: string) {
  await page.goto(prototypeUrl)
  await page.addStyleTag({ content: `@font-face{font-family:Inter;font-weight:100 900;src:url(data:font/woff2;base64,${inter})}` })
  await page.evaluate(`state.prefs.profile={name:'Demo User',workspace:'Personal workspace'};state.prefs.dark=${dark};${script}`)
}
async function openApp(page: Page, dark: boolean, path: string) {
  await page.goto(path)
  await page.locator('#topCollapse').waitFor()
  if (dark) await page.getByLabel('Toggle appearance').click()
}
/** Without `body` only the headings are kept. */
async function shoot(page: Page, body = false) {
  const hide = body ? '' : '.wrap>*:not(.detail-head):not(.tabs){visibility:hidden!important}'
  // The logo was redrawn on purpose, and the prototype has no assistant, chat page or notifications, and its button moves the toast up.
  await page.addStyleTag({ content: `${hide}.content{overflow:hidden!important}.wrap>.ws-files-info,.mark,.ai-fab{visibility:hidden}body .toast{bottom:25px!important}:is(.nav[aria-label="AI chat"],.bell){display:none}` })
  // The prototype focuses a dialog field one frame after opening; blur only after that.
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
  await page.evaluate(() => { (document.activeElement as HTMLElement | null)?.blur(); return document.fonts.ready })
  await page.mouse.move(0, 0)
  await page.waitForFunction(() => [...document.images].every((i) => i.src && i.complete) && !document.querySelector('.dialog [role=status]'))
  return page.screenshot({ animations: 'disabled' })
}
async function compare(name: string, proto: Buffer, app: Buffer, info: TestInfo) {
  const file = info.snapshotPath(name)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, proto)
  expect(app).toMatchSnapshot(name, { maxDiffPixels: 0, threshold: 0.1 })
}

test.use({ contextOptions: { reducedMotion: 'reduce' } })

for (const width of [375, 768, 1440]) for (const dark of [false, true]) {
  const variant = `${width}-${dark ? 'dark' : 'light'}`
  test.describe(variant, () => {
    test.use({ viewport: { width, height: 900 } })

    for (const screen of SCREENS) test(screen.name, async ({ app: page, id }, info) => {
      // Both apps mark today and overdue tasks.
      await page.clock.setFixedTime('2026-06-15T09:00:00')
      if (screen.height) await page.setViewportSize({ width, height: screen.height })
      await openPrototype(page, dark, screen.proto)
      await screen.act?.[0](page)
      const proto = await shoot(page, screen.body)
      await openApp(page, dark, screen.app(id))
      await screen.act?.[1](page)
      await compare(`${screen.name}-${variant}.png`, proto, await shoot(page, screen.body), info)
    })

    test('create dialog', async ({ app: page }, info) => {
      await openPrototype(page, dark, `navigate('home')`)
      await page.locator('#createTop').click()
      const proto = await shoot(page)
      await openApp(page, dark, '/dashboard')
      await page.getByLabel('Create new').click()
      await compare(`create-${variant}.png`, proto, await shoot(page), info)
    })

    test('search dialog', async ({ app: page }, info) => {
      await openPrototype(page, dark, `${fillTasks}navigate('home')`)
      await page.keyboard.press('ControlOrMeta+k')
      await page.locator('#searchInput').fill('loyalin')
      const proto = await shoot(page)
      await openApp(page, dark, '/dashboard')
      await page.keyboard.press('ControlOrMeta+k')
      await page.locator('.search-box').fill('loyalin')
      await compare(`search-${variant}.png`, proto, await shoot(page), info)
    })

    if (width === 375) test('mobile sidebar', async ({ app: page }, info) => {
      await openPrototype(page, dark, `navigate('home')`)
      await page.locator('#topCollapse').click()
      const proto = await shoot(page)
      await openApp(page, dark, '/dashboard')
      await page.locator('#topCollapse').click()
      await compare(`sidebar-${variant}.png`, proto, await shoot(page), info)
    })
  })
}
