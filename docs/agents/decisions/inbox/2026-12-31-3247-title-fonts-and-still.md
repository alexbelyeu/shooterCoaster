## 2026-12-31 — The title's fonts are cut to what it draws, its still is an AVIF (builder, #3247)

**Context:** On a 1.6 Mbps phone line the park's still landed at 2.07 s: it shared the line with 91 KB of fonts and the startup JS.
**Decision:** Lobster keeps only the wordmark's letters (34 to 5 KB). Big Shoulders drops weights under 400, which nothing uses, and splits by `unicode-range`: a preloaded basic file (57 to 28 KB) and an accents file fetched on use. The optical-size axis stays whole, since text without an `opsz` follows its font size. The still is an AVIF (portrait 29 KB), with a WebP for browsers without it. Tried and left out: low `fetchpriority` on the JS and on Big Shoulders, neither of which moved the picture.
**Consequences:** New Lobster text, or a Big Shoulders weight under 400, needs the font cut again from the `@fontsource` package, else it falls back to a system face or the nearest weight. With fonttools and brotli:
`fonttools varLib.instancer <big-shoulders opsz woff2> wght=400:900 -o bs.ttf`, then for each file
`pyftsubset bs.ttf --unicodes="<its unicode-range in global.css>" --layout-features='*' --flavor=woff2 --output-file=<file>`;
Lobster is `pyftsubset` alone, the same way.
