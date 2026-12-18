/**
 * Map must receive pointer events through chrome gaps (production build).
 * Usage: PORT=3001 node scripts/map-pointer-hit-test.mjs
 */
import {mkdir} from 'node:fs/promises'
import {createHash} from 'crypto'
import path from 'node:path'
import {chromium} from 'playwright'

const outDir = '/opt/cursor/artifacts'

async function canvasFingerprint(page) {
  const png = await page.locator('.maplibregl-canvas').screenshot()
  return createHash('md5').update(png).digest('hex')
}

const port = process.env.PORT || '3001'
const base = `http://127.0.0.1:${port}`

function isMapCanvas(el) {
  if (!el || !(el instanceof HTMLElement)) return false
  return el.classList.contains('maplibregl-canvas')
}

async function hitAt(page, x, y) {
  return page.evaluate(
    ({x, y}) => {
      const el = document.elementFromPoint(x, y)
      return el
        ? {tag: el.tagName, className: el.className, id: el.id}
        : null
    },
    {x, y},
  )
}

async function runViewport(page, label, width, height) {
  const errors = []
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })

  await page.setViewportSize({width, height})
  await page.goto(base, {waitUntil: 'networkidle'})
  await page.waitForSelector('.maplibregl-canvas', {timeout: 30000})

  const bar = await page.locator('.tv-glass-1').first().boundingBox()
  const ctrl = await page.getByRole('button', {name: /Switch to (flat map|3D terrain)/}).boundingBox()
  if (!bar || !ctrl) throw new Error(`${label}: missing chrome boxes`)

  const chromeBottom = Math.round(ctrl.y + ctrl.height)
  const mapGapY = Math.min(height - 100, chromeBottom + 36)
  const samples = []
  if (bar.x > 28) {
    samples.push({
      name: 'left-of-bar',
      x: Math.max(8, Math.round(bar.x - 20)),
      y: Math.round(bar.y + bar.height / 2),
    })
  }
  if (bar.x + bar.width < width - 28) {
    samples.push({
      name: 'right-of-bar',
      x: Math.min(width - 8, Math.round(bar.x + bar.width + 20)),
      y: Math.round(bar.y + bar.height / 2),
    })
  }
  samples.push(
    {name: 'below-chrome-left', x: 24, y: mapGapY},
    {name: 'below-chrome-mid', x: Math.round(width * 0.38), y: mapGapY},
    {
      name: 'left-of-controls',
      x: Math.max(8, Math.round(ctrl.x - 36)),
      y: Math.round(ctrl.y + ctrl.height / 2),
    },
  )
  if (width >= 900) {
    samples.push({
      name: 'upper-gap-right',
      x: Math.min(width - 16, Math.round(ctrl.x - 12)),
      y: Math.round(bar.y + bar.height + 12),
    })
  }

  for (const pt of samples) {
    const hit = await page.evaluate(({x, y}) => {
      const el = document.elementFromPoint(x, y)
      return el?.classList?.contains('maplibregl-canvas') ?? false
    }, pt)
    if (!hit) {
      const detail = await hitAt(page, pt.x, pt.y)
      throw new Error(
        `${label} @ ${pt.name} (${pt.x},${pt.y}): hit <${detail?.tag} class="${detail?.className}"> not map canvas`,
      )
    }
  }

  if (width < 500) {
    const photos = page.getByRole('button', {name: 'Photos', pressed: false}).or(
      page.getByRole('button', {name: 'Photos', pressed: true}),
    )
    const photosBox = await photos.first().boundingBox()
    if (!photosBox) throw new Error(`${label}: missing Photos chip`)
    const gapX = Math.min(width - 12, Math.round(photosBox.x + photosBox.width + 28))
    const gapY = Math.round(photosBox.y + photosBox.height / 2)
    const gapHit = await page.evaluate(
      ({x, y}) => document.elementFromPoint(x, y)?.classList?.contains('maplibregl-canvas') ?? false,
      {x: gapX, y: gapY},
    )
    if (!gapHit) {
      const detail = await hitAt(page, gapX, gapY)
      throw new Error(
        `${label} @ right-of-photos (${gapX},${gapY}): hit <${detail?.tag} class="${detail?.className}"> not map canvas`,
      )
    }
    samples.push({name: 'right-of-photos', x: gapX, y: gapY})
  }

  const dragPt =
    samples.find((s) => s.name === 'right-of-photos') ??
    samples.find((s) => s.name === 'upper-gap-right') ??
    samples[0]
  const dragX = dragPt.x
  const dragY = dragPt.y
  const before = await canvasFingerprint(page)
  await page.mouse.move(dragX, dragY)
  await page.mouse.down()
  await page.mouse.move(dragX + 90, dragY + 70, {steps: 16})
  await page.mouse.up()
  await page.waitForTimeout(400)
  const after = await canvasFingerprint(page)
  if (before === after) {
    throw new Error(`${label}: map did not move after drag at (${dragX},${dragY})`)
  }

  // open a flight card on desktop width — empty map beside panel should still hit canvas
  if (width >= 1000) {
    await page.getByRole('searchbox', {name: 'Search'}).click()
    await page.getByRole('button', {name: 'Flights'}).click()
    await page.waitForTimeout(200)
    await page.getByRole('dialog').getByRole('listitem').first().getByRole('button').click()
    await page.waitForTimeout(500)
    const beside = await page.evaluate(() => {
      const el = document.elementFromPoint(760, 420)
      return el?.classList?.contains('maplibregl-canvas') ?? false
    })
    if (!beside) {
      throw new Error(`${label}: map not hittable beside open detail panel`)
    }
  }

  if (errors.length) {
    throw new Error(`${label}: console errors:\n${errors.join('\n')}`)
  }

  if (width === 390 && height === 844) {
    await page.screenshot({
      path: path.join(outDir, 'map-filter-row-mobile-390x844.png'),
      fullPage: false,
    })
  }

  console.log(`${label}: ${samples.length} hit samples + drag OK`)
}

await mkdir(outDir, {recursive: true})
const browser = await chromium.launch()
try {
  await runViewport(await browser.newPage(), '1280x800', 1280, 800)
  await runViewport(await browser.newPage(), '390x844', 390, 844)
  console.log('map-pointer-hit-test: ok')
} finally {
  await browser.close()
}