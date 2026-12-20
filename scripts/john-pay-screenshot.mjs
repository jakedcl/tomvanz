/**
 * Screenshots for /john/pay (desktop 1280 + mobile 390).
 * Usage: PORT=3001 npm run start &  PORT=3001 node scripts/john-pay-screenshot.mjs
 */
import {mkdir} from 'node:fs/promises'
import path from 'node:path'
import {chromium} from 'playwright'

const port = process.env.PORT || '3001'
const base = `http://127.0.0.1:${port}/john/pay`
const outDir = path.join(process.cwd(), 'artifacts', 'john-pay')

const browser = await chromium.launch()
try {
  await mkdir(outDir, {recursive: true})

  async function shot(name, width, height, setup) {
    const page = await browser.newPage({viewport: {width, height}})
    await page.goto(base, {waitUntil: 'networkidle', timeout: 120_000})
    await page.waitForTimeout(600)
    if (setup) await setup(page)
    await page.waitForTimeout(400)
    const out = path.join(outDir, name)
    await page.screenshot({path: out, fullPage: true})
    console.log(out)
    await page.close()
  }

  await shot('leaderboard-desktop.png', 1280, 800, async (page) => {
    await page.getByRole('tab', {name: 'Top payers'}).click()
    await page.waitForTimeout(300)
  })
  await shot('leaderboard-mobile.png', 390, 844, async (page) => {
    await page.getByRole('tab', {name: 'Top payers'}).click()
  })

  await shot('company-compare-desktop.png', 1280, 800, async (page) => {
    await page.getByRole('tab', {name: 'Stalk a company'}).click()
    await page.getByRole('button', {name: /Compare with another company/i}).click()
    await page.waitForTimeout(300)
  })

  await shot('company-sec-desktop.png', 1280, 800, async (page) => {
    await page.getByRole('tab', {name: 'Stalk a company'}).click()
    await page.getByRole('button', {name: 'Apple Inc'}).click()
  })

  await shot('job-salary-marker-desktop.png', 1280, 800, async (page) => {
    await page.getByRole('tab', {name: 'Explore a job & city'}).click()
    const input = page.locator('#jp-salary-check')
    await input.fill('120000')
    await input.dispatchEvent('input')
    await page.waitForTimeout(400)
  })

  await shot('job-compare-cities-mobile.png', 390, 844, async (page) => {
    await page.getByRole('tab', {name: 'Explore a job & city'}).click()
    await page.getByRole('button', {name: /Compare two cities/i}).click()
    const input = page.locator('#jp-salary-check')
    await input.fill('150000')
    await input.dispatchEvent('input')
  })

  await shot('search-dropdown-desktop.png', 1280, 800, async (page) => {
    const search = page.getByPlaceholder('Search a company or job…')
    await search.fill('soft')
    await search.focus()
    await page.waitForTimeout(300)
  })
} finally {
  await browser.close()
}