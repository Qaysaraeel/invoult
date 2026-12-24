import { expect, type APIRequestContext, type Page } from '@playwright/test'
import { test } from '../support/app-test'
import { fixtureFiles } from '../support/fixture'
import { FAKE_PORT } from '../support/test-ids'

const toast = (page: Page, text: string | RegExp) => expect(page.locator('.toast')).toHaveText(text)
const card = (page: Page, title: string) => page.getByRole('region', { name: title, exact: true })
const dialog = (page: Page) => page.getByRole('dialog')
const stored = async (request: APIRequestContext, email: string, queue?: string) =>
  await (await request.post(`http://127.0.0.1:${FAKE_PORT}/test/storage`, { data: { email, queue } })).json() as { files: string[]; queue: string[] }
const png = (name: string) => ({ name, mimeType: 'image/png', buffer: fixtureFiles.x1! })
const addSection = async (page: Page, type: string, title: string) => {
  await page.getByRole('button', { name: 'Add custom section' }).click()
  await dialog(page).getByRole('radio', { name: type }).check()
  await dialog(page).getByLabel('Section name').fill(title)
  await dialog(page).getByRole('button', { name: 'Add section' }).click()
  await toast(page, 'Section added.')
}

/** One page showing a filled rectangle. */
const pdf = Buffer.from(`%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj
3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]/Contents 4 0 R>>endobj
4 0 obj<</Length 31>>stream
0.8 0.1 0.1 rg 0 0 200 200 re f
endstream endobj
trailer<</Root 1 0 R>>
%%EOF`)

test('sections of every type can be added, edited, reordered and deleted', async ({ app: page, id }) => {
  await page.goto(`/innovations/${id('p1')}`)
  await card(page, 'About this innovation').getByRole('button', { name: 'Edit About this innovation' }).click()
  await page.getByRole('textbox', { name: 'Edit About this innovation' }).fill('Line one\n<b>not html</b>')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await toast(page, 'Section saved.')
  await expect(card(page, 'About this innovation').locator('.ws-text')).toHaveText('Line one\n<b>not html</b>')

  await card(page, 'Quick links').getByRole('button', { name: 'Add link' }).click()
  await dialog(page).getByLabel('URL').fill('javascript:alert(1)')
  await dialog(page).getByRole('button', { name: 'Save changes' }).click()
  await toast(page, 'Enter a valid HTTP or HTTPS URL for every link.')
  await dialog(page).getByLabel('URL').fill('github.com/example')
  await dialog(page).getByRole('button', { name: 'Save changes' }).click()
  await expect(card(page, 'Quick links').getByRole('link')).toHaveAttribute('href', 'https://github.com/example')

  await addSection(page, 'Table', 'Budget')
  await card(page, 'Budget').getByRole('button', { name: 'Edit table' }).click()
  await dialog(page).getByRole('button', { name: 'Add row' }).click()
  await dialog(page).getByLabel('Field', { exact: true }).fill('Hosting')
  await dialog(page).getByRole('button', { name: 'Remove column' }).last().click()
  await dialog(page).getByRole('button', { name: 'Save changes' }).click()
  await expect(card(page, 'Budget').getByRole('cell')).toHaveText(['Hosting'])

  await addSection(page, 'Text', '')
  await addSection(page, 'Gallery', 'Shots')
  await card(page, 'Shots').getByRole('button', { name: 'Section actions' }).click()
  await page.getByRole('menuitem', { name: 'Move earlier' }).click()
  await toast(page, 'Section order updated.')
  await card(page, 'Notes').getByRole('button', { name: 'Section actions' }).click()
  await page.getByRole('menuitem', { name: 'Delete section' }).click()
  await dialog(page).getByRole('button', { name: 'Delete section' }).click()
  await toast(page, 'Section deleted.')
  await page.reload()
  await expect(page.locator('.ws-block h2')).toHaveText(['About this innovation', 'Quick links', 'Budget', 'Shots'])
})

test('a cancelled draft is discarded, and quick checklist ticks are all kept', async ({ app: page, id }) => {
  await page.goto(`/innovations/${id('p5')}`)
  const steps = card(page, 'Launch steps')
  await steps.getByRole('button', { name: 'Edit Launch steps' }).click()
  await dialog(page).getByLabel('Checklist item 1').fill('Changed')
  await dialog(page).getByRole('button', { name: 'Cancel' }).click()
  await expect(steps.getByText('Write the brief')).toBeVisible()
  await steps.getByLabel('Record a demo').check()
  await steps.getByLabel('Invite testers').check()
  await steps.getByLabel('Write the brief').uncheck()
  await expect(steps.getByText('2 / 3 done')).toBeVisible()
  await page.waitForLoadState('networkidle')
  await page.reload()
  await expect(steps.getByText('2 / 3 done')).toBeVisible()
  await expect(steps.getByLabel('Write the brief')).not.toBeChecked()
})

