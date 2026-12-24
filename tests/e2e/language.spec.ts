import { expect, type Page } from '@playwright/test'
import { indonesian } from '../../src/lib/dictionary'
import { signIn, test } from '../support/app-test'

/** Chooses a language and waits until it is saved. */
const choose = async (page: Page, label: string, value: 'en' | 'id') => {
  await page.goto('/settings')
  await page.getByLabel(label, { exact: true }).focus()
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === 'PATCH' && r.request().postDataJSON()?.prefs?.language === value),
    page.getByLabel(label, { exact: true }).selectOption(value),
  ])
}

test('the language changes at once and is kept after a reload, on the login page and by a reset', async ({ app: page, email }) => {
  await choose(page, 'Language', 'id')
  const title = page.locator('.heading h1')
  await expect(title).toHaveText('Pengaturan')
  await expect(page.getByLabel('Bahasa', { exact: true })).toBeFocused()
  await expect(page.locator('html')).toHaveAttribute('lang', 'id')
  await page.reload()
  await expect(title).toHaveText('Pengaturan')
  await page.getByRole('button', { name: 'Atur ulang', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Atur ulang', exact: true }).click()
  await expect(page.locator('.toast')).toHaveText('Pengaturan bawaan dipulihkan. Data tetap ada.')
  await expect(title).toHaveText('Pengaturan')
  await page.getByRole('button', { name: 'Keluar', exact: true }).click()
  await expect(page.getByText('Masuk ke invoult.')).toBeVisible()
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Kata sandi').fill('wrong')
  await page.getByRole('button', { name: 'Masuk' }).click()
  await expect(page.getByText('Email atau kata sandi salah.')).toBeVisible()
  await page.evaluate(() => localStorage.clear())
  await page.goto('/login')
  await signIn(page, email)
  // From the account, not from this browser.
  await expect(page.locator('html')).toHaveAttribute('lang', 'id')
  await choose(page, 'Bahasa', 'en')
  await expect(title).toHaveText('Settings')
})

test('the starting sections follow the language until they are renamed', async ({ app: page, id }) => {
  await choose(page, 'Language', 'id')
  await page.goto(`/innovations/${id('p1')}`)
  await page.getByLabel('Ubah Link cepat').click()
  const box = page.getByRole('dialog')
  await expect(box.getByLabel('Nama bagian')).toHaveValue('Link cepat')
  const patch = () => page.waitForRequest((r) => r.method() === 'PATCH' && r.url().includes('/innovation_sections'))
  const [kept] = await Promise.all([patch(), box.getByRole('button', { name: 'Simpan perubahan' }).click()])
  expect(kept.postDataJSON().title).toBe('Quick links')
  await expect(page.locator('.toast')).toHaveText('Bagian disimpan.')
  await page.getByLabel('Ubah Link cepat').click()
  await box.getByLabel('Nama bagian').fill('Tautan saya')
  const [renamed] = await Promise.all([patch(), box.getByRole('button', { name: 'Simpan perubahan' }).click()])
  expect(renamed.postDataJSON().title).toBe('Tautan saya')
  await expect(page.getByRole('heading', { name: 'Tautan saya' })).toBeVisible()
})

test('statuses are stored in English and can be found in Indonesian', async ({ app: page }) => {
  await choose(page, 'Language', 'id')
  await page.goto('/tasks')
  await page.getByRole('button', { name: 'Tugas baru' }).click()
  await page.getByLabel('Nama tugas').fill('Uji bahasa')
  await page.locator('select[name=priority]').selectOption({ label: 'Tinggi' })
  const saved = page.waitForRequest((r) => r.method() === 'POST' && r.url().includes('/tasks'))
  await page.getByRole('button', { name: 'Buat tugas' }).click()
  expect((await saved).postDataJSON()).toMatchObject({ name: 'Uji bahasa', priority: 'High', status: 'To Do' })
  await page.getByLabel('Saring prioritas tugas').selectOption({ label: 'Tinggi' })
  await page.getByLabel('Cari tugas').fill('belum dimulai')
  await expect(page.locator('.tm-task-open', { hasText: 'Uji bahasa' })).toBeVisible()
})

/** Every English text that is written differently in Indonesian, as a pattern. The three left out are also names in the sample data. */
const english = Object.entries(indonesian).filter(([en, id]) => en !== id && !['Guidebook', 'Certificate', 'Finalist'].includes(en) && /[a-z]{2}/.test(en.replace(/\{\w+\}/g, '')))
  .map(([en]) => `^${en.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{(n|done|total|skipped|folders|innovations)\}/g, '\\d+').replace(/\{\w+\}/g, '.+')}$`)

const PAGES: [string, (id: (key: string) => string) => string][] = [
  ['home', () => '/dashboard'], ['innovations', () => '/innovations'], ['folder', (id) => `/folders/${id('f1')}`], ['competitions', () => '/competitions'],
  ['tasks', () => '/tasks'], ['calendar', () => '/calendar'], ['chat', () => '/chat'], ['achievements', () => '/achievements'], ['settings', () => '/settings'],
  ...['', '/files', '/competitions', '/tasks', '/achievements'].map((tab): (typeof PAGES)[number] => [`innovation${tab}`, (id) => `/innovations/${id('p1')}${tab}`]),
  ...['', '/entries', '/requirements', '/timeline', '/resources', '/results'].map((tab): (typeof PAGES)[number] => [`competition${tab}`, (id) => `/competitions/${id('c1')}${tab}`]),
  ...['', '/requirements', '/tasks', '/resources', '/results'].map((tab): (typeof PAGES)[number] => [`entry${tab}`, (id) => `/competitions/${id('c1')}/entries/${id('e1')}${tab}`]),
]

// Opens a page, then everything its buttons and menus open, and looks for English text and content that does not fit.
for (const width of [375, 1440]) for (const [name, path] of PAGES) test(`Indonesian is complete and fits: ${name} at ${width}px`, async ({ app: page, id }) => {
  test.setTimeout(90_000)
  await page.setViewportSize({ width, height: 900 })
  await choose(page, 'Language', 'id')
  const problems = new Set<string>()
  const check = async (where: string) => {
    for (const p of await page.evaluate((patterns) => {
      const found: string[] = []
      const all = patterns.map((p) => new RegExp(p))
      const texts = [...document.querySelectorAll('body *')].flatMap((el) => [
        ...[...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent!), ...['aria-label', 'title', 'placeholder'].map((a) => el.getAttribute(a) ?? '')])
      for (const text of new Set(texts.map((x) => x.replace(/\s+/g, ' ').trim()))) if (text && all.some((p) => p.test(text))) found.push(`English: ${text}`)
      for (const el of [document.documentElement, ...document.querySelectorAll('.content, .dialog, .ws-drawer, .sidebar')])
        if (el.clientWidth && el.scrollWidth > el.clientWidth + 1) found.push(`${el.className || 'page'} is ${el.scrollWidth - el.clientWidth}px too wide`)
      return found
    }, english)) problems.add(`${where}: ${p}`)
  }
  const url = path(id)
  const open = async () => { await page.goto(url); await page.locator('.wrap').waitFor() }
  await open()
  await check('page')
  const buttons = page.locator('.wrap button')
  const labels = await buttons.evaluateAll((els) => els.map((el) => el.getAttribute('aria-label') ?? el.textContent!))
  const seen = new Set<string>()
  for (const label of labels) {
    if (seen.has(label) || /^\d+$/.test(label) || label === 'Keluar') continue
    seen.add(label)
    const click = () => buttons.evaluateAll((els, name) => {
      (els as HTMLButtonElement[]).find((el) => el.checkVisibility() && (el.getAttribute('aria-label') ?? el.textContent) === name)?.click()
    }, label)
    await click()
    await check(label)
    const items = await page.getByRole('menuitem').allTextContents()
    for (const [j, item] of items.entries()) {
      if (j) { await open(); await click() }
      // Moving a section changes which moves its menu offers next.
      const target = page.getByRole('menuitem', { name: item, exact: true })
      await page.getByRole('menuitem').first().waitFor()
      if (!await target.count()) continue
      await target.click()
      await check(`${label} > ${item}`)
    }
    await open()
  }
  if (name === 'home') for (let i = 0; i < 5; i += 1) {
    await page.locator('.topbar .btn.primary').click()
    await check('create')
    await page.locator('.menu-item').nth(i).click()
    await check(`create ${i}`)
    await page.keyboard.press('Escape')
  }
  expect([...problems]).toEqual([])
})
