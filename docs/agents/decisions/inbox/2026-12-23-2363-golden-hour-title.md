## 2026-12-23 — The title is golden hour, with no sheet over it (builder, #2363)

**Context:** The title sat under a full-screen 35% black sheet with a grey Preetham sky (drei's `Sky`), whose colour depends on the camera facing the sun; most shots faced away.
**Decision:** The title has its own small gradient dome (coloured in every direction, cheaper to shade, and it took drei's `Sky` out of the startup JS). The levels' `SkyDome` stays in the level core: importing it would pull the biome atmosphere code into startup. Words read by their hard keyline, with a soft radial shade only behind the column.
**Consequences:** A change to the title's sky, light or `HORIZON_FOG` needs `npm run og -- --poster` in the same PR. The shade is written twice (`global.css` `.title-screen::before`, `index.html` `.poster-title`) and must stay the same, or the poster's hand-off flickers.
