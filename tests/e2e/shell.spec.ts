import { expect, type Page } from '@playwright/test'
import { test } from '../support/app-test'

let errors: string[]
test.beforeEach(({ page }) => {
  errors = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(e.message))
})
test.afterEach(() => expect(errors).toEqual([]))

const tree = (page: Page) => page.locator('#repositorySidebar')

test('sidebar opens the same entry as its URL and survives reload and Back', async ({ app: page, id }) => {
  await tree(page).getByRole('button', { name: 'VibeIT 2026' }).click()
  await expect(page).toHaveURL(`/competitions/${id('c1')}/entries/${id('e1')}`)
  await expect(page.getByRole('heading', { name: 'Loyalin' })).toBeVisible()
  await page.locator('.tabs').getByRole('button', { name: 'Results' }).click()
  await page.reload()
  await expect(page.locator('.tabs .on')).toHaveText('Results')
  await page.getByLabel('Breadcrumbs').getByRole('button', { name: 'VibeIT 2026' }).click()
  await expect(page).toHaveURL(`/competitions/${id('c1')}/entries`)
  await page.goBack()
  await expect(page.locator('.tabs .on')).toHaveText('Results')
})

test('opening a record reveals it, and a manual collapse stays closed across tabs', async ({ app: page, id }) => {
  await page.goto(`/innovations/${id('p5')}`)
  await expect(tree(page).getByTitle('Stiq', { exact: true })).toBeVisible()
  await tree(page).getByRole('button', { name: 'Collapse AI & Software' }).click()
  await page.locator('.tabs').getByRole('button', { name: 'Files' }).click()
  await expect(tree(page).getByTitle('Stiq', { exact: true })).toBeHidden()
})

test('search works from the keyboard only', async ({ app: page, id }) => {
  await expect(page.locator('#app')).toBeVisible()
  await page.keyboard.press('ControlOrMeta+k')
  await page.keyboard.type('trasp')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(`/competitions/${id('c2')}`)
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('right-click menu pins a folder and closes with Escape', async ({ app: page }) => {
  const row = page.locator('.tree').getByTitle('Animation', { exact: true })
  await row.click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Pin to favorites' }).click()
  await expect(page.locator('.favorite-row')).toHaveText('Animation')
  await row.click({ button: 'right' })
  await page.keyboard.press('Escape')
  await expect(page.getByRole('menu')).toHaveCount(0)
  await expect(page.locator('.tree').getByLabel('Actions for Animation')).toBeFocused()
})

test('theme and sidebar toggles work', async ({ app: page }) => {
  await page.getByLabel('Toggle appearance').click()
  await expect(page.locator('body')).toHaveClass(/dark/)
  await page.getByLabel('Collapse repository sidebar').click()
  await expect(tree(page)).toBeHidden()
  await page.getByLabel('Expand repository sidebar').click()
  await expect(tree(page)).toBeVisible()
})

test('mobile sidebar closes by backdrop, Escape, navigation and resize', async ({ app: page, id }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  const open = async () => { await page.locator('#topCollapse').click(); await expect(tree(page)).toBeVisible() }
  await expect(tree(page)).toBeHidden()
  await open()
  await page.locator('.mobile-tree-backdrop').click({ position: { x: 310, y: 400 } })
  await expect(tree(page)).toBeHidden()
  await open()
  await page.keyboard.press('Escape')
  await expect(tree(page)).toBeHidden()
  await open()
  await tree(page).getByTitle('UI/UX Design', { exact: true }).click()
  await expect(page).toHaveURL(`/folders/${id('f2')}`)
  await expect(tree(page)).toBeHidden()
  await open()
  await page.setViewportSize({ width: 900, height: 812 })
  // Without this wait a busy browser can merge both resizes into none.
  await expect(page.locator('.app')).not.toHaveClass(/mobile-tree-open/)
  await page.setViewportSize({ width: 375, height: 812 })
  await expect(tree(page)).toBeHidden()
})

for (const width of [375, 768, 1440]) {
  test(`no page overflows at ${width}px`, async ({ app: page, id }) => {
    await page.setViewportSize({ width, height: 900 })
    for (const path of ['/dashboard', `/folders/${id('f1')}`, `/innovations/${id('p6')}`, `/competitions/${id('c1')}/results`, `/competitions/${id('c1')}/entries/${id('e1')}`, '/tasks', '/settings']) {
      await page.goto(path)
      await page.locator('.content').waitFor()
      expect(await page.evaluate(() => {
        const c = document.querySelector('.content')!
        return [c.scrollWidth - c.clientWidth, document.documentElement.scrollWidth - innerWidth]
      }), path).toEqual([0, 0])
    }
  })
}
