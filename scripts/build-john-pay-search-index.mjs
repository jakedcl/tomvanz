/**
 * Unified client search index for /john/pay from static snapshots.
 * Run: node scripts/build-john-pay-search-index.mjs
 */

import {readFile, writeFile} from 'node:fs/promises'
import path from 'node:path'
import {
  OUT_DIR,
  ensureDirs,
  payrollDetailKey,
  payrollRecordId,
  slugify,
  socToOcc,
} from './john-pay-ingest-common.mjs'
import {
  FEDERAL_AGENCY_ALIASES,
  NYC_AGENCY_ALIASES,
  buildAgencySearchText,
  federalAgencyGroupKey,
} from './john-pay-agency-aliases.mjs'
import {
  buildH1bEmployerMatchIndex,
  resolveH1bEmployerIdForSecLabel,
} from './john-pay-company-match.mjs'
import {PRIORITY_SOCS} from './john-pay-bls-occupations.mjs'
import {formatNonprofitRevenueLabel} from './john-pay-nonprofit-meta.mjs'

async function readJson(name) {
  const p = path.join(OUT_DIR, name)
  return JSON.parse(await readFile(p, 'utf8'))
}

function createRecordIdAllocator() {
  const seen = new Map()
  return function allocate(candidate) {
    let id = candidate
    let n = 2
    while (seen.has(id)) {
      id = `${candidate}~${n++}`
    }
    seen.set(id, true)
    return id
  }
}

function assertGloballyUniqueIds(records) {
  const seen = new Map()
  for (const r of records) {
    const prev = seen.get(r.id)
    if (prev) {
      throw new Error(`duplicate search id ${r.id} (${prev.kind} vs ${r.kind})`)
    }
    seen.set(r.id, r)
  }
}

/**
 * @param {object} r
 */
function compactRecord(r) {
  const out = {
    id: r.id,
    kind: r.kind,
    title: r.title,
    subtitle: r.subtitle ?? null,
    badge: r.badge ?? null,
    pay: r.pay ?? null,
    records: r.records ?? null,
    secondaryStat: r.secondaryStat ?? null,
    secondaryLabel: r.secondaryLabel ?? null,
    sortKeys: r.sortKeys,
    detailKey: r.detailKey,
    metroId: r.metroId ?? null,
    searchText: r.searchText?.toLowerCase() ?? null,
  }
  return out
}

