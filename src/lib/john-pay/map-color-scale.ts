import {formatUsdShort} from '@/components/john-pay/format'
import type {ExpressionSpecification} from 'maplibre-gl'

/** Muted cool → bright single-hue ramp (legible on dark basemap). */
export const SEQUENTIAL_COLORS = ['#1e293b', '#334155', '#475569', '#0ea5e9', '#38bdf8', '#7dd3fc']

export type MapColorScale = {
  breaks: number[]
  colors: string[]
  min: number
  max: number
  gradientCss: string
  /** Compact dollar range per color band (e.g. "< $59K", "$59K–$74K", "$91K+"). */
  rangeLabels: string[]
}

function quantile(sorted: number[], p: number): number {
  if (!sorted.length) return 0
  const idx = (sorted.length - 1) * p
  const lo = Math.floor(idx)
  const hi = Math.ceil(idx)
  if (lo === hi) return sorted[lo]
  const w = idx - lo
  return sorted[lo] * (1 - w) + sorted[hi] * w
}

function buildRangeLabels(breaks: number[], fmt: (n: number) => string): string[] {
  const labels: string[] = []
  for (let i = 0; i < breaks.length - 1; i++) {
    const low = breaks[i]
    const high = breaks[i + 1]
    if (i === 0) {
      labels.push(`< ${fmt(high)}`)
    } else if (i === breaks.length - 2) {
      labels.push(`${fmt(low)}+`)
    } else {
      labels.push(`${fmt(low)}–${fmt(high)}`)
    }
  }
  return labels
}

/**
 * Build dollar buckets from the active feature medians (quintile breaks, range labels).
 */
export function computeMapColorScale(
  values: number[],
  valueFormatter: (n: number) => string = formatUsdShort,
): MapColorScale | null {
  const positive = values.filter((v) => Number.isFinite(v) && v > 0).sort((a, b) => a - b)
  if (!positive.length) return null

  const min = positive[0]
  const max = positive[positive.length - 1]
  const segmentCount = 4
  const colors = SEQUENTIAL_COLORS.slice(-segmentCount)

  if (min === max) {
    const label = valueFormatter(min)
    return {
      breaks: [min, max],
      colors: [colors[0], colors[colors.length - 1]],
      min,
      max,
      gradientCss: `linear-gradient(90deg, ${colors[0]}, ${colors[colors.length - 1]})`,
      rangeLabels: [label],
    }
  }

  const cuts = [0, 0.25, 0.5, 0.75, 1].map((p) => quantile(positive, p))
  const breaks = [...new Set(cuts.map((n) => Math.round(n)))]
  while (breaks.length < 2) breaks.push(max)
  if (breaks[0] === breaks[breaks.length - 1]) {
    breaks.push(max)
  }

  const gradientCss = `linear-gradient(90deg, ${colors.join(', ')})`
  const rangeLabels = buildRangeLabels(breaks, valueFormatter)

  return {
    breaks,
    colors: colors.slice(0, Math.max(2, breaks.length)),
    min: breaks[0],
    max: breaks[breaks.length - 1],
    gradientCss,
    rangeLabels,
  }
}

/** MapLibre `circle-color` expression: gray when no dollar value, else sequential ramp. */
export function maplibreSequentialColor(scale: MapColorScale): ExpressionSpecification {
  const stops = scale.breaks.length
  const colors = scale.colors
  const interp: ExpressionSpecification = [
    'interpolate',
    ['linear'],
    ['get', 'median'],
    scale.breaks[0],
    colors[0] ?? SEQUENTIAL_COLORS[3],
  ]
  for (let i = 1; i < stops; i++) {
    const colorIdx = Math.min(
      colors.length - 1,
      Math.round((i / Math.max(1, stops - 1)) * (colors.length - 1)),
    )
    interp.push(scale.breaks[i], colors[colorIdx])
  }
  return ['case', ['<=', ['get', 'median'], 0], '#64748b', interp]
}

export function maplibreZoomRadius(): ExpressionSpecification {
  return [
    'interpolate',
    ['exponential', 1.35],
    ['zoom'],
    2.5,
    ['*', 0.45, ['sqrt', ['max', ['get', 'weight'], 1]]],
    4,
    ['*', 0.7, ['sqrt', ['max', ['get', 'weight'], 1]]],
    6,
    ['*', 1.05, ['sqrt', ['max', ['get', 'weight'], 1]]],
    9,
    ['*', 1.55, ['sqrt', ['max', ['get', 'weight'], 1]]],
    12,
    ['*', 2.1, ['sqrt', ['max', ['get', 'weight'], 1]]],
  ]
}

/** Tighter circles for metro BLS job map (less overlap at country zoom). */
export function maplibreZoomRadiusBls(): ExpressionSpecification {
  return [
    'interpolate',
    ['exponential', 1.3],
    ['zoom'],
    2.5,
    ['*', 0.22, ['sqrt', ['max', ['get', 'weight'], 1]]],
    4,
    ['*', 0.34, ['sqrt', ['max', ['get', 'weight'], 1]]],
    6,
    ['*', 0.52, ['sqrt', ['max', ['get', 'weight'], 1]]],
    9,
    ['*', 0.82, ['sqrt', ['max', ['get', 'weight'], 1]]],
    12,
    ['*', 1.15, ['sqrt', ['max', ['get', 'weight'], 1]]],
  ]
}

export function maplibreZoomOpacity(): ExpressionSpecification {
  return ['interpolate', ['linear'], ['zoom'], 2.5, 0.28, 5, 0.42, 8, 0.62, 11, 0.82]
}

export function maplibreZoomOpacityBls(): ExpressionSpecification {
  return ['interpolate', ['linear'], ['zoom'], 2.5, 0.22, 5, 0.36, 8, 0.54, 11, 0.78]
}