import {isDroneFileName} from './drone'
import {isFlightLogFileName, type ParsedFlightLog} from './flight-log'
import {type PhotoMeta, readPhotoMetaWithAltitude} from './photo-exif'
import {prepareRouteDisplayFields, type LngLat} from './simplify-route'

export {plausibleTime} from './plausible-time'
export type {PhotoMeta} from './photo-exif'
export {readPhotoMeta, SANITY_IMAGE_EXTRACT} from './photo-exif'

/** Reads EXIF for bulk upload (includes drone altitude when applicable). */
export async function readPhotoMetaFromFile(file: File): Promise<PhotoMeta> {
  return readPhotoMetaWithAltitude(file, file.name)
}

const PHOTO_EXTENSIONS = /\.(jpe?g|png|heic|heif|webp|tiff?)$/i

/** Photos only: by MIME type, or by extension when the browser doesn't report one. */
export function isPhotoFile(file: {name: string; type: string}): boolean {
  return file.type.startsWith('image/') || PHOTO_EXTENSIONS.test(file.name)
}

/** The Photo document created for an uploaded picture. The title is optional and left out when blank. */
export function photoFromUpload(assetId: string, meta: PhotoMeta, title?: string, fileName?: string) {
  const cleanTitle = title?.trim()
  const drone = fileName ? isDroneFileName(fileName) : undefined
  return {
    _type: 'photo' as const,
    ...(cleanTitle ? {title: cleanTitle} : {}),
    image: {_type: 'image' as const, asset: {_type: 'reference' as const, _ref: assetId}},
    ...(meta.lat != null && meta.lng != null
      ? {location: {_type: 'geopoint' as const, lat: meta.lat, lng: meta.lng}}
      : {}),
    ...(meta.takenAt ? {takenAt: meta.takenAt} : {}),
    ...(meta.cameraMake ? {cameraMake: meta.cameraMake} : {}),
    ...(meta.cameraModel ? {cameraModel: meta.cameraModel} : {}),
    ...(drone === true ? {drone: true} : {}),
    ...(drone && meta.altitudeMeters != null ? {altitudeMeters: meta.altitudeMeters} : {}),
  }
}

/** Runs `worker` over `items`, at most `limit` at a time, returning when all are done. */
export async function runPool<T>(items: T[], limit: number, worker: (item: T) => Promise<void>): Promise<void> {
  let next = 0
  const lanes = Array.from({length: Math.min(limit, items.length)}, async () => {
    while (next < items.length) {
      const item = items[next]!
      next += 1
      await worker(item)
    }
  })
  await Promise.all(lanes)
}

// ---- Routes (GPX files) ----

export type Activity = 'bike' | 'hike' | 'run' | 'other'

export const ACTIVITIES: {value: Activity; label: string}[] = [
  {value: 'bike', label: 'Bike'},
  {value: 'hike', label: 'Hike'},
  {value: 'run', label: 'Run'},
  {value: 'other', label: 'Other'},
]

/** GPX routes, by extension (browsers report no useful type for them). */
export function isGpxFile(file: {name: string}): boolean {
  return /\.gpx$/i.test(file.name)
}

/** DJI flight logs by file name (`FlightRecord_*.txt` / `DJIFlightRecord_*.txt`). */
export function isFlightLogFile(file: {name: string}): boolean {
  return isFlightLogFileName(file.name)
}

/** Plain-language reason when a dropped file is not a photo, GPX, or DJI flight log. */
export function bulkUploadSkipNote(file: {name: string; type: string}): string {
  if (/\.txt$/i.test(file.name) && !isFlightLogFileName(file.name)) {
    return "This isn't a DJI flight log. Flight logs are named DJIFlightRecord_….txt, from Files > DJI Fly > FlightRecords."
  }
  return 'Not a photo, GPX route, or DJI flight log.'
}

// ---- Folder / zip ingest ----

export type BulkUploadIngestItem = {
  file: File
  /** Normalized relative path within a folder or zip, or the file name when picked individually. */
  relativePath: string
  /** When true, unsupported paths are counted quietly instead of showing skip rows. */
  fromContainer: boolean
}

export function normalizeBulkUploadPath(relativePath: string): string {
  const cleaned = relativePath.replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\/+/, '')
  return cleaned || 'file'
}

export function bulkUploadBaseName(relativePath: string): string {
  const parts = normalizeBulkUploadPath(relativePath).split('/')
  return parts[parts.length - 1] ?? relativePath
}

/** Zip archives by file name (MIME types vary). */
export function isBulkUploadZipFile(file: {name: string}): boolean {
  return /\.zip$/i.test(file.name)
}

/** Paths to drop when ingesting a DJI Fly FlightRecords folder or zip (not shown as skip rows). */
export function shouldIgnoreBulkUploadPath(relativePath: string): boolean {
  const normalized = normalizeBulkUploadPath(relativePath)
  if (!normalized || normalized.endsWith('/')) return true

  const segments = normalized.split('/')
  const base = segments[segments.length - 1] ?? ''

  if (segments.some((part) => part === '__MACOSX' || part === 'si_cache')) return true
  if (base.startsWith('._') || base === '.DS_Store') return true
  if (base.startsWith('.')) return true
  if (/\.dat$/i.test(base)) return true
  if (!/\.txt$/i.test(base) && /_\d+$/.test(base)) return true

  return false
}

