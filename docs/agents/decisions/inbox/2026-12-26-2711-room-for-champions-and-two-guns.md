## 2026-12-26 — Shared JS 497 -> 500 KB and Theme Park 28.5 -> 29.5, for two guns and the champions (Director, #2711)

**Context:** The room left on 25 December was for the champions, the encore, scenery that answers a shot and two guns at once.
Three of the four are on `main` and used it up. Two guns (#2708) cost 2.3 KB shared against an aim of 1.5; it passed on its
own, but `main` @ 4e927593 measures 498.2 of 497 KB, so `main` fails its bundle check and every PR would too. With the
champions (#2710) merged in, shared JS is 499.4 KB and `world-themePark` 29.0 KB. #2711 asked for 498, measured before #2708.
The shared chunks checked for something only one world uses (`belayEvent`, `FlapBird`, `waterfall`, `scorpionMotion.hot`,
`trackBreaks.hot`, `useMarch`, `enemyPlacement`, `bossProjectile.hot`) each serve two worlds or more, so none can just move.
**Decision:** `sharedJsGzipKB` 497 -> 500, `themePark` 28.5 -> 29.5, `jsTotalGzipKB` 833 -> 837, their sum. The other worlds,
startup (303) and the largest chunk (260) stay. Both features stay whole: a fight halfway round and a second player are
worth 3 KB, and every ride still downloads less than before the music moved (shared was 504).
**Consequences:** About 0.6 KB shared and 0.5 KB in Theme Park are left once #2710 lands, and they are not a budget for the
next feature. The spotter's book (#2656, 1.2 KB shared) has to win its room back from shared code first.
