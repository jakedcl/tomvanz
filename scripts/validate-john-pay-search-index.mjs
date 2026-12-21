/**
 * Ensures every row in search-unified.json resolves to backing dataset records.
 * Run: node scripts/validate-john-pay-search-index.mjs
 */
import {readFile} from 'node:fs/promises'
import path from 'node:path'
import {OUT_DIR, payrollDetailKey, socToOcc} from './john-pay-ingest-common.mjs'
import {federalAgencyGroupKey} from './john-pay-agency-aliases.mjs'

function socSix(soc) {
  const d = String(soc).replace(/\D/g, '')
  return d.length >= 6 ? d.slice(0, 6) : d.padStart(6, '0')
}

async function readJson(name) {
  return JSON.parse(await readFile(path.join(OUT_DIR, name), 'utf8'))
}

function parseDetailKeySoc(detailKey) {
  const idx = detailKey.indexOf('::')
  if (idx < 0) return null
  return detailKey.slice(0, idx).trim()
}

async function main() {
  const unified = await readJson('search-unified.json')
  const index = await readJson('index.json')
  const bls = await readJson('bls-oews-snapshot.json')
  const nyc = await readJson('nyc-payroll.json')
  const mta = await readJson('mta-payroll.json')
  const panynj = await readJson('panynj-payroll.json')
  const nj = await readJson('nj-payroll.json')
  const prevailing = await readJson('nyc-prevailing-wage.json')
  const nyState = await readJson('ny-state-salary-schedules.json')
  const federal = await readJson('federal-pay.json')
  const batch2 = await readJson('federal-batch2.json').catch(() => null)
  const irsZipIndex = await readJson('irs-zip-income-index.json').catch(() => ({}))
  let zipIds = new Set()
  try {
    const slimPath = path.join(OUT_DIR, '../../../public/john-pay/irs-zip-slim.json')
    const slim = JSON.parse(await readFile(slimPath, 'utf8'))
    zipIds = new Set((slim.rows ?? []).map((r) => r.id))
  } catch {
    zipIds = new Set()
  }
  const nonprofit = await readJson('nonprofit-pay.json')
  const sec = await readJson('sec-company-metrics.json')

  const employers = new Set(index.employers.map((e) => e.id))
  const h1bJobs = new Set(index.search.jobs.map((j) => j.key))
  const nycKeys = new Set(nyc.rows.map((r) => `${r.agency}::${r.title}`))
  const payrollKeySet = (bundle) => new Set((bundle.rows ?? []).map((r) => payrollDetailKey(r)))
  const mtaKeys = payrollKeySet(mta)
  const panynjKeys = payrollKeySet(panynj)
  const njKeys = payrollKeySet(nj)
  const prevailingIds = new Set((prevailing.rows ?? []).map((r) => r.id))
  const nyStateIds = new Set((nyState.rows ?? []).map((r) => r.id))
  const federalKeys = new Set(federal.rows.map((r) => r.key))
  const congressIds = new Set(
    [...(batch2?.congress ?? []), ...(batch2?.houseStaff ?? [])].map((r) => r.id),
  )
  const judgeIds = new Set((batch2?.judges ?? []).map((r) => r.id))
  const uspsIds = new Set((batch2?.usps ?? []).map((r) => r.id))
  const bahIds = new Set(
    [...(batch2?.bah?.mhaTables ?? []), ...(batch2?.bah?.gradeRows ?? [])].map((r) => r.id),
  )
  if (irsZipIndex.stats?.zips && zipIds.size < 1000) {
    console.warn('irs-zip-slim.json missing or sparse; skipping zip cross-check count')
  }
  const nonprofitEins = new Set(nonprofit.rows.map((r) => String(r.ein)))
  const secEmployers = new Set(sec.companies.map((c) => c.employerId))

  const errors = []
  const idSeen = new Map()
  for (const r of unified.records) {
    if (idSeen.has(r.id)) {
      errors.push(`duplicate search id ${r.id} (kinds ${idSeen.get(r.id)} and ${r.kind})`)
    } else {
      idSeen.set(r.id, r.kind)
    }
  }

  for (const r of unified.records) {
    const id = r.id
    switch (r.kind) {
      case 'company': {
        if (!employers.has(r.detailKey)) errors.push(`company ${id}: missing employer ${r.detailKey}`)
        break
      }
      case 'job': {
        if (r.id.startsWith('bls-job:')) {
          const six = r.id.slice('bls-job:'.length)
          if (!bls.occupations?.[six]) errors.push(`bls-job ${id}: missing occupation ${six}`)
          if (!bls.wages?.[`${six}:national`]?.median) {
            errors.push(`bls-job ${id}: missing national wages for ${six}`)
          }
        } else if (!h1bJobs.has(r.detailKey)) {
          errors.push(`h1b-job ${id}: missing search job key ${r.detailKey}`)
        }
        break
      }
      case 'nyc': {
        if (!nycKeys.has(r.detailKey)) errors.push(`nyc ${id}: missing payroll row ${r.detailKey}`)
        break
      }
      case 'nyc-agency': {
        const rows = nyc.rows.filter((row) => row.agency === r.detailKey)
        if (!rows.length) errors.push(`nyc-agency ${id}: no rows for agency ${r.detailKey}`)
        break
      }
      case 'mta': {
        if (!mtaKeys.has(r.detailKey)) errors.push(`mta ${id}: missing payroll row ${r.detailKey}`)
        break
      }
      case 'mta-agency': {
        const rows = (mta.rows ?? []).filter((row) => row.agency === r.detailKey)
        if (!rows.length) errors.push(`mta-agency ${id}: no rows for agency ${r.detailKey}`)
        break
      }
      case 'panynj': {
        if (!panynjKeys.has(r.detailKey)) errors.push(`panynj ${id}: missing payroll row ${r.detailKey}`)
        break
      }
      case 'panynj-agency': {
        const rows = (panynj.rows ?? []).filter((row) => row.agency === r.detailKey)
        if (!rows.length) errors.push(`panynj-agency ${id}: no rows for agency ${r.detailKey}`)
        break
      }
      case 'nj': {
        if (!njKeys.has(r.detailKey)) errors.push(`nj ${id}: missing payroll row ${r.detailKey}`)
        break
      }
      case 'nj-agency': {
        const rows = (nj.rows ?? []).filter((row) => row.agency === r.detailKey)
        if (!rows.length) errors.push(`nj-agency ${id}: no rows for agency ${r.detailKey}`)
        break
      }
      case 'prevailing-wage': {
        if (!prevailingIds.has(r.detailKey)) {
          errors.push(`prevailing-wage ${id}: missing trade id ${r.detailKey}`)
        }
        break
      }
      case 'ny-state-schedule': {
        if (!nyStateIds.has(r.detailKey)) errors.push(`ny-state-schedule ${id}: missing id ${r.detailKey}`)
        break
      }
      case 'federal': {
        if (!federalKeys.has(r.detailKey)) errors.push(`federal ${id}: missing key ${r.detailKey}`)
        break
      }
      case 'federal-agency': {
        const rows = federal.rows.filter(
          (row) => federalAgencyGroupKey(row.agysub, row.agency) === r.detailKey,
        )
        if (!rows.length) errors.push(`federal-agency ${id}: no rows for agency ${r.detailKey}`)
        break
      }
      case 'nonprofit': {
        if (!nonprofitEins.has(r.detailKey)) errors.push(`nonprofit ${id}: missing ein ${r.detailKey}`)
        break
      }
      case 'sec-company': {
        if (!secEmployers.has(r.detailKey)) errors.push(`sec ${id}: missing employerId ${r.detailKey}`)
        break
      }
      case 'federal-congress': {
        if (!congressIds.has(r.detailKey)) errors.push(`federal-congress ${id}: missing ${r.detailKey}`)
        break
      }
      case 'federal-judge': {
        if (!judgeIds.has(r.detailKey)) errors.push(`federal-judge ${id}: missing ${r.detailKey}`)
        break
      }
      case 'federal-usps': {
        if (!uspsIds.has(r.detailKey)) errors.push(`federal-usps ${id}: missing ${r.detailKey}`)
        break
      }
      case 'federal-bah': {
        if (!bahIds.has(r.detailKey)) errors.push(`federal-bah ${id}: missing ${r.detailKey}`)
        break
      }
      case 'zip-income': {
        if (!zipIds.has(r.detailKey)) errors.push(`zip-income ${id}: missing zip ${r.detailKey}`)
        break
      }
      default:
        errors.push(`unknown kind ${r.kind} on ${id}`)
    }
  }

  for (const j of batch2?.judges ?? []) {
    const pay = j.payAnnual
    if (!Number.isFinite(pay) || pay < 200_000 || pay > 400_000) {
      errors.push(`judge ${j.id}: payAnnual ${pay} outside $200k–$400k`)
    }
  }

  for (const u of batch2?.usps ?? []) {
    const {payStart: s, payMid: m, payTop: t} = u
    for (const label of ['payStart', 'payMid', 'payTop']) {
      const v = u[label]
      if (!Number.isFinite(v) || v < 35_000 || v > 120_000) {
        errors.push(`usps ${u.id}: ${label} ${v} outside $35k–$120k`)
      }
    }
    if (!(s <= m && m <= t)) {
      errors.push(`usps ${u.id}: pay steps not ordered start≤mid≤top`)
    }
  }

  const badPrevailing = [
    /PUBLISH DATE/i,
    /EFFECTIVE PERIOD/i,
    /Page \d+ of \d+/i,
    /^Performs\b/i,
    /^Packs,/i,
    /regardless of size/i,
  ]
  for (const row of prevailing.rows ?? []) {
    for (const re of badPrevailing) {
      if (re.test(row.trade)) errors.push(`prevailing garbage title: ${row.id}`)
    }
  }
  const tradeNames = (prevailing.rows ?? []).map((r) => r.trade.toLowerCase())
  if (!tradeNames.some((t) => t.includes('elevator constructor'))) {
    errors.push('prevailing: missing Elevator Constructor')
  }
  if (!tradeNames.some((t) => t.includes('elevator operator'))) {
    errors.push('prevailing: missing Elevator Operator')
  }

  try {
    const irsFullPath = path.join(OUT_DIR, '../../../public/john-pay/irs-zip-income.json')
    const irsFull = JSON.parse(await readFile(irsFullPath, 'utf8'))
    let irsBracketErrors = 0
    for (const row of irsFull.rows ?? []) {
      const stubs = row.brackets ?? []
      const bracketSum = stubs.reduce((s, b) => s + b.returns, 0)
      if (stubs.length !== 6 || bracketSum !== row.totalReturns) {
        if (irsBracketErrors < 8) {
          errors.push(
            `irs ${row.zip}: need 6 brackets summing to totalReturns (got ${stubs.length} stubs, sum ${bracketSum}, total ${row.totalReturns})`,
          )
        }
        irsBracketErrors++
      }
    }
    if (irsBracketErrors > 8) {
      errors.push(`irs: ${irsBracketErrors} ZIPs failed 6-bracket / totalReturns check`)
    }
    for (const zip of ['10001', '10301']) {
      const row = (irsFull.rows ?? []).find((r) => r.zip === zip)
      if (!row) {
        errors.push(`irs zip missing sample ${zip}`)
        continue
      }
      if (row.share200kPlus < 0 || row.share200kPlus > 1) {
        errors.push(`irs ${zip}: share200kPlus ${row.share200kPlus} not in 0–1`)
      }
      if (zip === '10001' && row.avgAgi < 150_000) {
        errors.push(`irs 10001: avgAgi ${row.avgAgi} expected >$150k`)
      }
      const stub1 = row.brackets?.find((b) => b.stub === 1)
      if (!stub1?.label?.includes('25,000') || !String(stub1.label).toLowerCase().includes('under')) {
        errors.push(`irs ${zip}: missing stub 1 Under $25,000 label`)
      }
    }
  } catch (e) {
    errors.push(`irs full json validation skipped: ${e.message}`)
  }

  if (errors.length) {
    console.error('search-unified validation failed:', errors.length)
    for (const e of errors.slice(0, 40)) console.error(' ', e)
    if (errors.length > 40) console.error(`  …and ${errors.length - 40} more`)
    process.exit(1)
  }
  console.log('search-unified validation OK:', unified.records.length, 'records')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})