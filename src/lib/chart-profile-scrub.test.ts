import {describe, expect, it} from 'vitest'
import {shouldSeekOnPointerMove} from './chart-profile-scrub'

describe('profile chart pointer scrub', () => {
  it('hover does not seek', () => {
    expect(shouldSeekOnPointerMove(false)).toBe(false)
  })

  it('drag after pointer down seeks', () => {
    expect(shouldSeekOnPointerMove(true)).toBe(true)
  })
})