import { expect, test as base } from '@playwright/test'
import { test } from '../support/app-test'

base('visitors get the landing page without the app, and can go to the login page', async ({ page }) => {
  const scripts: string[] = []
  page.on('request', (r) => { if (r.resourceType() === 'script') scripts.push(r.url()) })
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Semua project lombamu rapi sampai juara.')
  await expect(page.locator('html')).toHaveAttribute('lang', 'id')
  await page.waitForLoadState('networkidle')
  expect(scripts.filter((url) => /App-/.test(url))).toEqual([])
  await page.getByRole('navigation', { name: 'Navigasi utama' }).getByRole('link', { name: 'Cara kerja' }).click()
  await expect(page.getByRole('heading', { name: 'Semuanya tercecer.' })).toBeInViewport()
  await page.getByRole('link', { name: 'Masuk' }).first().click()
  await expect(page.getByRole('button', { name: 'Masuk' })).toBeVisible()
  // Every other address still asks for a login.
  await page.goto('/plan')
  await expect(page).toHaveURL('/login')
})

test('someone signed in also gets the landing page, and logs in again after signing out', async ({ app: page }) => {
  await page.goto('/')
  await expect(page.locator('.lp')).toBeVisible()
  await expect(page.locator('#topCollapse')).toHaveCount(0)
  const enter = () => page.locator('.lp-login', { hasText: 'Masuk' }).click()
  await enter()
  await expect(page).toHaveURL('/dashboard')
  await page.goto('/settings')
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveURL('/login')
  await page.goto('/')
  await enter()
  await expect(page).toHaveURL('/login')
  await expect(page.locator('input[type=password]')).toBeVisible()
  await page.goto('/dashboard')
  await expect(page).toHaveURL('/login')
})

for (const width of [375, 768, 1440]) for (const dark of [false, true]) base(`landing at ${width}px, ${dark ? 'dark' : 'light'}`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 375 ? 812 : 900 })
  await page.addInitScript((on) => localStorage.setItem('invoult-dark', String(on)), dark)
  await page.goto('/')
  await page.locator('.lp-story').waitFor()
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  expect(await page.evaluate(() => document.querySelectorAll('.lp [id]').length - new Set([...document.querySelectorAll('.lp [id]')].map((el) => el.id)).size)).toBe(0)
  await page.waitForTimeout(1300)
  const name = `test-results/landing/${width}-${dark ? 'dark' : 'light'}`
  await page.screenshot({ path: `${name}-hero.png` })
  for (const at of [0, .1, .41, .65, .86, 1]) {
    await page.evaluate((at) => { const el = document.querySelector<HTMLElement>('.lp-story')!; window.scrollTo({ top: el.offsetTop + (el.offsetHeight - innerHeight) * at, behavior: 'instant' }) }, at)
    await page.waitForTimeout(650)
    await page.screenshot({ path: `${name}-story-${at * 100}.png` })
  }
})

for (const width of [375, 768, 1440]) for (const dark of [false, true]) base(`features to footer at ${width}px, ${dark ? 'dark' : 'light'}`, async ({ page }) => {
  const errors: string[] = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  await page.setViewportSize({ width, height: width === 375 ? 812 : 900 })
  await page.addInitScript((on) => localStorage.setItem('invoult-dark', String(on)), dark)
  await page.goto('/')
  for (const part of ['#fitur', '#demo', '#harga', '#faq', '.lp-end', '.lp-footer']) {
    await page.locator(part).evaluate((el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }))
    if (part === '#demo') await expect(page.locator('.lp-run')).toHaveClass(/ready/, { timeout: 10_000 })
    await page.waitForTimeout(900)
    await page.screenshot({ path: `test-results/landing/${width}-${dark ? 'dark' : 'light'}-${part.slice(1)}.png` })
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  expect(errors).toEqual([])
})

base('prices come from the server, can be asked for again, and lead to registration', async ({ page }) => {
  let broken = true
  await page.route('**/rest/v1/plans*', (route) => broken ? route.fulfill({ status: 500, body: '{}' }) : route.fallback())
  await page.goto('/')
  const prices = page.locator('#harga')
  await expect(prices).toContainText('Harga belum bisa dimuat.')
  broken = false
  await prices.getByRole('button', { name: 'Coba lagi' }).click()
  await expect(prices.locator('article')).toHaveCount(3)
  await expect(prices.locator('article').nth(2)).toContainText('49.000')
  await expect(prices.getByRole('link', { name: 'Mulai gratis' })).toHaveAttribute('href', '/register?plan=free')
  await prices.locator('article').nth(2).getByRole('link').click()
  await expect(page).toHaveURL('/register?plan=ambis')
})

base('one question is open at a time, also from the keyboard', async ({ page }) => {
  await page.goto('/')
  const open = page.locator('#faq details[open]')
  await expect(open).toHaveCount(1)
  await page.locator('#faq summary').nth(2).focus()
  await page.keyboard.press('Enter')
  await expect(open).toHaveCount(1)
  await expect(open).toContainText('Apakah AI bisa salah membaca poster?')
})

base('without motion, everything is in place at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await expect(page.locator('.lp-preview')).toHaveCSS('animation-name', 'none')
  await expect(page.locator('.lp-stage')).toHaveCount(4)
  await expect(page.getByRole('heading', { name: 'Setiap lomba punya jejak.' })).toHaveCount(1)
})

base('the story follows the scroll in both directions', async ({ page }) => {
  await page.goto('/')
  const to = (at: number) => page.evaluate((at) => { const el = document.querySelector<HTMLElement>('.lp-story')!; window.scrollTo({ top: el.offsetTop + (el.offsetHeight - innerHeight) * at, behavior: 'instant' }) }, at)
  await to(1)
  await expect(page.locator('[data-k=day]')).toHaveText('Hari H')
  await expect(page.locator('.lp-stage')).toHaveAttribute('data-act', '4')
  await to(0)
  await expect(page.locator('[data-k=day]')).toHaveText('H-30')
  await expect(page.locator('.lp-stage')).toHaveAttribute('data-act', '1')
})

base('the demo opens in its window on the landing page', async ({ page }) => {
  await page.goto('/')
  await page.locator('.lp-run').scrollIntoViewIfNeeded()
  await expect(page.locator('.lp-run')).toHaveClass(/ready/)
  await expect(page.frameLocator('.lp-window iframe').getByRole('heading', { name: 'Ringkasan' })).toBeVisible()
})

base('the demo can be looked at, and asks for an account before any change', async ({ page }) => {
  await page.goto('/demo/plan')
  await expect(page.getByText('Halaman ini butuh akun')).toBeVisible()
  await page.goto('/demo')
  const signUp = page.getByRole('dialog', { name: 'Masuk untuk melanjutkan' })
  const closed = async () => { await signUp.getByRole('button', { name: 'Tutup' }).click(); await expect(signUp).toHaveCount(0) }
  await page.getByRole('button', { name: 'Buat baru' }).click()
  await closed()
  // A task can be opened, but not changed.
  await page.getByText('Perbarui proyeksi keuangan').first().click()
  await page.locator('.ws-drawer').getByRole('checkbox').first().click()
  await closed()
  await page.getByRole('button', { name: 'Buka asisten' }).click()
  await page.getByRole('textbox', { name: /pesan|tanya|tulis/i }).fill('deadline terdekat apa?')
  await page.keyboard.press('Enter')
  await signUp.getByRole('link', { name: 'Daftar' }).click()
  await expect(page).toHaveURL('/register')
})
