/**
 * Emit lazy-load JSON under public/data/john-pay for Money API.
 * Run after build-john-pay-search-index.mjs
 */
import {mkdir, readFile, writeFile} from 'node:fs/promises'
import path from 'node:path'
import {OUT_DIR, ROOT} from './john-pay-ingest-common.mjs'
import {KIND_FOR_TAB, TAB_IDS, recordsForTab} from './john-pay-tab-kinds.mjs'

const PUBLIC_CHUNKS = path.join(ROOT, 'public/data/john-pay')

async function readJson(name) {
  return JSON.parse(await readFile(path.join(OUT_DIR, name), 'utf8'))
}

/** @param {import('../src/lib/john-pay/types').PaySchedulesBundle} bundle */
async function publishPayScheduleDetailChunks(bundle) {
  const schedules = bundle?.schedules ?? []
  if (!schedules.length) return bundle
  const dir = path.join(PUBLIC_CHUNKS, 'schedules')
  await mkdir(dir, {recursive: true})
  for (const schedule of schedules) {
    await writeFile(
      path.join(dir, `${schedule.id}.json`),
      JSON.stringify(schedule),
    )
  }
  return {
    ...bundle,
    schedules: schedules.map((schedule) => ({
      id: schedule.id,
      listKind: schedule.listKind,
      title: schedule.title,
      subtitle: schedule.subtitle,
      badge: schedule.badge,
      summaryLine: schedule.summaryLine,
      payMin: schedule.payMin,
      payMax: schedule.payMax,
      sourceUrl: schedule.sourceUrl,
      sourceLabel: schedule.sourceLabel,
      notes: schedule.notes,
      searchText: schedule.searchText,
      metroId: schedule.metroId,
      detailChunk: `schedules/${schedule.id}.json`,
      tracks: [],
      variants: schedule.variants?.map((v) => ({
        id: v.id,
        label: v.label,
        tracks: [],
      })),
    })),
  }
}

/** @param {import('../src/lib/john-pay/types').UnifiedSearchRecord[]} records */
function buildHomePool(records) {
  const perKind = 7
  const kindSets = KIND_FOR_TAB
  const buckets = {}
  for (const tab of TAB_IDS) {
    if (tab === 'all' || tab === 'zip' || tab === 'compare') continue
    buckets[tab] = []
  }

  /** @type {Map<string, import('../src/lib/john-pay/types').UnifiedSearchKind>} */
  const kindToTab = new Map()
  for (const [tab, kinds] of Object.entries(kindSets)) {
    if (!kinds || tab === 'all') continue
    for (const k of kinds) kindToTab.set(k, tab)
  }

  for (const r of records) {
    const tab = kindToTab.get(r.kind)
    if (!tab || !buckets[tab]) continue
    if (buckets[tab].length < perKind * 4) buckets[tab].push(r)
  }
  for (const list of Object.values(buckets)) {
    list.sort((a, b) => (b.sortKeys?.pay ?? 0) - (a.sortKeys?.pay ?? 0))
  }
  const order = [
    'nyc',
    'federal',
    'nonprofit',
    'job',
    'union',
    'exec',
    'sports',
    'company',
    'healthcare',
    'schools',
    'politics',
    'contracts',
  ]
  const out = []
  const seen = new Set()
  for (;;) {
    let added = 0
    for (const tab of order) {
      const list = buckets[tab]
      if (!list?.length) continue
      const next = list.shift()
      if (!next || seen.has(next.id)) continue
      seen.add(next.id)
      out.push(next)
      added++
      if (out.length >= 420) return out
    }
    if (!added) break
  }
  return out
}

