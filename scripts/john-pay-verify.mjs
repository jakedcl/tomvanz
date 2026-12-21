/**
 * Playwright smoke checks for /john/pay (desktop + mobile).
 * Usage: PORT=3020 npm run start &  PORT=3020 node scripts/john-pay-verify.mjs
 */
import {chromium} from 'playwright'

const port = process.env.PORT || '3020'
const base = `http://127.0.0.1:${port}/john/pay`

const errors = []
const failedRequests = []

async function assertStep(label, fn) {
  try {
    await fn()
    console.log(`  ✓ ${label}`)
  } catch (err) {
    console.error(`  ✗ ${label}:`, err.message)
    throw err
  }
}

async function runViewport(browser, width, height, label) {
  const page = await browser.newPage({viewport: {width, height}})
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`[${label}] ${msg.text()}`)
  })
  page.on('pageerror', (e) => errors.push(`[${label}] ${e.message}`))
  page.on('response', (res) => {
    const s = res.status()
    if (s >= 400 && (res.url().includes('/john/pay') || res.url().includes('/_next/data'))) {
      failedRequests.push(`[${label}] ${s} ${res.url()}`)
    }
  })

  await page.goto(base, {waitUntil: 'domcontentloaded', timeout: 120_000})
  await page.waitForTimeout(4000)

  await assertStep('search UI loads', async () => {
    await page.getByPlaceholder(/Search a company/i).waitFor({timeout: 30_000})
    await page.locator('.jp-result-row').first().waitFor({state: 'attached', timeout: 30_000})
    await page.locator('.jp-chip', {hasText: 'NYPD'}).waitFor({state: 'attached'})
  })

  await assertStep('NYPD search + detail', async () => {
    await page.locator('.jp-chip', {hasText: 'NYPD'}).click()
    await page.waitForTimeout(400)
    await page.locator('.jp-result-row').filter({hasText: /Police/i}).first().click()
    await page.getByRole('button', {name: '← Back to Search'}).click()
  })

  await assertStep('COL toggle on NYC payroll', async () => {
    await page.getByText('Cost-of-living adjusted').click()
    await page.getByRole('button', {name: 'NYC Payroll', exact: true}).click()
    await page.getByText('COL-adj').first().waitFor({timeout: 15_000})
    await page.getByRole('button', {name: 'All', exact: true}).click()
  })

  for (const q of ['Apple', 'NASA', 'Pilots', 'Oiler', 'NYU Langone', 'Con Ed']) {
    await assertStep(`search ${q}`, async () => {
      const input = page.getByPlaceholder(/Search a company/i)
      await input.fill(q)
      await page.waitForTimeout(600)
      const count = await page.locator('.jp-result-row').count()
      if (count < 1) throw new Error(`no results for ${q}`)
      await page.locator('.jp-result-row').first().click()
      await page.getByRole('button', {name: '← Back to Search'}).click()
    })
  }

  for (const filterLabel of ['Companies', 'Jobs', 'Federal', 'Nonprofits', 'NYC Payroll']) {
    await assertStep(`filter ${filterLabel}`, async () => {
      await page.getByPlaceholder(/Search a company/i).fill('')
      await page.waitForTimeout(300)
      await page.getByRole('button', {name: filterLabel, exact: true}).click()
      const count = await page.locator('.jp-result-row').count()
      if (count < 1) throw new Error(`no rows for ${filterLabel}`)
      await page.locator('.jp-result-row').first().click()
      await page.getByRole('button', {name: '← Back to Search'}).click()
      await page.getByRole('button', {name: 'All', exact: true}).click()
    })
  }

  await assertStep('map view', async () => {
    await page.getByRole('tab', {name: 'Map'}).click()
    await page.getByRole('application', {name: /Interactive U.S. pay map/i}).waitFor({timeout: 45_000})
    await page.waitForTimeout(600)
  })

  await page.close()
  console.log(`OK ${label} ${width}x${height}`)
}

const browser = await chromium.launch()
try {
  console.log('Testing', base)
  await runViewport(browser, 1280, 800, 'desktop')
  await runViewport(browser, 390, 844, 'mobile')
} finally {
  await browser.close()
}

if (failedRequests.length) {
  console.error('Failed requests:', failedRequests)
  process.exit(1)
}
if (errors.length) {
  console.error('Console errors:', errors)
  process.exit(1)
}
console.log('All john-pay Playwright checks passed.')