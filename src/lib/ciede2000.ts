/** CIEDE2000 color difference (0 = identical). */

function srgbToLinear(channel: number) {
  const c = channel / 255
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.trim().replace(/^#/, '')
  if (h.length !== 6) throw new Error(`Bad hex: ${hex}`)
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]
}

function rgbToLab(rgb: [number, number, number]): [number, number, number] {
  const r = srgbToLinear(rgb[0])
  const g = srgbToLinear(rgb[1])
  const b = srgbToLinear(rgb[2])
  const x = (r * 0.4124564 + g * 0.3575761 + b * 0.1804375) / 0.95047
  const y = r * 0.2126729 + g * 0.7151522 + b * 0.072175
  const z = (r * 0.0193339 + g * 0.119192 + b * 0.9503041) / 1.08883
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)
  const fx = f(x)
  const fy = f(y)
  const fz = f(z)
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)]
}

function chromaPow7(c: number) {
  return Math.pow(c, 7)
}

export function ciede2000(hexA: string, hexB: string): number {
  const [L1, a1, b1] = rgbToLab(hexToRgb(hexA))
  const [L2, a2, b2] = rgbToLab(hexToRgb(hexB))

  const avgLp = (L1 + L2) / 2
  const C1 = Math.hypot(a1, b1)
  const C2 = Math.hypot(a2, b2)
  const avgC = (C1 + C2) / 2
  const G = 0.5 * (1 - Math.sqrt(chromaPow7(avgC) / (chromaPow7(avgC) + Math.pow(25, 7))))
  const a1p = a1 * (1 + G)
  const a2p = a2 * (1 + G)
  const C1p = Math.hypot(a1p, b1)
  const C2p = Math.hypot(a2p, b2)
  const avgCp = (C1p + C2p) / 2

  const h1p = Math.atan2(b1, a1p) + (Math.atan2(b1, a1p) < 0 ? 2 * Math.PI : 0)
  const h2p = Math.atan2(b2, a2p) + (Math.atan2(b2, a2p) < 0 ? 2 * Math.PI : 0)

  let dhp = h2p - h1p
  if (dhp > Math.PI) dhp -= 2 * Math.PI
  if (dhp < -Math.PI) dhp += 2 * Math.PI
  const dLp = L2 - L1
  const dCp = C2p - C1p
  const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin(dhp / 2)

  const avgHp =
    Math.abs(h1p - h2p) > Math.PI ? (h1p + h2p + 2 * Math.PI) / 2 : (h1p + h2p) / 2
  const T =
    1 -
    0.17 * Math.cos(avgHp - Math.PI / 6) +
    0.24 * Math.cos(2 * avgHp) +
    0.32 * Math.cos(3 * avgHp + Math.PI / 30) -
    0.2 * Math.cos(4 * avgHp - (63 * Math.PI) / 180)
  const hueDeg = (avgHp * 180) / Math.PI
  const dRo = (Math.PI / 6) * Math.exp(-Math.pow((hueDeg - 275) / 25, 2))
  const RC = 2 * Math.sqrt(chromaPow7(avgCp) / (chromaPow7(avgCp) + Math.pow(25, 7)))
  const dL50 = avgLp - 50
  const SL = 1 + (0.015 * Math.pow(dL50, 2)) / Math.sqrt(20 + Math.pow(dL50, 2))
  const SC = 1 + 0.045 * avgCp
  const SH = 1 + 0.015 * avgCp * T
  const RT = -Math.sin(2 * dRo) * RC

  const termL = dLp / SL
  const termC = dCp / SC
  const termH = dHp / SH
  return Math.sqrt(termL * termL + termC * termC + termH * termH + RT * termC * termH)
}