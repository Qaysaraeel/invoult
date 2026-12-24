import { expect, type Page } from '@playwright/test'
import { test } from '../support/app-test'

const toast = (page: Page, text: string) => expect(page.locator('.toast')).toHaveText(text)
const dialog = (page: Page) => page.getByRole('dialog')
const button = (page: Page, name: string) => page.locator('.wrap').getByRole('button', { name, exact: true })
const save = async (page: Page, name: string, message: string) => {
  await dialog(page).getByRole('button', { name, exact: true }).click()
  await toast(page, message)
}
const award = (page: Page, name: string) => page.locator('.ach-row', { hasText: name })

test('a result is recorded once, updated, and becomes historical with its source', async ({ app: page, id }) => {
  await page.goto(`/competitions/${id('c1')}/entries/${id('e1')}/results`)
  await expect(button(page, 'Record achievement')).toHaveCount(0)
  await button(page, 'Edit result').click()
  await dialog(page).getByLabel('Placement / result').fill('Juara 2')
  await save(page, 'Save result', 'Result saved.')
  await button(page, 'Record achievement').click()
  await expect(dialog(page).getByLabel('Achievement / competition name')).toHaveValue('VibeIT 2026')
  await expect(dialog(page).getByLabel('Organizer')).toHaveValue('State University')
  await save(page, 'Save achievement', 'Achievement saved.')

  await button(page, 'Edit result').click()
  await dialog(page).getByLabel('Placement / result').fill('Juara 1')
  await save(page, 'Save result', 'Result saved.')
  await button(page, 'Update achievement').click()
  await expect(dialog(page).getByLabel('Placement / result')).toHaveValue('Juara 1')
  await save(page, 'Save changes', 'Achievement updated.')

  // The competition's own result is a separate record; pointing it at the entry would duplicate one.
  await page.goto(`/competitions/${id('c1')}/results`)
  await button(page, 'Record achievement').click()
  await dialog(page).getByLabel('Linked workspace').selectOption(`entry:${id('e1')}`)
  await save(page, 'Save achievement', 'This competition result is already recorded.')
  await dialog(page).getByRole('button', { name: 'Cancel' }).click()

  await page.goto(`/innovations/${id('p1')}/achievements`)
  await expect(page.locator('.ach-row')).toHaveCount(2)
  await award(page, 'VibeIT 2026').getByRole('button').first().click()
  await dialog(page).getByRole('button', { name: 'Loyalin · VibeIT 2026' }).click()
  await expect(page).toHaveURL(`/competitions/${id('c1')}/entries/${id('e1')}/results`)

  await button(page, 'Entry actions').click()
  await page.getByRole('menuitem', { name: 'Delete entry' }).click()
  await save(page, 'Confirm', 'Entry deleted. Innovation retained.')
  await page.goto('/achievements')
  await award(page, 'VibeIT 2026').getByRole('button').first().click()
  await expect(dialog(page)).toContainText('Loyalin · VibeIT 2026 (historical)')

  // Editing keeps the history unless another workspace is chosen.
  await dialog(page).getByRole('button', { name: 'Edit', exact: true }).click()
  await dialog(page).getByLabel('Notes').fill('Great day')
  await save(page, 'Save changes', 'Achievement updated.')
  await expect(award(page, 'VibeIT 2026')).toContainText('Loyalin · VibeIT 2026')
  await award(page, 'VibeIT 2026').getByRole('button').first().click()
  await dialog(page).getByRole('button', { name: 'Edit', exact: true }).click()
  await dialog(page).getByLabel('Linked workspace').selectOption(`innovation:${id('p3')}`)
  await save(page, 'Save changes', 'Achievement updated.')
  await expect(award(page, 'VibeIT 2026')).toContainText('Sangu')
})

test('achievements can be created, filtered, archived, restored and deleted', async ({ app: page }) => {
  await page.goto('/achievements')
  await expect(page.locator('.ach-open strong')).toHaveText(['MOYI 2025', 'JH Infra Competition 2025', 'FIKSI 2024'])
  await page.getByLabel('Create new').click()
  await dialog(page).getByRole('button', { name: /^Achievement/ }).click()
  await dialog(page).getByLabel('Achievement / competition name').fill('Olympiad')
  await dialog(page).getByLabel('Placement / result').fill('Finalist')
  await dialog(page).getByLabel('Level').selectOption('International')
  await dialog(page).getByLabel('Certificate or evidence URL').fill('javascript:alert(1)')
  await save(page, 'Save achievement', 'Enter a valid certificate or evidence URL.')
  await dialog(page).getByLabel('Certificate or evidence URL').fill('example.com/cert')
  await save(page, 'Save achievement', 'Achievement saved.')
  await page.getByLabel('Achievement level').selectOption('International')
  await expect(page.locator('.ach-count')).toHaveText('1 records')

  await award(page, 'Olympiad').getByRole('button').first().click()
  await save(page, 'Archive', 'Achievement archived.')
  await expect(page.getByText('No achievements found')).toBeVisible()
  await page.getByLabel('Achievement archive filter').selectOption('archived')
  await award(page, 'Olympiad').getByRole('button').first().click()
  await save(page, 'Restore', 'Achievement restored.')
  await page.getByLabel('Achievement archive filter').selectOption('all')
  await award(page, 'Olympiad').getByRole('button').first().click()
  await dialog(page).getByRole('button', { name: 'Delete', exact: true }).click()
  await save(page, 'Delete', 'Achievement deleted. Linked records retained.')
  await expect(page.getByText('No achievements found')).toBeVisible()
})

test('search opens a task and an achievement', async ({ app: page }) => {
  for (const [query, heading] of [['video demo', 'Task details'], ['moyi', 'Achievement details']] as const) {
    await page.keyboard.press('ControlOrMeta+k')
    await page.locator('.search-box').fill(query)
    await page.keyboard.press('Enter')
    await expect(dialog(page).getByRole('heading', { name: heading })).toBeVisible()
    await page.keyboard.press('Escape')
  }
})
