# AGENTS.md — tomvanz

Personal site for Tom Vanz (tomvanz.com): MapLibre map of trips, pins and GPX tracks at `/` (and `/map`, which carries shared-link query strings), the Video compressor (Drone) at `/droneclips`, embedded Sanity Studio at `/studio`, and the Money API at `/john/moneyapi` (also served on `moneyapi.dcldev.com` via `src/proxy.ts`).

## Stack (`package.json`)

Next.js 16.4 App Router, React 19.3, Tailwind 4, maplibre-gl ^6.15, exifr (photo EXIF), Sanity ^6.20 + next-sanity ^13 + @sanity/ui.

This Next.js version has breaking changes; check `node_modules/next/dist/docs` before using APIs.

## Layout

- `src/app/(site)/` map site; `src/app/studio/` embedded Studio; `src/app/john/moneyapi/` Money API
- `src/components/`, `src/lib/` (`src/components/john-pay/`, `src/lib/john-pay/` for Money API only — not `src/components/john/` flyover UI)
- `src/sanity/` schemaTypes, structure
- `scripts/copy-maplibre-worker.mjs` runs before dev and build
- `scripts/build-john-pay-*.mjs` ingest and emit Money API JSON; `docs/money-api.md` describes the pipeline

## Commands

From the repo root: `npm install && npm run dev`; `npm run build`; `npm run lint`; `npm run typegen` after schema or GROQ query changes. After Money API ingest or search changes: `npm run build:john-pay` (includes search validation, client chunks, and display-label validation).

## Content

Sanity project and dataset come from `NEXT_PUBLIC_SANITY_PROJECT_ID` and `NEXT_PUBLIC_SANITY_DATASET` (`src/lib/sanity/env.ts`, defaulting to `lee2r8sa` / `production`). `SANITY_API_READ_TOKEN` is optional. Drafts never show on the map.

## Gotchas

- Sanity reads go through `src/lib/sanity/load.ts`: cached 60s, timeout + one retry, and guarded so a Sanity outage can't break the site (a build with Sanity down still succeeds with an empty map and a notice; a failed refresh keeps the last good homepage). `/` is a pre-built page with `revalidate = 60`. Studio edits show within ~1 min. Don't add uncached or unguarded Sanity fetches to the layout or `/`. Point uptime monitors at `/api/health` (never touches Sanity).

- GPX routes are stored as JSON text, not geopoint arrays.
- Content model: **Photo** (`photo`: image, title, location, note, takenAt, optional `flight` reference, drone, plus a hidden `legacyId`), **Route** (`track`), and **Flight** (`flight`). There is no separate pin type. `legacyId` holds the id an old pin had before the 2026-11 conversion, so shared links made with it still open the photo (`src/lib/shared-item.ts`). Flights use shared links `?flight=`.
- **Flight** documents store the original DJI `.txt` log, simplified `displayCoordinates` for the map (same JSON encoding as routes), and hidden `series` telemetry JSON for the altitude chart (~1 Hz: `t,lng,lat,height,speed,heading,gimbalPitch,battery,mode`). Distance is always from the decoded GPS track, never the log header. `series` is not in `mapQuery`; the card loads it from `/api/flight/[id]`. See field docs in `src/sanity/schemaTypes/flight.ts`.
- Drone photos are detected from `DJI_*` file names (`src/lib/drone.ts`), with a manual override switch in the Studio.
- Studio opens on **Hub**, where **Add to the map** accepts photos, GPX routes, and DJI flight logs (`FlightRecord_*.txt` / `DJIFlightRecord_*.txt`). Flight logs are parsed via `POST /api/parse-flight` (multipart file, no Sanity asset until Upload) while rows are prepared; the log file uploads on confirm like GPX. Requires a signed-in Studio user; v13+ logs need `DJI_API_KEY` on the server only — never `NEXT_PUBLIC_` or client code. Photos link via `takenAt` or DJI filename timestamps (±5s / +15s window).
- Tom's photos and routes are synced one way to Bannquet; see `docs/bannquet-sync.md` before changing the `photo` or `track` schema.
- Track colors come from the activity field: bike blue, hike green.
- 3D flyover: with the map tilted past 20° and terrain on, flights draw as tubes floating at their real altitude (a three.js custom layer, `src/components/flyover/`, loaded on demand; altitude = terrain at takeoff + exaggeration × height above takeoff, never under the ground). Tracks come thinned from `/api/flights/tracks`. The replay (`src/lib/flyover/replay-controller.ts`) drives the marker, the follow camera and the profile cursors; the 2D lines are untouched. Flight paths use one accent color (`src/lib/flight-color.ts`).
- Search (`src/lib/map-search.ts`): lifts dates, distances and orderings ("last summer", "over 20 miles", "longest") out of the text, then every other word must match a title, note, place, type, pilot, drone or date (synonyms and typos included), best match first. States, boroughs and areas come from GPS, not Sanity: `src/lib/place-regions.ts` adds `regions` on the server in `loadMapData` (never import it in client code: it carries a county map).
- Flight and route badges (`src/lib/line-badges.ts`, `src/components/line-badge-marker.ts`): a line under 44px on screen shows as a round badge, and close badges merge into one with a count. They are smaller while photos are on the map. Choosing Flights or Routes also fits the map to them, ignoring a few very distant ones.
- Map filters (`src/lib/map-filters.ts`): every pill belongs to the ground world (Ground photos, bike, hike, other) or the aerial world (Aerial photos, Flights). Once one is chosen the other world's pills are greyed out, and the world also limits the photos shown. Change filters only through `toggleGroup` / `toggleKind` / `toggleAircraft` so that stays true.

## Money API

- Routes: `/john/moneyapi` (canonical UI), `/john/pay` → redirect; `moneyapi.dcldev.com` rewrites `/` to Money API in `src/proxy.ts` with passthrough for `/data`, `/john-pay`, and `/_next`.
- Data: `src/data/john-pay/` build artifacts; browser loads `public/data/john-pay/manifest.json` and lazy tab chunks. Full pay schedule matrices live in `public/data/john-pay/schedules/*.json`.
- Search index dedupes list rows (`scripts/john-pay-dedupe.mjs`). Pay schedules (FDNY, UPS, UAW, PEF/CSEA/Trooper, OPM GS 2026, military, USPS, NYPD/DSNY) are **one unified search row each** with ladders in `PayScheduleDetail`.
- Update the Sources dropdown (`MoneyApiSourcesDisclosure.tsx`) when adding datasets or changing vintages. Keep `build-john-pay-search-index.mjs` `sources` metadata aligned.
- Smoke: `PORT=3040 node scripts/john-pay-verify.mjs` after UI or data changes.

## Repo facts

- Single Next.js app at the repository root; run all npm commands from `/`.
- Vercel builds a preview for each PR; PRs are squash-merged into `main` (README).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
