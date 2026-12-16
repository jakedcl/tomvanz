/**
 * Screenshot search panel + bottom strip (production build).
 * Usage: PORT=3001 node scripts/map-labels-screenshot.mjs [out.png]
 */
import {mkdir, readFile} from 'node:fs/promises'
import path from 'node:path'
import {chromium} from 'playwright'

const port = process.env.PORT || '3001'
const base = `http://127.0.0.1:${port}`
const out =
  process.argv[2] ||
  path.join(process.cwd(), 'artifacts', 'map-labels-1280x800.png')
const dir = path.dirname(out)

const browser = await chromium.launch()
try {
  await mkdir(dir, {recursive: true})
  const page = await browser.newPage({viewport: {width: 1280, height: 800}})
  await page.goto(base, {waitUntil: 'networkidle', timeout: 120_000})
  await page.waitForTimeout(800)

  const stripPath = path.join(dir, '_strip.png')
  await page.screenshot({path: stripPath, fullPage: false})

  const searchBox = page.getByRole('searchbox', {name: 'Search'})
  await searchBox.click()
  await page.getByRole('dialog', {name: 'Search'}).waitFor({state: 'visible'})
  await page.waitForTimeout(600)
  const searchPath = path.join(dir, '_search.png')
  await page.screenshot({path: searchPath, fullPage: false})

  const strip = await readFile(stripPath)
  const searchImg = await readFile(searchPath)
  const b64 = (buf) => buf.toString('base64')
  await page.setContent(
    `
    <style>html,body{margin:0;background:#111} img{display:block;width:50%;height:800px;object-fit:cover;object-position:center top}</style>
    <div style="display:flex;width:1280px;height:800px">
      <img src="data:image/png;base64,${b64(searchImg)}" alt="search panel" />
      <img src="data:image/png;base64,${b64(strip)}" alt="bottom strip" />
    </div>
  `,
    {waitUntil: 'load'},
  )
  await page.setViewportSize({width: 1280, height: 800})
  await page.screenshot({path: out, fullPage: false})

  console.log(out)
} finally {
  await browser.close()
}