/**
 * Build integrated pay schedules (one list row each, full ladders in detail JSON).
 * Run: node scripts/build-john-pay-pay-schedules.mjs
 */

import {writeFile} from 'node:fs/promises'
import path from 'node:path'
import {OUT_DIR, ensureDirs} from './john-pay-ingest-common.mjs'
import {
  SCHEDULE_SOURCES,
  buildApwuSchedule,
  buildCseaSchedule,
  buildDsnySchedule,
  buildFdnySchedule,
  buildGsSchedule,
  buildMilitarySchedule,
  buildNalcSchedule,
  buildNypdSchedule,
  buildPefSchedule,
  buildTrooperSchedule,
  buildUawGmSchedule,
  buildUpsSchedule,
  buildUftSchedule,
} from './john-pay-pay-schedule-lib.mjs'

async function main() {
  await ensureDirs()
  const builders = [
    buildFdnySchedule,
    buildUpsSchedule,
    buildUawGmSchedule,
    buildPefSchedule,
    buildCseaSchedule,
    buildTrooperSchedule,
    buildGsSchedule,
    buildMilitarySchedule,
    buildApwuSchedule,
    buildNalcSchedule,
    buildNypdSchedule,
    buildDsnySchedule,
    buildUftSchedule,
  ]

  const schedules = []
  for (const fn of builders) {
    try {
      const row = await fn()
      schedules.push(row)
      console.log(`  ${fn.name}: ${row.id} (${row.tracks.length} tracks)`)
    } catch (err) {
      console.warn(`  ${fn.name} skipped:`, err.message)
    }
  }

  const out = {
    generatedAt: new Date().toISOString(),
    sources: SCHEDULE_SOURCES,
    stats: {schedules: schedules.length},
    schedules,
  }
  await writeFile(path.join(OUT_DIR, 'pay-schedules.json'), JSON.stringify(out))
  console.log('pay-schedules.json schedules:', schedules.length)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})