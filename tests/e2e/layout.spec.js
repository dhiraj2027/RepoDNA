import { test, expect } from '@playwright/test'
for (const width of [375, 768, 1024, 1440]) {
  test('fits ' + width + 'px', async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/')
    await expect(page.getByText('Loading repositories…')).toHaveCount(0)
    await page.getByLabel('Public GitHub repository URL').fill('https://github.com/dhiraj2027')
    await page.getByRole('button', { name: 'Analyze', exact: true }).click()
    await expect(page.getByRole('alert')).toContainText('owner')
    await page.reload()
    await expect(page.getByText('Loading repositories…')).toHaveCount(0)
    async function check(name) {
      await page.screenshot({ path: 'test-results/' + name + '-' + width + '.png', fullPage: true })
      expect
        .soft(await page.evaluate(() => document.documentElement.scrollWidth), name)
        .toBeLessThanOrEqual(width + 1)
    }
    await check('start')
    const demo = page.getByText('Try the demo repository')
    if (await demo.count()) await demo.click()
    else await page.getByText('demo/orbit-store').click()
    await expect(page.locator('.canvas canvas').first()).toBeVisible({ timeout: 15000 })
    await expect(page.locator('nav a').first()).toHaveCSS('white-space', 'nowrap')
    expect((await page.locator('nav a').first().boundingBox()).width).toBeLessThan(210)
    await check('overview')
    for (const [name, selector] of [
      ['Architecture', '.inspector'],
      ['Code explorer', '.monaco-editor'],
      ['Impact simulator', '.graph'],
      ['Time machine', '.graph'],
      ['Code health', 'article'],
      ['AI assistant', 'form'],
      ['Documentation', 'pre'],
    ]) {
      await page.locator('nav').getByText(name).click()
      await expect(page.locator(selector).first()).toBeVisible({ timeout: 10000 })
      await check(name)
    }
  })
}
