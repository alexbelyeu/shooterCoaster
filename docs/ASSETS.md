# Assets and licences

Every non-code asset added to the game is listed here with its source and licence.
Allowed: assets created by code in this repo, or third-party assets explicitly
licensed CC0. Anything else needs a DECISIONS.md entry first.

| Asset | Path | Source | Licence | Added (PR) |
|---|---|---|---|---|
| Social preview card (1200×630 level-1 gameplay frame) | `public/social/og-1200x630.jpg` | Rendered from the game by `npm run og` (`scripts/og-image.mjs`) | Ours (procedural render) | #86 |
| Title posters (the title scene with no UI, 960×540 landscape and 540×1080 portrait; AVIF 46 KB / 29 KB, WebP fallback 58 KB / 52 KB), shown by index.html before any JS | `public/poster/title-landscape.{avif,webp}`, `public/poster/title-portrait.{avif,webp}` | Rendered from the game by `npm run og` (`-- --poster`, `scripts/og-image.mjs`) | Ours (procedural render) | #376 |
| Level select pictures (each world's day ride at its best moment, no HUD or gun, 512×288 WebP, at most 32 KB each, under 200 KB together; the Boss Rush's Magma Titan and the Grand Tour's sheet of all ten, at most 32 KB each) | `public/worlds/<level id>.webp`, `rush.webp`, `tour.webp` | Rendered from the game by `npm run stills` (`scripts/world-stills.mjs`) | Ours (procedural render) | #2249, #3363 |
| What peeks between a boarded world's planks on level select (nine SVGs) | `src/ui/screens/peeks/<level id>.svg` | Drawn by hand in code for this game | Ours | #2364 |
| The spotter's book's pictures: what the worlds hide, and four shapes for the places still empty | `src/ui/screens/spottersBook.svg` | Drawn by hand in code for this game | Ours | #2656 |
| Site icon master (crosshair on sky, SVG) | `public/favicon.svg` | Hand-written SVG, the same shapes as the #86 apple touch icon | Ours (code) | #193 |
| Apple touch icon (180×180), `favicon.ico` (16/32/48, replaces the legacy coaster icon of unrecorded origin), manifest icons 192 / 512 / maskable 512 | `public/apple-touch-icon.png`, `public/favicon.ico`, `public/icons/` | `favicon.svg` rasterised on a 2D canvas by `npm run og` (`-- --icons`) | Ours (code-drawn) | #86, #193 |
| Lobster font, only the letters of the wordmark and the entrance arch (`lobster-wordmark.woff2`) + licence `OFL-Lobster.txt` | `public/fonts/` | The Lobster Project Authors, woff2 from the `@fontsource/lobster` 5.3.0 npm package, cut with fonttools (#3247) | SIL OFL 1.1 (DECISIONS: self-hosted fonts, #88) | #88 |
| Ultra font, latin subset (`ultra-latin-400.woff2`) + licence `LICENSE-Ultra.txt` | `public/fonts/` | Astigmatic, woff2 from the `@fontsource/ultra` 5.3.0 npm package | Apache 2.0 (DECISIONS inbox: the fair personality, 19 Nov) | `docs/art/PERSONALITY.md` |
| Big Shoulders variable font (weight + optical size), latin subset at weights 400 to 900 (`big-shoulders-basic.woff2`; accents and rarer signs in `big-shoulders-accents.woff2`) + licence `OFL-BigShoulders.txt` | `public/fonts/` | The Big Shoulders Project Authors, woff2 from the `@fontsource-variable/big-shoulders` 5.3.0 npm package, cut with fonttools (#3247) | SIL OFL 1.1 (same entry) | `docs/art/PERSONALITY.md` |
| The Blender crow (#1040 spike: a skinned raven, 2 940 triangles, one `flap` clip; 75 KB, 30 KB gz), only in `npm run dev` / `SC_BLENDER_CROW=1` builds | `src/entities/enemies/models/crow.glb` | Built by `tools/art/crow.py` (Blender's Python module, `bpy` 5.3.0, then gltf-transform 4.2.1 `quantize`) | Ours (procedural) | #1040 |
