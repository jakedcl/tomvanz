/**
 * Map detail / popup screenshots for PR verification.
 * Usage: PORT=3001 node scripts/map-card-screenshots.mjs
 */
import {mkdir} from 'node:fs/promises'
import path from 'node:path'
import {chromium} from 'playwright'

const port = process.env.PORT || '3001'
const base = `http://127.0.0.1:${port}`
const outDir = '/opt/cursor/artifacts'

async function measureImg(page, selector) {
  const img = page.locator(selector).first()
  await img.waitFor({state: 'visible', timeout: 60_000})
  const panel = page.locator('aside[aria-label="Details"]').first()
  const panelBox = (await panel.count()) > 0 ? await panel.boundingBox() : null
  const dims = await img.evaluate((el) => {
    const r = el.getBoundingClientRect()
    return {
      w: Math.round(r.width),
      h: Math.round(r.height),
      nw: el.naturalWidth,
      nh: el.naturalHeight,
      sourceAspect: el.naturalWidth > 0 ? el.naturalWidth / el.naturalHeight : null,
      displayAspect: r.height > 0 ? r.width / r.height : null,
    }
  })
  return {
    panel: panelBox ? `${Math.round(panelBox.width)}x${Math.round(panelBox.height)}` : 'n/a',
    display: `${dims.w}x${dims.h}`,
    natural: `${dims.nw}x${dims.nh}`,
    sourceAspect: dims.sourceAspect?.toFixed(3),
    displayAspect: dims.displayAspect?.toFixed(3),
  }
}

async function pageGotoSearch(page) {
  await page.goto(base, {waitUntil: 'networkidle', timeout: 120_000})
  await page.waitForTimeout(500)
  await page.getByRole('searchbox', {name: 'Search'}).click()
  await page.getByRole('dialog', {name: 'Search'}).waitFor({state: 'visible'})
}

async function openFromSearch(page, title) {
  await pageGotoSearch(page)
  const search = page.getByRole('searchbox', {name: 'Search'})
  const dialog = page.getByRole('dialog', {name: 'Search'})
  await dialog.waitFor({state: 'visible'})
  await search.fill(title)
  await page.waitForTimeout(350)
  await dialog.locator('ul li button', {hasText: title}).first().click()
  await page.waitForTimeout(650)
}

async function desktopDetail(page, title, shotName, expand = false) {
  await openFromSearch(page, title)
  if (expand) {
    await page.getByRole('button', {name: /View full size/i}).first().click()
    await page.waitForTimeout(500)
  }
  const sel = expand ? '[data-photo-expanded="true"] img' : 'aside[aria-label="Details"] img'
  const m = await measureImg(page, sel)
  const shot = path.join(outDir, shotName)
  await page.screenshot({path: shot, fullPage: false})
  console.log(`${shotName}: panel=${m.panel} img=${m.display} natural=${m.natural} aspect src=${m.sourceAspect} disp=${m.displayAspect}`)
  return {shot, ...m}
}

async function phonePopup(page, title, shotName) {
  await page.goto(base, {waitUntil: 'networkidle', timeout: 120_000})
  await page.waitForTimeout(500)
  await page.getByRole('searchbox', {name: 'Search'}).click()
  const search = page.getByRole('searchbox', {name: 'Search'})
  await search.fill(title)
  await page.waitForTimeout(300)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)
  const marker = page.locator('button.maplibregl-marker').filter({has: page.locator('img')}).first()
  await marker.click({timeout: 60_000})
  await page.waitForTimeout(600)
  const m = await measureImg(page, '.tv-popup img')
  const shot = path.join(outDir, shotName)
  await page.screenshot({path: shot, fullPage: false})
  console.log(`${shotName}: popup img=${m.display} natural=${m.natural} aspect src=${m.sourceAspect} disp=${m.displayAspect}`)
  return {shot, ...m}
}

