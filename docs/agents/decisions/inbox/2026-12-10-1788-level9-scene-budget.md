## 2026-12-10 — Sky Harbour's scene budget raised for the dressed islands (Director, #1788)

**Context:** #1754 (Alex's playtest #1735: "green plains") dresses level 9's islands with harbour buildings, docks and rigging. Its branch measures 23 scene objects and 205 042 triangles (seed 1337) against a budget of 22 / 161 672 that main already sat at; draws stay 38 of 44.
**Decision:** `scene.level9.objects` 22 → 27 and `triangles` 161 672 → 235 800, the scene rule's +15% over that measure. Draw calls are unchanged. The dressing is one merged mesh, so the cost is triangles, not draws, and 236k is in line with levels 1, 2, 4 and 8 (221k–246k).
**Consequences:** Don't lower level9 back toward 162k triangles: the islands' dressing (~41k) and skyline islands (~4k) need it. The next level9 content raise should cut triangles elsewhere first (e.g. a lower-poly skyline) before asking for more.
