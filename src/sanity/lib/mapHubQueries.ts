import {defineQuery} from 'next-sanity'

export const mapHubQuery = defineQuery(`{
  "recent": *[_type in ["photo", "track", "flight"]] | order(_createdAt desc, _id asc)[0...6] {
    _id,
    _type,
    _createdAt,
    "isDraft": _originalId in path("drafts.**"),
    "title": coalesce(title, select(_type == "photo" => image.asset->originalFilename)),
    "image": select(_type == "photo" => image.asset->url, _type == "track" => photo.asset->url)
  },
  "missingLocation": count(*[_type == "photo" && defined(image.asset) &&
    (!defined(location.lat) || !defined(location.lng))]),
  "reviewMatches": count(*[_type == "photo" && defined(linkReview) && linkReview != "" && !defined(flight._ref)])
}`)

// These checks follow the public map query. Use the published perspective for this lookup.
export const mapHubPublishedQuery = defineQuery(`*[_id in $ids] {
  _id,
  "onMap": select(
    _type == "photo" => defined(location.lat) && defined(location.lng) && defined(image.asset),
    _type == "track" => defined(route.coordinates),
    _type == "flight" => defined(displayCoordinates) && displayCoordinates != "[]" && coalesce(includeOnMap, true),
    false
  )
}`)
