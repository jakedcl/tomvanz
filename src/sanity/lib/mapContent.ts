const LABELS = {
  photo: 'Photo',
  track: 'Route',
  flight: 'Flight',
}

export type MapContentType = keyof typeof LABELS
export {LABELS as MAP_CONTENT_LABELS}

export function mapItemHref(type: MapContentType, id: string) {
  return `/map?${new URLSearchParams({[type]: id})}`
}

export const missingLocationFilter = '_type == "photo" && defined(image.asset) && (!defined(location.lat) || !defined(location.lng))'
export const reviewMatchesFilter = '_type == "photo" && defined(linkReview) && linkReview != "" && !defined(flight._ref)'
