## 2026-12-30 — A stylesheet per screen, and a ceiling on the startup CSS (Builder, #3102)

**Context:** `global.css` was one 5,735-line sheet, 19.8 KB gz linked from `index.html`, so the first paint waited for the styles of results, settings and the HUD.
**Decision:** `global.css` keeps what the title, the loading board and the shared pieces (`fair-*`, the results board's frame, the prizes) need. Each lazy screen's rules sit in a sheet beside it, imported by `src/app/playScreens.ts` or `menuScreens.ts` in a fixed order, so Vite builds one sheet per chunk and waits for it before the chunk's screens show.
- A rule both chunks use stays in `global.css`. Vite asks for a sheet once and doesn't make a second chunk wait for it, so a sheet shared by two chunks could show a screen unstyled. For the same reason `lazyChunk` keeps a failed stylesheet failed.
- A lazy sheet comes after `global.css`, so at equal weight it now wins. The few declarations this would have brought to life were dropped or set to the value that showed (level select's Back, Ending and Sound plates, the key binding plates, the share plates on a phone's side).
- `check:bundle` holds the linked CSS to `startupCssGzipKB` in `budgets.json`: 6.4 KB, the new 5.4 KB + 1. The issue approves the new key; raising it is the Director's, as with the others.
**Consequences:** 19.8 → 5.4 KB gz of CSS before the first paint. A new screen's rules go in its own sheet; one that must beat a `fair-*` rule at equal weight can rely on coming later.