/** @param {string} tab */
function bundleSlice(tab, data) {
  const federalLabel = (f) =>
    `OPM FedScope civilian employment · ${f.snapshotMonth ?? 'latest public extract'}`
  switch (tab) {
    case 'company':
      return {
        secMetrics: {companies: data.secMetrics.companies},
      }
    case 'exec':
      return {secExec: data.secExec}
    case 'job':
      return {}
    case 'union':
      return {
        prevailing: data.prevailing,
        njPrevailing: data.njPrevailing,
        unionScales: data.unionScales,
        paySchedules: data.paySchedules,
      }
    case 'nyc':
      return {
        nyc: data.nyc,
        mta: data.mta,
        panynj: data.panynj,
        nj: data.nj,
        nyAuthorities: data.nyAuthorities,
        nyState: data.nyState,
        paySchedules: data.paySchedules,
      }
    case 'federal':
      return {
        federal: {
          sourceLabel: federalLabel(data.federal),
          rows: data.federal.rows,
        },
        federalBatch2: data.federalBatch2,
        paySchedules: data.paySchedules,
      }
    case 'healthcare':
      return {
        healthcareOpen: data.healthcareOpen,
        healthcareOews: data.healthcareOews,
      }
    case 'schools':
      return {
        schoolsEducator: data.schoolsEducator,
        schoolsScorecard: data.schoolsScorecard,
        paySchedules: data.paySchedules,
      }
    case 'politics':
      return {
        politicsNyc: data.politicsNyc,
        politicsFec: data.politicsFec,
      }
    case 'sports':
      return {
        sports: {
          generatedAt: data.sports.generatedAt,
          sources: data.sports.sources,
          slimPublicPath: data.sports.slimPublicPath,
          rows: [],
        },
      }
    case 'zip':
      return {irsZip: data.irsZip}
    case 'nonprofit':
      return {nonprofit: data.nonprofit}
    case 'contracts':
      return {governmentContracts: data.governmentContracts}
    case 'compare':
      return {}
    default:
      return {}
  }
}

