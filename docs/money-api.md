# Money API (`/john/moneyapi`)

Official U.S. pay and contract data for search, list, map, and side-by-side compare. Public UI:

- **Production host:** https://moneyapi.dcldev.com/ (also `/john/moneyapi` on tomvanz.com)
- **Legacy path:** `/john/pay` redirects to `/john/moneyapi`

## Routing (`src/proxy.ts`)

Requests to `moneyapi.dcldev.com` rewrite `/` and `/pay` to `/john/moneyapi`. Paths under `/_next`, `/data`, `/john-pay`, `/maplibre`, `/vendor`, and `/api` pass through unchanged so lazy JSON chunks and static assets load on the dedicated host.

## UI

- **List / Map** toggle with dataset tabs: All, Companies, Execs, Jobs, Unions, Federal, Healthcare, Schools, Politics, Sports, By ZIP, Nonprofits, Contracts, NY / NJ, and **Compare**.
- **Sources** dropdown: human-readable list in `src/components/john-pay/MoneyApiSourcesDisclosure.tsx` (kept in sync with ingested datasets).
- **Integrated pay schedules:** union scales, NY State/Civil Service, USPS, GS, and military base pay appear as **one search row per schedule**; grade/track pickers and step or years-of-service ladders live in the detail panel, loaded from per-schedule JSON under `public/data/john-pay/schedules/`.

## Data pipeline

From the repo root:

```bash
npm run build:john-pay
```

This runs ingest scripts (`scripts/build-john-pay-*.mjs`), builds `src/data/john-pay/` snapshots (including `pay-schedules.json` and `search-unified.json`), validates the search index, emits lazy tab chunks to `public/data/john-pay/`, and runs `scripts/validate-john-pay-display-labels.mts` (no `..` in display labels).

Notable steps:

- **Core:** H-1B LCA, BLS OEWS, SEC ratios/metrics/exec, BEA RPP, nonprofits (ProPublica)
- **NY/NJ:** NYC/MTA/PANYNJ/NJ payroll, NY authorities, NYC prevailing wage, NY State schedules (legacy flat rows empty; integrated schedules in `pay-schedules.json`)
- **Federal batch 2:** Congress, judges, USPS raw rows, BAH, IRS ZIP income, military base pay rows (list collapsed into integrated military schedule)
- **Contracts:** USASpending FY2025 + Checkbook NYC FY2024
- **Sports:** NFL/NBA contracts (slim JSON for search)
- **Dedupe:** `scripts/john-pay-dedupe.mjs` applied when building `search-unified.json`
- **Client:** `public/data/john-pay/manifest.json` points at tab chunks, `all-records.json`, map bundle, and ZIP/sports slim paths

## Verification

```bash
npm run build:john-pay
npm run lint && npm run typecheck && npm test && npm run build
PORT=3040 npm run start
PORT=3040 node scripts/john-pay-verify.mjs
```

Playwright checks desktop and mobile viewports plus `moneyapi.dcldev.com` proxy behavior.

## Touch points (do not confuse with the map site)

- App shell: `src/app/john/moneyapi/page.tsx`, `src/components/john-pay/`
- Types & search logic: `src/lib/john-pay/`
- Do not modify `src/components/john/*`, `/john/flyover`, or `/studio` for Money API work unless the task explicitly requires it.