export function isBulkUploadSupportedFile(file: {name: string; type: string}): boolean {
  return isPhotoFile(file) || isGpxFile(file) || isFlightLogFile(file)
}

export type PartitionBulkUploadResult = {
  supported: BulkUploadIngestItem[]
  skippedIndividual: BulkUploadIngestItem[]
  ignoredCount: number
}

export function partitionBulkUploadItems(items: BulkUploadIngestItem[]): PartitionBulkUploadResult {
  const supported: BulkUploadIngestItem[] = []
  const skippedIndividual: BulkUploadIngestItem[] = []
  let ignoredCount = 0

  for (const item of items) {
    const base = bulkUploadBaseName(item.relativePath)
    const fileLike = {name: base, type: item.file.type}

    if (shouldIgnoreBulkUploadPath(item.relativePath)) {
      ignoredCount += 1
      continue
    }
    if (isBulkUploadSupportedFile(fileLike)) {
      supported.push(item)
      continue
    }
    if (item.fromContainer) {
      ignoredCount += 1
    } else {
      skippedIndividual.push(item)
    }
  }

  return {supported, skippedIndividual, ignoredCount}
}

export function formatIgnoredBulkUploadSummary(count: number): string | undefined {
  if (count <= 0) return undefined
  const noun = count === 1 ? 'file' : 'files'
  return `Ignored ${count} other ${noun} from the folder.`
}

function readDirectoryEntries(reader: FileSystemDirectoryReader): Promise<FileSystemEntry[]> {
  return new Promise((resolve, reject) => {
    reader.readEntries(resolve, reject)
  })
}

async function readAllDirectoryEntries(reader: FileSystemDirectoryReader): Promise<FileSystemEntry[]> {
  const all: FileSystemEntry[] = []
  for (;;) {
    const batch = await readDirectoryEntries(reader)
    if (batch.length === 0) break
    all.push(...batch)
  }
  return all
}

async function traverseFileSystemEntry(
  entry: FileSystemEntry,
  prefix: string,
  fromContainer: boolean,
  out: BulkUploadIngestItem[],
): Promise<void> {
  if (entry.isFile) {
    const file = await new Promise<File>((resolve, reject) => {
      ;(entry as FileSystemFileEntry).file(resolve, reject)
    })
    if (isBulkUploadZipFile(file)) {
      const extracted = await extractBulkUploadZipFile(file)
      out.push(...extracted)
      return
    }
    const relativePath = normalizeBulkUploadPath(prefix ? `${prefix}/${file.name}` : file.name)
    out.push({file, relativePath, fromContainer})
    return
  }

  if (entry.isDirectory) {
    const dir = entry as FileSystemDirectoryEntry
    const reader = dir.createReader()
    const children = await readAllDirectoryEntries(reader)
    const nextPrefix = prefix ? `${prefix}/${dir.name}` : dir.name
    for (const child of children) {
      await traverseFileSystemEntry(child, nextPrefix, fromContainer, out)
    }
  }
}

/** Extracts supported files from a zip in the browser (fflate is loaded on demand). */
export async function extractBulkUploadZip(bytes: Uint8Array): Promise<BulkUploadIngestItem[]> {
  const {unzipSync} = await import('fflate')
  const entries = unzipSync(bytes)
  const out: BulkUploadIngestItem[] = []

  for (const [rawPath, data] of Object.entries(entries)) {
    const relativePath = normalizeBulkUploadPath(rawPath)
    if (!relativePath || relativePath.endsWith('/')) continue

    const base = bulkUploadBaseName(relativePath)
    const file = new File([data], base, {type: ''})
    out.push({file, relativePath, fromContainer: true})
  }

  return out
}

export async function extractBulkUploadZipFile(file: File): Promise<BulkUploadIngestItem[]> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  return extractBulkUploadZip(bytes)
}

export function bulkUploadItemsFromFileList(
  fileList: FileList | File[],
  fromContainer: boolean,
): BulkUploadIngestItem[] {
  return Array.from(fileList).map((file) => {
    const fromWebkit = (file as File & {webkitRelativePath?: string}).webkitRelativePath
    const relativePath = normalizeBulkUploadPath(
      fromWebkit && fromWebkit.length > 0 ? fromWebkit : file.name,
    )
    return {file, relativePath, fromContainer}
  })
}

/** Expands zip files in a plain file list; other files pass through. */
export async function expandBulkUploadZipsInList(
  items: BulkUploadIngestItem[],
): Promise<BulkUploadIngestItem[]> {
  const out: BulkUploadIngestItem[] = []
  for (const item of items) {
    if (isBulkUploadZipFile(item.file)) {
      const extracted = await extractBulkUploadZipFile(item.file)
      out.push(...extracted)
    } else {
      out.push(item)
    }
  }
  return out
}

