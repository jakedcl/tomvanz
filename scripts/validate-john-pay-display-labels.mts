/**
 * After client chunks are written, ensure humanized list labels never contain "..".
 * Run: npx tsx scripts/validate-john-pay-display-labels.mts
 */
import {readFileSync} from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {humanizeLabel} from '../src/components/john-pay/display.ts'
import {formatUnifiedRecordDisplay} from '../src/lib/john-pay/format-unified-display.ts'
import type {UnifiedSearchRecord} from '../src/lib/john-pay/types.ts'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const records = JSON.parse(
  readFileSync(path.join(root, 'public/data/john-pay/all-records.json'), 'utf8'),
).records as UnifiedSearchRecord[]

const errors: string[] = []
for (const r of records) {
  if (r.title.includes('..') || r.subtitle?.includes('..')) {
    errors.push(`raw ${r.kind} ${r.title}: contains ".." in stored JSON`)
  }
  const hTitle = humanizeLabel(r.title)
  if (hTitle.includes('..')) errors.push(`humanize title ${r.kind}: ${r.title} -> ${hTitle}`)
  const display = formatUnifiedRecordDisplay(r)
  if (display.title.includes('..')) {
    errors.push(`display title ${r.kind}: ${display.title}`)
  }
  if (display.subtitle?.includes('..')) {
    errors.push(`display subtitle ${r.kind}: ${display.subtitle}`)
  }
}

if (errors.length) {
  console.error('display label validation failed:', errors.length)
  for (const e of errors.slice(0, 20)) console.error(' ', e)
  process.exit(1)
}
console.log('display label validation OK:', records.length, 'records')