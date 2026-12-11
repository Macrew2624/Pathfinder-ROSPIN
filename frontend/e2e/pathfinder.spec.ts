import { expect, test } from '@playwright/test'

test.describe('Pathfinder E2E', () => {
  test('loads the MapLibre canvas, HUD controls, and validates parameter edits', async ({ page }) => {
    const pageErrors: string[] = []
    page.on('pageerror', (err) => pageErrors.push(err.message))

    await page.goto('/')

    await expect(page.getByText('PATHFINDER', { exact: true })).toBeVisible()
    await expect(page.getByText('DEMO SIM')).toBeVisible()
    await expect(page.locator('canvas.maplibregl-canvas')).toBeVisible()
    await expect(page.getByText('Inputs valid · Ready')).toBeVisible()
    await expect(page.getByText('No rasters loaded yet')).toBeVisible()

    const drawBtn = page.getByRole('button', { name: 'Draw BBOX' })
    await drawBtn.click()
    await expect(page.getByText('Click two opposite corners on the map')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByText('Click two opposite corners on the map')).toBeHidden()

    await page.getByRole('button', { name: /Satellite/i }).first().click()
    await expect(page.getByText('Imagery Window')).toBeVisible()
    await page.getByRole('button', { name: '20m', exact: true }).click()

    await page.getByRole('button', { name: /Optimizer/i }).click()
    await expect(page.getByText('Metaheuristic Engine')).toBeVisible()
    await page.getByRole('button', { name: /Particle Swarm/i }).click()
    await expect(page.getByText('pso · 20m', { exact: false })).toBeVisible()

    expect(pageErrors).toEqual([])
  })

  test('runs the full corridor optimization pipeline, renders ECharts analytics, switches routes, and exports files', async ({
    page,
  }) => {
    const pageErrors: string[] = []
    page.on('pageerror', (err) => pageErrors.push(err.message))

    await page.goto('/')

    await page.getByRole('button', { name: /Run Pathfinder/i }).click()

    await expect(page.getByRole('status')).toBeVisible()
    await expect(page.getByRole('button', { name: /Optimizing Corridor/i })).toBeDisabled()

    await expect(page.getByRole('button', { name: /Elevation & Slope/i })).toBeVisible({
      timeout: 20_000,
    })

    const drawer = page.locator('section').filter({ hasText: 'Elevation & Slope' })
    await expect(drawer.locator('canvas').first()).toBeVisible()

    await drawer.getByRole('button', { name: /Routes \(\d+\)/i }).click()
    const rows = drawer.locator('tbody tr')
    await expect(rows.first()).toBeVisible()
    const rowCount = await rows.count()
    expect(rowCount).toBeGreaterThanOrEqual(2)

    await rows.nth(1).click()
    await expect(rows.nth(1)).toHaveAttribute('aria-selected', 'true')

    await drawer.getByRole('button', { name: /Convergence/i }).click()
    await expect(drawer.locator('canvas').first()).toBeVisible()

    await drawer.getByRole('button', { name: 'Export' }).click()
    const geojsonDownloadPromise = page.waitForEvent('download')
    await page.getByRole('menuitem', { name: /Route GeoJSON/i }).click()
    const geojsonDownload = await geojsonDownloadPromise
    expect(geojsonDownload.suggestedFilename()).toMatch(/^pathfinder-.*\.geojson$/)

    await drawer.getByRole('button', { name: 'Export' }).click()
    const gpxDownloadPromise = page.waitForEvent('download')
    await page.getByRole('menuitem', { name: /GPS Track/i }).click()
    const gpxDownload = await gpxDownloadPromise
    expect(gpxDownload.suggestedFilename()).toMatch(/^pathfinder-.*\.gpx$/)

    expect(pageErrors).toEqual([])
  })

  test('inspects satellite raster layers, activates Swipe Compare, and toggles 3D view', async ({
    page,
  }) => {
    const pageErrors: string[] = []
    page.on('pageerror', (err) => pageErrors.push(err.message))

    await page.goto('/')

    const swipeBtn = page.locator('button[title="Compare two satellite layers side-by-side"]')
    await expect(swipeBtn).toBeDisabled()

    await page.getByRole('button', { name: /Run Pathfinder/i }).click()
    await expect(page.getByText(/\d+\/\d+ active/)).toBeVisible({ timeout: 20_000 })

    const showLayerBtn = page.locator('button[title="Show layer"]').first()
    await showLayerBtn.click()
    await expect(page.getByText(/2\/\d+ active/)).toBeVisible()

    await expect(swipeBtn).toBeEnabled()
    await swipeBtn.click()
    await expect(page.getByText('Swipe Compare')).toBeVisible()

    await swipeBtn.click()
    await expect(page.getByText(/\d+\/\d+ active/)).toBeVisible()

    await page.getByRole('button', { name: '3D', exact: true }).click()
    await page.getByRole('button', { name: '2D', exact: true }).click()

    expect(pageErrors).toEqual([])
  })
})