async function main() {
  await mkdir(PUBLIC_CHUNKS, {recursive: true})
  await mkdir(path.join(PUBLIC_CHUNKS, 'tabs'), {recursive: true})

  const unified = await readJson('search-unified.json')
  const index = await readJson('index.json')
  const citiesMap = await readJson('cities-map.json')
  const mapLayers = await readJson('map-layers.json')

  const data = {
    nyc: await readJson('nyc-payroll.json'),
    mta: await readJson('mta-payroll.json'),
    panynj: await readJson('panynj-payroll.json'),
    nj: await readJson('nj-payroll.json'),
    nyAuthorities: await readJson('ny-authorities-payroll.json'),
    prevailing: await readJson('nyc-prevailing-wage.json'),
    nyState: await readJson('ny-state-salary-schedules.json'),
    federal: await readJson('federal-pay.json'),
    federalBatch2: await readJson('federal-batch2.json'),
    nonprofit: await readJson('nonprofit-pay.json'),
    secMetrics: await readJson('sec-company-metrics.json'),
    secExec: await readJson('sec-exec-pay.json'),
    unionScales: await readJson('union-scales.json'),
    paySchedules: await readJson('pay-schedules.json').catch(() => ({
      generatedAt: '',
      sources: {},
      schedules: [],
    })),
    njPrevailing: await readJson('nj-prevailing-wage.json'),
    sports: await readJson('sports-contracts.json'),
    irsZip: await readJson('irs-zip-income-index.json'),
    healthcareOpen: await readJson('healthcare-open-payments.json').catch(() => ({
      generatedAt: '',
      programYear: 0,
      sourceUrl: '',
      physicians: [],
      hospitals: [],
    })),
    healthcareOews: await readJson('healthcare-oews.json').catch(() => ({rows: []})),
    schoolsEducator: await readJson('schools-educator-pay.json').catch(() => ({rows: []})),
    schoolsScorecard: await readJson('schools-college-scorecard.json').catch(() => ({rows: []})),
    politicsNyc: await readJson('politics-nyc-cfb.json').catch(() => ({rows: []})),
    politicsFec: await readJson('politics-fec.json').catch(() => ({rows: []})),
    governmentContracts: await readJson('government-contracts.json').catch(() => ({
      federalAwards: [],
      federalRecipients: [],
      nycContracts: [],
    })),
  }

  data.paySchedules = await publishPayScheduleDetailChunks(data.paySchedules)

  /** @param {import('../src/lib/john-pay/types').UnifiedSearchRecord[]} records */
  function buildCompareStarters(records) {
    const byId = new Map(records.map((r) => [r.id, r]))
    const pick = (id) => (byId.has(id) ? id : null)
    const findFirst = (pred) => records.find(pred)?.id ?? null

    const apple =
      findFirst((r) => r.kind === 'company' && /apple/i.test(r.title)) ??
      findFirst((r) => r.kind === 'sec-company' && /apple/i.test(r.title))
    const google =
      findFirst((r) => r.kind === 'company' && /google|alphabet/i.test(r.title)) ??
      findFirst((r) => r.kind === 'sec-company' && /alphabet|google/i.test(r.title))

    const nycAgencies = records.filter((r) => r.kind === 'nyc-agency')
    nycAgencies.sort((a, b) => (b.sortKeys.pay ?? 0) - (a.sortKeys.pay ?? 0))
    const nyAgencyA = nycAgencies[0]?.id ?? null
    const nyAgencyB = nycAgencies[1]?.id ?? null

    const zipManhattan = pick('zip:10001') ?? findFirst((r) => r.kind === 'zip-income' && r.title.startsWith('10001'))
    const zipStaten = pick('zip:10301') ?? findFirst((r) => r.kind === 'zip-income' && r.title.startsWith('10301'))

    const starters = []
    if (apple && google) {
      starters.push({
        id: 'companies-apple-google',
        label: 'Apple vs Google (H-1B / SEC)',
        recordIds: [apple, google],
      })
    }
    if (nyAgencyA && nyAgencyB) {
      starters.push({
        id: 'nyc-agencies-top2',
        label: 'Top two NYC agencies (avg pay)',
        recordIds: [nyAgencyA, nyAgencyB],
      })
    }
    if (zipManhattan && zipStaten) {
      starters.push({
        id: 'zips-10001-10301',
        label: 'ZIP 10001 vs 10301 (IRS income)',
        recordIds: [zipManhattan, zipStaten],
      })
    }
    const fedA = records.find((r) => r.kind === 'federal-contract-recipient')
    const fedB = records.find(
      (r) => r.kind === 'federal-contract-recipient' && r.id !== fedA?.id,
    )
    if (fedA && fedB) {
      starters.push({
        id: 'fed-contractors-ny-nj',
        label: 'Major federal contractors (NY vs NJ totals)',
        recordIds: [fedA.id, fedB.id],
      })
    }
    return starters
  }

  const records = unified.records ?? []
  const homePool = buildHomePool(records)

  const countsByTab = {}
  for (const tab of TAB_IDS) {
    countsByTab[tab] = tab === 'all' ? records.length : recordsForTab(records, tab).length
  }

  const tabPaths = {}
  for (const tab of TAB_IDS) {
    if (tab === 'all') continue
    const slice = recordsForTab(records, tab)
    const fileName = `tabs/${tab}.json`
    tabPaths[tab] = fileName
    const chunk = {
      records: slice,
      bundle: bundleSlice(tab, data),
    }
    await writeFile(path.join(PUBLIC_CHUNKS, fileName), JSON.stringify(chunk))
  }

  await writeFile(
    path.join(PUBLIC_CHUNKS, 'all-records.json'),
    JSON.stringify({records}),
  )
  await writeFile(path.join(PUBLIC_CHUNKS, 'index.json'), JSON.stringify(index))
  await writeFile(
    path.join(PUBLIC_CHUNKS, 'map.json'),
    JSON.stringify({
      citiesMap,
      mapLayers,
      indexSearch: index.search,
    }),
  )
  await writeFile(
    path.join(PUBLIC_CHUNKS, 'zip-meta.json'),
    JSON.stringify(data.irsZip),
  )

  const sportsBundle = data.sports
  const compareStarters = buildCompareStarters(records)
  const manifest = {
    generatedAt: unified.generatedAt ?? new Date().toISOString(),
    basePath: '/data/john-pay',
    countsByTab,
    compareStarters,
    home: {pool: homePool, records: homePool.slice(0, 60)},
    tabs: tabPaths,
    allRecords: 'all-records.json',
    index: 'index.json',
    map: 'map.json',
    zipMeta: 'zip-meta.json',
    zipSlim: data.irsZip.slimPublicPath ?? '/john-pay/irs-zip-slim.json',
    sportsSlim: sportsBundle.slimPublicPath ?? '/john-pay/sports-search-slim.json',
    sources: unified.sources ?? {},
  }

  await writeFile(path.join(PUBLIC_CHUNKS, 'manifest.json'), JSON.stringify(manifest))
  console.log(
    `Wrote public/data/john-pay (${records.length} records, home pool ${homePool.length}, ${TAB_IDS.length - 1} tab chunks)`,
  )
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})