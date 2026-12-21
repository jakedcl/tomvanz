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

function isGarbageUnionTitle(title) {
  const t = String(title ?? '').trim()
  if (!t || t.length > 120) return true
  if (/^page\s+\d+/i.test(t)) return true
  if (/table of contents/i.test(t)) return true
  return false
}

async function main() {
  const unified = await readJson('search-unified.json')
  const index = await readJson('index.json')
  const bls = await readJson('bls-oews-snapshot.json')
  const nyc = await readJson('nyc-payroll.json')
  const mta = await readJson('mta-payroll.json')
  const panynj = await readJson('panynj-payroll.json')
  const nj = await readJson('nj-payroll.json')
  const nyAuthorities = await readJson('ny-authorities-payroll.json').catch(() => ({rows: []}))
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
  const secExec = await readJson('sec-exec-pay.json').catch(() => ({rows: []}))
  const unionScales = await readJson('union-scales.json').catch(() => ({rows: []}))
  const paySchedules = await readJson('pay-schedules.json').catch(() => ({schedules: []}))
  const njPrevailing = await readJson('nj-prevailing-wage.json').catch(() => ({rows: []}))
  let sportsRows = []
  try {
    const sportsPath = path.join(OUT_DIR, '../../../public/john-pay/sports-search-slim.json')
    const sports = JSON.parse(await readFile(sportsPath, 'utf8'))
    sportsRows = sports.rows ?? []
  } catch {
  sportsRows = []
  }

  const employers = new Set(index.employers.map((e) => e.id))
  const h1bJobs = new Set(index.search.jobs.map((j) => j.key))
  const nycKeys = new Set(nyc.rows.map((r) => `${r.agency}::${r.title}`))
  const payrollKeySet = (bundle) => new Set((bundle.rows ?? []).map((r) => payrollDetailKey(r)))
  const mtaKeys = payrollKeySet(mta)
  const panynjKeys = payrollKeySet(panynj)
  const njKeys = payrollKeySet(nj)
  const nyAuthKeys = payrollKeySet(nyAuthorities)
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
  const milBaseIds = new Set((batch2?.militaryBasePay?.rows ?? []).map((r) => r.id))
  if (irsZipIndex.stats?.zips && zipIds.size < 1000) {
    console.warn('irs-zip-slim.json missing or sparse; skipping zip cross-check count')
  }
  const nonprofitEins = new Set(nonprofit.rows.map((r) => String(r.ein)))
  const secEmployers = new Set(sec.companies.map((c) => c.employerId))
  const secExecIds = new Set((secExec.rows ?? []).map((r) => r.id))
  const unionScaleIds = new Set((unionScales.rows ?? []).map((r) => r.id))
  const payScheduleIds = new Set((paySchedules.schedules ?? []).map((r) => r.id))
  const njPrevailingIds = new Set((njPrevailing.rows ?? []).map((r) => r.id))
  const sportsIds = new Set(sportsRows.map((r) => r.id))
  const healthcareOpen = await readJson('healthcare-open-payments.json').catch(() => ({
    physicians: [],
    hospitals: [],
  }))
  const healthcareOews = await readJson('healthcare-oews.json').catch(() => ({rows: []}))
  const schoolsEducator = await readJson('schools-educator-pay.json').catch(() => ({rows: []}))
  const schoolsScorecard = await readJson('schools-college-scorecard.json').catch(() => ({rows: []}))
  const politicsNyc = await readJson('politics-nyc-cfb.json').catch(() => ({rows: []}))
  const politicsFec = await readJson('politics-fec.json').catch(() => ({rows: []}))
  const govContracts = await readJson('government-contracts.json').catch(() => ({
    federalAwards: [],
    federalRecipients: [],
    nycContracts: [],
  }))
  const cmsOpenIds = new Set([
    ...(healthcareOpen.physicians ?? []).map((r) => r.id),
    ...(healthcareOpen.hospitals ?? []).map((r) => r.id),
  ])
  const healthcareOewsIds = new Set((healthcareOews.rows ?? []).map((r) => r.id))
  const schoolEducatorIds = new Set((schoolsEducator.rows ?? []).map((r) => r.id))
  const scorecardIds = new Set((schoolsScorecard.rows ?? []).map((r) => r.id))
  const nycCampaignIds = new Set((politicsNyc.rows ?? []).map((r) => r.id))
  const fecIds = new Set((politicsFec.rows ?? []).map((r) => r.id))
  const fedAwardIds = new Set((govContracts.federalAwards ?? []).map((r) => r.id))
  const fedRcptIds = new Set((govContracts.federalRecipients ?? []).map((r) => r.id))
  const nycContractIds = new Set((govContracts.nycContracts ?? []).map((r) => r.id))

  const garbageTitle = [
    /PUBLISH DATE/i,
    /EFFECTIVE PERIOD/i,
    /Page \d+ of \d+/i,
    /^Performs\b/i,
    /^Packs,/i,
    /regardless of size/i,
    /TABLE OF CONTENTS/i,
  ]

  const errors = []
  const idSeen = new Map()
  for (const r of unified.records) {
    if (idSeen.has(r.id)) {
      errors.push(`duplicate search id ${r.id} (kinds ${idSeen.get(r.id)} and ${r.kind})`)
    } else {
      idSeen.set(r.id, r.kind)
    }
  }
  const uftRow = unified.records.find((r) => r.id === 'school-educator:schedule-uft-nyc-teacher')
  if (uftRow) {
    if (!uftRow.extraTabs?.includes('union') || !uftRow.extraTabs?.includes('nyc')) {
      errors.push('UFT row missing union/nyc extraTabs')
    }
    if (!uftRow.tags?.includes('union')) errors.push('UFT row missing union tag')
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
        if (!payScheduleIds.has(r.detailKey)) {
          errors.push(`ny-state-schedule ${id}: missing schedule ${r.detailKey}`)
        }
        break
      }
      case 'ny-authorities': {
        if (!nyAuthKeys.has(r.detailKey)) errors.push(`ny-authorities ${id}: missing payroll row ${r.detailKey}`)
        break
      }
      case 'ny-authorities-agency': {
        const rows = (nyAuthorities.rows ?? []).filter((row) => row.agency === r.detailKey)
        if (!rows.length) errors.push(`ny-authorities-agency ${id}: no rows for agency ${r.detailKey}`)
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
      case 'sec-exec': {
        if (!secExecIds.has(r.detailKey)) errors.push(`sec-exec ${id}: missing backing ${r.detailKey}`)
        if (!r.title?.trim()) errors.push(`sec-exec ${id}: empty company name`)
        if (r.pay != null && (r.pay < 100_000 || r.pay > 500_000_000)) {
          errors.push(`sec-exec ${id}: pay ${r.pay} outside $100k–$500M`)
        }
        for (const re of garbageTitle) {
          if (re.test(r.title ?? '')) errors.push(`sec-exec ${id}: garbage title`)
        }
        break
      }
      case 'union-scale': {
        if (!payScheduleIds.has(r.detailKey) && !unionScaleIds.has(r.detailKey)) {
          errors.push(`union-scale ${id}: missing ${r.detailKey}`)
        }
        if (!r.title?.trim() || r.title.length > 120) errors.push(`union-scale ${id}: bad title`)
        for (const re of garbageTitle) {
          if (re.test(r.title ?? '')) errors.push(`union-scale ${id}: garbage title`)
        }
        break
      }
      case 'nj-prevailing-wage': {
        if (!njPrevailingIds.has(r.detailKey)) {
          errors.push(`nj-prevailing-wage ${id}: missing trade id ${r.detailKey}`)
        }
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
        if (!payScheduleIds.has(r.detailKey) && !uspsIds.has(r.detailKey)) {
          errors.push(`federal-usps ${id}: missing ${r.detailKey}`)
        }
        break
      }
      case 'federal-gs-schedule': {
        if (!payScheduleIds.has(r.detailKey)) {
          errors.push(`federal-gs-schedule ${id}: missing ${r.detailKey}`)
        }
        break
      }
      case 'federal-bah': {
        if (!bahIds.has(r.detailKey)) errors.push(`federal-bah ${id}: missing ${r.detailKey}`)
        break
      }
      case 'federal-military-base-pay': {
        if (!payScheduleIds.has(r.detailKey) && !milBaseIds.has(r.detailKey)) {
          errors.push(`federal-military-base-pay ${id}: missing ${r.detailKey}`)
        }
        break
      }
      case 'zip-income': {
        if (!zipIds.has(r.detailKey)) errors.push(`zip-income ${id}: missing zip ${r.detailKey}`)
        break
      }
      case 'cms-open-payment': {
        if (!cmsOpenIds.has(r.detailKey)) errors.push(`cms-open-payment ${id}: missing ${r.detailKey}`)
        break
      }
      case 'healthcare-bls': {
        if (!healthcareOewsIds.has(r.detailKey)) {
          errors.push(`healthcare-bls ${id}: missing ${r.detailKey}`)
        }
        break
      }
      case 'school-educator': {
        if (!schoolEducatorIds.has(r.detailKey) && !payScheduleIds.has(r.detailKey)) {
          errors.push(`school-educator ${id}: missing ${r.detailKey}`)
        }
        break
      }
      case 'college-scorecard': {
        if (!scorecardIds.has(r.detailKey)) errors.push(`college-scorecard ${id}: missing ${r.detailKey}`)
        break
      }
      case 'nyc-campaign': {
        if (!nycCampaignIds.has(r.detailKey)) errors.push(`nyc-campaign ${id}: missing ${r.detailKey}`)
        break
      }
      case 'fec-candidate': {
        if (!fecIds.has(r.detailKey)) errors.push(`fec-candidate ${id}: missing ${r.detailKey}`)
        break
      }
      case 'federal-contract-award': {
        if (!fedAwardIds.has(r.detailKey)) {
          errors.push(`federal-contract-award ${id}: missing ${r.detailKey}`)
        }
        break
      }
      case 'federal-contract-recipient': {
        if (!fedRcptIds.has(r.detailKey)) {
          errors.push(`federal-contract-recipient ${id}: missing ${r.detailKey}`)
        }
        break
      }
      case 'nyc-city-contract': {
        if (!nycContractIds.has(r.detailKey)) {
          errors.push(`nyc-city-contract ${id}: missing ${r.detailKey}`)
        }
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

  for (const row of batch2?.militaryBasePay?.rows ?? []) {
    for (const label of ['payStartAnnual', 'payMidAnnual', 'payTopAnnual']) {
      const v = row[label]
      if (!Number.isFinite(v) || v < 20_000 || v > 260_000) {
        errors.push(`mil-base ${row.id}: ${label} ${v} outside $20k–$260k`)
      }
    }
    if (!(row.payStartAnnual <= row.payMidAnnual && row.payMidAnnual <= row.payTopAnnual)) {
      errors.push(`mil-base ${row.id}: annual steps not ordered`)
    }
  }

  const nyAuthRowIds = new Set()
  for (const row of nyAuthorities.rows ?? []) {
    const pay = row.avgTotalPay ?? row.avgBaseSalary
    if (pay < 25_000 || pay > 1_000_000) {
      errors.push(`ny-auth backing ${row.agency}::${row.title}: pay ${pay} out of bounds`)
    }
    if (row.title === row.title.toUpperCase() && row.title.length > 6) {
      errors.push(`ny-auth backing ${row.title}: ALL CAPS title`)
    }
    const rk = payrollDetailKey(row)
    if (nyAuthRowIds.has(rk)) errors.push(`ny-auth duplicate backing key ${rk}`)
    nyAuthRowIds.add(rk)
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

  for (const row of prevailing.rows ?? []) {
    for (const re of garbageTitle) {
      if (re.test(row.trade)) errors.push(`prevailing garbage title: ${row.id}`)
    }
  }

  for (const row of secExec.rows ?? []) {
    if (!row.companyName?.trim()) errors.push(`sec-exec backing ${row.id}: empty company`)
    if (row.totalComp < 100_000 || row.totalComp > 500_000_000) {
      errors.push(`sec-exec backing ${row.id}: totalComp ${row.totalComp} out of bounds`)
    }
    if (!row.edgarUrl?.startsWith('https://www.sec.gov/')) {
      errors.push(`sec-exec backing ${row.id}: missing edgar url`)
    }
  }
  const execCompanies = new Set((secExec.rows ?? []).map((r) => r.cik))
  if (execCompanies.size !== (secExec.rows ?? []).length) {
    errors.push('sec-exec: duplicate CIK rows')
  }
  const apple = (secExec.rows ?? []).find((r) => r.cik === 320193)
  const conEd = (secExec.rows ?? []).find((r) => r.cik === 1047862)
  if (!apple) errors.push('sec-exec: missing Apple supplement')
  if (!conEd) errors.push('sec-exec: missing Consolidated Edison supplement')

  for (const row of unionScales.rows ?? []) {
    if (isGarbageUnionTitle(row.title)) errors.push(`union-scale backing garbage: ${row.id}`)
  }
  if ((paySchedules.schedules ?? []).length < 13) {
    errors.push('pay-schedules: expected at least 13 integrated schedules')
  }
  const fdny = (paySchedules.schedules ?? []).find((s) => s.id === 'schedule-fdny-firefighter')
  if (!fdny?.promotions?.length) errors.push('pay-schedules: FDNY missing promotion maximums')
  const htmlEntityRe = /&(nbsp|#\d+|#x[0-9a-f]+);/i
  for (const sched of paySchedules.schedules ?? []) {
    for (const track of sched.tracks ?? []) {
      const label = track.label ?? ''
      if (htmlEntityRe.test(label) || label.includes('\u00a0')) {
        errors.push(`pay-schedules ${sched.id}: track label contains HTML/nbsp: ${label}`)
      }
    }
  }

  const uft = (paySchedules.schedules ?? []).find((s) => s.id === 'schedule-uft-nyc-teacher')
  if (!uft) errors.push('pay-schedules: missing UFT NYC teacher schedule')
  if (uft && uft.tracks.length !== 8) errors.push('pay-schedules: UFT expected 8 differential lanes')
  if (uft && uft.payMin !== 68_902) errors.push(`pay-schedules: UFT step 1A BAC1 expected 68902, got ${uft.payMin}`)
  const uftLaneLabels = [
    'BAC1',
    'C1+PD',
    'BA+30 C2',
    'C2+ID',
    'MA C2+PD',
    'C2+ID+PD',
    'MA+30 C6',
    'MA+30 C6+PD',
  ]
  if (uft) {
    for (let i = 0; i < uftLaneLabels.length; i++) {
      const got = uft.tracks[i]?.label ?? ''
      if (got !== uftLaneLabels[i]) {
        errors.push(`pay-schedules: UFT lane ${i + 1} expected "${uftLaneLabels[i]}", got "${got}"`)
      }
    }
    const bac1 = uft.tracks.find((t) => t.id === 'bac1')
    const topLane = uft.tracks.find((t) => t.id === 'ma30-c6-pd')
    const bac1a = bac1?.steps?.find((s) => s.label === '1A')?.annual
    const top8b = topLane?.steps?.find((s) => s.label === '8B+L22')?.annual
    if (bac1a !== 68_902) errors.push(`pay-schedules: UFT BAC1 step 1A expected 68902, got ${bac1a}`)
    if (top8b !== 145_156) errors.push(`pay-schedules: UFT MA+30 C6+PD 8B+L22 expected 145156, got ${top8b}`)
  }

  const cunyNycRows = unified.records.filter(
    (r) => r.kind === 'college-scorecard' && /\bCUNY\b/i.test(r.title ?? '') && r.extraTabs?.includes('nyc'),
  )
  if (cunyNycRows.length !== 18) {
    errors.push(`multitab: expected 18 CUNY colleges in NY/NJ via extraTabs, saw ${cunyNycRows.length}`)
  }

  const sportsSeen = new Set()
  for (const row of sportsRows) {
    if (!row.playerName?.trim()) errors.push(`sports ${row.id}: missing player name`)
    if (!['NFL', 'NBA', 'MLS'].includes(row.league)) errors.push(`sports ${row.id}: bad league`)
    if (!row.team?.trim()) errors.push(`sports ${row.id}: missing team`)
    if (row.annualSalary < 50_000 || row.annualSalary > 150_000_000) {
      errors.push(`sports ${row.id}: annual ${row.annualSalary} outside bounds`)
    }
    if (sportsSeen.has(row.id)) errors.push(`sports duplicate id ${row.id}`)
    sportsSeen.add(row.id)
  }
  if (!sportsRows.some((r) => r.league === 'NFL')) errors.push('sports slim: missing NFL rows')
  if (!sportsRows.some((r) => r.league === 'NBA')) errors.push('sports slim: missing NBA rows')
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
    const SENTINEL = -666_666_666
    let sentinelHits = 0
    for (const row of irsFull.rows ?? []) {
      if (row.medianRent === SENTINEL || row.medianHomeValue === SENTINEL) sentinelHits++
      if (row.medianRent != null && row.medianRent < 0) errors.push(`irs ${row.zip}: negative medianRent`)
      if (row.medianHomeValue != null && row.medianHomeValue < 0) {
        errors.push(`irs ${row.zip}: negative medianHomeValue`)
      }
    }
    if (sentinelHits) errors.push(`irs: ${sentinelHits} rows with Census sentinel -666666666`)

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
      if (row.medianRent == null || row.medianRent < 1000 || row.medianRent > 6000) {
        errors.push(`irs ${zip}: medianRent ${row.medianRent} outside $1k–$6k/mo`)
      }
      if (
        row.medianHomeValue == null ||
        row.medianHomeValue < 250_000 ||
        row.medianHomeValue > 3_000_000
      ) {
        errors.push(`irs ${zip}: medianHomeValue ${row.medianHomeValue} outside $250k–$3M`)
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