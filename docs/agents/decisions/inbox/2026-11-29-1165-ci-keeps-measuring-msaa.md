## 2026-11-29 — CI keeps measuring the composer's MSAA; level 6's "a third" ride target is retired (Director, #1165, #1163)

**Context:** #1149 / #1153 / #1163 chased level 6's CI ride ms/frame down by a third, on the premise that a weak phone GPU
pays what CI's software GL pays. #1149 and #1155 took ~28% off the hall's shading. #1163's measurements then showed the
shader has nothing measurable left (pools + firelight removed: no gain; bloom off: no gain on CI's Chromium) and that
the rest of CI's frame is the composer's multisampled target (`multisampling={0}`: ~27% off), which SwiftShader shades
per sample in software while a real GPU, and above all a phone's tile-based one, resolves it almost for free.
**Decision:** Keep the composer's samples as they are (`graphicsQuality.ts`: high 8 fine / 4 coarse, medium 4 / 2,
low 0) and keep CI rendering with them: the smoke measures what players run, and a CI-only switch would game the gate.
No player loses anti-aliasing for a software-renderer figure. The "a third under pre-#1149" acceptance is retired; no
budget changes. Players' real frame cost is watched by player telemetry (the watchdog's phone frame-budget issue per
level) and absorbed by quality `auto`; level 6's shard time by `smokeRideMsPerFrame` scaling.
**Consequences:** Reopen level 6's render cost only on player evidence (a telemetry phone frame-budget issue for
level6), not on CI ms/frame. A cheaper AA for every device (fewer samples, FXAA/SMAA) is a look decision, judged on
screenshots against MSAA, not a perf-gate one.
