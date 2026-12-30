## 2026-12-30 — The Yeti's whiteout has a colour of its own, day and night (Builder, #3089)

**Context:** The whiteout turned the sky and the fog to the horizon's colour, which by night is dark navy, so the storm hardly showed and an upright phone held one picture 7.4 s.
**Decision:** The whiteout has one colour (`SKY_VEIL_COLOR`, a neutral pale grey: the shared-JS budget left no bytes for a blue-white one), and fog and dome mix to it by the same amount, so the terrain's edge never shows. One pale colour serves day and night. A wave's own weather still takes the horizon's colour.
**Consequences:** By night the last 8 s on a phone hold no picture over 3.2 s (seeds 1337, 1 and 7). A gust in a world whose fog colour moves on its own (a dusk or a dark section) would mix from the biome's fixed horizon, so `BiomeEnvironment` needs that base first.
