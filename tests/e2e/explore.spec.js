import { test, expect } from '@playwright/test'
test('imports demo and opens the graph and source', async ({ page }) => {
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.goto('/')
  await expect(page.getByText('Loading repositories…')).toHaveCount(0)
  await page.screenshot({ path: 'test-results/home.png' })
  await page.getByText('Try the demo repository').click()
  await expect(page.getByRole('heading', { name: 'demo/orbit-store' })).toBeVisible({
    timeout: 20000,
  })
  await page.locator('nav').getByText('Architecture').click()
  await expect(page.locator('.canvas canvas').first()).toBeVisible({ timeout: 15000 })
  await page.getByRole('button', { name: 'cart.js', exact: true }).click()
  await page.getByText('lib/cart.js L1', { exact: false }).click()
  await expect(page.locator('.monaco-editor').first()).toBeVisible({ timeout: 25000 })
  await page.getByLabel('Jump to function').selectOption({ label: 'total · L4' })
  await expect(page).toHaveURL(/line=4/)
  expect(errors).toEqual([])
})
