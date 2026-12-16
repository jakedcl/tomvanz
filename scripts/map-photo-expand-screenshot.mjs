/**
 * Photo panel inline full-size before/after (production build).
 * Usage: PORT=3001 node scripts/map-photo-expand-screenshot.mjs
 */
import {mkdir, readFile} from 'node:fs/promises'
import path from 'node:path'
import {chromium} from 'playwright'

const port = process.env.PORT || '3001'
const base = `http://127.0.0.1:${port}`
const outDir = '/opt/cursor/artifacts'

async function capture(viewport, filename) {
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage({viewport})
    await page.goto(base, {waitUntil: 'networkidle', timeout: 120_000})
    await page.waitForTimeout(800)

    const search = page.getByRole('searchbox', {name: 'Search'})
    await search.click()
    await page.getByRole('dialog', {name: 'Search'}).waitFor({state: 'visible'})
    await page.waitForTimeout(400)

    const photoRow = page.locator('[role="dialog"] ul li button').filter({has: page.locator('img')}).first()
    await photoRow.waitFor({state: 'visible', timeout: 60_000})
    await photoRow.click()
    await page.waitForTimeout(700)

    const beforePath = path.join(outDir, `_photo-before-${filename}`)
    await page.screenshot({path: beforePath, fullPage: false})

    const expand = page.getByRole('button', {name: /View full size|View photo full size/i}).first()
    await expand.click()
    await page.waitForTimeout(600)

    const afterPath = path.join(outDir, `_photo-after-${filename}`)
    await page.screenshot({path: afterPath, fullPage: false})

    const img = page.locator('[data-photo-expanded="true"] img').first()
    await img.waitFor({state: 'visible', timeout: 60_000})
    const box = await img.boundingBox()
    const dims = await img.evaluate((el) => ({
      w: el.clientWidth,
      h: el.clientHeight,
      nw: el.naturalWidth,
      nh: el.naturalHeight,
    }))
    console.log(`${filename} expanded img client=${dims.w}x${dims.h} natural=${dims.nw}x${dims.nh} box=${box?.width}x${box?.height}`)

    const before = await readFile(beforePath)
    const after = await readFile(afterPath)
    const b64 = (buf) => buf.toString('base64')
    const out = path.join(outDir, filename)
    await page.setContent(
      `
    <style>html,body{margin:0;background:#111} img{display:block;width:50%;height:100%;object-fit:cover;object-position:center top}</style>
    <div style="display:flex;width:${viewport.width}px;height:${viewport.height}px">
      <img src="data:image/png;base64,${b64(before)}" alt="before" />
      <img src="data:image/png;base64,${b64(after)}" alt="after" />
    </div>
  `,
      {waitUntil: 'load'},
    )
    await page.setViewportSize(viewport)
    await page.screenshot({path: out, fullPage: false})
    console.log(out)
  } finally {
    await browser.close()
  }
}

await mkdir(outDir, {recursive: true})
await capture({width: 1280, height: 800}, 'map-photo-expand-desktop-1280x800.png')
await capture({width: 390, height: 844}, 'map-photo-expand-mobile-390x844.png')