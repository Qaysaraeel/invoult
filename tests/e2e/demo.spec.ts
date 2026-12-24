import { expect } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { test } from '../support/app-test'

test('the generated demo backup restores and fills every page', async ({ app: page }) => {
  execFileSync('node', ['scripts/demo-backup.mjs', 'Dimas'], { env: { ...process.env, DEMO_OUT: 'test-results/demo' } })
  await page.goto('/settings')
  await page.getByLabel('Backup file').setInputFiles('test-results/demo/invoult-demo.zip')
  const dialog = page.getByRole('dialog')
  await expect(dialog.locator('.backup-issues')).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Restore', exact: true }).click()
  await expect(page.locator('.toast')).toHaveText(/Workspace restored|dipulihkan/i)
  await page.setViewportSize({ width: 1280, height: 800 })
  const shot = (name: string) => page.screenshot({ path: `test-results/demo/${name}.png`, fullPage: true })
  for (const path of ['', 'competitions', 'tasks', 'calendar', 'achievements', 'innovations']) {
    await page.goto(`/${path || 'dashboard'}`)
    await expect(page.locator('.wrap')).toBeVisible()
    await page.waitForLoadState('networkidle')
    await shot(path || 'home')
  }
  await page.goto('/dashboard')
  await page.locator('.wrap').getByText('Kantinku', { exact: true }).first().click()
  await expect(page.locator('.wrap')).toContainText('antrean rata-rata')
  await page.waitForLoadState('networkidle')
  await shot('innovation')
})