export async function collectBulkUploadFromDataTransfer(
  dataTransfer: DataTransfer,
): Promise<BulkUploadIngestItem[]> {
  const items = dataTransfer.items
  if (items && items.length > 0) {
    const entries: FileSystemEntry[] = []
    for (let i = 0; i < items.length; i++) {
      const entry = items[i]?.webkitGetAsEntry?.()
      if (entry) entries.push(entry)
    }
    if (entries.length > 0) {
      const out: BulkUploadIngestItem[] = []
      const fromContainer = entries.some((entry) => entry.isDirectory)
      for (const entry of entries) {
        await traverseFileSystemEntry(entry, '', fromContainer || entry.isDirectory, out)
      }
      return out
    }
  }

  const fromList = bulkUploadItemsFromFileList(dataTransfer.files, false)
  return expandBulkUploadZipsInList(fromList)
}

/** Flights shorter than this are excluded from bulk upload by default (Tom can opt back in). */
export const SHORT_FLIGHT_UPLOAD_MIN_SECONDS = 60

export function isShortFlightDuration(durationSeconds: number | undefined | null): boolean {
  return (
    typeof durationSeconds === 'number' &&
    Number.isFinite(durationSeconds) &&
    durationSeconds < SHORT_FLIGHT_UPLOAD_MIN_SECONDS
  )
}

/** Undefined means included (photos/routes and normal flights). */
export function countsTowardBulkUpload(includeInUpload: boolean | undefined): boolean {
  return includeInUpload !== false
}

/** Short flights default off the map until opted in; length alone decides (not video/photo segments). */
export function defaultIncludeOnMap(
  durationSeconds: number | undefined | null,
  optedIn?: boolean,
): boolean {
  if (!isShortFlightDuration(durationSeconds)) return true
  return optedIn === true
}

/** A readable title from a file name: "Afternoon_Ride.gpx" becomes "Afternoon Ride". */
export function titleFromFileName(name: string): string {
  return name
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * The activity, when the file says so in plain words ("cycling", "hiking"). Anything else, such as the
 * numeric codes some apps use, is left for the person to choose rather than guessed.
 */
export function guessActivity(type: string | undefined): Activity | undefined {
  if (!type) return undefined
  if (/bik|cycl|ride/i.test(type)) return 'bike'
  if (/run|jog/i.test(type)) return 'run'
  if (/hik|walk|trek/i.test(type)) return 'hike'
  return undefined
}

/** "run" as its own token in a GPX file name (not e.g. brunch). */
export function guessActivityFromFileName(name: string): Activity | undefined {
  const base = name.replace(/\.[^.]+$/, '')
  if (/(?:^|[^a-zA-Z])run(?:[^a-zA-Z]|$)/i.test(base)) return 'run'
  return undefined
}

/** The Route document created for an uploaded GPX: the line, a simplified copy for the map, and its length. */
export function routeFromUpload(
  fileAssetId: string,
  route: {title: string; activity: Activity; coordinates: LngLat[]; startedAt?: string; endedAt?: string},
) {
  const {displayCoordinates, distanceMeters} = prepareRouteDisplayFields(route.coordinates)
  return {
    _type: 'track' as const,
    title: route.title.trim(),
    activity: route.activity,
    file: {_type: 'file' as const, asset: {_type: 'reference' as const, _ref: fileAssetId}},
    route: {type: 'LineString' as const, coordinates: JSON.stringify(route.coordinates)},
    displayCoordinates,
    distanceMeters,
    ...(route.startedAt ? {startedAt: route.startedAt} : {}),
    ...(route.endedAt ? {endedAt: route.endedAt} : {}),
  }
}

/** The Flight document created for an uploaded DJI log. */
export function flightFromUpload(
  fileAssetId: string,
  parsed: ParsedFlightLog & {title: string; sourceFilename?: string},
  includeOnMap = true,
) {
  return {
    _type: 'flight' as const,
    title: parsed.title.trim(),
    includeOnMap,
    log: {_type: 'file' as const, asset: {_type: 'reference' as const, _ref: fileAssetId}},
    displayCoordinates: parsed.displayCoordinates,
    series: parsed.series,
    distanceMeters: parsed.distanceMeters,
    durationSeconds: parsed.durationSeconds,
    maxHeightMeters: parsed.maxHeightMeters,
    aircraft: parsed.aircraft,
    ...(parsed.aircraftSerial ? {aircraftSerial: parsed.aircraftSerial} : {}),
    ...(parsed.startedAt ? {startedAt: parsed.startedAt} : {}),
    ...(parsed.endedAt ? {endedAt: parsed.endedAt} : {}),
    ...(parsed.place ? {place: parsed.place} : {}),
    ...(parsed.home
      ? {home: {_type: 'geopoint' as const, lat: parsed.home.lat, lng: parsed.home.lng}}
      : {}),
    videoSegments: parsed.videoSegments,
    ...(parsed.sourceFilename ? {sourceFilename: parsed.sourceFilename} : {}),
  }
}
