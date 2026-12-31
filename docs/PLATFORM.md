# Stack, deploy and the site

Moved out of CLAUDE.md on 4 Dec 2026 (read on demand: grep for what you touch).

## Stack

React 19 + @react-three/fiber 9 + drei + postprocessing, three 0.172,
Web Audio (procedural music and SFX, no audio library), zustand (state),
the UI's own `AnimatePresence` (`ui/Presence.tsx`; the fades run on the Web Animations API, `ui/Animated.tsx`), Vite 6, TypeScript strict. Fonts (Ultra, Big Shoulders; Lobster for the logo) are self-hosted from `public/fonts/` (OFL, Ultra Apache 2.0); the game makes no
third-party request at runtime. `vite build --mode portal` (`build:portal`) is the same game with `base: './'` for web portals. Deployed on Vercel at **https://scoaster.com** (www.scoaster.com redirects there; https://shooter-coaster.vercel.app also still serves it).
A merge to `main` is **not** live at once: `deploy.yml` (`scripts/deploy.cjs`) ships main's head, started by the control center's autopilot
once a day after 05:00 UTC and at once while the deploy check's `agent:prod-broken` issue is open (a green `main` only; a red nightly or
red `main` waits), or by Alex (Deploy now). Vercel builds no
push itself (`git.deploymentEnabled` in `vercel.json`: Standard build minutes are billed) — verification happens in CI. `vercel.json` rewrites only
the `/go/<campaign>` landing paths to the game; any other unknown path gets `public/404.html` with a real 404,
and it sets the security headers, a year's `immutable` cache on Vite's hashed `/assets/*` (so nothing unhashed goes in
`public/assets/`) and `no-cache` on `/sw.js`; `scripts/vercelRoutes.mjs` models the routing and headers, which `scripts/site.test.ts` checks (with the share card, manifest and icons) and `e2e/prod-check.mjs` holds the live site to. `index.html` carries
the SEO head (meta, share card, `site.webmanifest`, `["VideoGame", "WebApplication"]` JSON-LD; the checklist and its sources are `docs/marketing/SEO.md`) and a visually hidden `#about` section
(outside `#root`, so it survives React's mount) that crawlers and screen readers read (the portal build drops the share-card tags, the manifest and the JSON-LD, keeps `#about`);
`src/app/indexHtml.test.ts` checks the JSON-LD, the one `h1`, that it names every level and that the poster's logo is `TitleLogo`'s still markup. Before any JS, `index.html` paints the **poster** (#376): `#poster`, the title scene's still (`public/poster/title-{landscape,portrait}.avif`, from `npm run og`; the WebP beside each is for browsers without AVIF) under the title's logo (inline SVG) and a PLAY placeholder, its still (first, at high priority) and fonts preloaded (#3247); it sits over the canvas and under the UI, the title screen lays its logo exactly over the poster's (`src/app/poster.ts` `handPosterToUi`), and `GameCanvas` fades it out once the canvas has drawn two frames and the level chunk has arrived (at most 2.5 s more; its evaluation is one long task, kept under the poster, #597) (`dismissPoster`). The title step of the smoke checks it with JS off (`poster.png`) and shoots the cold load until the live scene shows: no blank frame. **Installable, offline** (#999): the build writes `dist/sw.js` (`src/sw/sw.ts` bundled by the `serviceWorker()` plugin in `vite.config.ts`, under a first line listing every file it precaches, `scripts/swPrecache.mjs`): every hashed bundle, the page, poster, fonts, icons and manifest, cache-first; the page network-first, so an online load always runs the deployed build; never `/api/*`. The level select's pictures (`/worlds/*.webp`) aren't precached: the first level select opened online saves all ten in a cache of their own, `world-stills`, which outlives deploys (`src/sw/worldStills.ts`, #2264); the worker takes them network-first, that copy offline. `main.tsx` registers it (a dynamic import on `load`, folded into the entry chunk by `experimentalMinChunkSize`) only where `serviceWorkerEnabled` says: scoaster.com's own build, or `?sw=1` (prod-check's `offline` check); never dev, `vite preview`, CI, `?e2e=1` alone or the portal build (`scripts/portal/rules.mjs` fails a zip with one). The browser's install offer (`beforeinstallprompt`, `src/app/installPrompt.ts`) shows as Install in the title's Settings. Scores and the Daily Run are saved in the browser; the one
backend is the **online leaderboard** (#365): `api/leaderboard.ts`, a Vercel Function, keeps the campaign's top 10 per level in Alex's own Supabase project
(`SUPABASE_URL` + `SUPABASE_SECRET_KEY`, Production env vars he sets; setup, restore and the table in `docs/LEADERBOARD.md`). Only scoaster.com's own build calls it
(never dev, `vite preview`, CI, the portal build or `?e2e=1`); without the env vars, a paused project or any error it answers 503 and the game keeps the local board.
**Player telemetry** (#373, `docs/TELEMETRY.md`): `src/telemetry/` sends one `sendBeacon` per page load to `api/telemetry.ts` (same Supabase project, table
`telemetry_reports`) when the tab is first hidden: deduped errors, WebGL context losses, per-level median / p95 frame ms with quality and dpr, device class;
no ids. It shares the Web Analytics gate below. `GET /api/telemetry` is the last 24 h aggregated, which the status page and the watchdog read (`scripts/playerTelemetry.cjs`).
Vercel Web Analytics (`@vercel/analytics`: page views, plus the `level_start` /
`level_complete` / `level_quit` custom events mapped from game-store phase changes in
`src/app/analyticsEvents.ts`, `level_abandon` on `pagehide` mid-run (`createRunEvents`, #1208) or at once when the run breaks (a failed chunk, a lost WebGL context, an uncaught error, #2986), `ride_smoothness` with a finished campaign ride (its p95 frame time as a bucket, from telemetry's recorder, `rideP95Ms`, #2967), plus `share` (with its `method`) from the results screen's Share button via the `results:shared` bus event, listed in `docs/marketing/README.md`) is mounted in `src/main.tsx`
only on Vercel builds (`__BUILT_ON_VERCEL__`, set in `vite.config.ts` from `VERCEL=1`)
and never with `?e2e=1` (`src/app/analyticsGate.ts`), so dev, `vite preview`, CI and the
smoke tests send nothing. `?internal=1` marks a browser internal (localStorage flag, stripped
from the URL; `?internal=0` clears it, any other value is ignored; the title's Settings has the same flag as an "Internal device" toggle, from the next load): it sends nothing either, via the same gate and a
`beforeSend` that drops every page view and event while the flag is set. `applyInternalParam` decides once per page
load and the title's "Internal device, not tracked" marker reads that decision (`isInternalThisLoad`), so it shows even when
storage can't be written. Campaign links use landing paths `/go/<campaign>` (the catch-all rewrite serves the game there;
never redirect them, the page view's path is the attribution).

