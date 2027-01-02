# Decisions

Append-only log. Newest at the bottom.

**Don't edit this file in a feature PR.** Write each new decision as its own file in
`docs/agents/decisions/inbox/` (see the README there). The Maintainer folds the inbox
into this file every night. One writer means this file never causes merge conflicts.
Older years move to `docs/agents/decisions/<year>.md` once this file passes ~1500 lines.
Earlier entries, 19 October to 31 December 2026: `docs/agents/decisions/2026.md` (long: `grep -n` it).

Entry format:

```
## YYYY-MM-DD — Title (role)
Context · Decision · Consequences
```

## 2026-12-31 — The drift's crystal vein wakes and lights the mine's roof (Builder, #3200)

**Context:** On a phone the drift from the skeleton miners to the crystal vein read as one picture for 5.6-6.0 s: dark roof over lit floor and timber frames.
**Decision:** The vein ahead wakes as the car comes out over the pit and lights the roof ice blue until the car has passed under it. It comes up over about 0.8 s and holds, so it is no flash, and it is blue because violet is the Mine Wyrm's (#3148). The crystal gate on the lake wakes the same way: once the bats were re-timed, one phone seed held the crossing for 4.8 s. The moonlight on the climb is stronger too, or the climb and the shaft would be the next picture held too long.
**Consequences:** The drift is no longer pitch dark from 13 to 18 s; the bats stand out orange against the blue. Darkening the roof on the climb instead, before the crest or from it on, made the picture hold longer (up to 5.6 and 9.0 s).

## 2026-12-31 — A pest hunting a climber turns magenta (Builder, #3210)

**Context:** On level 6 the climber's chevron showed who was in danger, but the rat going for them looked like the other eight, so a save was luck.
**Decision:** While it hunts, a rat, dust bunny or lanternfly is painted magenta and glows brighter each time the climber's chevron turns amber. It is lit between beats too, so it never looks like the pack. Tried first on seed 2027: an orange glow over its own paint only took the lit fur to peach, red was lost against the brown benches and the orange door, and a pinker magenta (`#ff2c9c`) was the rat's own fur to a deuteranope (ΔE 0.04). The change is colour only: no marker shape, since the chevron means "don't shoot".
**Consequences:** Magenta on a level 6 pest means "this one is after a climber"; don't use it on another pest there.

## 2026-12-31 — The `?perf=1` recorder leaves the shared JS count, and the ceiling comes down with it (Director, #3214)