await mkdir(outDir, {recursive: true})
const browser = await chromium.launch()
try {
  const desktop = await browser.newPage({viewport: {width: 1280, height: 800}})
  const landscapeCollapsed = await desktopDetail(
    desktop,
    'Communipaw',
    'map-desktop-landscape-collapsed-1280x800.png',
    false,
  )
  await desktopDetail(desktop, 'Communipaw', 'map-desktop-landscape-expanded-1280x800.png', true)
  const portraitCollapsed = await desktopDetail(
    desktop,
    'Hunter',
    'map-desktop-portrait-collapsed-1280x800.png',
    false,
  )
  await desktopDetail(desktop, 'Hunter', 'map-desktop-portrait-expanded-1280x800.png', true)

  await pageGotoSearch(desktop)
  await desktop.getByRole('button', {name: 'Flights'}).click()
  await desktop.waitForTimeout(250)
  const flightRow = desktop.getByRole('dialog').locator('ul li button').first()
  const flightLabel = (await flightRow.innerText()).split('\n')[0]
  await flightRow.click()
  await desktop.waitForTimeout(600)
  const flightShot = path.join(outDir, 'map-desktop-flight-1280x800.png')
  await desktop.screenshot({path: flightShot, fullPage: false})
  console.log(`map-desktop-flight-1280x800.png: opened "${flightLabel}"`)

  await pageGotoSearch(desktop)
  await desktop.getByRole('button', {name: 'Routes'}).click()
  await desktop.waitForTimeout(250)
  const routeRow = desktop.getByRole('dialog').locator('ul li button').first()
  const routeLabel = (await routeRow.innerText()).split('\n')[0]
  await routeRow.click()
  await desktop.waitForTimeout(600)
  const routeShot = path.join(outDir, 'map-desktop-route-1280x800.png')
  await desktop.screenshot({path: routeShot, fullPage: false})
  console.log(`map-desktop-route-1280x800.png: opened "${routeLabel}"`)

  const phone = await browser.newPage({viewport: {width: 390, height: 844}})
  await openFromSearch(phone, 'Communipaw')
  await phone.getByRole('button', {name: /View full size/i}).first().click()
  await phone.waitForTimeout(500)
  const phoneShot = path.join(outDir, 'map-phone-photo-expanded-390x844.png')
  await phone.screenshot({path: phoneShot, fullPage: false})
  const pm = await measureImg(phone, '[data-photo-expanded="true"] img')
  console.log(`map-phone-photo-expanded-390x844.png: img=${pm.display} aspect src=${pm.sourceAspect} disp=${pm.displayAspect}`)

  await openFromSearch(phone, 'Hunter')
  const phonePortrait = path.join(outDir, 'map-phone-portrait-collapsed-390x844.png')
  await phone.screenshot({path: phonePortrait, fullPage: false})
  const ppm = await measureImg(phone, '[data-photo-expanded="false"] img')
  console.log(`map-phone-portrait-collapsed-390x844.png: img=${ppm.display} aspect src=${ppm.sourceAspect} disp=${ppm.displayAspect}`)

  await pageGotoSearch(phone)
  await phone.getByRole('button', {name: 'Flights'}).click()
  await phone.waitForTimeout(200)
  await phone.getByRole('dialog').locator('ul li button').first().click()
  await phone.waitForTimeout(500)
  await phone.screenshot({path: path.join(outDir, 'map-phone-flight-390x844.png')})
  console.log('map-phone-flight-390x844.png')

  await pageGotoSearch(phone)
  await phone.getByRole('button', {name: 'Routes'}).click()
  await phone.waitForTimeout(200)
  await phone.getByRole('dialog').locator('ul li button').first().click()
  await phone.waitForTimeout(500)
  await phone.screenshot({path: path.join(outDir, 'map-phone-route-390x844.png')})
  console.log('map-phone-route-390x844.png')

  try {
    await phonePopup(phone, 'Hunter', 'map-phone-photo-popup-390x844.png')
  } catch (error) {
    console.log('map-phone-photo-popup skipped:', error?.message ?? error)
  }

  console.log('summary-landscape-collapsed', JSON.stringify(landscapeCollapsed))
  console.log('summary-portrait-collapsed', JSON.stringify(portraitCollapsed))
} finally {
  await browser.close()
}