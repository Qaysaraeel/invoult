import { expect, test as base, type Page } from '@playwright/test'
import { test } from '../support/app-test'
import { TEST_PASSWORD } from '../support/test-ids'

const register = async (page: Page, answer: { status: number; json: object }) => {
  let sent: Record<string, unknown> = {}
  await page.route('**/auth/v1/signup**', (route) => { sent = route.request().postDataJSON() as typeof sent; return route.fulfill(answer) })
  await page.goto('/register')
  await page.getByLabel('Name').fill('Sari Dewi')
  await page.getByLabel('Email').fill('sari@example.test')
  await page.getByLabel('Password').fill('kata-sandi-panjang')
  await page.getByRole('button', { name: 'Sign up' }).click()
  return () => sent
}

test('a wrong password is explained, and the right one opens the page that was asked for', async ({ page, email }) => {
  await page.goto('/tasks')
  await expect(page).toHaveURL('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('salah')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('alert')).toHaveText('Email or password is incorrect.')
  await page.getByLabel('Password').fill(TEST_PASSWORD)
  await page.getByRole('button', { name: 'Show', exact: true }).click()
  await expect(page.getByLabel('Password')).toHaveAttribute('type', 'text')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL('/tasks')
  await page.goto('/register')
  await expect(page).toHaveURL('/dashboard')
})

base('registering sends the name and asks to confirm the email', async ({ page }) => {
  const sent = await register(page, { status: 200, json: { id: 'x', email: 'sari@example.test', identities: [] } })
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible()
  await expect(page.getByRole('status')).toContainText('sari@example.test')
  expect(sent()).toMatchObject({ email: 'sari@example.test', data: { display_name: 'Sari Dewi' } })
  await page.getByRole('button', { name: 'Fill in again' }).click()
  await expect(page.getByLabel('Name')).toBeVisible()
})

base('closed registration is explained, and a short password is not sent', async ({ page }) => {
  await register(page, { status: 422, json: { code: 'signup_disabled', error_code: 'signup_disabled', msg: 'Signups not allowed' } })
  await expect(page.getByRole('alert')).toHaveText('Registration is not open yet.')
  await page.getByLabel('Password').fill('pendek')
  expect(await page.getByLabel('Password').evaluate((el: HTMLInputElement) => el.validity.valid)).toBe(false)
})

for (const width of [375, 768, 1440]) for (const dark of [false, true]) base(`login and register at ${width}px, ${dark ? 'dark' : 'light'}`, async ({ page }) => {
  const errors: string[] = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  await page.setViewportSize({ width, height: width === 375 ? 700 : 900 })
  await page.addInitScript((on) => { localStorage.setItem('invoult-dark', String(on)); localStorage.setItem('invoult-language', 'id') }, dark)
  for (const path of ['login', 'register']) {
    await page.goto(`/${path}`)
    await expect(page.locator('.auth-submit')).toBeInViewport()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
    await page.waitForTimeout(900)
    await page.screenshot({ path: `test-results/auth/${path}-${width}-${dark ? 'dark' : 'light'}.png` })
  }
  expect(errors).toEqual([])
})

const join = async (page: Page, email: string) => {
  await page.getByLabel('Nama').fill('Juri Lomba')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Kata sandi').fill('kata-sandi-panjang')
  await page.getByRole('button', { name: 'Daftar' }).click()
}

for (const width of [375, 1440]) for (const dark of [false, true]) base(`from a price to a paid plan at ${width}px, ${dark ? 'dark' : 'light'}`, async ({ page }, info) => {
  await page.setViewportSize({ width, height: 900 })
  await page.addInitScript((on) => { if (!localStorage.getItem('invoult-dark')) localStorage.setItem('invoult-dark', String(on)) }, dark)
  const shot = async (name: string) => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), name).toBeLessThanOrEqual(0)
    await page.screenshot({ path: `test-results/start/${width}-${dark ? 'dark' : 'light'}-${name}.png`, fullPage: true, animations: 'disabled' })
  }
  await page.goto('/')
  await page.getByRole('link', { name: 'Langganan Pelajar' }).click()
  await join(page, `pay-${info.testId}-${info.repeatEachIndex}@example.test`)
  await expect(page).toHaveURL('/start?plan=student')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bayar paket Pelajar')
  await shot('method')
  // The choice can still be changed, and Back returns to it.
  await page.getByRole('button', { name: 'Ganti paket' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Pilih paket Anda')
  await shot('choose')
  await page.getByRole('button', { name: 'Pilih Ambis' }).click()
  await page.getByRole('button', { name: 'Bayar Rp49.000' }).click()
  await shot('qris')
  // A failure keeps the page, and paying can be tried again.
  await page.route('**/rpc/buy_demo', (route) => route.abort(), { times: 1 })
  await page.getByRole('button', { name: 'Saya sudah bayar' }).click()
  await expect(page.getByRole('alert')).not.toBeEmpty()
  await page.getByRole('button', { name: 'Saya sudah bayar' }).click()
  await expect(page.getByRole('heading', { name: 'Pembayaran berhasil' })).toBeVisible()
  await shot('done')
  await page.getByRole('button', { name: 'Buka ruang kerja' }).click()
  await expect(page).toHaveURL('/dashboard')
  await page.goto('/plan')
  await expect(page.locator('.plan-now')).toContainText('400 dari 400')
  await expect(page.locator('.usage-value')).toHaveText('Rp49.000 · Demo')
})

base('a new account chooses a plan, unless it came for the free one', async ({ page, context }, info) => {
  const email = (n: number) => `free${n}-${info.testId}-${info.repeatEachIndex}@example.test`
  await page.addInitScript(() => localStorage.setItem('invoult-language', 'id'))
  await page.goto('/register')
  await join(page, email(1))
  await expect(page).toHaveURL('/start')
  await page.getByRole('button', { name: 'Mulai gratis' }).click()
  await expect(page.locator('#topCollapse')).toBeVisible()
  await context.clearCookies()
  await page.evaluate(() => localStorage.clear())
  await page.goto('/register?plan=free')
  await join(page, email(2))
  await expect(page.locator('#topCollapse')).toBeVisible()
  await expect(page).toHaveURL('/dashboard')
})
