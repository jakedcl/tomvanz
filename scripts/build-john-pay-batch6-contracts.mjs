/**
 * Money API Phase 4: Federal (USASpending) & NYC (Checkbook) public contracts.
 * Run: node scripts/build-john-pay-batch6-contracts.mjs
 */

import {writeFile} from 'node:fs/promises'
import path from 'node:path'
import {FETCH_UA, OUT_DIR, ensureDirs, slugify} from './john-pay-ingest-common.mjs'
import {dedupeFederalRecipientsByName} from './john-pay-dedupe.mjs'

const USASPENDING_AWARD = 'https://api.usaspending.gov/api/v2/search/spending_by_award/'
const USASPENDING_RECIPIENT = 'https://api.usaspending.gov/api/v2/search/spending_by_category/recipient/'
const USASPENDING_HOME = 'https://www.usaspending.gov/'
const CHECKBOOK_API = 'https://www.checkbooknyc.com/api'
const CHECKBOOK_HOME = 'https://www.checkbooknyc.com/data-feeds/api'

const FY = {
  label: 'FY2025',
  start: '2024-10-01',
  end: '2025-09-30',
}

const CONTRACT_AWARD_TYPES = ['A', 'B', 'C', 'D']

function decodeXmlText(s) {
  return String(s ?? '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .trim()
}

function xmlTag(block, name) {
  const re = new RegExp(`<${name}>([\\s\\S]*?)</${name}>`, 'i')
  const m = block.match(re)
  return m ? decodeXmlText(m[1]) : ''
}

function parseCheckbookContractXml(xml) {
  if (!/<result>\s*success\s*<\/result>/i.test(xml)) {
    const msg = xml.match(/<description>([^<]+)<\/description>/i)
    throw new Error(`Checkbook API failure: ${msg?.[1] ?? 'unknown'}`)
  }
  const rows = []
  const re = /<transaction>([\s\S]*?)<\/transaction>/gi
  let m
  while ((m = re.exec(xml))) {
    const block = m[1]
    rows.push({
      contractId: xmlTag(block, 'prime_contract_id'),
      vendor: xmlTag(block, 'prime_vendor'),
      agency: xmlTag(block, 'prime_contracting_agency'),
      purpose: xmlTag(block, 'prime_contract_purpose'),
      amount: Number.parseFloat(xmlTag(block, 'prime_contract_current_amount').replace(/,/g, '')) || 0,
      fiscalYear: xmlTag(block, 'year'),
    })
  }
  return rows
}

function buildCheckbookRequestXml({fiscalYear, recordsFrom, maxRecords, amountMin}) {
  const criteria = [
    `<criteria><name>status</name><type>value</type><value>registered</value></criteria>`,
    `<criteria><name>category</name><type>value</type><value>expense</value></criteria>`,
    `<criteria><name>fiscal_year</name><type>value</type><value>${fiscalYear}</value></criteria>`,
    `<criteria><name>current_amount</name><type>range</type><start>${amountMin}</start><end>999999999999</end></criteria>`,
  ].join('')
  const columns = [
    'prime_contract_current_amount',
    'prime_contract_purpose',
    'prime_contracting_agency',
    'prime_vendor',
    'year',
    'prime_contract_id',
  ]
    .map((c) => `<column>${c}</column>`)
    .join('')
  return `<request><type_of_data>Contracts</type_of_data><records_from>${recordsFrom}</records_from><max_records>${maxRecords}</max_records><search_criteria>${criteria}</search_criteria><response_columns>${columns}</response_columns></request>`
}

async function sleep(ms) {
  await new Promise((r) => setTimeout(r, ms))
}

async function fetchCheckbookContracts(fiscalYear) {
  const all = []
  const pageSize = 500
  for (let offset = 1; offset <= 1500; offset += pageSize) {
    const body = buildCheckbookRequestXml({
      fiscalYear,
      recordsFrom: offset,
      maxRecords: pageSize,
      amountMin: 5_000_000,
    })
    let res
    let lastErr
    for (let attempt = 0; attempt < 6; attempt++) {
      res = await fetch(CHECKBOOK_API, {
        method: 'POST',
        headers: {'User-Agent': FETCH_UA, 'Content-Type': 'application/xml'},
        body,
      })
      if (res.ok) break
      lastErr = `Checkbook HTTP ${res.status}`
      if (res.status === 403 || res.status === 429) {
        throw new Error(`${lastErr} (rate limited — try again later)`)
      }
      if (res.status >= 500 && attempt < 5) {
        await sleep(2000 * (attempt + 1))
        continue
      }
      throw new Error(lastErr)
    }
    if (!res?.ok) throw new Error(lastErr ?? 'Checkbook HTTP error')
    const xml = await res.text()
    const batch = parseCheckbookContractXml(xml)
    all.push(...batch)
    if (batch.length < pageSize) break
    await sleep(1100)
  }
  const byId = new Map()
  for (const row of all) {
    if (!row.contractId || row.amount < 5_000_000) continue
    const cur = byId.get(row.contractId)
    if (!cur || row.amount > cur.amount) byId.set(row.contractId, row)
  }
  return [...byId.values()].sort((a, b) => b.amount - a.amount)
}

async function usaspendingPost(url, payload) {
  const res = await fetch(url, {
    method: 'POST',
    headers: {'User-Agent': FETCH_UA, 'Content-Type': 'application/json', Accept: 'application/json'},
    body: JSON.stringify(payload),
  })
  if (!res.ok) {
    const text = await res.text()
    throw new Error(`USASpending HTTP ${res.status}: ${text.slice(0, 200)}`)
  }
  return res.json()
}

async function fetchFederalAwards(state) {
  const data = await usaspendingPost(USASPENDING_AWARD, {
    filters: {
      time_period: [{start_date: FY.start, end_date: FY.end}],
      award_type_codes: CONTRACT_AWARD_TYPES,
      place_of_performance_locations: [{country: 'USA', state}],
    },
    fields: [
      'Award ID',
      'Recipient Name',
      'Award Amount',
      'Awarding Agency',
      'Start Date',
      'End Date',
      'generated_internal_id',
    ],
    page: 1,
    limit: 50,
    sort: 'Award Amount',
    order: 'desc',
  })
  const rows = []
  for (const r of data.results ?? []) {
    const awardId = String(r['Award ID'] ?? '').trim()
    const amount = Number(r['Award Amount']) || 0
    const recipient = String(r['Recipient Name'] ?? '').trim()
    const agency = String(r['Awarding Agency'] ?? '').trim()
    const internalId = String(r.generated_internal_id ?? '').trim()
    if (!awardId || !recipient || amount < 1_000_000) continue
    const id = slugify(`${awardId}-${state}`)
    rows.push({
      id: `fed-award:${id}`,
      awardId,
      recipientName: recipient,
      awardingAgency: agency,
      obligatedAmount: Math.round(amount),
      fiscalYear: FY.label,
      performanceState: state,
      generatedInternalId: internalId,
      sourceUrl: internalId
        ? `https://www.usaspending.gov/award/${encodeURIComponent(internalId)}`
        : `${USASPENDING_HOME}search/?hash=${encodeURIComponent(awardId)}`,
      sourceLabel: `USASpending.gov · ${FY.label} · ${state} place of performance`,
      apiSource: USASPENDING_AWARD,
    })
  }
  return rows
}

async function fetchFederalRecipients(state) {
  const data = await usaspendingPost(USASPENDING_RECIPIENT, {
    category: 'recipient',
    filters: {
      time_period: [{start_date: FY.start, end_date: FY.end}],
      award_type_codes: CONTRACT_AWARD_TYPES,
      place_of_performance_locations: [{country: 'USA', state}],
    },
    limit: 40,
  })
  const rows = []
  for (const r of data.results ?? []) {
    const name = String(r.name ?? '').trim()
    const amount = Number(r.amount) || 0
    const recipientId = r.recipient_id
    if (!name || !recipientId || /multiple recipients/i.test(name)) continue
    if (amount < 5_000_000) continue
    const slug = slugify(String(recipientId).replace(/[^a-z0-9-]+/gi, '-'))
    rows.push({
      id: `fed-rcpt:${slug}`,
      recipientName: name,
      recipientId: String(recipientId),
      awardingAgency: null,
      obligatedAmount: Math.round(amount),
      fiscalYear: FY.label,
      performanceState: state,
      sourceUrl: `https://www.usaspending.gov/recipient/${encodeURIComponent(String(recipientId))}`,
      sourceLabel: `USASpending.gov contractor total · ${FY.label} · ${state}`,
      apiSource: USASPENDING_RECIPIENT,
    })
  }
  return rows
}

async function main() {
  await ensureDirs()
  console.log('Federal contract awards (NY, NJ)…')
  const nyAwards = await fetchFederalAwards('NY')
  await sleep(400)
  const njAwards = await fetchFederalAwards('NJ')
  console.log('  awards NY:', nyAwards.length, 'NJ:', njAwards.length)

  console.log('Federal contractor totals (NY, NJ)…')
  const nyRcpt = await fetchFederalRecipients('NY')
  await sleep(400)
  const njRcpt = await fetchFederalRecipients('NJ')
  console.log('  recipients NY:', nyRcpt.length, 'NJ:', njRcpt.length)

  console.log('NYC Checkbook registered contracts FY2024…')
  const nycFy2024 = await fetchCheckbookContracts('2024')
  console.log('  NYC rows FY2024:', nycFy2024.length)

  const nycRows = nycFy2024.slice(0, 80).map((r) => {
    const slug = slugify(r.contractId)
    return {
      id: `nyc-contract:${slug}`,
      contractId: r.contractId,
      vendor: r.vendor,
      agency: r.agency,
      purpose: r.purpose,
      contractValue: Math.round(r.amount),
      fiscalYear: String(r.fiscalYear || '2024'),
      sourceUrl: CHECKBOOK_HOME,
      detailUrl: `https://www.checkbooknyc.com/contracts/search?global_search=${encodeURIComponent(r.contractId)}`,
      sourceLabel: 'Checkbook NYC · registered expense contracts',
      apiSource: CHECKBOOK_API,
    }
  })

  const federalAwards = [...nyAwards, ...njAwards]
  const recipientMerge = dedupeFederalRecipientsByName([...nyRcpt, ...njRcpt])
  const federalRecipients = recipientMerge.rows
  if (recipientMerge.removed) {
    console.log('  deduped federal recipient rows:', recipientMerge.removed)
  }

  if (!federalAwards.length || !federalRecipients.length || !nycRows.length) {
    throw new Error('Contract ingest produced empty dataset — refusing to ship placeholder data')
  }

  const out = {
    generatedAt: new Date().toISOString(),
    fiscalYear: FY,
    sources: {
      usaspendingAward: USASPENDING_AWARD,
      usaspendingRecipient: USASPENDING_RECIPIENT,
      usaspendingHome: USASPENDING_HOME,
      checkbookApi: CHECKBOOK_API,
      checkbookHome: CHECKBOOK_HOME,
    },
    federalAwards,
    federalRecipients,
    nycContracts: nycRows,
  }

  await writeFile(path.join(OUT_DIR, 'government-contracts.json'), JSON.stringify(out))
  console.log(
    'government-contracts.json',
    `awards ${federalAwards.length}`,
    `recipients ${federalRecipients.length}`,
    `nyc ${nycRows.length}`,
  )
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})