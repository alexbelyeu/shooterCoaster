# e2e/ — chunkRetry waits on the reload (#2053)

`chunkRetryCheck` (`e2e/smoke.mjs`) passes on a second page load, not on a second chunk request: `lazyChunk`
(`src/core/staleBuild.ts`) forgets a failure, so the failed page's next `loadLevelScene()` fetches the chunk again in
place before `app/staleReload.ts` reloads. The step holds staleReload's no-store page fetch until that re-fetch (or
10 s), so every runner takes that order (3 requests over 2 page loads).
