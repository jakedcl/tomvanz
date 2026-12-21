'use client'

import {humanizeLabel} from '@/components/john-pay/display'
import {formatSalaryCount} from '@/components/john-pay/format'
import {WageStatRow} from '@/components/john-pay/WageStatRow'
import {SourceLine} from '@/components/john-pay/SourceLine'
import {VsMarketBadge} from '@/components/john-pay/VsMarketBadge'
import {ladderFromSnapshot} from '@/lib/john-pay/bls-snapshot'
import type {EmployerRecord, EmployerRole} from '@/lib/john-pay/types'

type Props = {
  company: EmployerRecord
  role: EmployerRole
  onBack: () => void
  onOpenBlsJob?: (jobDetailKey: string) => void
}

export function CompanyRoleDetail({company, role, onBack, onOpenBlsJob}: Props) {
  const companyName = humanizeLabel(company.name)
  const title = humanizeLabel(role.title)
  const blsLadder = ladderFromSnapshot(role.soc, 'national')
  const blsTitle = blsLadder ? humanizeLabel(role.socTitle || role.title) : null
  const jobDetailKey = `${role.soc}::${role.title}`
  const cities = role.sampleCities?.slice(0, 6).map(humanizeLabel).join(', ')

  return (
    <section className="jp-panel jp-co-panel">
      <button type="button" className="jp-back jp-back-inline" onClick={onBack}>
        ← Back to {companyName}
      </button>
      <h2 className="jp-panel-title jp-co-title">{title}</h2>
      <p className="jp-muted">{companyName}</p>
      {role.socTitle ? <p className="jp-muted jp-role-soc">{humanizeLabel(role.socTitle)}</p> : null}
      <SourceLine>
        U.S. DOL certified H-1B LCAs · base salary only (no stock or bonuses)
      </SourceLine>

      <WageStatRow
        ladder={{
          p10: role.min,
          p25: role.min,
          median: role.median,
          p75: role.max,
          p90: role.max,
          employment: role.filings,
        }}
        typicalLabel="Typical"
        employmentLine={formatSalaryCount(role.filings)}
      />

      <div className="jp-role-detail-badges">
        <VsMarketBadge companyMedian={role.median} soc={role.soc} />
      </div>

      {cities ? (
        <p className="jp-muted jp-role-cities">
          <span className="jp-field-label">Sample work cities</span>
          {cities}
        </p>
      ) : null}

      {blsLadder && onOpenBlsJob ? (
        <button
          type="button"
          className="jp-btn-secondary jp-bls-link-btn"
          onClick={() => onOpenBlsJob(jobDetailKey)}
        >
          View U.S. &amp; metro pay for {blsTitle || title} →
        </button>
      ) : null}
    </section>
  )
}