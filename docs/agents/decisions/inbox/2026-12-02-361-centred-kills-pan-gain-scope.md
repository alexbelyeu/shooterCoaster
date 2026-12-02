## 2026-12-02 — Pan gain (#321) also lifts hits, the golden balloon and the kill tier layers (Sound designer, #361)

**Context:** An addendum to "2026-11-03 — Arcade SFX: a placed sound keeps its louder channel at its level"
(`2026-11-03-321-centred-kills-pan-gain`). That entry names the kill bodies as what came down to make room for `panGain`,
but every placed sound gets it: in `src/audio/arcade/engine.ts` `play()` applies `panGain(pan)` to any call with a
`Placement`, which also covers `hit`, the golden balloon (`bossPart`) and the kill tier layers (`kill.thump`,
`kill.ring`, `kill.payout`). Since then, the boss's arrival, hits and defeat were placed too, 3 dB under their unplaced
level on purpose (#802).
**Decision:** Hits, the golden balloon and the thump / ring / payout layers rise up to 3 dB at the centre with no
trim to offset it; only the kill bodies were brought down 1 dB. A centred hit (−15 + 3 dB per channel)
now sits about 1 dB over the default gun (−13 − 3), where it was 2 dB under. The combat mix render
(`npm run audio:render -- --mix <level>`, `mixPlan` in `src/testing/audioRender.ts`) places its hits at their enemy's
place (`killPlacement`), as `LevelAudio` does, so it measures that in-game level; it used to play them unplaced.
**Consequences:** level1's combat mix with placed hits: short-term max −13.5 LUFS, true peak −1.8 dBTP, worst kill
6.7 dB over the music, all inside the sound bible's targets and within 0.1 dB of the unplaced-hit render. Trimming any
of these sounds should account for the centre's +3 dB; the SFX sheet still renders every sound unplaced.
