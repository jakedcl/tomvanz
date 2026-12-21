/**
 * Playwright smoke checks for /john/pay (desktop + mobile).
 * Usage: PORT=3040 npm run start &  PORT=3040 node scripts/john-pay-verify.mjs
 */
import {spawnSync} from 'node:child_process'
import {readFileSync, unlinkSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright'

const repoRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const validate = spawnSync('node', ['scripts/validate-john-pay-search-index.mjs'], {
  cwd: repoRoot,
  stdio: 'inherit',
})
if (validate.status !== 0) process.exit(validate.status ?? 1)

const batchCounts = spawnSync(
  'node',
  [
    '-e',
    `import {readFileSync} from 'fs';
const dir='src/data/john-pay';
const files=['mta-payroll.json','panynj-payroll.json','nj-payroll.json','nyc-prevailing-wage.json','ny-state-salary-schedules.json'];
for (const f of files) {
  const j=JSON.parse(readFileSync(dir+'/'+f,'utf8'));
  const extra=j.stats?JSON.stringify(j.stats):'';
  console.log('  batch1',f.replace('.json',''),'rows:',(j.rows??[]).length,extra);
}`,
  ],
  {cwd: repoRoot, stdio: 'inherit', shell: false},
)
if (batchCounts.status !== 0) process.exit(batchCounts.status ?? 1)

const port = process.env.PORT || '3040'
const origin = `http://127.0.0.1:${port}`
const base = `${origin}/john/moneyapi`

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
    if (
      s >= 400 &&
      (res.url().includes('/john/moneyapi') ||
        res.url().includes('/john/pay') ||
        res.url().includes('/john-pay/') ||
        res.url().includes('/data/john-pay/') ||
        res.url().includes('/_next/data'))
    ) {
      failedRequests.push(`[${label}] ${s} ${res.url()}`)
    }
  })

  await assertStep('/john/pay redirects to /john/moneyapi', async () => {
    const res = await page.goto(`${origin}/john/pay`, {waitUntil: 'domcontentloaded', timeout: 60_000})
    const final = page.url()
    if (!final.includes('/john/moneyapi')) {
      throw new Error(`expected /john/moneyapi after redirect, got ${final}`)
    }
    if (res && res.status() >= 400) throw new Error(`redirect status ${res.status()}`)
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

  await assertStep('All tab loads full record count after hydration', async () => {
    await page.getByRole('tab', {name: 'All', exact: true}).click()
    await page.waitForFunction(
      () => {
        const text = document.querySelector('.jp-results-count')?.textContent ?? ''
        const match = text.match(/([\d,]+)\s+results?/)
        if (!match) return false
        const n = Number(match[1].replace(/,/g, ''))
        return n >= 8080
      },
      {timeout: 90_000},
    )
    const text = (await page.locator('.jp-results-count').textContent())?.trim() ?? ''
    if (/280\s+results/.test(text) || /of 280/.test(text)) {
      throw new Error(`All tab still limited to starter slice: ${text}`)
    }
  })

  await assertStep('underline dataset tabs + inline chips', async () => {
    const activeTab = page.locator('.jp-dataset-tab-active').first()
    await activeTab.waitFor()
    const tabRadius = await activeTab.evaluate((el) => getComputedStyle(el).borderRadius)
    if (tabRadius !== '0px' && tabRadius !== '') {
      throw new Error(`dataset tab still pill-shaped: border-radius ${tabRadius}`)
    }
    const chip = page.locator('.jp-inline-chip').first()
    await chip.waitFor()
    const chipRadius = await chip.evaluate((el) => getComputedStyle(el).borderRadius)
    if (parseFloat(chipRadius) > 8) throw new Error(`inline chip too round: ${chipRadius}`)
  })

  await assertStep('sources + category dropdowns (unclipped, no page overflow)', async () => {
    const overflowX = await page.evaluate(() => {
      const doc = document.documentElement
      return doc.scrollWidth - doc.clientWidth
    })
    if (overflowX > 1) {
      throw new Error(`horizontal overflow ${overflowX}px`)
    }

    const sourcesBtn = page.getByRole('button', {name: 'Sources'})
    await sourcesBtn.click()
    const sourcesMenu = page.getByRole('menu', {name: 'Official data sources'})
    await sourcesMenu.waitFor({state: 'visible'})
    if (width >= 520) {
      const sourcesBox = await sourcesMenu.boundingBox()
      const viewport = page.viewportSize()
      if (!sourcesBox || !viewport) throw new Error('missing sources menu box')
      if (sourcesBox.x < -4 || sourcesBox.y < -4) throw new Error('sources menu clipped above/left')
      if (sourcesBox.x + sourcesBox.width > viewport.width + 1) {
        throw new Error('sources menu clipped past right edge')
      }
    }
  })

  if (width >= 768) {
    await assertStep('desktop All tab (no category chevron)', async () => {
      await page.keyboard.press('Escape')
      const mobileCategoryCount = await page.getByRole('button', {name: 'All categories'}).count()
      if (mobileCategoryCount > 0) {
        throw new Error('mobile category menu visible on desktop; expected mobile-only')
      }
      const allTabs = page.getByRole('tab', {name: 'All', exact: true})
      if ((await allTabs.count()) !== 1) {
        throw new Error(`expected single All tab on desktop, saw ${await allTabs.count()}`)
      }
      await allTabs.click()
      if ((await allTabs.getAttribute('aria-selected')) !== 'true') {
        throw new Error('desktop All tab not selected after click')
      }
      const activeTab = page.locator('.jp-dataset-tab-active').first()
      const tabRadius = await activeTab.evaluate((el) => getComputedStyle(el).borderRadius)
      if (tabRadius !== '0px' && tabRadius !== '') {
        throw new Error(`All tab not flat underline style: border-radius ${tabRadius}`)
      }
    })
  } else {
    await assertStep('category dropdown selects tab and scrolls (mobile)', async () => {
      const overflowX = await page.evaluate(() => {
        const doc = document.documentElement
        return doc.scrollWidth - doc.clientWidth
      })
      if (overflowX > 1) {
        throw new Error(`horizontal overflow ${overflowX}px`)
      }

      await page.keyboard.press('Escape')
      await page.getByRole('menu', {name: 'Official data sources'}).waitFor({state: 'hidden'})

      const categoryBtn = page.getByRole('button', {name: 'All categories'})
      await categoryBtn.click()
      const categoryMenu = page.getByRole('menu', {name: 'Pay categories'})
      await categoryMenu.waitFor({state: 'visible'})
      const menuBox = await categoryMenu.boundingBox()
      const viewport = page.viewportSize()
      if (!menuBox || !viewport) throw new Error('missing category menu box')
      if (menuBox.x < -1 || menuBox.y < -1) throw new Error('category menu clipped above/left')
      if (menuBox.x + menuBox.width > viewport.width + 1) {
        throw new Error('category menu clipped past right edge')
      }

      await page.getByRole('menuitem', {name: /Companies/}).click()
      await categoryMenu.waitFor({state: 'hidden'})
      const companiesTab = page.getByRole('tab', {name: 'Companies'})
      await companiesTab.waitFor()
      if ((await companiesTab.getAttribute('aria-selected')) !== 'true') {
        throw new Error('Companies tab not selected after menu pick')
      }
      await categoryBtn.click()
      await page.getByRole('menuitem', {name: 'All'}).click()
      const allTab = page.getByRole('tab', {name: 'All', exact: true})
      if ((await allTab.getAttribute('aria-selected')) !== 'true') {
        throw new Error('All tab not selected after menu pick')
      }
    })
  }

  await assertStep('map full width, worker, and floating island', async () => {
    await switchToMap(page)
    await page.getByRole('tab', {name: 'NY / NJ', exact: true}).click()
    await page.getByRole('application', {name: /Interactive U.S. pay map/i}).waitFor({timeout: 45_000})
    await page.locator('.maplibregl-canvas').first().waitFor({state: 'visible', timeout: 45_000})
    await page.waitForTimeout(1200)

    const layout = await page.locator('.jp-map-canvas-wrap').evaluate((el) => {
      const parent = el.parentElement
      return {
        wrap: el.clientWidth,
        parent: parent?.clientWidth ?? 0,
        docOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      }
    })
    if (layout.docOverflow > 1) {
      throw new Error(`horizontal overflow ${layout.docOverflow}px on map view`)
    }
    if (layout.parent > 0 && layout.parent - layout.wrap > 6) {
      throw new Error(`map wrap not full width (${layout.wrap}/${layout.parent}px)`)
    }

    await page.getByText(/NYC titles/i).waitFor({timeout: 12_000})
    await page.locator('.jp-map-island').waitFor({state: 'visible', timeout: 12_000})

    const mapCanvas = page.locator('.maplibregl-canvas').first()
    const box = await mapCanvas.boundingBox()
    if (!box) throw new Error('missing map canvas box')

    const islandBox = await page.locator('.jp-map-island').boundingBox()
    if (!islandBox || !box) throw new Error('missing island bounds')
    if (width >= 640 && islandBox.x + islandBox.width > box.x + box.width + 2) {
      throw new Error('floating island extends past map canvas on desktop')
    }
    await switchToList(page)
  })

  await assertStep('inline search pills in bar', async () => {
    await switchToList(page)
    await page.getByRole('tab', {name: 'All', exact: true}).click()
    await page.waitForTimeout(400)
    if ((await page.locator('.jp-chips-scroll').count()) > 0) {
      throw new Error('separate chip row still present below search')
    }
    await page.locator('.jp-search-inline-chips .jp-inline-chip').first().waitFor()
    const chipCount = await page.locator('.jp-search-inline-chips .jp-inline-chip:visible').count()
    if (chipCount < 2) throw new Error(`expected inline chips, saw ${chipCount}`)
    const input = page.getByPlaceholder(/Search a company/i)
    await input.fill('test query')
    await page.locator('.jp-search-clear').waitFor({timeout: 5000})
    if ((await page.locator('.jp-search-inline-chips').count()) > 0) {
      throw new Error('inline chips visible while typing')
    }
    await page.locator('.jp-search-inline-chips .jp-inline-chip').filter({hasText: 'Apple'}).waitFor({state: 'hidden'})
    await input.fill('')
    await page.locator('.jp-search-inline-chips .jp-inline-chip').filter({hasText: 'Apple'}).click()
    await page.waitForTimeout(400)
    if ((await input.inputValue()) !== 'Apple') throw new Error('inline chip did not set query')
    await input.fill('')
  })

  if (width >= 1000) {
    await assertStep('technician search (live list + detail cards)', async () => {
      const input = page.getByPlaceholder(/Search a company/i)
      await input.fill('technician')
      await page.waitForTimeout(600)
      if ((await page.locator('.jp-suggestions').count()) > 0) {
        throw new Error('floating autocomplete dropdown still present')
      }
      await page.locator('.jp-result-surface .jp-result-row').first().waitFor({timeout: 15_000})
      const badges = await page.locator('.jp-result-surface .jp-source-pill').allTextContents()
      if (badges.some((b) => b.trim().toUpperCase() === 'RESULT')) {
        throw new Error('results show generic RESULT badge')
      }

      const emptyJobMsg = page.getByText('Search for a job or tap a starter pill above.')

      async function openFromResults(titleRe, searchQuery = 'technician') {
        await input.fill(searchQuery)
        await page.waitForFunction(
          () =>
            !document.querySelector('.jp-chunk-skeleton--list') &&
            document.querySelectorAll('.jp-result-surface .jp-result-row').length > 0,
          undefined,
          {timeout: 45_000},
        )
        await page.locator('.jp-result-row').filter({hasText: titleRe}).first().click()
        await page.getByRole('button', {name: '← Back to Search'}).waitFor({timeout: 15_000})
        if ((await emptyJobMsg.count()) > 0) throw new Error(`empty job placeholder for ${titleRe}`)
      }

      await input.fill('technician')
      await page.waitForTimeout(1500)
      await page
        .locator('.jp-result-row')
        .filter({hasText: /Radiologic technologists and technicians/i})
        .filter({has: page.locator('.jp-source-pill', {hasText: 'BLS Job'})})
        .first()
        .click()
      await page.getByRole('button', {name: '← Back to Search'}).waitFor({timeout: 15_000})
      await page.getByText(/Bureau of Labor Statistics/i).first().waitFor({timeout: 10_000})
      await input.fill('radiologic')
      await page.locator('.jp-result-surface').waitFor()
      await page.getByRole('button', {name: '← Back to Search'}).waitFor({state: 'hidden', timeout: 5000})

      await openFromResults(/Heating Plant Technician/i)
      await page.getByText(/NYC Open Data/i).first().waitFor({timeout: 10_000})
      await page.getByRole('button', {name: '← Back to Search'}).click()

      await openFromResults(/Forestry Technician/i, 'Forestry Technician')
      await page.getByText(/Avg salary/i).first().waitFor({timeout: 10_000})
      const agy = await page.locator('.jp-muted').first().textContent()
      if (!agy || /AG11-/i.test(agy)) throw new Error(`raw federal agency label: ${agy}`)
      await page.getByRole('button', {name: '← Back to Search'}).click()

      await input.fill('Stationary engineers and boiler operators')
      await page.waitForTimeout(500)
      await page.locator('.jp-result-row').filter({hasText: /Stationary engineers/i}).first().click()
      await page.locator('#jp-job-select').waitFor({timeout: 15_000})
      const jobLabel = await page.locator('#jp-job-select option:checked').textContent()
      if (!jobLabel || !/Stationary engineers and boiler operators/i.test(jobLabel)) {
        throw new Error(`Job select wrong label: ${jobLabel}`)
      }
      if (/Software Engineer/i.test(jobLabel)) throw new Error('Job select still shows Software Engineer')
      await page.getByRole('button', {name: '← Back to Search'}).click()
    })

    await assertStep('NYPD agency card and roles', async () => {
      const input = page.getByPlaceholder(/Search a company/i)
      await input.fill('NYPD')
      await page.waitForTimeout(500)
      const first = page.locator('.jp-result-surface .jp-result-row').first()
      await first.waitFor()
      const pill = await first.locator('.jp-source-pill').textContent()
      if (!pill || !/NYC Agency/i.test(pill)) throw new Error(`NYPD first row not agency: ${pill}`)
      await first.click()
      await page.getByPlaceholder(/Search roles at this agency/i).waitFor()
      await page.locator('.jp-agency-role-row').first().waitFor()
      await page.locator('.jp-agency-role-row').first().click()
      await page.getByRole('button', {name: '← Back to Search'}).waitFor()
      await page.getByRole('button', {name: '← Back to Search'}).click()
      await input.fill('')
    })

    await assertStep('NASA agency card and roles', async () => {
      const input = page.getByPlaceholder(/Search a company/i)
      await input.fill('NASA')
      await page.waitForTimeout(500)
      const first = page.locator('.jp-result-surface .jp-result-row').first()
      await first.waitFor()
      const pill = await first.locator('.jp-source-pill').textContent()
      if (!pill || !/Federal Agency/i.test(pill)) {
        throw new Error(`NASA first row not federal agency: ${pill}`)
      }
      await first.click()
      await page.locator('.jp-agency-role-row').first().waitFor()
      const roleCount = await page.locator('.jp-agency-role-row').count()
      if (roleCount < 1) throw new Error('NASA agency has no roles')
      await page.getByRole('button', {name: '← Back to Search'}).click()
      await input.fill('')
    })

    await assertStep('Oiler title search (not agency-only)', async () => {
      const input = page.getByPlaceholder(/Search a company/i)
      await input.fill('Oiler')
      await page.waitForTimeout(500)
      const rows = page.locator('.jp-result-surface .jp-result-row')
      const n = await rows.count()
      if (n < 1) throw new Error('no Oiler results')
      const pills = await rows.locator('.jp-source-pill').allTextContents()
      const titleRows = pills.filter((p) => !/Agency/i.test(p))
      if (titleRows.length < 1) throw new Error('Oiler returned only agency cards')
      await input.fill('')
    })
  }

  await assertStep('results header sort control', async () => {
    const count = page.locator('.jp-results-count')
    await count.waitFor()
    const text = (await count.textContent())?.trim() ?? ''
    if (!/^(Showing [\d,]+ of )?\d[\d,]* results?$/.test(text)) {
      throw new Error(`unexpected count line: ${text}`)
    }
    if ((await page.getByRole('heading', {name: /^Results$/i}).count()) > 0) {
      throw new Error('Results heading still present')
    }
    await page.locator('#jp-sort-select').waitFor()
    await page.locator('.jp-result-surface').waitFor()
  })

  if (width >= 1000) {
    await assertStep('results copy and figures polish', async () => {
      let body = await page.locator('.jp-result-surface').innerText()
      if (/\b1 records\b/i.test(body)) throw new Error('1 records still present')
      if (/\$3097M/i.test(body)) throw new Error('unformatted billions still present')

      await page.getByPlaceholder(/Search a company/i).fill('Sanitation')
      await page.waitForTimeout(600)
      body = await page.locator('.jp-result-surface').innerText()
      if (/\bOF Sanitation\b/.test(body)) throw new Error('title-case OF bug still present')
      if (!/of Sanitation|Sanitation/i.test(body)) {
        throw new Error('expected sanitation-related rows after search')
      }

      await page.getByPlaceholder(/Search a company/i).fill('Princeton University')
      await page.waitForTimeout(800)
      const row = page
        .locator('.jp-result-row')
        .filter({has: page.locator('.jp-source-pill', {hasText: /^NONPROFIT$/i})})
        .first()
      await row.waitFor({timeout: 15_000})
      const rowText = await row.innerText()
      if (!/officer.*director comp/i.test(rowText) && !/officer & director comp/i.test(rowText)) {
        throw new Error('nonprofit missing officer comp caption')
      }
      await page.getByRole('tab', {name: 'Companies', exact: true}).click()
      await page.waitForTimeout(300)
      await page.getByPlaceholder(/Search a company/i).fill('United Airlines')
      await page.waitForTimeout(500)
      const ua = page.locator('.jp-result-row').first()
      const uaPay = await ua.locator('.jp-result-pay').textContent()
      if (!uaPay || uaPay.trim() === '—') throw new Error('United Airlines still shows em dash headline')
      if (!/rev \/ employee/i.test(await ua.innerText())) throw new Error('United missing rev/employee caption')
      await page.getByPlaceholder(/Search a company/i).fill('')
      await page.getByRole('tab', {name: 'All', exact: true}).click()
    })
  }

  if (width >= 1000) {
    await assertStep('NY/NJ and trades sub-filter row counts', async () => {
      await page.getByPlaceholder(/Search a company/i).fill('')
      await page.getByRole('tab', {name: 'NY / NJ', exact: true}).click()
      await page.waitForTimeout(400)
      await page.getByRole('button', {name: 'Port Authority', exact: true}).click()
      await page.waitForTimeout(500)
      await page.getByRole('button', {name: 'NY State', exact: true}).click()
      await page.waitForTimeout(600)
      const nyCountLine = (await page.locator('.jp-results-count').textContent())?.trim() ?? ''
      if (!/\b5\s+results?\b/.test(nyCountLine)) {
        throw new Error(`NY State header expected 5 schedule rows, got: ${nyCountLine}`)
      }
      const nyRows = page.locator('.jp-result-surface .jp-result-row')
      const nyN = await nyRows.count()
      if (nyN !== 5) throw new Error(`NY State expected 5 schedule rows, saw ${nyN}`)
      const nyTexts = await nyRows.allTextContents()
      if (nyTexts.some((t) => /Chief Maintenance Supervisor/i.test(t))) {
        throw new Error('stale Port Authority row still visible on NY State sub-filter')
      }
      await page.getByRole('tab', {name: 'Unions', exact: true}).click()
      await page.waitForTimeout(400)
      await page.getByRole('button', {name: 'NYC Prevailing', exact: true}).click()
      await page.waitForTimeout(600)
      const prevN = await page.locator('.jp-result-surface .jp-result-row').count()
      if (prevN < 50) throw new Error(`NYC Prevailing expected many trade rows, saw ${prevN}`)
      const prevTexts = await page.locator('.jp-result-surface .jp-result-row').allTextContents()
      if (prevTexts.some((t) => /Chief Maintenance Supervisor/i.test(t))) {
        throw new Error('stale Port Authority row still visible on NYC Prevailing sub-filter')
      }
      await page.getByRole('button', {name: 'Union Scales', exact: true}).click()
      await page.waitForTimeout(500)
      const scaleN = await page.locator('.jp-result-surface .jp-result-row').count()
      if (scaleN < 3) throw new Error(`Union Scales expected rows, saw ${scaleN}`)
      const scaleText = await page.locator('.jp-result-surface').innerText()
      if (/Chief Maintenance Supervisor/i.test(scaleText)) {
        throw new Error('stale NYC Prevailing row on Union Scales sub-filter')
      }
      await page.getByRole('tab', {name: 'All', exact: true}).click()
    })

    await assertStep('Unions elevator prevailing wage search', async () => {
      await page.getByRole('tab', {name: 'Unions', exact: true}).click()
      await page.waitForTimeout(300)
      await page.getByRole('button', {name: 'NYC Prevailing', exact: true}).click()
      const input = page.getByPlaceholder(/Search a company/i)
      await input.fill('Elevator')
      await page.waitForTimeout(500)
      const text = await page.locator('.jp-result-surface').innerText()
      if (!/Elevator Constructor|Elevator Service|Elevator Operator|Elevator Repair/i.test(text)) {
        throw new Error('Elevator search missing constructor/repair/operator prevailing rows')
      }
      await input.fill('')
      await page.getByRole('tab', {name: 'All', exact: true}).click()
    })

    await assertStep('Execs and Sports sub-filters', async () => {
      await page.getByRole('tab', {name: 'Execs', exact: true}).click()
      await page.waitForTimeout(500)
      const execN = await page.locator('.jp-result-surface .jp-result-row').count()
      if (execN < 10) throw new Error(`Execs tab expected rows, saw ${execN}`)
      const execText = await page.locator('.jp-result-surface').innerText()
      if (!/Apple|SEC/i.test(execText)) throw new Error('Execs missing Apple or SEC labels')
      await page.getByPlaceholder(/Search a company/i).fill('Con Edison')
      await page.waitForTimeout(500)
      const conEdText = await page.locator('.jp-result-surface').innerText()
      if (!/Consolidated Edison/i.test(conEdText)) {
        throw new Error('Con Edison quick-pick did not match Consolidated Edison exec row')
      }
      await page.getByPlaceholder(/Search a company/i).fill('')
      await page.getByRole('tab', {name: 'Sports', exact: true}).click()
      await page.waitForFunction(
        () =>
          document.querySelectorAll('.jp-result-row').length > 0 ||
          !document.body.textContent?.includes('Loading pro sports'),
        undefined,
        {timeout: 45_000},
      )
      await page.getByRole('button', {name: 'NFL', exact: true}).click()
      await page.waitForTimeout(500)
      const nflText = await page.locator('.jp-result-surface').innerText()
      if (!/\bNFL\b/i.test(nflText)) throw new Error('NFL sub-filter empty')
      if (/Principal Executive Officer/i.test(nflText)) {
        throw new Error('stale Exec row visible on NFL sports sub-filter')
      }
      await page.getByRole('button', {name: 'NBA', exact: true}).click()
      await page.waitForTimeout(500)
      const nbaN = await page.locator('.jp-result-surface .jp-result-row').count()
      if (nbaN < 5) throw new Error(`NBA sub-filter expected rows, saw ${nbaN}`)
      const nbaText = await page.locator('.jp-result-surface').innerText()
      if (/Elevator Constructor/i.test(nbaText)) {
        throw new Error('stale union row on NBA sports sub-filter')
      }
      await page.getByRole('tab', {name: 'All', exact: true}).click()
    })

    await assertStep('Integrated pay schedule detail ladders', async () => {
      await page.getByRole('tab', {name: 'Unions', exact: true}).click()
      await page.waitForTimeout(400)
      await page.getByRole('button', {name: 'Union Scales', exact: true}).click()
      await page.getByPlaceholder(/Search a company/i).fill('FDNY')
      await page.waitForTimeout(600)
      await page.locator('.jp-result-row').filter({hasText: /FDNY Firefighter/i}).first().click()
      await page.getByRole('button', {name: '← Back to Search'}).waitFor({timeout: 15_000})
      await page.locator('.jp-step-table').waitFor({timeout: 15_000})
      await page.getByRole('heading', {name: 'Promotion maximums'}).waitFor()
      await page.getByText(/\$130,260|130,260/).first().waitFor()
      await page.getByRole('button', {name: '← Back to Search'}).click()

      await page.getByRole('tab', {name: 'Federal', exact: true}).click()
      await page.waitForTimeout(400)
      await page.getByPlaceholder(/Search a company/i).fill('General Schedule')
      await page.waitForTimeout(600)
      await page.locator('.jp-result-row').filter({hasText: /Federal General Schedule/i}).first().click()
      await page.locator('.jp-step-table').waitFor({timeout: 15_000})
      const gradeSelect = page.locator('.jp-schedule-select').last()
      await gradeSelect.waitFor()
      await gradeSelect.selectOption({label: 'GS-13'})
      await page.waitForTimeout(400)
      await page.getByRole('cell', {name: 'Step 1', exact: true}).waitFor()
      await page.getByRole('button', {name: '← Back to Search'}).click()
      await page.getByRole('tab', {name: 'All', exact: true}).click()
    })

    await assertStep('UFT schedule + cross-tab (Schools & Unions, single All row)', async () => {
      await page.getByRole('tab', {name: 'All', exact: true}).click()
      await page.getByPlaceholder(/Search a company/i).fill('')
      await page.waitForTimeout(400)
      await page.getByRole('tab', {name: 'Schools', exact: true}).click()
      await page.waitForFunction(
        () => document.querySelectorAll('.jp-result-row').length > 0,
        undefined,
        {timeout: 45_000},
      )
      await page.getByPlaceholder(/Search a company/i).fill('NYC Public School Teacher')
      await page.waitForTimeout(800)
      const schoolsRow = page.locator('.jp-result-row').filter({hasText: /NYC Public School Teacher \(UFT\)/i})
      if ((await schoolsRow.count()) !== 1) {
        throw new Error('expected exactly one UFT row on Schools tab')
      }
      await schoolsRow.first().click()
      await page.locator('.jp-step-table').waitFor({timeout: 15_000})
      const laneSelect = page.locator('.jp-schedule-select').last()
      await laneSelect.selectOption({value: 'ba30-c2'})
      await page.waitForTimeout(400)
      await page.getByRole('cell', {name: '1A', exact: true}).waitFor()
      await page.locator('.jp-step-table').getByText('71,215').first().waitFor()
      await page.getByRole('button', {name: '← Back to Search'}).click()

      await page.getByRole('tab', {name: 'Unions', exact: true}).click()
      await page.waitForTimeout(400)
      await page.getByPlaceholder(/Search a company/i).fill('NYC Public School Teacher')
      await page.waitForTimeout(800)
      if (
        (await page.locator('.jp-result-row').filter({hasText: /NYC Public School Teacher \(UFT\)/i}).count()) !==
        1
      ) {
        throw new Error('expected UFT row on Unions tab via cross-tab tag')
      }
      await page.getByRole('tab', {name: 'All', exact: true}).click()
      await page.waitForTimeout(400)
      await page.getByPlaceholder(/Search a company/i).fill('NYC Public School Teacher')
      await page.waitForTimeout(800)
      if (
        (await page.locator('.jp-result-row').filter({hasText: /NYC Public School Teacher \(UFT\)/i}).count()) !==
        1
      ) {
        throw new Error('All tab must not duplicate UFT row')
      }
      const unionPill = page
        .locator('.jp-result-row')
        .filter({hasText: /NYC Public School Teacher/i})
        .locator('.jp-union-tag-pill')
      if ((await unionPill.count()) < 1) throw new Error('Union pill missing on All tab')
    })

    await assertStep('Federal sub-filters non-empty and swap cleanly', async () => {
      await page.getByPlaceholder(/Search a company/i).fill('')
      await page.getByRole('tab', {name: 'Federal', exact: true}).click()
      await page.waitForTimeout(300)
      await page.getByRole('button', {name: 'GS / Agencies', exact: true}).click()
      await page.waitForTimeout(500)
      const gsCount = await page.locator('.jp-result-surface .jp-result-row').count()
      if (gsCount < 5) throw new Error(`GS / Agencies expected rows, saw ${gsCount}`)
      const gsText = await page.locator('.jp-result-surface').innerText()
      await page.getByRole('button', {name: 'Congress', exact: true}).click()
      await page.waitForTimeout(500)
      const congCount = await page.locator('.jp-result-surface .jp-result-row').count()
      if (congCount < 3) throw new Error(`Congress expected rows, saw ${congCount}`)
      const congText = await page.locator('.jp-result-surface').innerText()
      if (/Forestry Technician/i.test(congText)) throw new Error('stale GS row on Congress sub-filter')
      if (!/Senator|Representative|Chief of Staff|House/i.test(congText)) {
        throw new Error('Congress sub-filter missing expected roles')
      }
      await page.getByRole('button', {name: 'Military Base Pay', exact: true}).click()
      await page.waitForTimeout(500)
      const basePayText = await page.locator('.jp-result-surface').innerText()
      if (!/Enlisted|Officer|DFAS|Military base pay/i.test(basePayText)) {
        throw new Error('Military Base Pay sub-filter empty')
      }
      if (/Chief of Staff/i.test(basePayText)) throw new Error('stale Congress row on Base Pay sub-filter')
      await page.getByRole('button', {name: 'Military BAH', exact: true}).click()
      await page.waitForTimeout(500)
      const bahText = await page.locator('.jp-result-surface').innerText()
      if (!/Military BAH|BAH|NEW YORK/i.test(bahText)) throw new Error('BAH sub-filter empty')
      if (/Chief of Staff/i.test(bahText)) throw new Error('stale Congress row on BAH sub-filter')
      await page.getByRole('button', {name: 'All Federal', exact: true}).click()
      await page.getByRole('tab', {name: 'All', exact: true}).click()
    })

    await assertStep('NY / NJ NY Authorities sub-filter', async () => {
      await page.getByRole('tab', {name: 'NY / NJ', exact: true}).click()
      await page.waitForTimeout(300)
      await page.getByRole('button', {name: 'NY Authorities', exact: true}).click()
      await page.waitForTimeout(500)
      const n = await page.locator('.jp-result-surface .jp-result-row').count()
      if (n < 3) throw new Error(`NY Authorities expected rows, saw ${n}`)
      const text = await page.locator('.jp-result-surface').innerText()
      if (!/Authority|LIPA|Thruway|Power|MTA/i.test(text)) {
        throw new Error('NY Authorities sub-filter missing expected authority names')
      }
      await page.getByRole('button', {name: 'All NY/NJ', exact: true}).click()
      await page.getByRole('tab', {name: 'All', exact: true}).click()
    })

    await assertStep('By ZIP search 10001 and 10301', async () => {
      await page.getByRole('tab', {name: 'By ZIP', exact: true}).click()
      await page.waitForTimeout(400)
      const input = page.getByPlaceholder(/Search a company/i)
      for (const zip of ['10001', '10301']) {
        await input.fill(zip)
        await page.waitForTimeout(500)
        await page.locator('.jp-result-row').filter({hasText: zip}).first().click()
        await page.getByRole('button', {name: '← Back to Search'}).waitFor({timeout: 10_000})
        await page.getByText(/IRS Statistics of Income|IRS SOI/i).first().waitFor()
        await page.getByText(/Under \$25,000/i).waitFor({timeout: 15_000})
        const zipPanel = page.locator('.jp-panel').filter({hasText: new RegExp(`\\b${zip}\\b`)})
        await zipPanel.getByText(/Median gross rent/i).waitFor({timeout: 10_000})
        await zipPanel.getByText(/Median home value/i).waitFor({timeout: 10_000})
        const bracketPanel = zipPanel.filter({hasText: 'AGI bracket distribution'})
        const bracketRows = bracketPanel.locator('ul.jp-result-list > li.jp-agency-role-row')
        const bracketCount = await bracketRows.count()
        if (bracketCount !== 6) {
          throw new Error(`${zip}: expected 6 AGI brackets in detail panel, saw ${bracketCount}`)
        }
        const bracketReturnCounts = await bracketRows.evaluateAll((els) =>
          els.map((el) => {
            const meta =
              el.querySelector('.jp-agency-role-meta')?.textContent ??
              el.querySelector('span:last-child')?.textContent ??
              ''
            const m = meta.match(/([\d,]+)\s+returns\b/i)
            return m ? Number(m[1].replace(/,/g, '')) : 0
          }),
        )
        const panelReturnSum = bracketReturnCounts.reduce((s, n) => s + n, 0)
        const totalReturns = Number(
          (await zipPanel.locator('.jp-stat').filter({hasText: 'Total returns'}).locator('.jp-stat-value').innerText()).replace(
            /[^\d]/g,
            '',
          ),
        )
        if (panelReturnSum !== totalReturns) {
          throw new Error(
            `${zip}: bracket return counts ${bracketReturnCounts.join('+')} = ${panelReturnSum}, total ${totalReturns}`,
          )
        }
        const stub1Returns = { '10001': 3380, '10301': 5350 }[zip]
        if (stub1Returns) {
          await bracketPanel
            .getByText(new RegExp(`${stub1Returns.toLocaleString('en-US')}\\s+returns`))
            .first()
            .waitFor()
        }
        await page.getByRole('button', {name: '← Back to Search'}).click()
      }
      await input.fill('')
      await page.getByRole('tab', {name: 'All', exact: true}).click()
    })
  }

  for (const tabName of [
    'Companies',
    'Execs',
    'Jobs',
    'Unions',
    'Federal',
    'Healthcare',
    'Schools',
    'Politics',
    'Sports',
    'By ZIP',
    'Nonprofits',
    'Contracts',
    'NY / NJ',
  ]) {
    await assertStep(`dataset tab ${tabName}`, async () => {
      const input = page.getByPlaceholder(/Search a company/i)
      await input.fill('')
      await page.waitForTimeout(200)
      await page.getByRole('tab', {name: tabName, exact: true}).click()
      if (tabName === 'By ZIP') {
        await page.waitForFunction(
          () =>
            document.querySelectorAll('.jp-result-row').length > 0 ||
            !document.body.textContent?.includes('Loading IRS ZIP income'),
          undefined,
          {timeout: 30_000},
        )
      }
      if (tabName === 'Sports' || (tabName !== 'By ZIP' && tabName !== 'All')) {
        await page.waitForFunction(
          () =>
            !document.querySelector('.jp-chunk-skeleton--list') &&
            document.querySelectorAll('.jp-result-surface .jp-result-row').length > 0,
          undefined,
          {timeout: 45_000},
        )
      }
      let count = await page.locator('.jp-result-row').count()
      if (tabName === 'By ZIP' && count < 1) {
        await input.fill('10001')
        await page.waitForTimeout(600)
        count = await page.locator('.jp-result-row').count()
      }
      if (count < 1) throw new Error(`no rows for ${tabName}`)
      await page.locator('.jp-result-row').first().click()
      await page.getByRole('button', {name: '← Back to Search'}).click()
      await page.getByRole('tab', {name: 'All', exact: true}).click()
    })
  }

  await assertStep('compare tab starters', async () => {
    await page.getByRole('tab', {name: 'Compare', exact: true}).click()
    await page.getByText(/Pick two or three records/i).waitFor({timeout: 15_000})
    const starters = page.locator('.jp-compare-starter-btn')
  if ((await starters.count()) < 2) throw new Error('expected at least 2 compare starter chips')
    await starters.first().click()
    await page.locator('.jp-compare-col-title').first().waitFor({timeout: 10_000})
    const multiple = page.locator('.jp-compare-multiple-pill')
    if ((await multiple.count()) < 1) throw new Error('compare starter did not render ratio/multiple')
    await page.getByRole('tab', {name: 'All', exact: true}).click()
  })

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
        await page.getByRole('heading', {name: /H-1B median base pay by worksite city/i}).waitFor()
        await page.locator('.jp-map-legend-bar').waitFor()
      })
      await mapTab('Companies', async () => {
        await page.getByRole('application', {name: /Interactive U.S. pay map/i}).waitFor()
        await page.locator('.jp-map-legend-float-bar').waitFor()
      })
      await mapTab('Jobs', async () => {
        await page.locator('#jp-map-bls-job').waitFor()
        await page.getByRole('heading', {name: /BLS median wage by metro/i}).waitFor()
        await page.locator('.jp-map-legend-bar').waitFor()
        await page.getByRole('application', {name: /Interactive U.S. pay map/i}).waitFor()
      })
      await mapTab('NY / NJ', async () => {
        await page.getByText(/NYC titles/i).waitFor()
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
      await mapTab('By ZIP', async () => {
        await page.locator('#jp-map-zip-metric').waitFor()
        await page.getByRole('heading', {name: /by ZIP code/i}).waitFor()
        await page.locator('.jp-map-legend-bar').waitFor()
        await page.locator('.jp-legend-range').first().waitFor()
        const rangeText = await page.locator('.jp-legend-range').first().textContent()
        if (!rangeText || !/[$0-9]/.test(rangeText)) {
          throw new Error(`expected dollar range legend, got ${rangeText}`)
        }
      })
      await mapTab('Nonprofits', async () => {
        await page.getByRole('heading', {name: /Nonprofit officer comp/i}).waitFor()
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
  await runViewport(browser, 1440, 900, 'desktop')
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

function curlWithHost(reqPath, moneyHost, {followRedirect = true} = {}) {
  if (!followRedirect) {
    const out = spawnSync(
      'curl',
      ['-sS', '-I', '-H', `Host: ${moneyHost}`, `${origin}${reqPath}`],
      {encoding: 'utf8', maxBuffer: 64 * 1024},
    )
    if (out.status !== 0) {
      throw new Error(`curl -I failed (${reqPath}): ${out.stderr || out.stdout}`)
    }
    const headers = out.stdout
    const code = Number((headers.match(/HTTP\/\S+\s+(\d+)/) ?? [])[1] ?? 0)
    return {code, body: '', headers}
  }

  const tmp = path.join(tmpdir(), `john-pay-curl-${process.pid}-${Date.now()}.bin`)
  const out = spawnSync(
    'curl',
    [
      '-sS',
      '-H',
      `Host: ${moneyHost}`,
      '-o',
      tmp,
      '-w',
      '%{http_code}',
      `${origin}${reqPath}`,
    ],
    {encoding: 'utf8', maxBuffer: 16 * 1024},
  )
  try {
    if (out.status !== 0) {
      throw new Error(`curl failed (${reqPath}): ${out.stderr || out.stdout}`)
    }
    const code = Number(out.stdout.trim()) || 0
    const body = readFileSync(tmp, 'utf8')
    return {code, body, headers: ''}
  } finally {
    try {
      unlinkSync(tmp)
    } catch {
      /* ignore */
    }
  }
}

function assertSsrHtmlUnder250Kb(html, label) {
  const bytes = Buffer.byteLength(html, 'utf8')
  if (bytes >= 250 * 1024) {
    throw new Error(`${label} SSR HTML is ${bytes} bytes (max 250 KiB uncompressed)`)
  }
}

async function assertMoneyApiHostRouting() {
  const moneyHost = 'moneyapi.dcldev.com'
  const root = curlWithHost('/', moneyHost)
  if (root.code !== 200) throw new Error(`Host ${moneyHost} / → HTTP ${root.code}`)
  assertSsrHtmlUnder250Kb(root.body, `Host ${moneyHost} /`)
  const rootHead = root.body.slice(0, 120_000)
  if (!/Money API/i.test(rootHead)) {
    throw new Error(`Host ${moneyHost} / did not return Money API explorer HTML`)
  }

  const assertRedirectHome = (path, res, label) => {
    if (res.code !== 308 && res.code !== 307) {
      throw new Error(`Host ${moneyHost} ${path} expected 308, got ${res.code}`)
    }
    const loc = (res.headers.match(/^location:\s*(.+)$/im) ?? [])[1]?.trim() ?? ''
    if (loc !== '/' && !loc.startsWith('/?')) {
      throw new Error(`Host ${moneyHost} ${label} Location expected /, got ${loc}`)
    }
  }

  assertRedirectHome('/john/pay', curlWithHost('/john/pay', moneyHost, {followRedirect: false}), '/john/pay')
  assertRedirectHome(
    '/john/moneyapi',
    curlWithHost('/john/moneyapi', moneyHost, {followRedirect: false}),
    '/john/moneyapi',
  )
  assertRedirectHome('/studio', curlWithHost('/studio', moneyHost, {followRedirect: false}), '/studio')
  assertRedirectHome(
    '/john/flyover',
    curlWithHost('/john/flyover', moneyHost, {followRedirect: false}),
    '/john/flyover',
  )

  if (/\bTom Vanz\b/i.test(rootHead)) {
    throw new Error(`Host ${moneyHost} / must not expose Tom Vanz branding in HTML`)
  }
  if (!/<title>Money API/i.test(rootHead)) {
    throw new Error(`Host ${moneyHost} / missing Money API document title`)
  }

  const manifest = curlWithHost('/data/john-pay/manifest.json', moneyHost)
  if (manifest.code !== 200) {
    throw new Error(`Host ${moneyHost} /data/john-pay/manifest.json → ${manifest.code}`)
  }

  const workerHead = curlWithHost('/maplibre/maplibre-gl-worker.mjs', moneyHost, {followRedirect: false})
  if (workerHead.code !== 200) {
    throw new Error(
      `Host ${moneyHost} /maplibre/maplibre-gl-worker.mjs → HTTP ${workerHead.code} (expected 200, not redirect)`,
    )
  }
  const workerType = (workerHead.headers.match(/^content-type:\s*(.+)$/im) ?? [])[1]?.trim().toLowerCase() ?? ''
  if (!workerType.includes('javascript') && !workerType.includes('ecmascript')) {
    throw new Error(`maplibre worker content-type expected JavaScript, got ${workerType || '(missing)'}`)
  }

  const slim = curlWithHost('/john-pay/irs-zip-slim.json', moneyHost)
  if (slim.code !== 200) throw new Error(`Host ${moneyHost} /john-pay/irs-zip-slim.json → ${slim.code}`)
  const slimJson = JSON.parse(slim.body)
  if (!Array.isArray(slimJson.rows) || slimJson.rows.length < 1000) {
    throw new Error('IRS ZIP slim JSON missing rows on moneyapi host')
  }

  const previewRes = await fetch(`${origin}/john/moneyapi`)
  if (!previewRes.ok) throw new Error(`/john/moneyapi preview path HTTP ${previewRes.status}`)
  const previewHtml = await previewRes.text()
  assertSsrHtmlUnder250Kb(previewHtml, '/john/moneyapi')
}

try {
  await assertMoneyApiHostRouting()
  console.log('  ✓ moneyapi.dcldev.com Host rewrite + static JSON passthrough')
} catch (err) {
  console.error('  ✗ moneyapi host routing:', err.message)
  process.exit(1)
}

console.log('All john-pay Playwright checks passed.')