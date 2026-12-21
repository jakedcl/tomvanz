# tomvanz.com

Repo: https://github.com/jakedcl/tomvanz

Personal site for Tom Vanz: a Next.js app at the repository root.

**Live**

- Home (opens the map): https://tomvanz.com/
- Map: https://tomvanz.com/map
- Money API (official pay & contract search): https://moneyapi.dcldev.com/ (same app at https://tomvanz.com/john/moneyapi)
- Video compressor (runs in the browser; files stay on your device): https://tomvanz.com/droneclips
- Studio: https://tomvanz.com/studio

The video compressor offers three quality levels — **Low** (720p, quick sharing), **Medium** (1080p, default), and **High** (full resolution for archiving, HEVC when the browser supports it). Drop a whole camera folder to compress videos, pass photos, sidecars, and DNG (RAW) files through unchanged on every mode, and download one zip that preserves the folder layout.

## Local setup

```bash
npm install && npm run dev
```

- Home: http://localhost:3000/
- Map: http://localhost:3000/map
- Video compressor: http://localhost:3000/droneclips
- Studio: http://localhost:3000/studio

Copy `.env.example` to `.env.local` if you want a Sanity read token. Project id and dataset use the public defaults in the repo.

Other commands:

```bash
npm run build
npm run lint
npm run typecheck
npm test
```

## Editing content

Content is edited in the embedded Sanity Studio at `/studio`. Add editors as **Editor** in [sanity.io/manage](https://www.sanity.io/manage). Published documents appear on the site; drafts do not.

## Money API

The Money API is a dataset browser inside the same Next.js app. It serves pre-built JSON from `public/data/john-pay/` (lazy tab chunks + per-schedule detail files) and ingested snapshots under `src/data/john-pay/`. Rebuild data after changing ingest or search:

```bash
npm run build:john-pay
```

`moneyapi.dcldev.com` is wired through `src/proxy.ts` to `/john/moneyapi` while static assets and `/data/john-pay/*` pass through on that host. Tabs cover companies, jobs, unions, federal and military pay, NY/NJ payroll, ZIP income, healthcare, schools, politics, sports contracts, nonprofits, federal/NYC contracts, and a Compare view. Union and civil-service pay schedules use **one list row per official schedule** with full step ladders in the detail panel.

Maintainer notes: [docs/money-api.md](docs/money-api.md).

## Contributing

Fork or branch from `main`, make your changes, and open a pull request against `main`. PRs are squash-merged. Vercel builds a preview deployment for each PR.
