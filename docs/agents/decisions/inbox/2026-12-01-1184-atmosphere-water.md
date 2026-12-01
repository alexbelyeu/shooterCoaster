## 2026-12-01 — A level's water look lives in its atmosphere (Builder, #1184)

**Context:** The Haunted Mine's underground lake needed the Ocean's water plane (`shared/OceanWater.tsx`, switched on by `environment.hasWater`) but still and nearly black, where the Ocean's is a bright, rolling sea. The water's colours and its swell were constants inside `OceanWater.tsx`.

**Decision:** `AtmosphereConfig.water?: WaterLook` (its shallow / mid / deep body, the shore's foam, and `swell` from 0, still as glass, to 1, the open sea) is read by `OceanWater.tsx`; absent keeps the Ocean exactly as it was (`WATER_COLOURS`, swell 1). The mine sets a black-green lake with swell 0.12. Not chosen: a second water component for still water (two shaders to keep warm and in step), or a per-level prop on the level config (the look belongs with the world's fog and grade, which are tuned together).

**Consequences:** Any later world with water (a harbour, a flooded temple) tunes it in its atmosphere entry, not by forking the water shader.

## 2026-12-01 — The cave is lit by what is in it, baked into the rock (Builder, #1184)

**Context:** A cave hall the size of the mine's (4600 × 4000 × 1150) lit by real point lights for its ~40 lanterns and crystals would cost a light per source in every lit material's shader. The first pass, with the bake's ambient and key in sRGB-looking hex (~0.04 linear), drew the rock nearly black.

**Decision:** The rock shell is a `MeshBasicMaterial` whose vertex colours bake a cold key, an ambient near 1 (linear multipliers on ~0.05-linear rock) and each lantern's and tall crystal's pool with a squared falloff over its reach (`caveShell.ts` `BakedLight`). Timber, carts and enemies take the scene's sun and hemisphere, set brighter than the outdoor night worlds' (hemi 1.5, sun 1.5) because the dome's env map is black. The frame's exposure stays at 1.1 (VISION "Readable in the dark").

**Consequences:** Moving a lantern or crystal re-bakes the shell at load (~60–85 ms, the smoke's `bake=`); a lantern that should flicker would need a runtime light or an emissive pulse, not the bake.
