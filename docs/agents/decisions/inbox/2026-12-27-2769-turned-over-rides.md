## 2026-12-27 — A dark world's three stars turn the lights up, under the same `night` variant (builder, #2769)

**Context:** Levels 7 and 10 are dark already, so they had no Night Ride. Links (`?dare=`), the daily rules and the review tools all know a run's variant as `'night'`.

**Decision:** `RideVariant` keeps its two values: `'night'` is the level's turned-over ride, and `turnedRide(biome)` gives its name, light and direction. The daily `night` rule's `levels` are untouched, and a test holds them to real nights. The towers' shadows are baked into a map of shade heights when the ride mounts instead of a shadow map: nothing in the city moves and the sun is fixed, so it costs one texture read and no extra pass. Towers cast at 0.6 of their height, or blocks this close would leave the sun only the roofs.

**Consequences:** The mine needs an entry in `turnedRide`, its materials' lit look and `STEP_LEVELS.night`; the screens need nothing more. Enemies and the track are not shaded by the towers, which keeps enemies bright in the street.
