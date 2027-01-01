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
