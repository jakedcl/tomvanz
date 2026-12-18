import {describe, expect, it} from 'vitest'

import {sanityImageAspectRatio} from './image'

describe('sanityImageAspectRatio', () => {
  it('reads dimensions from expanded asset metadata', () => {
    const ratio = sanityImageAspectRatio({
      asset: {
        metadata: {dimensions: {width: 960, height: 1706, aspectRatio: 960 / 1706}},
      },
    })
    expect(ratio).toBeCloseTo(960 / 1706, 4)
  })
})