## 2026-11-30 — Builds register only the three.js classes the JSX uses; JS budgets 676 → 637, startup 365 → 323 KB gz (Builder, #1189)

**Context:** r3f's `Canvas` runs `extend(THREE)` so any `<lowercaseTag>` resolves, and that one reference to the whole `three`
namespace kept every three.js export in the bundle: 41 KB gz of classes no code uses, all of it in the startup JS.
**Decision:** A build-only Vite plugin (`r3fCatalogue` in vite.config.ts) rewrites that call to `extend(threeCatalogue)`,
`src/canvas/threeCatalogue.ts`: the 26 classes the game's JSX builds. `threeCatalogue.test.ts` parses every `.tsx` and fails
until a new three.js tag is listed; the plugin fails the build if an r3f upgrade drops the line. Dev keeps r3f's own call, so a
missing entry shows only in a build (and the smoke). Total JS 675 → 634 KB gz, startup 361 → 320; the budgets go to measured + 3.
**Consequences:** Don't remove the plugin to "simplify" the config: it is the largest bundle cut to date. #1197 (level 9) measured
~5 KB gz over main and now needs its own measured raise of `jsTotalGzipKB`.
