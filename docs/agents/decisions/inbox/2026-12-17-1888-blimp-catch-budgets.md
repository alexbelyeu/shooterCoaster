## 2026-12-17 — world-themePark 22 → 23 and shared JS 530 → 531 KB gz for the Golden Blimp's catch (Director, #1888, #1887)

**Context:** PR #1912 (#1888, part 1 of Alex's steering #1887: the rails' end seen ahead, the hook reaching the car, the
jolt felt) measures `world-themePark` 22.1 KB gz (budget 22, main 21.9) and shared JS 530.3 KB gz (budget 530, main
529.7). The Theme Park part is the tow's catch (`blimpTow.hot`, the hook, the carrier sharing it). The shared part is the
tow gate in `mechanicsGeometry.ts` (every tow gets it) and the camera jolt in `CoasterCamera` / `towCatch.hot.ts`; the
builder already folded the two blimps' grapple code into one helper and compacted the gate. The 2026-12-16 decision
(#1704) held shared JS at 530 until the Mine Wyrm (#1718) freed ~5 KB; #1718 merged, and #1704, #1632 and the world cues
have since spent that room (main is back at 529.7). Its stated fallback was +1 KB to 531.

**Decision:** Raise `worldChunkGzipKB.themePark` 22 → 23 and `sharedJsGzipKB` 530 → 531, and `jsTotalGzipKB` 811 → 813
so it stays the sum (`scripts/bundleBudgets.test.ts`). This is a P1 steering item from Alex, player-visible in level 1's
first 50 s, and the shared code is generic tow / camera code, not one level's. Applied in PR #1912's own `budgets.json`.

**Consequences:** About 0.9 KB of Theme Park room and 0.7 KB of shared room remain for the rest of #1887 (the gondola
target, the set-down, the audio). The next ask over 531 shared does not get a raise: winning shared JS back is #1682,
which should come before more shared growth.
