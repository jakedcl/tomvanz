/**
 * Desktop landscape + portrait inline expand, and phone sheet expand.
 * Usage: PORT=3001 node scripts/map-photo-expand-screenshot.mjs
 */
import {mkdir} from 'node:fs/promises'
import path from 'node:path'
import {chromium} from 'playwright'

const port = process.env.PORT || '3001'
const base = `http://127.0.0.1:${port}`
const outDir = '/opt/cursor/artifacts'

async function measureExpanded(page, viewport) {
  const img = page.locator('[data-photo-expanded="true"] img').first()
  await img.waitFor({state: 'visible', timeout: 60_000})
  const panel =
    viewport.width >= 768 ? page.locator('aside[aria-label="Details"]').first() : null
  const panelBox = panel ? await panel.boundingBox() : null
  const box = await img.boundingBox()
  const dims = await img.evaluate((el) => {
    const rect = el.getBoundingClientRect()
    return {
      displayW: rect.width,
      displayH: rect.height,
      nw: el.naturalWidth,
      nh: el.naturalHeight,
    }
  })
  return {
    panel: panelBox ? `${Math.round(panelBox.width)}x${Math.round(panelBox.height)}` : 'n/a',
    img: `${Math.round(dims.displayW)}x${Math.round(dims.displayH)}`,
    natural: `${dims.nw}x${dims.nh}`,
    box: box ? `${Math.round(box.width)}x${Math.round(box.height)}` : 'n/a',
  }
}

async function openPhotoFromSearch(page, title) {
  await page.goto(base, {waitUntil: 'networkidle', timeout: 120_000})
  await page.waitForTimeout(600)

  const search = page.getByRole('searchbox', {name: 'Search'})
  await search.click()
  const dialog = page.getByRole('dialog', {name: 'Search'})
  await dialog.waitFor({state: 'visible'})
  await search.fill(title)
  await page.waitForTimeout(400)

  const row = dialog.locator('ul li button', {hasText: title}).first()
  await row.waitFor({state: 'visible', timeout: 60_000})
  await row.click()
  await page.waitForTimeout(700)
}

async function captureDesktop(page, title, screenshotFile, label) {
  await openPhotoFromSearch(page, title)
  const expand = page.getByRole('button', {name: /View full size|View photo full size/i}).first()
  await expand.click()
  await page.waitForTimeout(600)

  const shotPath = path.join(outDir, screenshotFile)
  await page.screenshot({path: shotPath, fullPage: false})
  const m = await measureExpanded(page, {width: 1280, height: 800})
  console.log(
    `${label} screenshot=${shotPath} panel=${m.panel} img=${m.img} natural=${m.natural}`,
  )
  return m
}

async function captureMobile(page, title) {
  await openPhotoFromSearch(page, title)
  const expand = page.getByRole('button', {name: /View full size|View photo full size/i}).first()
  await expand.click()
  await page.waitForTimeout(600)

  const shotPath = path.join(outDir, 'map-photo-expand-mobile-390x844.png')
  await page.screenshot({path: shotPath, fullPage: false})
  const m = await measureExpanded(page, {width: 390, height: 844})
  console.log(`mobile screenshot=${shotPath} img=${m.img}`)
  return m
}

await mkdir(outDir, {recursive: true})
const browser = await chromium.launch()
try {
  const desktop = await browser.newPage({viewport: {width: 1280, height: 800}})
  const landscape = await captureDesktop(
    desktop,
    'Communipaw',
    'map-photo-expand-desktop-landscape-1280x800.png',
    'landscape',
  )
  await captureDesktop(
    desktop,
    'Hunter',
    'map-photo-expand-desktop-portrait-1280x800.png',
    'portrait',
  )

  const mobile = await browser.newPage({viewport: {width: 390, height: 844}})
  await captureMobile(mobile, 'Communipaw')

  console.log('summary', JSON.stringify({landscape}))
} finally {
  await browser.close()
}