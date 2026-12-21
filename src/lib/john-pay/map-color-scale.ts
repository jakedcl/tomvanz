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
  lowLabel: string
  highLabel: string
  midLabels: string[]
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

/**
 * Build dollar buckets from the active feature medians (p10–p90 spread, rounded labels).
 */
export function computeMapColorScale(
  values: number[],
  valueFormatter: (n: number) => string = formatUsdShort,
): MapColorScale | null {
  const positive = values.filter((v) => Number.isFinite(v) && v > 0).sort((a, b) => a - b)
  if (!positive.length) return null

  const min = positive[0]
  const max = positive[positive.length - 1]
  if (min === max) {
    const label = valueFormatter(min)
    return {
      breaks: [min, min],
      colors: [SEQUENTIAL_COLORS[3], SEQUENTIAL_COLORS[5]],
      min,
      max,
      gradientCss: `linear-gradient(90deg, ${SEQUENTIAL_COLORS[3]}, ${SEQUENTIAL_COLORS[5]})`,
      lowLabel: label,
      highLabel: label,
      midLabels: [label],
    }
  }

  const cuts = [0, 0.2, 0.4, 0.6, 0.8, 1].map((p) => quantile(positive, p))
  const breaks = [...new Set(cuts.map((n) => Math.round(n)))]
  while (breaks.length < 2) breaks.push(max)

  const colors = SEQUENTIAL_COLORS.slice(0, breaks.length)
  while (colors.length < breaks.length) colors.push(SEQUENTIAL_COLORS[SEQUENTIAL_COLORS.length - 1])

  const gradientCss = `linear-gradient(90deg, ${colors.join(', ')})`
  const lowLabel = valueFormatter(breaks[0])
  const highLabel = valueFormatter(breaks[breaks.length - 1])
  const midLabels = breaks.slice(1, -1).map((b) => valueFormatter(b))

  return {
    breaks,
    colors,
    min: breaks[0],
    max: breaks[breaks.length - 1],
    gradientCss,
    lowLabel,
    highLabel,
    midLabels,
  }
}

/** MapLibre `circle-color` expression: gray when no dollar value, else sequential ramp. */
export function maplibreSequentialColor(scale: MapColorScale): ExpressionSpecification {
  const interp: ExpressionSpecification = ['interpolate', ['linear'], ['get', 'median'], scale.breaks[0], scale.colors[0]]
  for (let i = 1; i < scale.breaks.length; i++) {
    interp.push(scale.breaks[i], scale.colors[i] ?? scale.colors[scale.colors.length - 1])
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

export function maplibreZoomOpacity(): ExpressionSpecification {
  return ['interpolate', ['linear'], ['zoom'], 2.5, 0.28, 5, 0.42, 8, 0.62, 11, 0.82]
}