**Context:** `main` @ 0cfc3992 measures 497.9 KB of shared JS against 498, a day after #3126 raised it and said the next answer is what leaves, not a third raise. `check:bundle` counts `startPerfRecorder-*.js` (1.9 KB gz) as shared because `index` names it, but only a page opened with `?perf=1` fetches it.
**Decision:** No raise. `check:bundle` leaves that chunk out of the shared and total figures, as it does the `?theme=` options (#1229), and fails if index.html loads it or any other chunk imports it statically, so the exemption can't hide code players download. In the same PR `sharedJsGzipKB` is set again by #3126's rule, the new measure plus at least 1.5 KB rounded up to half a KB and never above 498, and `jsTotalGzipKB` to the worlds' sum plus that. The world ceilings and `startupJsGzipKB` stay. The PR for #3214 carries the code and the numbers; this entry is its approval.
**Consequences:** The budget measures what a player downloads again. Only the recorder's own chunk is exempt: a new query-only chunk needs its own entry. Code that every player loads still pays, and what leaves next is the single-world gun voices and death styles in the shared tables, a separate issue that waits on #3214.

## 2026-12-31 — A world's gun, hit, kill accent and enemies' bursts ship in its chunk (Builder, #3215)

**Context:** The shared JS carried every world's gun, hit and kill voices and every enemy's death style, though a ride plays one world's.
**Decision:** Seven worlds draw their voice in `biomes/<biome>/voice.ts` (`WorldAmbience.voice`), picked by the shared recipes the way `WorldAmbience.cues` is. `WorldAmbience.sounds` couldn't take them: `fire`, `hit` and the kills bake in the middle of `RECIPES`, whose order is the noise's order, and the pickup guns share the world's transient. Four worlds' enemies (desert, city, sky, mine) bring their own death style. The gym's and jungle's stay shared (no room), as do the ocean's, arctic's and volcano's death styles (moving them left 0.1 KB in each chunk).
**Consequences:** Shared JS 494.3 → 492.2 KB gz. `sharedJsGzipKB` 496 → 493.5 and `jsTotalGzipKB` 855.5 → 853, keeping about 1.3 KB of room. The summed total grows ~1 KB, since the worlds compress the same code apart; each ride downloads 1.5–2.1 KB less.

## 2026-12-31 — The gym's night light keeps off the Flame and waits for the alarm at the far end (Builder, #3241)

**Context:** The gym's Night Ride was near-black away from the Flame. Lighting the whole hall evenly made it readable, but then the first seconds held one picture for 6 s: the lit far wall looked the same from the arch to the Flame.
**Decision:** A warm wash up the foot of the walls, a blue fill that differs by which way a wall faces, and holds that glow a little. It fades out near the Flame, and the Starr's end stays dark until the fire alarm. In the Medusa's fight the fire engine's headlights come twice, briefly, instead of once for longer.
**Consequences:** Turning the wash up, or lighting the Starr's end from the start, brings the held picture back: check `same picture longest` with `--night --phone` on seeds 1337, 42 and 2031.

## 2026-12-31 — The desert's old town stands beside the last lift, no higher than the car (Builder, #3246)

**Context:** The towers that leaned out over the last lift (#2946) hung across the boss's bar and his fall on a phone and an iPad, and from the slalom they hid the Giant Scorpion for up to 2.3 s. Anything over the rails there climbs through the bar between 45 and 50 s, wherever it stands. With its top 120 over the car on the left it left the bar clear but hid him for 2.3 s; on the right it was out of the picture.
**Decision:** The two towers stand on the left, their roofs at the car's height, their upper storeys leaning away. That side was ruled out for tall buildings (#2946); at the car's height they hide neither him nor the sinkhole. By night the overhangs were also what changed the picture, so his venom's green sky now stays 1.5 s into the furrow and returns in the sinkhole.
**Consequences:** Don't raise them, move one past 0.925 of the ride (it hides the sinkhole), or build over the rails between 0.87 and 0.93. Check `same picture longest in the boss fight` on `--phone --night` after touching any of this: seed 1 is the closest to the 4.5 s limit, at 4.4 s.

## 2026-12-31 — The title's fonts are cut to what it draws, its still is an AVIF (builder, #3247)

**Context:** On a 1.6 Mbps phone line the park's still landed at 2.07 s: it shared the line with 91 KB of fonts and the startup JS.
**Decision:** Lobster keeps only the wordmark's letters (34 to 5 KB). Big Shoulders drops weights under 400, which nothing uses, and splits by `unicode-range`: a preloaded basic file (57 to 28 KB) and an accents file fetched on use. The optical-size axis stays whole, since text without an `opsz` follows its font size. The still is an AVIF (portrait 29 KB), with a WebP for browsers without it. Tried and left out: low `fetchpriority` on the JS and on Big Shoulders, neither of which moved the picture.
**Consequences:** New Lobster text, or a Big Shoulders weight under 400, needs the font cut again from the `@fontsource` package, else it falls back to a system face or the nearest weight. With fonttools and brotli:
`fonttools varLib.instancer <big-shoulders opsz woff2> wght=400:900 -o bs.ttf`, then for each file
`pyftsubset bs.ttf --unicodes="<its unicode-range in global.css>" --layout-features='*' --flavor=woff2 --output-file=<file>`;
Lobster is `pyftsubset` alone, the same way.

## 2026-12-31 — The Showstopper's how-to line stays until one is fired (Builder, #3267)

**Context:** The line was marked seen after four seconds on screen, whether or not the player ever fired, and `showstopperHintSeen` in a save can't say which of the two set it.
**Decision:** A new flag, `showstopperFired`, set only by firing. The old one isn't read, so every older save starts as not yet fired. The line hangs top centre on a board, alone on every ride (#2966 held only a first ride to that).
**Consequences:** A player who had fired one before this shipped sees the line until they fire their next; those the timer had wrongly marked are taught at last. Until then, wave cards, Frenzy cards, milestones, trick calls and the barker's board give way to it for about four seconds, at most twice a ride. Scoring is unchanged.

## 2026-12-31 — The Magma Titan stays in the picture for a beginner (Builder, #3273)

**Context:** At one hit a second the Inferno's last four seconds had one target, he was out of sight for up to 1.7 s as he dived, and an upright phone held one picture for 6.4 s. On a phone his wave could reach the car just before the end and take him out of the last frame.
**Decision:** Three rings of embers join the last five seconds, beyond his crown so they don't draw shots off it. He dives and rears faster, half a second sooner (`SURGE.latestS` 9.5: later than the default player finishes his heart, sooner would cut that off), and his wave closes at 135, not 165. An upright phone gets its own wall, behind him, and he strides across the view after it.
**Consequences:** Twelve more enemies a run (`maxScore` 5440, server limits regenerated). A rider who never shoots him is caught about 1.4 s later than before.

## 2027-01-01 — The Temple Guardian's glyphs shut for the blow, not the whole slam (Builder, #3278)

**Context:** At one hit a second he had nothing to shoot for 4.8 s of his fight on a desktop, up to 1.6 s at a time: glyphs shut for each whole slam (#1059), a slow rise, a tree over his chest. The frog champion took one hit of seven, because birds and creepers' knots were nearer.
**Decision:** His glyphs shut for the 0.35 s his fists come down, and stay open through his last bank's slam; his heart opens 0.4 of the way into the lunge; he rises in 0.75 s. Creepers four and five come at 28.95 and 30.9 s, not 30.9 and 33.3 s, which leaves the champion the shots after the jump.
**Consequences:** A player at one hit a second can now beat him (57.9 s). The default player's fight ends within 0.3 s of before. The ravine's landing has no creeper.

## 2027-01-01 — Full Steam's slow-mo runs at the ride's pace (builder, #3335)

**Context:** A slow-mo holds the car back while level time runs on. Timed on real seconds, each frenzy held a Full Steam car back a third more level seconds than a plain ride's, and the cooldown let frenzies come sooner in the level. By 26 s the car on level 8 was 0.6 s behind the plain ride, which opened its gaps.
**Decision:** The slow-mo envelopes and the frenzy's cooldown run at the run's pace, so a frenzy lasts 1.1 s of the rider's time under Full Steam. The ride review steps 0.1 s of level time at any pace. The Hidden Gold keeps its 2.5 s of the rider's own time, and has a second spot (`GoldenTargetSpot.fast`) where the plain one can't give that.
**Consequences:** A wave placed for the plain ride needs no second placement for Full Steam. Reviews of Full Steam from before this stepped 0.133 s of level time and don't compare.

## 2027-01-01 — A boss's parts can wear out in the run's last seconds (Builder, #3358)

**Context:** A player at one hit a second left the Golden Blimp with 35% of his health. Fewer hit points would have cut a good player's fight short.
**Decision:** `WeakPointSpec.worn`: in the last seconds of the run a hit takes several hit points of that part. The clock alone decides, so it is the same for everyone; the seconds are set per part, after a player at three hits a second is done with it. A worn hit pays as one hit point, not for all it takes: paid in full, a beginner's win came to 1.41x `maxScore`, over the second star (1.4x).
**Consequences:** Other bosses switch it on in `bossSpecs.ts`. Each needs its own seconds, measured at one and three hits a second with `npm run review`. A late win scores a little under `bossMaxScore`.

## 2027-01-01 — A slow rider's last hits count for more on bosses 2, 4, 9 and 10 (Builder, #3359)

**Context:** At one hit a second the Giant Scorpion, the Yeti and the Mine Wyrm got away with one to three hits left, and the Kite Fortress's bar emptied as the run ended. Fewer hits on their parts would shorten the fight of a player at three a second as well.
**Decision:** Each boss's own numbers make a shot take more off it at a point only a slow fight reaches: the Scorpion's second sinkhole (`holeHarm`), a Yeti who boarded with a fist given up (`chestHarm`), 9.5 s into the Wyrm's Coil (`COIL_TIRES`), 13.5 s into the Fortress's fight (`ROC_TIRES`).
**Consequences:** A beginner beats each at about 57 s; a player at three hits a second never sees it. Lowering `bossSpecs.ts` hits instead would change both. Not a shared rule: #3358 decides whether one is worth having.

## 2027-01-01 — The Boss Rush and Grand Tour tickets have pictures of their own, shut or open (builder, #3363)

**Context:** #2249 left both tickets on the drawn postcard because neither is a single world. Under ten rendered worlds they showed the same drawing and looked unfinished.
**Decision:** The Boss Rush shows the Magma Titan, the Grand Tour all ten worlds' pictures on one sheet. Both show while the ticket is still shut, unlike a boarded world: they are what the stars are for, and the Daily Run's ticket already shows worlds not open yet. They load only when scrolled to and aren't in `keepStills`: the tablet and desktop walls hide a ticket's picture, so saving them ahead would be ~48 KB for nothing. The service worker keeps each one as it is shown.
**Consequences:** `tour.webp` is made from the other files in `public/worlds/`, so a re-shot or new world needs `npm run stills -- --only <id>,tour`.

## 2027-01-01 — The Magma Titan and the Helicopter wear out in the last seconds (Builder, #3365)

**Context:** At one hit a second they got away with 14% and 17% of their health left.
**Decision:** #3358's `worn` rule, not a harm curve of each boss's own (#3359): the last phase from 55 s, when three hits a second have been done for a second or more, and the first phase from 51 s, for a player slower still.
**Consequences:** A beginner beats both at about 57 s. The ride review at three hits a second is unchanged; the pacing step, which shoots slower, beats the Titan at 56 s, not 58 s. On level 5 that win lifts the ride reviews' beginner over the second star (1.43-2.0x `maxScore` on nine rides); the one-star band of #3358 does not hold there, and the star shares are left as they are.

## 2027-01-01 — A slow rider's snakes break in one hit (Builder, #3366)

**Context:** At one hit a second the Medusa got away with a quarter of her health. The worn-out rule (#3358) alone did not do it: a player at three hits a second is on her second snakes until 51 s and her stare until 54 s, and on a desktop the ride turns off her from about 57 s.
**Decision:** If her first four snakes took more than 7.5 s, a hit breaks any side or stare snake left (`MEDUSA_TIRES`). Her crown snake only wears out by the clock, from 56 s. Her side and stare snakes wear out late too, for riders between one and three hits a second.
**Consequences:** A beginner beats her at about 57 s and sees her stare for two or three seconds. A player at three hits a second gets the same hits as before.

## 2027-01-02 — The Magma Titan's heart stays bared once his vents are out (Builder, #3367)

**Context:** A player at four hits a second shot both vents by 46.7 s and then had nothing to shoot for most of three seconds: the heart's last hit waited for the next beat.
**Decision:** With both vents out the chest no longer shuts. His hit points and the beat are unchanged. Level 5's thin seconds are filled by moving targets, not by raising the cap of 4 enemies a second: golems and imps the plain hid became embers on the rider's look.
**Consequences:** A good player reaches the surge up to two seconds sooner; a player at three hits a second beats him within a second of before, and a beginner as before. Level 5's `maxScore` goes from 5440 to 5142, and the server's limits are regenerated.

## 2027-01-02 — The same-picture figure reads every probe (Builder, #3378)

**Context:** `scripts/stillPicture.mjs` compared every second 0.1 s probe. Flashes and shots alias with that: one level 8 ride read 4.8 s from one starting step and 3.4 s from the next, either side of the 4.5 s limit issues are written against.
**Decision:** It reads every probe. The threshold (0.35), the cells and the 1 s median are unchanged.
**Consequences:** The figure no longer depends on the starting step. It is not simply lower: of ten level 8 rides some read shorter (4.8 to 4.3 s) and some longer (3.4 to 4.7 s), and two slow-player rides went over 4.5 s, which the stone frog's late leap fixes. Other levels' figures can move the same way; no gate reads them.
