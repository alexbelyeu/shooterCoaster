# #1627 The stone gaze's crawl

- `src/track/` row: the ride's drag slot (`rideDrag.hot.ts`) now passes the ride's plan second to its source (`frames(frames, time)`), and has a second user: the Medusa installs level 6's stone crawl while she is up.
- `src/levels/environments/` row (gym): pure `gym/stoneCrawl.hot.ts` (`stoneCrawl.test.ts`) holds the crawl's window (`STONE_CRAWL`: 49.5–54 s, back on the level clock by the 60 s beat) and the freed car's clock (`crawlStep`); `gymTrack.ts` authors the crawl as a short straight facing her between two swings of the finale's serpentine, pinned by two beats (`gymTrack.test.ts` holds its pace).
- `src/entities/bosses/` row: `Medusa.tsx` calls `releaseCrawl` once her stare breaks (or she falls).
