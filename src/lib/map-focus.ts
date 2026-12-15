import type {MapData, SelectedItem} from '@/lib/sanity/types'
import {lineCoordinates} from '@/lib/sanity/types'

export type FitPadding = {
  top: number
  bottom: number
  left: number
  right: number
}

/** Padding so a route/flight line fits in the map area above the bottom detail panel. */
export function trackFitPadding(
  mapHeight: number,
  panelHeight: number,
  desktopInsetLeft = 0,
  topChromeInset = 0,
): FitPadding {
  const bottom = Math.max(panelHeight + 28, 64)
  return {
    top: Math.max(Math.min(100, Math.round(mapHeight * 0.12)), topChromeInset + 16),
    bottom,
    left: Math.max(48, desktopInsetLeft + 28),
    right: 48,
  }
}

/** Padding when centering a photo pin with the bottom panel open. */
export function pinViewPadding(panelHeight: number, desktopInsetLeft = 0, topChromeInset = 0): FitPadding {
  return {
    top: Math.max(48, topChromeInset + 12),
    bottom: Math.max(panelHeight + 24, 56),
    left: Math.max(32, desktopInsetLeft + 16),
    right: 32,
  }
}

export function lineBoundsForItem(data: MapData, selected: SelectedItem): [number, number][] | null {
  if (selected.kind === 'track') {
    const track = data.tracks.find((item) => item._id === selected.id)
    if (!track) return null
    const coords = lineCoordinates(track.route)
    return coords.length >= 2 ? coords : null
  }
  if (selected.kind === 'flight') {
    const flight = data.flights.find((item) => item._id === selected.id)
    if (!flight) return null
    const coords = lineCoordinates(flight.path)
    return coords.length >= 2 ? coords : null
  }
  return null
}

export function shouldFlyToSelection(selected: SelectedItem): boolean {
  if (selected.kind === 'track' || selected.kind === 'flight') {
    return selected.fly === true
  }
  return true
}

/**
 * Bottom inset used when fitting the map to a selection. On phones the sheet may not have reported its
 * height yet (search just closed); use at least the snap height we are opening to.
 */
export function focusBottomInset(
  measuredPanelHeight: number,
  mobileDetailOpen: boolean,
  snapHeight: number,
): number {
  if (!mobileDetailOpen) return measuredPanelHeight
  return Math.max(measuredPanelHeight, snapHeight)
}