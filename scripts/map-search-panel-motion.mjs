/**
 * Quick check: search panel opens/closes and lands on a stable size.
 * Usage: PORT=3000 node scripts/map-search-panel-motion.mjs
 */
import {chromium} from 'playwright'

const port = process.env.PORT || '3000'
const base = `http://127.0.0.1:${port}`

async function checkViewport(page, label) {
  await page.goto(base, {waitUntil: 'networkidle'})
  const input = page.getByRole('searchbox', {name: 'Search'})
  await input.click()
  const dialog = page.getByRole('dialog', {name: 'Search'})
  await dialog.waitFor({state: 'visible'})
  await page.waitForTimeout(400)
  const openBox = await dialog.boundingBox()
  if (!openBox || openBox.height < 120) throw new Error(`${label}: panel too short after open`)

  await page.getByRole('button', {name: 'Close search'}).last().click()
  await page.waitForTimeout(400)
  const closed = await dialog.count()
  if (closed !== 0) throw new Error(`${label}: panel still mounted after close`)

  await input.click()
  await dialog.waitFor({state: 'visible'})
  await page.waitForTimeout(400)
  const openAgain = await dialog.boundingBox()
  if (!openAgain) throw new Error(`${label}: missing panel on reopen`)
  const heightDelta = Math.abs(openAgain.height - openBox.height)
  if (heightDelta > 4) {
    throw new Error(`${label}: open height shifted ${heightDelta}px (${openBox.height} vs ${openAgain.height})`)
  }
  console.log(`${label}: open height ${Math.round(openBox.height)}px, reopen delta ${heightDelta}px`)
}

const browser = await chromium.launch()
try {
  for (const [width, height, label] of [
    [1280, 800, '1280x800'],
    [390, 844, '390x844'],
  ]) {
    const page = await browser.newPage({viewport: {width, height}})
    await checkViewport(page, label)
    await page.close()
  }
  console.log('map-search-panel-motion: ok')
} finally {
  await browser.close()
}