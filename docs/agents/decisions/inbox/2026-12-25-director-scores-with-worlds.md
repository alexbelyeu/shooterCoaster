## 2026-12-25 — Eight worlds' music moves into their own chunks; shared JS 504 -> 497 KB, worlds +0.5 to +3.5 KB (Director)

**Context:** `main` @ 1c97657c measures 503.3 of 504 KB gz shared, and most worlds are within 0.5 KB of their budget. The champions'
PR (#2671) had 7 B left in `world-themePark`. #1682 moved levels 7 and 10's scores into their worlds and left the other eight in
the shared synth chunk only because those worlds had no room, so every player still downloads eight worlds' music to ride one.
Moving all eight, tried on `main`: shared JS -10.6 KB, each world +1.2 to +2.5 KB (sky the most), the total +2.7 KB.
**Decision:** the PR that moves them sets `sharedJsGzipKB` 504 -> 497 and `worldChunkGzipKB` to themePark 28.5, desert 30, ocean 31,
arctic 28.5, volcanic 32.5, gym 53.5, jungle 36, sky 36, city 28, mine 32; `jsTotalGzipKB` is their sum, 833. Startup stays 303 and
the largest chunk 260. Until that PR, the budgets are what they are.
**Consequences:** the total rises, and what any one ride may download falls by 3.5 to 6.5 KB: shared code pays for all ten rides, a
world only for its own. That is the rule from here: what belongs to one world goes in its chunk before anyone asks for shared room.
The room left (about 3 KB shared, 1 KB a world) is for the champions, the encore, scenery that answers a shot, and two guns at once.
