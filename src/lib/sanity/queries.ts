import {defineQuery} from 'next-sanity'

export const mapQuery = defineQuery(`{
  "name": coalesce(*[_type == "siteSettings"][0].name, "Tom Vanz"),
  "drones": coalesce(*[_type == "siteSettings"][0].drones, []){
    pilot,
    model,
    serial
  },
  "tracks": *[_type == "track" && defined(route.coordinates)] | order(startedAt desc) {
    _id,
    title,
    activity,
    startedAt,
    distanceMeters,
    "route": {
      "type": "LineString",
      "coordinates": coalesce(displayCoordinates, route.coordinates)
    },
    photo
  },
  "flights": *[_type == "flight" && defined(displayCoordinates) && displayCoordinates != "[]" && coalesce(includeOnMap, true)] | order(startedAt desc) {
    _id,
    title,
    startedAt,
    place,
    durationSeconds,
    distanceMeters,
    maxHeightMeters,
    aircraft,
    aircraftSerial,
    "path": {
      "type": "LineString",
      "coordinates": displayCoordinates
    }
  },
  "pins": *[_type == "photo" && defined(location.lat) && defined(location.lng) && defined(image.asset)] | order(takenAt desc) {
    _id,
    legacyId,
    "title": coalesce(title, ""),
    note,
    takenAt,
    "at": takenAt,
    location,
    "photo": image {
      alt,
      crop,
      hotspot,
      asset->{
        _id,
        metadata {
          dimensions {
            width,
            height,
            aspectRatio
          }
        }
      }
    },
    "flightId": flight._ref,
    "routeId": route._ref,
    cameraModel,
    "isDrone": coalesce(drone, image.asset->originalFilename match "DJI_*", false)
  }
}`)
