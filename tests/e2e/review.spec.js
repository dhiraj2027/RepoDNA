import { test, expect } from '@playwright/test'
const errors = new WeakMap()
test.beforeEach(async ({ page }) => {
  const log = []
  errors.set(page, log)
  page.on('pageerror', (e) => log.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') log.push(m.text())
  })
  await page.goto('/')
  await expect(page.getByText('Loading repositories…')).toHaveCount(0)
  if (await page.getByText('Try the demo repository').count())
    await page.getByText('Try the demo repository').click()
  else await page.getByText('demo/orbit-store').click()
  await expect(page.getByRole('heading', { name: 'demo/orbit-store' })).toBeVisible({
    timeout: 20000,
  })
})
test.afterEach(async ({ page }) => expect(errors.get(page)).toEqual([]))
const visit = (page, name) => page.locator('nav').getByText(name).click()
test('graph mode, visibility and selected symbol survive navigation', async ({ page }) => {
  await visit(page, 'Architecture')
  await page.getByLabel('Packages').check()
  await expect(page.getByLabel('Shortest path')).not.toContainText('undefined')
  await page.getByLabel('Packages').uncheck()
  await page.getByRole('button', { name: /^lib / }).click()
  await expect(page.locator('.legend')).toContainText('6 shown')
  await page.getByText('Hide tree').click()
  await page.getByText('Show tree').click()
  await expect(page.getByRole('button', { name: /^lib / })).toHaveAttribute(
    'aria-expanded',
    'false',
  )
  await page.getByRole('button', { name: 'functions', exact: true }).click()
  await page.getByText('total · 4', { exact: true }).click()
  await page.reload()
  await expect(page.locator('.inspector h2')).toHaveText('total')
  await expect(page.locator('.graph .canvas canvas')).toHaveCount(3)
})
test('graph filters, path changes and viewport controls stay in sync', async ({ page }) => {
  await visit(page, 'Architecture')
  await page.getByLabel('Search nodes').fill('cart.js')
  await page.getByRole('button', { name: 'cart.js', exact: true }).click()
  await page.getByLabel('Search nodes').clear()
  const path = page.getByLabel('Shortest path')
  await path.selectOption('lib/format.js')
  await page.getByRole('button', { name: 'format.js', exact: true }).click()
  await expect.soft(path).toHaveValue('', { timeout: 1300 })
  await expect(page.locator('.legend')).not.toContainText('No path')
  await page.getByRole('button', { name: 'cart.js', exact: true }).click()
  await expect.soft(path).toHaveValue('', { timeout: 1300 })
  await page.getByLabel('Highlight').selectOption('cycle')
  await expect(page.locator('.legend')).toContainText('cycle')
  await page.getByLabel('Edge type').selectOption('import')
  for (const name of ['Zoom in', 'Zoom out', 'Fit', 'Reset layout', 'Full screen']) {
    await page.getByRole('button', { name, exact: true }).click()
  }
  await expect(page.locator('.graph:fullscreen')).toHaveCount(1)
  await page.getByRole('button', { name: 'Full screen' }).click()
  await expect(page.locator('.graph:fullscreen')).toHaveCount(0)
  await page.getByLabel('Node type').selectOption('package')
  await expect(page.locator('.legend')).toContainText('2 shown')
  await expect(page.getByLabel('Packages')).toBeChecked()
  await page.getByLabel('Packages').uncheck()
  await expect(page.getByLabel('Node type')).toHaveValue('', { timeout: 1300 })
  await expect(page.locator('.legend')).toContainText('10 shown')
})
test('same-line nested symbols retain their identity and the editor opens the correct source', async ({
  page,
}) => {
  await visit(page, 'Code explorer')
  await page.locator('.tree').getByText('cart.js', { exact: true }).click()
  await expect(page.locator('.monaco-editor').first()).toBeVisible({ timeout: 20000 })
  const jump = page.getByLabel('Jump to function')
  await jump.selectOption({ label: 'anonymous · L3' })
  await expect(jump.locator('option:checked')).toHaveText('anonymous · L3')
  await page.reload()
  await expect(jump.locator('option:checked')).toHaveText('anonymous · L3')
  await jump.selectOption({ label: 'total · L4' })
  await expect(page.locator('.monaco-editor .highlight').first()).toBeVisible()
  await expect(page.locator('.inspector h2')).toHaveText('total')
  await expect(page.locator('.inspector')).toContainText('ui/Cart.jsx:3')
  await page.getByText('Open graph').click()
  await expect(page.locator('.inspector h2')).toHaveText('total')
})
test('rapid timeline actions keep the latest revision and comparison together', async ({
  page,
}) => {
  await visit(page, 'Time machine')
  const expected = await page.getByLabel('Compare from').evaluate((select) => {
    // Dispatch both changes before React can finish the navigation transition.
    const older = [...select.closest('.tools').querySelectorAll('button')].find(
      (b) => b.textContent === 'Older',
    )
    older.click()
    const revision = new URLSearchParams(location.search).get('node')
    select.value = '0'
    select.dispatchEvent(new Event('change', { bubbles: true }))
    return revision
  })
  expect(expected).toMatch(/^[0-9a-f]{40}$/)
  await expect(page.getByLabel('Compare from')).toHaveValue('0')
  expect(new URL(page.url()).searchParams.get('node')).toBe(expected)
  await page.reload()
  await expect(
    page.getByRole('heading', { name: 'Add cart totals and tax estimates' }),
  ).toBeVisible()
  await expect(page.getByLabel('Compare from')).toHaveValue('0')
})
test('timeline keeps selection and comparison across reload and back', async ({ page }) => {
  await visit(page, 'Time machine')
  await page.getByRole('button', { name: 'Older' }).click()
  await page.getByLabel('Compare from').selectOption({ index: 0 })
  await expect(page.getByText('Revision comparison')).toBeVisible({ timeout: 15000 })
  await page.reload()
  await expect(
    page.getByRole('heading', { name: 'Add cart totals and tax estimates' }),
  ).toBeVisible()
  await expect(page.getByLabel('Compare from')).toHaveValue('0')
  await page.getByRole('button', { name: 'Newer' }).click()
  await page.goBack()
  await expect(
    page.getByRole('heading', { name: 'Add cart totals and tax estimates' }),
  ).toBeVisible()
})
test('follows a renamed file to its earlier commit and restores it after reload', async ({
  page,
}) => {
  await visit(page, 'Time machine')
  await page.getByRole('button', { name: 'Older' }).click()
  await page.getByRole('button', { name: 'Follow lib/format.js' }).click()
  const trail = page.getByRole('region', { name: 'File history' })
  await expect(trail).toContainText('R · lib/format.js')
  await trail.getByText('A · lib/money.js').click()
  await expect(page.getByRole('heading', { name: 'Introduce currency formatting' })).toBeVisible()
  await page.reload()
  await expect(trail.locator('[aria-current=step]')).toContainText('lib/money.js')
  await trail.getByText('R · lib/format.js').click()
  await trail.getByText('Stop following').click()
  await expect(trail).toHaveCount(0)
  await page.getByRole('button', { name: 'Follow legacy.js' }).click()
  await expect(trail).toContainText('D · legacy.js')
  await expect(trail).toContainText('A · legacy.js')
})
test('all change modes, resets and source references', async ({ page }) => {
  await visit(page, 'Impact simulator')
  for (const action of [
    'Remove export',
    'Rename export',
    'Change signature',
    'Remove dependency',
    'Remove file',
  ]) {
    await page.getByLabel('Change', { exact: true }).selectOption(action)
    if (action.includes('export') || action.includes('signature'))
      await page.getByLabel('Target').selectOption({ label: 'total · lib/cart.js' })
    if (action === 'Rename export') await page.getByLabel('Proposal').fill('calculateTotal')
    if (action === 'Change signature') await page.getByLabel('Proposal').fill('items,currency')
    await page.getByRole('button', { name: 'Simulate', exact: true }).click()
    await expect(page.getByText(/risk ·/)).toBeVisible()
    if (action === 'Change signature')
      await expect(page.getByText(/1 arguments for 2/).first()).toBeVisible()
    await page.getByRole('button', { name: 'Reset', exact: true }).click()
    await expect(page.getByText(/risk ·/)).toHaveCount(0)
  }
  await visit(page, 'Code health')
  await page.getByLabel('Category').selectOption('Unused import')
  await page.getByText('ui/App.jsx:2', { exact: true }).click()
  await expect(page).toHaveURL(/line=2/)
  await expect(page.locator('.monaco-editor').first()).toBeVisible()
})
test('cancel, retry and refresh reconnect to the current import', async ({ page }) => {
  await page.getByRole('button', { name: 'Reanalyze' }).click()
  await expect(page.getByRole('button', { name: 'Cancel' })).toBeEnabled()
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByRole('alert')).toContainText('cancelled')
  await page.getByRole('button', { name: 'Analyze', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Cancel' })).toBeEnabled()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'demo/orbit-store' })).toBeVisible({
    timeout: 12000,
  })
})
test('assistant requires fresh consent and opens cited lines with a local provider stub', async ({
  page,
}) => {
  const submissions = []
  await page.route('**/assistant', (route) => {
    if (!route.request().url().includes('/api/')) return route.continue()
    if (route.request().method() === 'GET') return route.fulfill({ json: { configured: true } })
    submissions.push(route.request().postDataJSON())
    return route.fulfill({
      json: { answer: 'See total [1]', references: [{ ref: 1, path: 'lib/cart.js', line: 4 }] },
    })
  })
  await visit(page, 'AI assistant')
  await page.getByText('Explain this repository').click()
  const consent = page.getByRole('checkbox')
  await consent.check()
  await page.getByRole('textbox', { name: 'Question' }).fill('Where is total?')
  await expect(consent).not.toBeChecked()
  const send = page.getByRole('button', { name: 'Ask Gemini' })
  await expect(send).toBeDisabled()
  await consent.check()
  await send.click()
  await page.getByText('[1] lib/cart.js:4').click()
  expect(submissions).toEqual([{ question: 'Where is total?', consent: true }])
  await expect(page).toHaveURL(/line=4/)
  await expect(page.locator('.monaco-editor .highlight').first()).toBeVisible()
})
test('keyboard navigation reaches the workspace and exposes named metrics', async ({ page }) => {
  await page.reload()
  await expect(page.getByRole('heading', { name: 'demo/orbit-store' })).toBeVisible()
  await page.keyboard.press('Tab')
  const skip = page.getByRole('link', { name: 'Skip to content' })
  await expect(skip).toBeFocused()
  await expect(skip).toBeInViewport()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('main')).toBeFocused()
  await expect(page.getByRole('progressbar', { name: 'js files', exact: true })).toHaveAttribute(
    'value',
    '5',
  )
  await page.keyboard.press('Tab')
  await expect(page.getByRole('main').getByRole('link', { name: 'Architecture' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByLabel('Search nodes')).toBeVisible()
})
test('downloads the full local report, keeps overview citations and renders print pages', async ({
  page,
}) => {
  let sent = 0
  await page.route('**/assistant', (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { configured: true } })
    sent++
    return route.fulfill({
      json: { answer: 'Read total [1]', references: [{ ref: 1, path: 'lib/cart.js', line: 4 }] },
    })
  })
  await visit(page, 'Documentation')
  const download = async () => {
    const pending = page.waitForEvent('download')
    await page.getByText('Download Markdown').click()
    const stream = await (await pending).createReadStream()
    let text = ''
    stream.setEncoding('utf8')
    for await (const part of stream) text += part
    return text
  }
  const original = await download()
  for (const heading of [
    'Technologies',
    'Directory structure',
    'Functions and components',
    'Dependency sample',
    'Cycles',
    'Health',
    'Contributors',
  ])
    expect(original).toContain('## ' + heading)
  expect(original).toContain('~~~mermaid')
  expect(original).not.toContain('Gemini overview')
  page.once('dialog', (d) => d.dismiss())
  await page.getByText('Add Gemini overview').click()
  expect(sent).toBe(0)
  page.once('dialog', (d) => d.accept())
  await page.getByText('Add Gemini overview').click()
  await expect(page.getByText('Read total [1]')).toBeVisible()
  expect(sent).toBe(1)
  const enhanced = await download()
  expect(enhanced).toContain(original)
  expect(enhanced).toContain('Read total [1]')
  expect(enhanced).toContain('[1] lib/cart.js:4')
  await page.emulateMedia({ media: 'print' })
  await expect(page.getByRole('navigation')).toHaveCount(0)
  await expect(page.getByText('Download Markdown')).toBeHidden()
  await expect(page.getByText('[1] lib/cart.js:4')).toBeVisible()
  await expect(page.locator('pre')).toHaveCSS('overflow', 'visible')
  const pdf = await page.pdf({ format: 'A4' })
  expect(pdf.subarray(0, 5).toString()).toBe('%PDF-')
  expect(pdf.length).toBeGreaterThan(5000)
})
test('deletion requires confirmation and removes the cached entry', async ({ page }) => {
  page.once('dialog', (d) => d.dismiss())
  await page.getByRole('button', { name: 'Remove', exact: true }).click()
  await expect(page.locator('main h1')).toHaveText('demo/orbit-store')
  page.once('dialog', (d) => d.accept())
  await page.getByRole('button', { name: 'Remove', exact: true }).click()
  await expect(page.getByText('Try the demo repository')).toBeVisible()
  await expect(page.getByText('demo/orbit-store')).toHaveCount(0)
})
