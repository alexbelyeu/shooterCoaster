## 2026-11-29 — Level 4: skuas wherever the ride hides the snowmen (builder, #937)

**Context:** Level 4's pacing step read 26% of the run with nothing to shoot (target 10%). The empty stretches were the
ridge climb (18–24 s: 14–26 snowmen alive, every one under the frame or behind the ridge) and the bobsled helix
(30–37 s: the glacier wall hides the brutes). Ground enemies can't be placed into a frame pitched at the sky or wheeling
past a wall; air enemies that follow the rider can. The Director asked for roster data, not new modules (#1027).

**Decision:** Seven of level 4's waves are skua rings (`skuas()` in `LevelRegistry.ts`): the lift (4, 7 s), the crest
(11 s), out of the ice cave (15 s), the ridge (20, 22 s), the helix (29, 31 s), plus a ring of twelve (spread 2, so the
challenge gate's bunching holds) beside the last brutes at 33 s. The blizzard and its "Snowmen Incoming!" stay on the
18 s snowmen, as the storyboard test requires. Brutes drop from 28 to 12 (only the last wave); `maxScore` 4530 → 3700.

**Consequences:** "The living snowmen" is now about half snowmen, half skuas by count; the snowmen keep the station, the
ice cave, the blizzard and the airtime crest, where they can be seen. Turning a skua wave back into snowmen reopens a
gap the pacing step fails on (0.2 ceiling). Pacing step 26% → 15%, longest gap 2.5 → 1.0 s; what is left is the cave
mouth (12–13 s) and the Yeti's arrival (40–41 s), which need code, not roster.
