## 2026-12-21 — Minified chunks name their imports and exports by the shared name (builder, #2222)

**Context:** Every world chunk needs 1 KB gz of room under its budget. A chunk's import and export lists read `import{de as a,a0 as i}`: random letter pairs, 0.6-1.0 KB gz of each world.
**Decision:** After Vite's terser, `linkNamesPlugin` (`vite.config.ts`, `scripts/linkNames.mjs`) mangles each chunk once more, names only, with the shared one- or two-letter names fixed, so most entries become `de,a0`. Worlds are 96-435 B gz smaller.
**Consequences:** It must stay an *output* plugin: Vite's terser runs after every ordinary plugin and would pick its own names again. Measured and not built: mangling the game's own property names (360-650 B a world for every name found only in `src/`, 84-378 B for names found only in biome, boss and enemy code). A name read through a computed key, saved or sent would break only in builds, so that needs its own decision.
