import { test as base, type Page } from '@playwright/test'
import { FAKE_PORT, fixtureId, TEST_PASSWORD } from './test-ids'

/** `app` is a page signed in as a new user who owns the prototype's sample data. `plan` is the plan it starts with. */
export const test = base.extend<{ plan: string; email: string; id: (key: string) => string; app: Page }>({
  plan: ['ambis', { option: true }],
  email: async ({ request, plan }, use, info) => {
    const email = `${info.testId}-${info.retry}-${info.repeatEachIndex}@example.test`
    await request.post(`http://127.0.0.1:${FAKE_PORT}/test/seed`, { data: { email, plan } })
    await use(email)
  },
  id: async ({ email }, use) => { await use((key) => fixtureId(email, key)) },
  app: async ({ page, email }, use) => {
    await page.goto('/login')
    await signIn(page, email)
    await use(page)
  },
})

export async function signIn(page: Page, email: string, password = TEST_PASSWORD) {
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  if (password === TEST_PASSWORD) await page.locator('#topCollapse').waitFor()
}
