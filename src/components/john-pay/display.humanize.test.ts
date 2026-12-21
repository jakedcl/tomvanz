import {describe, expect, it} from 'vitest'
import {humanizeLabel} from '@/components/john-pay/display'

describe('humanizeLabel', () => {
  it('does not double periods after Inc. or Corp.', () => {
    expect(humanizeLabel('IPG DXTRA, INC.')).toContain('Inc.')
    expect(humanizeLabel('IPG DXTRA, INC.')).not.toContain('..')
    expect(humanizeLabel('BAYONNE DRYDOCK & REPAIR CORP.')).toContain('Corp.')
    expect(humanizeLabel('BAYONNE DRYDOCK & REPAIR CORP.')).not.toContain('..')
    expect(humanizeLabel('SVCMG, INC.')).not.toContain('..')
  })

  it('preserves dotted agency abbreviations without doubled periods', () => {
    expect(humanizeLabel('U.S. CENSUS BUREAU')).not.toContain('..')
    expect(humanizeLabel('ALLIANCEBERNSTEIN HOLDING L.P.')).not.toContain('..')
    expect(humanizeLabel('P.O. DA DET GR3')).not.toContain('..')
  })
})