'use client'

import {useCallback, useEffect, useRef, useState} from 'react'
import {Badge, Box, Button, Card, Checkbox, Flex, Spinner, Stack, Text, TextInput} from '@sanity/ui'
import {useClient} from 'sanity'
import {useRouter} from 'sanity/router'
import {
  ACTIVITIES,
  bulkUploadSkipNote,
  collectBulkUploadFromDataTransfer,
  countsTowardBulkUpload,
  defaultIncludeOnMap,
  expandBulkUploadZipsInList,
  flightFromUpload,
  formatIgnoredBulkUploadSummary,
  bulkUploadItemsFromFileList,
  guessActivity,
  isFlightLogFile,
  isShortFlightDuration,
  isGpxFile,
  isPhotoFile,
  partitionBulkUploadItems,
  photoFromUpload,
  plausibleTime,
  readPhotoMetaFromFile,
  routeFromUpload,
  SANITY_IMAGE_EXTRACT,
  runPool,
  type Activity,
  type BulkUploadIngestItem,
  type PhotoMeta,
} from '../../lib/bulk-upload'
import {photoTitleFallback, routeTitleFallback, titleFromCoordinates} from '../../lib/auto-title'
import {autoLinkPhotoById, linkPhotosToFlightDocument} from '../../lib/link-flight-photos'
import {linkPhotosToRouteDocument} from '../../lib/link-route-photos'
import {postReverseGeocodePlace} from '../../lib/reverse-geocode-client'
import {getStudioBearerToken} from '../../lib/studio-token'
import {enrichParseFlightPlace, postParseFlight, type ParseFlightApiResponse} from '../../lib/parse-flight-api'
import {lineLengthMeters} from '../../lib/simplify-route'
import {readGpx} from '../lib/parseGpx'

/** The little the uploader needs from the Studio's connection to Sanity. */
export type UploaderClient = {
  uploadImage: (file: File) => Promise<{_id: string}>
  uploadFile: (file: File) => Promise<{_id: string}>
  /** The id of a photo already using this image, if any. */
  findByAsset: (assetId: string) => Promise<string | null>
  /** The id of a route already using this GPX file, if any. */
  findRouteByAsset: (assetId: string) => Promise<string | null>
  findFlightByAsset: (assetId: string) => Promise<string | null>
  createPhoto: (doc: ReturnType<typeof photoFromUpload>) => Promise<{_id: string}>
  createRoute: (doc: ReturnType<typeof routeFromUpload>) => Promise<{_id: string}>
  createFlight: (doc: ReturnType<typeof flightFromUpload>) => Promise<{_id: string}>
  findFlightBySourceFilename: (name: string) => Promise<string | null>
  linkPhotosToFlight: (
    flightId: string,
    startedAt: string,
    durationSeconds: number,
    options?: {endedAt?: string; aircraft?: string; displayCoordinates?: string},
  ) => Promise<{unlinkedLabels: string[]}>
  autoLinkPhoto: (photoId: string) => Promise<void>
  parseFlightLog: (file: File) => Promise<ParseFlightApiResponse>
  reverseGeocodePlace: (lat: number, lng: number) => Promise<string | undefined>
  linkPhotosToRoute: (
    routeId: string,
    startedAt: string,
    endedAt: string,
    coordinates: [number, number][],
  ) => Promise<{linkedCount: number}>
}

type ParseFlightPayload = ParseFlightApiResponse

type Status =
  | 'reading'
  | 'ready'
  | 'waiting'
  | 'uploading'
  | 'done'
  | 'no-location'
  | 'no-gps'
  | 'duplicate'
  | 'skipped'
  | 'error'

type Row = {
  id: number
  name: string
  kind: 'photo' | 'route' | 'flight'
  status: Status
  note?: string
  docId?: string
  fileAssetId?: string
  /** Photos: a small picture of the file, so the right title goes on the right photo. */
  preview?: string
  /** Photos: what was read from the file (GPS, date taken). */
  meta?: PhotoMeta
  /** Routes: the line and start time read from the GPX. */
  route?: {coordinates: [number, number][]; startedAt?: string; endedAt?: string}
  /** Routes: bike, hike or other. Left empty when the file doesn't say, so it's chosen on purpose. */
  activity?: Activity
  title: string
  flightParse?: ParseFlightPayload
  /** False = visible on the list but omitted from Upload (short flights default off). */
  includeInUpload?: boolean
}

