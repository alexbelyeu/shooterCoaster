/// <reference types="vite/client" />

/** True when Vercel ran the build (`VERCEL=1`); set by `define` in vite.config.ts. */
declare const __BUILT_ON_VERCEL__: boolean

/** True in `vite build --mode portal` (`npm run build:portal`): no Share on the results screen (#254). */
declare const __PORTAL_BUILD__: boolean

/** package.json version, + the short commit on Vercel builds; set by `define` in vite.config.ts. */
declare const __APP_VERSION__: string

/** The Blender crow spike (#1040, `entities/enemies/Crow.tsx`) is in this build: dev or `SC_BLENDER_CROW=1`. */
declare const __BLENDER_CROW__: boolean

/** Chunk names (no `assets/`, no `.js`) by the ride that loads them, for `canvas/rideAhead.ts`; written into builds by `rideFiles()` in vite.config.ts; null in dev (#3018). */
declare const __RIDE_FILES__: { ride: string[]; worlds: Record<string, string[]> } | null
