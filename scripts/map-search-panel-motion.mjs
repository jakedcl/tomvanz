/**
 * Search panel motion QA (production build).
 * Usage: PORT=3001 node scripts/map-search-panel-motion.mjs
 */
import {chromium} from 'playwright'

const port = process.env.PORT || '3001'
const base = `http://127.0.0.1:${port}`

const TARGETS = {
  '1280x800': {width: 1280, height: 800, expected: 784, tol: 14},
  '390x844': {width: 390, height: 844, expected: 828, tol: 14},
}

async function sampleHeight(page, dialog, ms, step = 200) {
  const heights = []
  const end = Date.now() + ms
  while (Date.now() < end) {
    const box = await dialog.boundingBox()
    if (box) heights.push(box.height)
    await page.waitForTimeout(step)
  }
  return heights
}

async function checkViewport(page, label, {width, height, expected, tol}, reducedMotion) {
  const errors = []
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })

  await page.emulateMedia({reducedMotion: reducedMotion ? 'reduce' : 'no-preference'})
  await page.goto(base, {waitUntil: 'networkidle'})

  const input = page.getByRole('searchbox', {name: 'Search'})
  await input.click()
  const dialog = page.getByRole('dialog', {name: 'Search'})
  await dialog.waitFor({state: 'visible'})
  await page.waitForTimeout(350)

  const openHeights = await sampleHeight(page, dialog, 3000)
  const min = Math.min(...openHeights)
  const max = Math.max(...openHeights)
  const openH = openHeights[Math.floor(openHeights.length / 3)] ?? openHeights[0]

  if (max - min > 4) {
    throw new Error(`${label}${reducedMotion ? ' (reduce)' : ''}: height drift ${min.toFixed(1)}–${max.toFixed(1)} over 3s`)
  }
  if (!reducedMotion && Math.abs(openH - expected) > tol) {
    throw new Error(
      `${label}: open height ${openH.toFixed(1)}px, expected ~${expected}px (±${tol})`,
    )
  }
  if (reducedMotion && openH < 120) {
    throw new Error(`${label} (reduce): panel collapsed to ${openH}px`)
  }

  const fullH = openH
  await input.fill('zzz-no-matches-qa-xyz')
  await page.waitForTimeout(400)
  const filteredBox = await dialog.boundingBox()
  if (!filteredBox) throw new Error(`${label}: missing dialog after filter`)
  if (!reducedMotion && filteredBox.height >= fullH - 2) {
    throw new Error(`${label}: panel did not shrink after query (${fullH} -> ${filteredBox.height})`)
  }

  await input.fill('')
  await page.waitForTimeout(250)
  const beforeClose = (await dialog.boundingBox())?.height ?? 0
  await page.getByRole('button', {name: 'Close search'}).last().click()
  await page.waitForTimeout(50)
  const midClose = (await dialog.boundingBox())?.height ?? 0
  if (!reducedMotion && midClose > beforeClose + 6) {
    throw new Error(`${label}: close snap up ${beforeClose} -> ${midClose}`)
  }
  await page.waitForTimeout(400)
  if ((await dialog.count()) > 0 && !reducedMotion) {
    throw new Error(`${label}: panel still mounted after close animation`)
  }

  await input.click()
  await dialog.waitFor({state: 'visible'})
  await page.waitForTimeout(350)
  const reopenH = (await dialog.boundingBox())?.height ?? 0
  if (Math.abs(reopenH - fullH) > 6) {
    throw new Error(`${label}: reopen height ${reopenH} vs first open ${fullH}`)
  }

  if (errors.length) {
    throw new Error(`${label}: console errors:\n${errors.join('\n')}`)
  }

  console.log(
    `${label}${reducedMotion ? ' reduce' : ''}: stable ${openH.toFixed(0)}px (drift ${(max - min).toFixed(1)}), filter ${filteredBox.height.toFixed(0)}px, reopen ${reopenH.toFixed(0)}px`,
  )
}

const browser = await chromium.launch()
try {
  for (const [label, cfg] of Object.entries(TARGETS)) {
    for (const reduced of [false, true]) {
      const page = await browser.newPage({viewport: {width: cfg.width, height: cfg.height}})
      await checkViewport(page, label, cfg, reduced)
      await page.close()
    }
  }
  console.log('map-search-panel-motion: ok')
} finally {
  await browser.close()
}