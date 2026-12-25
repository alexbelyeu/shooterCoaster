## 2026-12-25 — Two small modules are plain imports, not lazy chunks (Builder, #2625)

**Context:** The stamp card put shared JS over its 501 KB. That budget counts every chunk but the worlds', so lazy-loading saves nothing there. `dailyRules.ts` and `serviceWorker.ts` were written as dynamic imports to stay out of the startup JS, but the build's chunk folding (`experimentalMinChunkSize`) had already put both in it, and the wrappers were extra bytes.
**Decision:** The store imports `dailyRules.ts` and `main.tsx` imports `serviceWorker.ts` directly. `startDare` is no longer async and has no "rules didn't load" fallback, as nothing is left to load.
**Consequences:** Startup JS went down, not up. Before making a small module lazy for the startup budget, check in the build that it gets its own chunk.