async function main() {
  await ensureDirs()

  const index = await readJson('index.json')
  const bls = await readJson('bls-oews-snapshot.json')
  const secRatios = await readJson('sec-pay-ratios.json').catch(() => ({ratios: {}}))
  const secMetrics = await readJson('sec-company-metrics.json').catch(() => ({companies: []}))
  const bea = await readJson('bea-rpp.json').catch(() => null)
  const nyc = await readJson('nyc-payroll.json').catch(() => ({rows: []}))
  const mta = await readJson('mta-payroll.json').catch(() => ({rows: []}))
  const panynj = await readJson('panynj-payroll.json').catch(() => ({rows: []}))
  const nj = await readJson('nj-payroll.json').catch(() => ({rows: []}))
  const prevailing = await readJson('nyc-prevailing-wage.json').catch(() => ({rows: []}))
  const nyState = await readJson('ny-state-salary-schedules.json').catch(() => ({rows: []}))
  const federal = await readJson('federal-pay.json').catch(() => ({rows: []}))
  const nonprofits = await readJson('nonprofit-pay.json').catch(() => ({rows: []}))

  const h1bEmployerIds = new Set(index.employers.map((e) => e.id))
  const h1bByNormalized = buildH1bEmployerMatchIndex(index.employers)
  const secMetricsByEmployer = new Map()
  for (const m of secMetrics.companies ?? []) {
    secMetricsByEmployer.set(m.employerId, m)
    const matched = resolveH1bEmployerIdForSecLabel(m.label, h1bByNormalized, h1bEmployerIds)
    if (matched && !secMetricsByEmployer.has(matched)) secMetricsByEmployer.set(matched, m)
  }
  const records = []
  const allocateId = createRecordIdAllocator()

  for (const c of index.search.companies) {
    const emp = index.employers.find((e) => e.id === c.id)
    const sec = secRatios.ratios?.[c.id]
    const metrics = secMetricsByEmployer.get(c.id)
    const roleCount = emp?.roles?.length ?? 0
    const rolePart =
      roleCount === 1 ? '1 role' : `${roleCount.toLocaleString('en-US')} roles`
    const filingPart =
      c.filings === 1 ? '1 H-1B filing' : `${c.filings.toLocaleString('en-US')} H-1B filings`
    records.push(
      compactRecord({
        id: `company:${c.id}`,
        kind: 'company',
        title: c.name,
        subtitle: `${rolePart} · ${filingPart}`,
        badge: sec?.ceoPayRatio || metrics ? 'H-1B / SEC' : 'H-1B',
        pay: emp?.median ?? null,
        records: c.filings,
        secondaryStat: sec?.ceoPayRatio ?? metrics?.revPerEmp ?? null,
        secondaryLabel: sec?.ceoPayRatio
          ? `CEO pay ratio ${sec.ceoPayRatio}:1`
          : metrics?.revPerEmp
            ? `$${Math.round(metrics.revPerEmp / 1000)}k rev/employee`
            : null,
        sortKeys: {
          pay: emp?.median ?? 0,
          volume: c.filings,
          ceoRatio: sec?.ceoPayRatio ?? 0,
          revPerEmp: metrics?.revPerEmp ?? 0,
          title: c.name.toLowerCase(),
        },
        detailKey: c.id,
        searchText: `${c.name} h1b employer`,
      }),
    )
  }

  const blsTitleBySoc = Object.fromEntries(
    Object.entries(bls.occupations ?? {}).map(([six, o]) => [six, o.title]),
  )
  for (const [soc, title] of PRIORITY_SOCS) {
    const six = socToOcc(soc)
    const nat = bls.wages?.[`${six}:national`]
    if (!nat?.median) continue
    const key = `${soc}::${title}`
    records.push(
      compactRecord({
        id: `bls-job:${six}`,
        kind: 'job',
        title: blsTitleBySoc[six] || title,
        subtitle: 'U.S. national median (BLS OEWS)',
        badge: 'BLS',
        pay: nat?.median ?? null,
        records: nat?.employment ?? null,
        secondaryStat: nat?.p90 ?? null,
        sortKeys: {
          pay: nat?.median ?? 0,
          volume: nat?.employment ?? 0,
          title: title.toLowerCase(),
        },
        detailKey: key,
        metroId: 'national',
        searchText: `${blsTitleBySoc[six] || title} bls occupation`,
      }),
    )
  }

  for (const j of index.search.jobs) {
    const id = `job:${slugify(j.key)}`
    if (records.some((r) => r.id === id)) continue
    records.push(
      compactRecord({
        id,
        kind: 'job',
        title: j.title,
        subtitle: `${j.filings.toLocaleString()} H-1B filings for this title`,
        badge: 'H-1B',
        pay: null,
        records: j.filings,
        secondaryStat: null,
        sortKeys: {pay: 0, volume: j.filings, title: j.title.toLowerCase()},
        detailKey: j.key,
        searchText: `${j.title} h1b`,
      }),
    )
  }

  const nycByAgency = new Map()
  for (const row of nyc.rows ?? []) {
    if (!nycByAgency.has(row.agency)) nycByAgency.set(row.agency, [])
    nycByAgency.get(row.agency).push(row)
  }
  for (const [agency, agencyRows] of nycByAgency) {
    let headcount = 0
    let paySum = 0
    let otSum = 0
    for (const row of agencyRows) {
      headcount += row.headcount
      const pay = row.avgTotalPay ?? row.avgBaseSalary
      paySum += pay * row.headcount
      otSum += (row.avgOvertime ?? 0) * row.headcount
    }
    const avgPay = headcount > 0 ? Math.round(paySum / headcount) : 0
    const avgOt = headcount > 0 ? Math.round(otSum / headcount) : 0
    const roleCount = agencyRows.length
    records.push(
      compactRecord({
        id: `nyc-agency:${slugify(agency)}`,
        kind: 'nyc-agency',
        title: agency,
        subtitle:
          roleCount === 1 ? '1 role' : `${roleCount.toLocaleString('en-US')} roles`,
        badge: 'NYC Agency',
        pay: avgPay,
        records: headcount,
        secondaryStat: avgOt > 0 ? avgOt : null,
        secondaryLabel: avgOt > 0 ? `Avg OT ${Math.round(avgOt / 1000)}k` : null,
        sortKeys: {
          pay: avgPay,
          volume: headcount,
          overtime: avgOt,
          title: agency.toLowerCase(),
        },
        detailKey: agency,
        metroId: 'nyc',
        searchText: buildAgencySearchText(agency, NYC_AGENCY_ALIASES, [
          'nyc',
          'agency',
          'payroll',
          'nyc agency',
        ]),
      }),
    )
  }

  const federalByAgency = new Map()
  for (const row of federal.rows ?? []) {
    const key = federalAgencyGroupKey(row.agysub, row.agency)
    if (!federalByAgency.has(key)) federalByAgency.set(key, [])
    federalByAgency.get(key).push(row)
  }
  for (const [agencyKey, agencyRows] of federalByAgency) {
    let headcount = 0
    let paySum = 0
    for (const row of agencyRows) {
      headcount += row.headcount
      paySum += row.avgSalary * row.headcount
    }
    const avgPay = headcount > 0 ? Math.round(paySum / headcount) : 0
    const roleCount = agencyRows.length
    records.push(
      compactRecord({
        id: `federal-agency:${slugify(agencyKey)}`,
        kind: 'federal-agency',
        title: agencyKey,
        subtitle:
          roleCount === 1 ? '1 role' : `${roleCount.toLocaleString('en-US')} roles`,
        badge: 'Federal Agency',
        pay: avgPay,
        records: headcount,
        secondaryStat: roleCount,
        secondaryLabel: `${roleCount.toLocaleString('en-US')} roles`,
        sortKeys: {
          pay: avgPay,
          volume: headcount,
          title: agencyKey.toLowerCase(),
        },
        detailKey: agencyKey,
        searchText: buildAgencySearchText(agencyKey, FEDERAL_AGENCY_ALIASES, [
          'federal',
          'agency',
          'government',
          'federal agency',
        ]),
      }),
    )
  }

  for (const row of nyc.rows ?? []) {
    const slug = slugify(`${row.agency}-${row.title}`)
    records.push(
      compactRecord({
        id: `nyc:${slug}`,
        kind: 'nyc',
        title: row.title,
        subtitle: row.agency,
        badge: 'NYC',
        pay: row.avgTotalPay ?? row.avgBaseSalary,
        records: row.headcount,
        secondaryStat: row.avgOvertime ?? null,
        secondaryLabel:
          row.avgOvertime > 0 ? `Avg OT +$${Math.round(row.avgOvertime / 1000)}k` : null,
        sortKeys: {
          pay: row.avgTotalPay ?? row.avgBaseSalary,
          volume: row.headcount,
          overtime: row.avgOvertime ?? 0,
          title: row.title.toLowerCase(),
        },
        detailKey: `${row.agency}::${row.title}`,
        metroId: 'nyc',
        searchText: `${row.title} ${row.agency} nyc payroll`,
      }),
    )
  }

  function payrollRowSubtitle(row) {
    if (row.agencyKey && row.agencyKey !== row.agency) {
      return `${row.agency} · ${row.agencyKey}`
    }
    return row.agency
  }

  function indexPayrollBundle(bundle, prefix, rowKind, agencyKind, badge, searchExtra) {
    const rows = bundle.rows ?? []
    const byAgency = new Map()
    for (const row of rows) {
      if (!byAgency.has(row.agency)) byAgency.set(row.agency, [])
      byAgency.get(row.agency).push(row)
    }
    for (const [agency, agencyRows] of byAgency) {
      let headcount = 0
      let paySum = 0
      let otSum = 0
      for (const row of agencyRows) {
        headcount += row.headcount
        const pay = row.avgTotalPay ?? row.avgBaseSalary
        paySum += pay * row.headcount
        otSum += (row.avgOvertime ?? 0) * row.headcount
      }
      const avgPay = headcount > 0 ? Math.round(paySum / headcount) : 0
      const avgOt = headcount > 0 ? Math.round(otSum / headcount) : 0
      const roleCount = agencyRows.length
      records.push(
        compactRecord({
          id: `${prefix}-agency:${slugify(agency)}`,
          kind: agencyKind,
          title: agency,
          subtitle: roleCount === 1 ? '1 role' : `${roleCount.toLocaleString('en-US')} roles`,
          badge: `${badge} Agency`,
          pay: avgPay,
          records: headcount,
          secondaryStat: avgOt > 0 ? avgOt : null,
          secondaryLabel: avgOt > 0 ? `Avg OT ${Math.round(avgOt / 1000)}k` : null,
          sortKeys: {
            pay: avgPay,
            volume: headcount,
            overtime: avgOt,
            title: agency.toLowerCase(),
          },
          detailKey: agency,
          metroId: 'nyc',
          searchText: `${agency} ${searchExtra} agency payroll`,
        }),
      )
    }
    for (const row of rows) {
      const detailKey = payrollDetailKey(row)
      const subtitle = payrollRowSubtitle(row)
      records.push(
        compactRecord({
          id: allocateId(payrollRecordId(prefix, row)),
          kind: rowKind,
          title: row.title,
          subtitle,
          badge,
          pay: row.avgTotalPay ?? row.avgBaseSalary,
          records: row.headcount,
          secondaryStat: row.avgOvertime ?? null,
          secondaryLabel:
            row.avgOvertime > 0 ? `Avg OT +$${Math.round(row.avgOvertime / 1000)}k` : null,
          sortKeys: {
            pay: row.avgTotalPay ?? row.avgBaseSalary,
            volume: row.headcount,
            overtime: row.avgOvertime ?? 0,
            title: row.title.toLowerCase(),
          },
          detailKey,
          metroId: 'nyc',
          searchText: `${row.title} ${subtitle} ${row.agencyKey ?? ''} ${searchExtra} payroll`,
        }),
      )
    }
  }

  indexPayrollBundle(mta, 'mta', 'mta', 'mta-agency', 'MTA', 'mta nyct lirr')
  indexPayrollBundle(panynj, 'panynj', 'panynj', 'panynj-agency', 'Port Authority', 'panynj')
  indexPayrollBundle(nj, 'nj', 'nj', 'nj-agency', 'NJ', 'nj transit turnpike')

  for (const row of prevailing.rows ?? []) {
    records.push(
      compactRecord({
        id: `prevailing:${row.id}`,
        kind: 'prevailing-wage',
        title: row.trade,
        subtitle: row.scheduleLabel,
        badge: 'NYC Prevailing',
        pay: row.hourlyTotal,
        records: row.annualFte2080,
        secondaryStat: row.hourlyBase,
        secondaryLabel: `$${row.hourlyBase}/hr base`,
        sortKeys: {
          pay: row.hourlyTotal,
          volume: row.annualFte2080,
          title: row.trade.toLowerCase(),
        },
        detailKey: row.id,
        metroId: 'nyc',
        searchText: `${row.trade} prevailing wage nyc comptroller electrician plumber oiler`,
      }),
    )
  }

  for (const row of nyState.rows ?? []) {
    const pay = row.step1Pay ?? row.jobRatePay ?? null
    records.push(
      compactRecord({
        id: `ny-state:${row.id}`,
        kind: 'ny-state-schedule',
        title: row.title,
        subtitle: row.bargainingUnit,
        badge: 'NY State',
        pay,
        records: row.jobRatePay,
        secondaryStat: row.jobRatePay,
        secondaryLabel: row.jobRatePay ? `Job rate ${row.jobRatePay.toLocaleString()}` : null,
        sortKeys: {
          pay: pay ?? 0,
          volume: row.jobRatePay ?? 0,
          title: row.title.toLowerCase(),
        },
        detailKey: row.id,
        metroId: 'nyc',
        searchText: `${row.title} ${row.bargainingUnit} ny state salary schedule pef csea trooper`,
      }),
    )
  }

  for (const row of federal.rows ?? []) {
    const slug = slugify(`${row.agysub}-${row.occ}`)
    records.push(
      compactRecord({
        id: `federal:${slug}`,
        kind: 'federal',
        title: row.occupation.replace(/^\d+-/, ''),
        subtitle: row.agency.replace(/^[^:]+:\s*/, ''),
        badge: 'Federal',
        pay: row.avgSalary,
        records: row.headcount,
        secondaryStat: row.headcount,
        secondaryLabel: `${row.headcount.toLocaleString()} workers`,
        sortKeys: {
          pay: row.avgSalary,
          volume: row.headcount,
          title: row.occupation.toLowerCase(),
        },
        detailKey: row.key,
        searchText: `${row.occupation} ${row.agency} federal`,
      }),
    )
  }

  for (const row of nonprofits.rows ?? []) {
    const comp = Number(row.compnsatncurrofcr) || 0
    const rev = Number(row.totrevenue) || 0
    const pay = comp > 0 ? comp : rev > 0 ? rev : null
    const category = row.category ?? 'Nonprofit'
    const place = row.city && row.state ? `${row.city}, ${row.state}` : 'United States'
    const revLabel = formatNonprofitRevenueLabel(rev)
    const subtitle = revLabel ? `${category} · ${place} · ${revLabel}` : `${category} · ${place}`
    const keywords = (row.searchKeywords ?? []).join(' ')
    records.push(
      compactRecord({
        id: `nonprofit:${row.ein}`,
        kind: 'nonprofit',
        title: row.name,
        subtitle,
        badge: 'NONPROFIT',
        pay,
        records: rev > 0 ? rev : null,
        secondaryStat: row.totfuncexpns ?? null,
        secondaryLabel: revLabel,
        sortKeys: {
          pay: comp > 0 ? comp : rev,
          volume: rev,
          title: row.name.toLowerCase(),
        },
        detailKey: String(row.ein),
        metroId: row.state === 'NY' ? 'nyc' : null,
        searchText: `${row.name} ${category} ${keywords} nonprofit 990`,
      }),
    )
  }

  for (const m of secMetrics.companies ?? []) {
    if (h1bEmployerIds.has(m.employerId)) continue
    if (resolveH1bEmployerIdForSecLabel(m.label, h1bByNormalized, h1bEmployerIds)) continue
    records.push(
      compactRecord({
        id: `sec:${m.cik}`,
        kind: 'sec-company',
        title: m.label,
        subtitle: m.employees
          ? `${m.employees.toLocaleString()} employees (SEC 10-K)`
          : 'SEC public company',
        badge: 'SEC',
        pay: m.revPerEmp ?? null,
        records: m.employees,
        secondaryStat: m.revPerEmp,
        secondaryLabel: m.revPerEmp
          ? `$${Math.round(m.revPerEmp / 1000)}k rev/employee`
          : null,
        sortKeys: {
          pay: m.revPerEmp ?? 0,
          volume: m.employees ?? 0,
          revPerEmp: m.revPerEmp ?? 0,
          title: m.label.toLowerCase(),
        },
        detailKey: m.employerId,
        searchText: `${m.label} sec edgar`,
      }),
    )
  }

  const out = {
    generatedAt: new Date().toISOString(),
    sources: {
      h1b: index.meta?.dol?.sourceUrl,
      bls: bls.release?.source,
      bea: bea?.sources ?? null,
      nyc: nyc.sourceUrl ?? null,
      mta: mta.sourceUrl ?? null,
      panynj: panynj.sourceUrl ?? null,
      nj: nj.sources ?? null,
      prevailing: prevailing.sourceUrl ?? null,
      nyState: nyState.sources ?? null,
      federal: federal.sourceZipUrl ?? null,
      nonprofit: nonprofits.sourceApi ?? null,
      sec: secMetrics.source ?? null,
    },
    countsByKind: {},
    records,
  }

  for (const r of records) {
    out.countsByKind[r.kind] = (out.countsByKind[r.kind] || 0) + 1
  }

  for (const r of records) {
    const extra = []
    const blob = `${r.title} ${r.subtitle ?? ''} ${r.searchText ?? ''}`.toLowerCase()
    if (blob.includes('lirr')) extra.push('lirr', 'mta')
    if (blob.includes('metro-north')) extra.push('metro-north', 'mta')
    if (blob.includes('nj transit')) extra.push('nj transit')
    if (blob.includes('port authority')) extra.push('port authority', 'panynj')
    if (blob.includes('police department')) extra.push('nypd')
    if (blob.includes('fire department') || blob.includes('firefighter')) extra.push('fdny')
    if (blob.includes('consolidated edison') || blob.includes('con ed')) extra.push('con ed', 'consolidated edison')
    if (blob.includes('langone')) extra.push('nyu langone')
    if (blob.includes('national aeronautics') || blob.includes('nasa') || blob.includes('space center'))
      extra.push('nasa')
    if (blob.includes('langone') || blob.includes('nyu langone')) extra.push('nyu langone')
    if (extra.length) {
      r.searchText = `${r.searchText ?? blob} ${extra.join(' ')}`.trim()
    }
  }

  assertGloballyUniqueIds(records)

  const dest = path.join(OUT_DIR, 'search-unified.json')
  await writeFile(dest, JSON.stringify(out))
  console.log('search-unified.json records:', records.length, out.countsByKind)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})