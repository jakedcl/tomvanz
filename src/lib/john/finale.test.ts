import {describe, expect, it} from 'vitest'
import {shouldShowRecenterButton} from './finale'

describe('finale UI affordances', () => {
  it('hides Re-center during the end-of-drive finale', () => {
    expect(shouldShowRecenterButton({following: false, inFinale: true, playing: false})).toBe(false)
  })

  it('shows Re-center after Replay starts driving again', () => {
    expect(shouldShowRecenterButton({following: false, inFinale: true, playing: true})).toBe(true)
  })

  it('shows Re-center when the user has pried the camera away mid-drive', () => {
    expect(shouldShowRecenterButton({following: false, inFinale: false, playing: true})).toBe(true)
  })

  it('hides Re-center while following the car', () => {
    expect(shouldShowRecenterButton({following: true, inFinale: false, playing: true})).toBe(false)
  })
})