const CONCURRENCY = 3
const PARSE_CONCURRENCY = 1
const METERS_PER_MILE = 1609.344

const STATUS_LABEL: Record<Status, string> = {
  reading: 'Reading',
  ready: 'Ready',
  waiting: 'Waiting',
  uploading: 'Uploading',
  done: 'On the map',
  'no-location': 'Needs a location',
  'no-gps': 'No GPS track',
  duplicate: 'Already uploaded',
  skipped: 'Skipped',
  error: 'Failed',
}

const STATUS_TONE: Record<Status, 'default' | 'positive' | 'caution' | 'critical' | 'primary'> = {
  reading: 'default',
  ready: 'primary',
  waiting: 'default',
  uploading: 'primary',
  done: 'positive',
  'no-location': 'caution',
  'no-gps': 'caution',
  duplicate: 'default',
  skipped: 'default',
  error: 'critical',
}

/** Rows whose details can still be changed or that can still be taken off the list. */
const editable = (row: Row) => row.status === 'ready' || row.status === 'error'

/** What a route still needs before it can be uploaded (photos need nothing). */
function missingDetails(row: Row): string | undefined {
  if (!editable(row)) return undefined
  if (row.kind === 'route') {
    if (!row.title.trim()) return 'Add a title.'
    if (!row.activity) return 'Pick bike, hike or other.'
  }
  if (row.kind === 'flight' && !row.title.trim()) return 'Add a title.'
  return undefined
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`

function flightSummary(parse: ParseFlightPayload) {
  const miles = parse.distanceMeters / METERS_PER_MILE
  const parts = [
    parse.aircraft,
    parse.place,
    parse.durationSeconds ? `${Math.round(parse.durationSeconds / 60)} min` : null,
    miles > 0 ? `${miles.toFixed(1)} mi` : null,
  ].filter(Boolean)
  if (parse.startedAt) {
    parts.unshift(
      new Date(parse.startedAt).toLocaleDateString(undefined, {year: 'numeric', month: 'short', day: 'numeric'}),
    )
  }
  return parts.join(' · ')
}

function routeSummary(route: NonNullable<Row['route']>) {
  const miles = lineLengthMeters(route.coordinates) / METERS_PER_MILE
  const parts = [`${miles.toFixed(1)} mi`]
  if (route.startedAt) {
    parts.push(new Date(route.startedAt).toLocaleDateString(undefined, {year: 'numeric', month: 'short', day: 'numeric'}))
  }
  if (!route.startedAt && !route.endedAt) {
    parts.push('This file has no times, so photos cannot be matched to it automatically.')
  }
  return parts.join(' · ')
}

const FlightIcon = () => (
  <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M4 14l4-2 9-7 2 2-7 9-2 4-3-1 2-3-3 1z" />
  </svg>
)

const RouteIcon = () => (
  <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <circle cx="6" cy="18" r="2" />
    <circle cx="18" cy="6" r="2" />
    <path d="M8 18h6a3 3 0 0 0 0-6h-4a3 3 0 0 1 0-6h6" />
  </svg>
)

/** The Studio tool: hands the screen the Studio's own Sanity connection. */
export function BulkUploadTool() {
  const client = useClient({apiVersion: '2026-01-01'})
  const router = useRouter()
  const uploader: UploaderClient = {
    uploadImage: (file) =>
      client.assets.upload('image', file, {filename: file.name, extract: [...SANITY_IMAGE_EXTRACT]}),
    uploadFile: (file) => client.assets.upload('file', file, {filename: file.name}),
    findByAsset: (assetId) =>
      client.fetch<string | null>(
        `*[_type == "photo" && image.asset._ref == $id][0]._id`,
        {id: assetId},
      ),
    findRouteByAsset: (assetId) =>
      client.fetch<string | null>(
        `*[_type == "track" && file.asset._ref == $id][0]._id`,
        {id: assetId},
      ),
    findFlightByAsset: (assetId) =>
      client.fetch<string | null>(`*[_type == "flight" && log.asset._ref == $id][0]._id`, {id: assetId}),
    findFlightBySourceFilename: (name) =>
      client.fetch<string | null>(`*[_type == "flight" && sourceFilename == $name][0]._id`, {name}),
    createPhoto: (doc) => client.create(doc),
    createRoute: (doc) => client.create(doc),
    createFlight: (doc) => client.create(doc),
    linkPhotosToFlight: (flightId, startedAt, durationSeconds, options) =>
      linkPhotosToFlightDocument(client, flightId, startedAt, durationSeconds, options),
    parseFlightLog: async (file) => {
      const token = await getStudioBearerToken(client)
      if (!token) throw new Error('Sign in to Studio to parse flight logs.')
      const parsed = await postParseFlight(file, token)
      return enrichParseFlightPlace(parsed, (lat, lng) => postReverseGeocodePlace(lat, lng, token))
    },
    reverseGeocodePlace: async (lat, lng) => {
      const token = await getStudioBearerToken(client)
      if (!token) return undefined
      return postReverseGeocodePlace(lat, lng, token)
    },
    linkPhotosToRoute: (routeId, startedAt, endedAt, coordinates) =>
      linkPhotosToRouteDocument(client, routeId, startedAt, endedAt, coordinates),
    autoLinkPhoto: (photoId) => autoLinkPhotoById(client, photoId),
  }
  return (
    <BulkUploadView
      uploader={uploader}
      openDocument={(id, type) => router.navigateIntent('edit', {id, type})}
    />
  )
}

/**
 * Drop in a pile of photos and GPX routes, fill in what's asked (a title if you want one for photos;
 * a title and bike/hike/other for routes), take off any you don't want, then press one button.
 * Nothing is sent to Sanity until that button. Photos are placed from their own GPS data and dated from
 * when they were taken; routes are dated from their start time. Drone photos are spotted from their
 * DJI file names by the site.
 */
export function BulkUploadView({
  uploader,
  openDocument,
}: {
  uploader: UploaderClient
  openDocument: (docId: string, type: 'photo' | 'track' | 'flight') => void
}) {
  const [rows, setRows] = useState<Row[]>([])
  const [running, setRunning] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [ignoredFilesTotal, setIgnoredFilesTotal] = useState(0)
  const [folderPickerSupported, setFolderPickerSupported] = useState(false)
  const nextId = useRef(1)
  const filesById = useRef(new Map<number, File>())
  const picker = useRef<HTMLInputElement | null>(null)
  const folderPicker = useRef<HTMLInputElement | null>(null)
  const previewsById = useRef(new Map<number, string>())
  // The latest rows, for the upload to read what was typed since the last render.
  const rowsRef = useRef<Row[]>([])
  rowsRef.current = rows

  // Give back the preview pictures when the tool closes.
  useEffect(() => {
    const files = filesById.current
    const previews = previewsById.current
    return () => {
      for (const url of previews.values()) URL.revokeObjectURL(url)
      previews.clear()
      files.clear()
    }
  }, [])

  useEffect(() => {
    setFolderPickerSupported('webkitdirectory' in document.createElement('input'))
  }, [])

  const patchRow = useCallback((id: number, patch: Partial<Row>) => {
    setRows((current) => current.map((row) => (row.id === id ? {...row, ...patch} : row)))
  }, [])

  const forget = useCallback((ids: number[]) => {
    for (const id of ids) {
      const url = previewsById.current.get(id)
      if (url) URL.revokeObjectURL(url)
      previewsById.current.delete(id)
      filesById.current.delete(id)
    }
  }, [])

  const processOne = useCallback(
    async (id: number) => {
      const file = filesById.current.get(id)
      const row = rowsRef.current.find((item) => item.id === id)
      if (!file || !row) return
      patchRow(id, {status: 'uploading', note: undefined})
      try {
        if (row.kind === 'flight') {
          if (!row.flightParse || !row.title.trim()) {
            throw new Error('This flight is missing details.')
          }
          const asset = await uploader.uploadFile(file)
          const existing = await uploader.findFlightByAsset(asset._id)
          if (existing) {
            patchRow(id, {status: 'duplicate', docId: existing, note: 'Already on the map.'})
            return
          }
          const doc = await uploader.createFlight(
            flightFromUpload(
              asset._id,
              {
                ...row.flightParse,
                hasGps: !row.flightParse.noMap,
                title: row.title,
                sourceFilename: row.name,
              },
              defaultIncludeOnMap(
                row.flightParse.durationSeconds,
                countsTowardBulkUpload(row.includeInUpload),
              ),
            ),
          )
          let linkNote = ''
          if (row.flightParse.startedAt && row.flightParse.durationSeconds) {
            const {unlinkedLabels} = await uploader.linkPhotosToFlight(
              doc._id,
              row.flightParse.startedAt,
              row.flightParse.durationSeconds,
              {
                endedAt: row.flightParse.endedAt,
                aircraft: row.flightParse.aircraft,
                displayCoordinates: row.flightParse.displayCoordinates,
              },
            )
            if (unlinkedLabels.length > 0) {
              linkNote = ` Could not auto-link: ${unlinkedLabels.slice(0, 5).join(', ')}${unlinkedLabels.length > 5 ? '…' : ''}.`
            }
          }
          if (row.flightParse.noMap) {
            patchRow(id, {
              status: 'no-gps',
              docId: doc._id,
              note: `Saved, but it has no GPS and will not show on the map.${linkNote}`,
            })
          } else {
            patchRow(id, {status: 'done', docId: doc._id, note: linkNote || undefined})
          }
          return
        }

        if (row.kind === 'route') {
          if (!row.route || !row.activity || !row.title.trim()) throw new Error('This route is missing details.')
          const asset = await uploader.uploadFile(file)
          // The same GPX uploaded twice gives back the same file: don't make a second route for it.
          const existing = await uploader.findRouteByAsset(asset._id)
          if (existing) {
            patchRow(id, {status: 'duplicate', docId: existing, note: 'Already on the map.'})
            return
          }
          const doc = await uploader.createRoute(
            routeFromUpload(asset._id, {
              title: row.title,
              activity: row.activity,
              coordinates: row.route.coordinates,
              startedAt: row.route.startedAt,
              endedAt: row.route.endedAt,
            }),
          )
          if (row.route.startedAt && row.route.endedAt) {
            await uploader.linkPhotosToRoute(
              doc._id,
              row.route.startedAt,
              row.route.endedAt,
              row.route.coordinates,
            )
          }
          patchRow(id, {status: 'done', docId: doc._id})
          return
        }

        const meta = row.meta ?? {}
        const asset = await uploader.uploadImage(file)

        // Uploading the same photo twice gives back the same asset: don't make a second photo for it.
        const existing = await uploader.findByAsset(asset._id)
        if (existing) {
          patchRow(id, {status: 'duplicate', docId: existing, note: 'Already on the map.'})
          return
        }

        const doc = await uploader.createPhoto(photoFromUpload(asset._id, meta, row.title, file.name))
        await uploader.autoLinkPhoto(doc._id)
        if (meta.lat == null) {
          patchRow(id, {
            status: 'no-location',
            docId: doc._id,
            note: 'No GPS in this photo. Open it and drop a pin, or it won’t show on the map.',
          })
        } else {
          patchRow(id, {status: 'done', docId: doc._id})
        }
      } catch (error) {
        patchRow(id, {status: 'error', note: error instanceof Error ? error.message : 'Upload failed.'})
      }
    },
    [uploader, patchRow],
  )

  const uploadIds = useCallback(
    async (ids: number[]) => {
      setRunning(true)
      setRows((current) => current.map((row) => (ids.includes(row.id) ? {...row, status: 'waiting', note: undefined} : row)))
      await runPool(ids, CONCURRENCY, processOne)
      setRunning(false)
    },
    [processOne],
  )

  const ingestItems = useCallback(
    (items: BulkUploadIngestItem[]) => {
      const {supported, skippedIndividual, ignoredCount} = partitionBulkUploadItems(items)
      if (ignoredCount > 0) {
        setIgnoredFilesTotal((count) => count + ignoredCount)
      }

      const added: Row[] = []
      const photos: {id: number; file: File}[] = []
      const routes: {id: number; file: File}[] = []
      const flights: {id: number; file: File}[] = []
      for (const item of skippedIndividual) {
        const file = item.file
        added.push({
          id: nextId.current++,
          name: file.name,
          kind: 'photo',
          status: 'skipped',
          note: bulkUploadSkipNote(file),
          title: '',
        })
      }
      for (const {file} of supported) {
        const id = nextId.current++
        if (isGpxFile(file)) {
          filesById.current.set(id, file)
          added.push({id, name: file.name, kind: 'route', status: 'reading', title: ''})
          routes.push({id, file})
        } else if (isFlightLogFile(file)) {
          filesById.current.set(id, file)
          added.push({id, name: file.name, kind: 'flight', status: 'reading', title: ''})
          flights.push({id, file})
        } else if (isPhotoFile(file)) {
          filesById.current.set(id, file)
          const preview = URL.createObjectURL(file)
          previewsById.current.set(id, preview)
          added.push({id, name: file.name, kind: 'photo', status: 'reading', preview, title: ''})
          photos.push({id, file})
        }
      }
      setRows((current) => [...current, ...added])

      // Reading the file happens here, before anything is uploaded, so anything missing shows up early.
      for (const {id, file} of photos) {
        void readPhotoMetaFromFile(file).then(async (meta) => {
          const fallback = photoTitleFallback(file.name)
          let title = fallback
          if (meta.lat != null && meta.lng != null) {
            title = await titleFromCoordinates(meta.lat, meta.lng, uploader.reverseGeocodePlace, fallback)
          }
          patchRow(id, {
            status: 'ready',
            meta,
            title,
            note: meta.lat == null ? 'No GPS in this photo. You’ll need to drop a pin after uploading.' : undefined,
          })
        })
      }
      void runPool(flights, PARSE_CONCURRENCY, async ({id, file}) => {
        try {
          const duplicate = await uploader.findFlightBySourceFilename(file.name)
          if (duplicate) {
            patchRow(id, {status: 'duplicate', docId: duplicate, note: 'A flight with this file name is already on the map.'})
            forget([id])
            return
          }
          const parsed = await uploader.parseFlightLog(file)
          const short = isShortFlightDuration(parsed.durationSeconds)
          patchRow(id, {
            status: 'ready',
            flightParse: parsed,
            title: parsed.defaultTitle,
            includeInUpload: short ? false : true,
            note: [
              flightSummary(parsed),
              parsed.noMap ? 'No GPS in this log — it will not appear on the map.' : undefined,
            ]
              .filter(Boolean)
              .join(' '),
          })
        } catch (error: unknown) {
          forget([id])
          patchRow(id, {
            status: 'error',
            note: error instanceof Error ? error.message : 'Could not read that flight log.',
          })
        }
      })
      for (const {id, file} of routes) {
        void file
          .text()
          .then(async (text) => {
            const gpx = readGpx(text)
            const route = {
              coordinates: gpx.coordinates,
              startedAt: plausibleTime(gpx.time ? new Date(gpx.time) : null),
              endedAt: plausibleTime(gpx.endTime ? new Date(gpx.endTime) : null),
            }
            const fallback = routeTitleFallback(gpx.name, file.name)
            let title = fallback
            const start = gpx.coordinates[0]
            if (start) {
              const [lng, lat] = start
              title = await titleFromCoordinates(lat, lng, uploader.reverseGeocodePlace, fallback)
            }
            patchRow(id, {
              status: 'ready',
              route,
              activity: guessActivity(gpx.type),
              title,
              note: routeSummary(route),
            })
          })
          .catch((error: unknown) => {
            forget([id])
            patchRow(id, {
              status: 'skipped',
              note: error instanceof Error ? error.message : 'Couldn’t read that GPX.',
            })
          })
      }
    },
    [patchRow, forget, uploader],
  )

  const addFilesFromPicker = useCallback(
    async (list: FileList | File[], fromContainer: boolean) => {
      let items = bulkUploadItemsFromFileList(list, fromContainer)
      items = await expandBulkUploadZipsInList(items)
      ingestItems(items)
    },
    [ingestItems],
  )

  const counts = rows.reduce(
    (acc, row) => ({...acc, [row.status]: (acc[row.status] ?? 0) + 1}),
    {} as Partial<Record<Status, number>>,
  )
  const ready = rows.filter((row) => row.status === 'ready')
  const complete = ready.filter((row) => !missingDetails(row) && countsTowardBulkUpload(row.includeInUpload))
  const excludedShort = ready.filter(
    (row) => row.kind === 'flight' && isShortFlightDuration(row.flightParse?.durationSeconds) && !countsTowardBulkUpload(row.includeInUpload),
  ).length
  const incomplete = ready.length - complete.length
  const reading = rows.some((row) => row.status === 'reading')
  const failed = rows.filter((row) => row.status === 'error').map((row) => row.id)
  const sent = rows.filter((row) => ['done', 'no-location', 'no-gps', 'duplicate', 'error'].includes(row.status)).length
  const inFlight = rows.filter((row) => row.status === 'waiting' || row.status === 'uploading').length
  const photoCount = complete.filter((row) => row.kind === 'photo').length
  const routeCount = complete.filter((row) => row.kind === 'route').length
  const flightCount = complete.filter((row) => row.kind === 'flight').length
  const uploadLabel =
    complete.length === 0
      ? 'Upload'
      : `Upload ${[
          photoCount ? plural(photoCount, 'photo') : '',
          routeCount ? plural(routeCount, 'route') : '',
          flightCount ? plural(flightCount, 'flight') : '',
        ]
          .filter(Boolean)
          .join(' and ')}`

  return (
    <Box padding={4} style={{maxWidth: 760, margin: '0 auto'}}>
      <Stack gap={4}>
        <Stack gap={2}>
          <Text size={3} weight="bold">
            Bulk upload
          </Text>
        </Stack>

        <Card border radius={2} padding={4}>
          <Stack gap={4}>
            <Text size={1} weight="semibold">
              What to upload
            </Text>
            <Stack gap={4}>
              <Stack gap={2}>
                <Text size={1} weight="medium">
                  Photos
                </Text>
                <Text size={1} muted>
                  Drone and phone photos. They link to their flight automatically.
                </Text>
              </Stack>
              <Stack gap={2}>
                <Text size={1} weight="medium">
                  Flight logs
                </Text>
                <Text size={1} muted>
                  DJI Fly files like DJIFlightRecord_2026-05-14_[10-32-07].txt.
                </Text>
                <Stack gap={4}>
                  <Stack gap={2}>
                    <Text size={1} weight="bold">
                      On your phone:
                    </Text>
                    <Flex align="flex-start" gap={2}>
                      <Text size={1} weight="bold" style={{width: '1.25rem', flexShrink: 0}}>
                        1
                      </Text>
                      <Text size={1} muted>
                        Tap the box below.
                      </Text>
                    </Flex>
                    <Flex align="flex-start" gap={2}>
                      <Text size={1} weight="bold" style={{width: '1.25rem', flexShrink: 0}}>
                        2
                      </Text>
                      <Text size={1} muted>
                        Browse {'>'} On My iPhone {'>'} DJI Fly {'>'} FlightRecords (not Logs).
                      </Text>
                    </Flex>
                    <Flex align="flex-start" gap={2}>
                      <Text size={1} weight="bold" style={{width: '1.25rem', flexShrink: 0}}>
                        3
                      </Text>
                      <Text size={1} muted>
                        Tap Select, pick the flights, tap Open.
                      </Text>
                    </Flex>
                  </Stack>
                  <Stack gap={2}>
                    <Text size={1} weight="bold">
                      On a computer:
                    </Text>
                    <Flex align="flex-start" gap={2}>
                      <Text size={1} weight="bold" style={{width: '1.25rem', flexShrink: 0}}>
                        1
                      </Text>
                      <Text size={1} muted>
                        On your iPhone, copy the files from Files {'>'} On My iPhone {'>'} DJI Fly {'>'} FlightRecords
                        to your computer (AirDrop or email).
                      </Text>
                    </Flex>
                    <Flex align="flex-start" gap={2}>
                      <Text size={1} weight="bold" style={{width: '1.25rem', flexShrink: 0}}>
                        2
                      </Text>
                      <Text size={1} muted>
                        Drop the whole FlightRecords folder here, or a zip of it.
                      </Text>
                    </Flex>
                  </Stack>
                  <Text size={1} muted>
                    Flights under 1 minute start unchecked. Other .txt files are ignored.
                  </Text>
                </Stack>
              </Stack>
              <Stack gap={2}>
                <Text size={1} weight="medium">
                  Routes
                </Text>
                <Text size={1} muted>
                  GPX files for bike rides and hikes. Each needs a title and bike, hike, or other.
                </Text>
              </Stack>
            </Stack>
          </Stack>
        </Card>

        <Card
          padding={5}
          radius={3}
          tone={dragging ? 'primary' : 'default'}
          border
          style={{borderStyle: 'dashed', textAlign: 'center', cursor: 'pointer'}}
          onDragOver={(event: React.DragEvent) => {
            event.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event: React.DragEvent) => {
            event.preventDefault()
            setDragging(false)
            void collectBulkUploadFromDataTransfer(event.dataTransfer).then(ingestItems)
          }}
          onClick={() => picker.current?.click()}
        >
          <Stack gap={3}>
            <Text size={2} weight="medium">
              Drop photos, GPX routes, and DJI flight logs here
            </Text>
            <Text size={1} muted>
              Tap or click to choose files
              {folderPickerSupported ? ' · or choose a folder' : ''}
            </Text>
            {folderPickerSupported ? (
              <Button
                text="Choose folder"
                mode="ghost"
                fontSize={1}
                onClick={(event) => {
                  event.stopPropagation()
                  folderPicker.current?.click()
                }}
              />
            ) : null}
          </Stack>
          <input
            ref={picker}
            type="file"
            accept="image/*,.gpx,application/gpx+xml,.txt,text/plain,.zip,application/zip"
            multiple
            hidden
            onChange={(event) => {
              if (event.target.files && event.target.files.length > 0) {
                void addFilesFromPicker(event.target.files, false)
              }
              event.target.value = ''
            }}
          />
          <input
            ref={folderPicker}
            type="file"
            accept="image/*,.gpx,application/gpx+xml,.txt,text/plain,.zip,application/zip"
            multiple
            hidden
            {...({webkitdirectory: '', directory: ''} as React.InputHTMLAttributes<HTMLInputElement>)}
            onChange={(event) => {
              if (event.target.files && event.target.files.length > 0) {
                void addFilesFromPicker(event.target.files, true)
              }
              event.target.value = ''
            }}
          />
        </Card>

        {formatIgnoredBulkUploadSummary(ignoredFilesTotal) ? (
          <Text size={1} muted>
            {formatIgnoredBulkUploadSummary(ignoredFilesTotal)}
          </Text>
        ) : null}

        {rows.length > 0 ? (
          <Stack gap={3}>
            <Flex align="center" justify="space-between" gap={3} wrap="wrap">
              <Flex align="center" gap={2} style={{minWidth: 0, flex: '1 1 12rem'}}>
                {running || reading ? <Spinner muted /> : null}
                <Text size={1} muted>
                  {running ? `${sent} of ${sent + inFlight} uploaded` : `${complete.length} ready to upload`}
                  {!running && excludedShort ? ` · ${excludedShort} short flight${excludedShort === 1 ? '' : 's'} excluded` : ''}
                  {!running && incomplete ? ` · ${incomplete} need details` : ''}
                  {counts['no-location'] ? ` · ${counts['no-location']} need a location` : ''}
                  {counts.duplicate ? ` · ${counts.duplicate} already uploaded` : ''}
                  {counts.error ? ` · ${counts.error} failed` : ''}
                </Text>
              </Flex>
              <Flex gap={2} wrap="wrap">
                {failed.length > 0 && !running ? (
                  <Button text="Retry failed" mode="ghost" tone="critical" fontSize={1} onClick={() => void uploadIds(failed)} />
                ) : null}
                {!running ? (
                  <Button
                    text="Clear list"
                    mode="bleed"
                    fontSize={1}
                    onClick={() => {
                      forget(rows.map((row) => row.id))
                      setRows([])
                      setIgnoredFilesTotal(0)
                    }}
                  />
                ) : null}
                <Button
                  text={uploadLabel}
                  tone="positive"
                  fontSize={1}
                  disabled={running || reading || incomplete > 0 || complete.length === 0}
                  onClick={() => void uploadIds(complete.map((row) => row.id))}
                />
              </Flex>
            </Flex>

            <Card border radius={2} overflow="hidden">
              <Stack>
                {rows.map((row, index) => {
                  const missing = missingDetails(row)
                  const badge: Status | 'needs-details' = row.status === 'ready' && missing ? 'needs-details' : row.status
                  return (
                    <Card key={row.id} padding={3} borderTop={index > 0} tone="default">
                      <Flex align="flex-start" gap={3} wrap="wrap">
                        {row.kind === 'flight' ? (
                          <Flex
                            align="center"
                            justify="center"
                            aria-hidden
                            style={{width: 56, height: 56, borderRadius: 3, flexShrink: 0, background: 'rgba(217,119,6,0.15)'}}
                          >
                            <FlightIcon />
                          </Flex>
                        ) : row.kind === 'route' ? (
                          <Flex
                            align="center"
                            justify="center"
                            aria-hidden
                            style={{width: 56, height: 56, borderRadius: 3, flexShrink: 0, background: 'rgba(128,128,128,0.15)'}}
                          >
                            <RouteIcon />
                          </Flex>
                        ) : row.preview ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={row.preview}
                            alt=""
                            style={{width: 56, height: 56, objectFit: 'cover', borderRadius: 3, flexShrink: 0}}
                          />
                        ) : null}
                        <Stack gap={2} style={{minWidth: 0, flex: 1}}>
                          <Text size={1} muted textOverflow="ellipsis">
                            {row.name}
                          </Text>
                          {editable(row) ? (
                            <TextInput
                              fontSize={1}
                              padding={2}
                              placeholder={row.kind === 'photo' ? 'Title (optional)' : 'Title'}
                              aria-label={`Title for ${row.name}`}
                              value={row.title}
                              onChange={(event) => patchRow(row.id, {title: event.currentTarget.value})}
                            />
                          ) : row.title ? (
                            <Text size={1} weight="medium" textOverflow="ellipsis">
                              {row.title}
                            </Text>
                          ) : null}
                          {row.kind === 'flight' &&
                          isShortFlightDuration(row.flightParse?.durationSeconds) &&
                          editable(row) ? (
                            <Flex align="center" gap={2}>
                              <Checkbox
                                checked={countsTowardBulkUpload(row.includeInUpload)}
                                onChange={() =>
                                  patchRow(row.id, {includeInUpload: !countsTowardBulkUpload(row.includeInUpload)})
                                }
                              />
                              <Text size={1}>Include in upload</Text>
                            </Flex>
                          ) : null}
                          {row.kind === 'route' && row.route && editable(row) ? (
                            <Flex gap={1} wrap="wrap" role="group" aria-label={`Activity for ${row.name}`}>
                              {ACTIVITIES.map((activity) => (
                                <Button
                                  key={activity.value}
                                  text={activity.label}
                                  fontSize={1}
                                  padding={2}
                                  mode={row.activity === activity.value ? 'default' : 'ghost'}
                                  tone={row.activity === activity.value ? 'primary' : 'default'}
                                  aria-pressed={row.activity === activity.value}
                                  onClick={() => patchRow(row.id, {activity: activity.value})}
                                />
                              ))}
                            </Flex>
                          ) : null}
                          {row.note || missing ? (
                            <Text size={1} muted>
                              {[row.note, missing].filter(Boolean).join(' ')}
                            </Text>
                          ) : null}
                        </Stack>
                        <Flex align="center" gap={2} wrap="wrap" style={{flexShrink: 0, minWidth: 0}}>
                          {editable(row) ? (
                            <Button
                              text="Remove"
                              mode="bleed"
                              tone="critical"
                              fontSize={1}
                              padding={2}
                              onClick={() => {
                                forget([row.id])
                                setRows((current) => current.filter((item) => item.id !== row.id))
                              }}
                            />
                          ) : null}
                          {row.docId &&
                          (row.status === 'no-location' || row.status === 'no-gps' || row.status === 'duplicate') ? (
                            <Button
                              text="Open"
                              mode="ghost"
                              fontSize={1}
                              padding={2}
                              onClick={() =>
                                openDocument(
                                  row.docId!,
                                  row.kind === 'route' ? 'track' : row.kind === 'flight' ? 'flight' : 'photo',
                                )
                              }
                            />
                          ) : null}
                          {row.kind === 'flight' &&
                          isShortFlightDuration(row.flightParse?.durationSeconds) &&
                          row.status === 'ready' ? (
                            <Badge tone="caution" fontSize={0}>
                              Short flight (under 1 min)
                            </Badge>
                          ) : null}
                          <Badge tone={badge === 'needs-details' ? 'caution' : STATUS_TONE[badge]} fontSize={0}>
                            {badge === 'needs-details' ? 'Needs details' : STATUS_LABEL[badge]}
                          </Badge>
                        </Flex>
                      </Flex>
                    </Card>
                  )
                })}
              </Stack>
            </Card>
          </Stack>
        ) : null}
      </Stack>
    </Box>
  )
}
