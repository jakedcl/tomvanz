import {Marker, type Map as MapLibreMap} from 'maplibre-gl'

import {
  badgeFill,
  badgeLabel,
  fromWorld,
  groupBadges,
  type BadgeIcon,
  type BadgeLine,
  type LineBadge,
} from '@/lib/line-badges'

const ICONS: Record<BadgeIcon, string> = {
  flight:
    '<circle cx="5.5" cy="6" r="3"/><circle cx="18.5" cy="6" r="3"/><circle cx="5.5" cy="18" r="3"/><circle cx="18.5" cy="18" r="3"/><path d="m5.5 6 13 12M18.5 6l-13 12"/><rect x="9.5" y="8.5" width="5" height="7" rx="1.5" fill="currentColor"/>',
  bike: '<circle cx="5.5" cy="16.5" r="3.75"/><circle cx="18.5" cy="16.5" r="3.75"/><path d="M5.5 16.5 9 9h6.5l-3.5 7.5H5.5M9 9l3 7.5M18.5 16.5 15 6h2.5M7.5 6.5h3"/>',
  hike: '<path d="M2.5 19.5 9.5 6l4 7.5 2.5-4 5.5 10z"/>',
  run: '<circle cx="15" cy="4.5" r="1.75" fill="currentColor"/><path d="M6.5 10.5 9.5 8l4 .5-3 5.5 4 2.5-.5 5M10.5 14l-2 3.5H4.5M13.5 8.5l2 3h3.5"/>',
  other: '<circle cx="6" cy="18.5" r="2.25"/><circle cx="18" cy="5.5" r="2.25"/><path d="M8.5 18.5H16a3.25 3.25 0 0 0 0-6.5H8a3.25 3.25 0 0 1 0-6.5h7.5"/>',
}

/** How far apart badges stay, and so how big they may be (px). `small` is for when photos share the map. */
const SPACING = {normal: 40, small: 32}

function badgeElement(badge: LineBadge, small: boolean): HTMLButtonElement {
  const el = document.createElement('button')
  el.type = 'button'
  el.className = 'tv-line-badge'
  el.dataset.small = small ? 'true' : 'false'
  el.setAttribute('aria-label', badgeLabel(badge.lines))
  // Above the photos, below the photo being looked at.
  el.style.zIndex = '50000'

  const fill = badgeFill(badge.lines)
  const face = document.createElement('span')
  face.className = 'tv-line-badge-face'
  face.style.background = fill
  const mixed = fill.startsWith('conic')
  face.dataset.mixed = mixed ? 'true' : 'false'
  // White can't be read on the bright gold.
  if (fill === '#f5c518') face.style.color = '#141414'
  const first = badge.lines[0]!
  if (badge.lines.length > 1) {
    face.dataset.count = 'true'
    const count = document.createElement('span')
    count.textContent = String(badge.lines.length)
    if (badge.lines.length > 99) count.style.fontSize = small ? '9px' : '11px'
    face.appendChild(count)
  } else {
    face.innerHTML = `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[first.icon] ?? ICONS.other}</svg>`
  }
  el.appendChild(face)
  return el
}

/** Draws the badges for the current zoom, keeping the ones that haven't changed. Pass no lines to clear them. */
export function renderLineBadges(
  map: MapLibreMap,
  lines: BadgeLine[],
  markers: Map<string, Marker>,
  {small, onOpen}: {small: boolean; onOpen: (lines: BadgeLine[]) => void},
) {
  const wanted = new Set<string>()
  for (const badge of groupBadges(lines, map.getZoom(), small ? SPACING.small : SPACING.normal)) {
    const key = `${small ? 's' : 'n'}|${badge.lines.map((line) => line.color).join()}|${badge.key}`
    wanted.add(key)
    if (markers.has(key)) continue
    const el = badgeElement(badge, small)
    el.addEventListener('click', (event) => {
      event.stopPropagation()
      onOpen(badge.lines)
    })
    markers.set(key, new Marker({element: el, anchor: 'center'}).setLngLat(fromWorld(badge.x, badge.y)).addTo(map))
  }
  markers.forEach((marker, key) => {
    if (wanted.has(key)) return
    marker.remove()
    markers.delete(key)
  })
}