test('one file is reused across sections and leaves nothing behind when deleted', async ({ app: page, id, email, request }) => {
  const before = await stored(request, email)
  await page.goto(`/innovations/${id('p5')}`)
  await card(page, 'Screens').getByLabel('Upload images').first().setInputFiles([png('logo.png'), { name: 'bad.txt', mimeType: 'text/plain', buffer: Buffer.from('x') }])
  await toast(page, '1 file imported · 1 skipped because of size or type.')
  await expect(card(page, 'Screens').getByRole('img', { name: 'logo.png' })).toHaveJSProperty('naturalWidth', 60)
  await card(page, 'Documents').getByRole('button', { name: 'Choose existing' }).click()
  await dialog(page).getByLabel('logo.png').check()
  await dialog(page).getByRole('button', { name: 'Attach selected' }).click()
  await toast(page, 'Attachments added to section.')
  await addSection(page, 'Gallery', 'More')
  await card(page, 'More').getByRole('button', { name: 'Choose existing' }).click()
  await dialog(page).getByLabel('logo.png').check()
  await dialog(page).getByRole('button', { name: 'Attach selected' }).click()
  await toast(page, 'Attachments added to section.')
  const during = await stored(request, email)
  expect(during.files).toHaveLength(before.files.length + 1)
  expect(during.queue).toEqual([])

  // Detaching or deleting a section keeps the file.
  await card(page, 'More').getByRole('button', { name: 'Remove from gallery' }).click()
  await toast(page, 'Attachment removed from section.')
  await expect(card(page, 'Documents').getByText('logo.png')).toBeVisible()

  await page.getByRole('button', { name: 'Files', exact: true }).click()
  await expect(page).toHaveURL(`/innovations/${id('p5')}/files`)
  await page.locator('.ws-file-row', { hasText: 'logo.png' }).getByRole('button', { name: 'Delete file' }).click()
  await dialog(page).getByRole('button', { name: 'Delete file' }).click()
  await toast(page, 'Project file deleted.')
  await expect.poll(() => stored(request, email)).toEqual(before)
  await page.getByRole('button', { name: 'Overview', exact: true }).last().click()
  await expect(card(page, 'Documents')).toBeVisible()
  await expect(page.locator('.wrap').getByText('logo.png')).toHaveCount(0)
})

test('previews a PDF, downloads under the original name, and never renders HTML', async ({ app: page, id }) => {
  await page.goto(`/innovations/${id('p1')}/files`)
  await page.getByLabel('Upload files').first().setInputFiles([
    { name: 'deck.pdf', mimeType: 'application/pdf', buffer: pdf },
    { name: 'page.html', mimeType: 'text/html', buffer: Buffer.from('<script>1</script>') },
  ])
  await toast(page, '2 files imported.')
  await page.getByRole('button', { name: /^deck\.pdf/ }).click()
  const frame = page.getByTitle('PDF preview')
  await expect(frame).toHaveAttribute('src', /^blob:/)
  // The viewer paints outside the page's DOM, so look for the red rectangle in a screenshot.
  await expect.poll(async () => {
    const shot = (await frame.screenshot()).toString('base64')
    return page.evaluate(async (data) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob())
      const context = new OffscreenCanvas(image.width, image.height).getContext('2d')!
      context.drawImage(image, 0, 0)
      const { data: px } = context.getImageData(0, 0, image.width, image.height)
      let red = 0
      for (let i = 0; i < px.length; i += 4) if (px[i]! > 180 && px[i + 1]! < 60 && px[i + 2]! < 60) red += 1
      return red
    }, shot)
  }, { timeout: 8_000 }).toBeGreaterThan(1000)
  const download = page.waitForEvent('download')
  await dialog(page).getByRole('link', { name: 'Download' }).click()
  expect((await download).suggestedFilename()).toBe('deck.pdf')
  await dialog(page).getByRole('button', { name: 'Close' }).last().click()

  await page.getByRole('button', { name: /^page\.html/ }).click()
  await expect(dialog(page).getByText('Preview is not available')).toBeVisible()
  await expect(dialog(page).locator('iframe')).toHaveCount(0)
})

test('a failed save removes the uploaded file, and leftovers are cleaned on the next visit', async ({ app: page, id, email, request }) => {
  const before = await stored(request, email)
  await page.goto(`/innovations/${id('p1')}/files`)
  await page.route('**/rest/v1/attachments*', (route) => (route.request().method() === 'POST' ? route.fulfill({ status: 500, json: { message: 'boom' } }) : route.fallback()))
  await page.getByLabel('Upload files').first().setInputFiles(png('lost.png'))
  await toast(page, 'Could not save your changes. Try again.')
  expect(await stored(request, email)).toEqual(before)

  // A queued path whose file is still in use must only leave the queue.
  expect((await stored(request, email, id('x1'))).queue).toEqual([id('x1')])
  await page.reload()
  await expect.poll(async () => (await stored(request, email)).queue).toEqual([])
  expect((await stored(request, email)).files).toEqual(before.files)
})

test('deleting an innovation deletes its stored files', async ({ app: page, id, email, request }) => {
  await page.goto(`/innovations/${id('p5')}`)
  await page.getByRole('button', { name: 'Innovation actions' }).click()
  await page.getByRole('menuitem', { name: 'Delete innovation' }).click()
  await dialog(page).getByRole('button', { name: 'Delete', exact: true }).click()
  await toast(page, 'Innovation deleted.')
  await expect.poll(() => stored(request, email)).toEqual({ files: [id('x5')], queue: [] })
})
