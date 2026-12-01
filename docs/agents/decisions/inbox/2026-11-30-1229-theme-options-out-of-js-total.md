## 2026-11-30 — Theme options are lazy chunks, left out of the total JS budget (Sound designer, #1229, #1177)

**Context:** Theme options waiting on Alex's pick (`src/audio/scores/themes/`) were an eager glob, so every player downloaded
them (~3 KB gz for level 9's three), though they only ever play under `?theme=`. That put #1229 2 KB over `jsTotalGzipKB`, whose
headroom is for level 9's world (`2026-11-30-1213-js-total-676-worlds-8-9.md`).

**Decision:** Each option is its own lazy chunk, `theme-<slot>.<name>-<hash>.js` (`vite.config.ts` `chunkFileNames`), fetched only
when `?theme=` names it or a render asks for it (`scores/index.ts` `loadThemes`; the score player and arcade engine load behind
`themesReady`). `check:bundle` lists these chunks and leaves them out of the total, as it does the `?e2e=1` hook (#1114), and fails
if index.html ever loads one. The total keeps measuring what a player can download.

**Consequences:** A listening round costs players nothing however many options it has. The picked option still counts once it
replaces `<slot>.scrim`, since only `themes/` is lazy. Renaming the chunk pattern makes the options count again.
