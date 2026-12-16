import {describe, expect, it} from 'vitest'

import {desktopMapInsetLeft, desktopPanelWidthPx} from './MapDetailPanel'

describe('desktop panel sizing', () => {
  it('expands width on demand and shifts the map inset', () => {
    expect(desktopPanelWidthPx(1280, false)).toBe(384)
    expect(desktopPanelWidthPx(1280, true)).toBe(960)
    expect(desktopMapInsetLeft(1280, true, false)).toBe(416)
    expect(desktopMapInsetLeft(1280, true, true)).toBe(992)
  })
})