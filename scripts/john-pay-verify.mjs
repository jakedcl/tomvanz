/**
 * Playwright smoke checks for /john/pay (desktop + mobile).
 * Usage: PORT=3040 npm run start &  PORT=3040 node scripts/john-pay-verify.mjs
 */
import {spawnSync} from 'node:child_process'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright'

const repoRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const validate = spawnSync('node', ['scripts/validate-john-pay-search-index.mjs'], {
  cwd: repoRoot,
  stdio: 'inherit',
})
if (validate.status !== 0) process.exit(validate.status ?? 1)

const port = process.env.PORT || '3040'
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

async function switchToMap(page) {
  await page.getByRole('button', {name: 'Map view'}).click()
  await page.getByRole('application', {name: /Interactive U.S. pay map/i}).waitFor({timeout: 45_000})
}

async function switchToList(page) {
  await page.getByRole('button', {name: 'List view', exact: true}).click()
  await page.getByPlaceholder(/Search a company/i).waitFor({timeout: 30_000})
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

  await assertStep('header list/map toggle', async () => {
    await page.getByRole('button', {name: 'List view'}).waitFor()
    await page.getByRole('button', {name: 'Map view'}).waitFor()
    await page.getByRole('tablist', {name: 'Pay record sources'}).waitFor()
  })

  await assertStep('search UI loads', async () => {
    await page.locator('.jp-result-row').first().waitFor({state: 'attached', timeout: 30_000})
  })

  await assertStep('inline search pills in bar', async () => {
    if ((await page.locator('.jp-chips-scroll').count()) > 0) {
      throw new Error('separate chip row still present below search')
    }
    await page.locator('.jp-search-inline-chips .jp-inline-chip').first().waitFor()
    const chipCount = await page.locator('.jp-search-inline-chips .jp-inline-chip:visible').count()
    if (chipCount < 2) throw new Error(`expected inline chips, saw ${chipCount}`)
    const input = page.getByPlaceholder(/Search a company/i)
    await input.fill('test query')
    if ((await page.locator('.jp-search-inline-chips').count()) > 0) {
      throw new Error('inline chips visible while typing')
    }
    await page.locator('.jp-search-clear').waitFor()
    await page.locator('.jp-search-inline-chips .jp-inline-chip').filter({hasText: 'Apple'}).waitFor({state: 'hidden'})
    await input.fill('')
    await page.locator('.jp-search-inline-chips .jp-inline-chip').filter({hasText: 'Apple'}).click()
    await page.waitForTimeout(400)
    if ((await input.inputValue()) !== 'Apple') throw new Error('inline chip did not set query')
    await input.fill('')
  })

  if (width >= 1000) {
    await assertStep('technician search (badges + detail cards)', async () => {
      const input = page.getByPlaceholder(/Search a company/i)
      await input.fill('technician')
      await page.waitForTimeout(600)
      await page.locator('.jp-suggestions .jp-suggestion').first().waitFor({state: 'visible', timeout: 15_000})
      const badges = await page.locator('.jp-suggestion-kind').allTextContents()
      if (badges.some((b) => b.trim().toUpperCase() === 'RESULT')) {
        throw new Error('dropdown shows generic RESULT badge')
      }

      const emptyJobMsg = page.getByText('Search for a job or tap a starter pill above.')

      async function openFromDropdown(titleRe) {
        await input.fill('technician')
        await page.waitForTimeout(500)
        await page.locator('.jp-suggestion').filter({hasText: titleRe}).first().click()
        await page.getByRole('button', {name: '← Back to Search'}).waitFor({timeout: 15_000})
        if ((await emptyJobMsg.count()) > 0) throw new Error(`empty job placeholder for ${titleRe}`)
      }

      await openFromDropdown(/Radiologic technologists and technicians/i)
      await page.getByText(/Bureau of Labor Statistics/i).first().waitFor({timeout: 10_000})
      await page.getByRole('button', {name: '← Back to Search'}).click()

      await openFromDropdown(/Heating Plant Technician/i)
      await page.getByText(/NYC Open Data/i).first().waitFor({timeout: 10_000})
      await page.getByRole('button', {name: '← Back to Search'}).click()

      await openFromDropdown(/Forestry Technician/i)
      await page.getByText(/Avg salary/i).first().waitFor({timeout: 10_000})
      const agy = await page.locator('.jp-muted').first().textContent()
      if (!agy || /AG11-/i.test(agy)) throw new Error(`raw federal agency label: ${agy}`)
      await page.getByRole('button', {name: '← Back to Search'}).click()

      await input.fill('Stationary engineers and boiler operators')
      await page.waitForTimeout(500)
      await page.locator('.jp-suggestion').filter({hasText: /Stationary engineers/i}).first().click()
      await page.locator('#jp-job-select').waitFor({timeout: 15_000})
      const jobLabel = await page.locator('#jp-job-select option:checked').textContent()
      if (!jobLabel || !/Stationary engineers and boiler operators/i.test(jobLabel)) {
        throw new Error(`Job select wrong label: ${jobLabel}`)
      }
      if (/Software Engineer/i.test(jobLabel)) throw new Error('Job select still shows Software Engineer')
      await page.getByRole('button', {name: '← Back to Search'}).click()
    })
  }

  await assertStep('results header sort control', async () => {
    await page.getByRole('heading', {name: /Results/i}).waitFor()
    await page.locator('#jp-sort-select').waitFor()
  })

  for (const tabName of ['Companies', 'Jobs', 'Federal', 'Nonprofits', 'NYC Payroll']) {
    await assertStep(`dataset tab ${tabName}`, async () => {
      await page.getByPlaceholder(/Search a company/i).fill('')
      await page.waitForTimeout(200)
      await page.getByRole('tab', {name: tabName, exact: true}).click()
      const count = await page.locator('.jp-result-row').count()
      if (count < 1) throw new Error(`no rows for ${tabName}`)
      await page.locator('.jp-result-row').first().click()
      await page.getByRole('button', {name: '← Back to Search'}).click()
      await page.getByRole('tab', {name: 'All', exact: true}).click()
    })
  }

  if (width >= 1000) {
    await assertStep('map dataset tabs', async () => {
      await switchToMap(page)

      async function mapTab(name, expect) {
        await page.getByRole('tab', {name, exact: true}).click()
        await page.waitForTimeout(800)
        await expect()
      }

      await mapTab('All', async () => {
        await page.getByRole('application', {name: /Interactive U.S. pay map/i}).waitFor()
        await page.getByRole('heading', {name: /H-1B pay by city/i}).waitFor()
      })
      await mapTab('Companies', async () => {
        await page.getByRole('application', {name: /Interactive U.S. pay map/i}).waitFor()
      })
      await mapTab('Jobs', async () => {
        await page.locator('#jp-map-bls-job').waitFor()
        await page.getByRole('heading', {name: /BLS wages by metro/i}).waitFor()
        await page.getByRole('application', {name: /Interactive U.S. pay map/i}).waitFor()
      })
      await mapTab('NYC Payroll', async () => {
        await page.getByText(/NYC payroll titles/i).waitFor()
        await page.getByRole('application', {name: /Interactive U.S. pay map/i}).waitFor()
        const canvas = page.locator('.jp-map-canvas')
        await page.waitForFunction(
          () => {
            const el = document.querySelector('.jp-map-canvas')
            const zoom = Number(el?.dataset.mapZoom ?? 0)
            const lat = Number(el?.dataset.mapLat ?? 0)
            return zoom >= 8 && lat >= 40.2 && lat <= 41.2
          },
          {timeout: 15_000},
        )
      })
      await mapTab('Nonprofits', async () => {
        await page.getByRole('heading', {name: /Nonprofit HQs/i}).waitFor()
        await page.getByRole('application', {name: /Interactive U.S. pay map/i}).waitFor()
      })
      await mapTab('Federal', async () => {
        await page.getByText(/reported nationally by agency/i).waitFor()
        await page.getByRole('button', {name: 'Switch to List view'}).waitFor()
      })
    })
  }

  await assertStep('map view via header toggle', async () => {
    if (width < 1000) await switchToMap(page)
    await page.waitForTimeout(400)
    await switchToList(page)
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