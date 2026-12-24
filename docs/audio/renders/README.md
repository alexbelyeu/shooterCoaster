# Audio renders

Short offline renders of the game's music and SFX, for Alex to listen to from GitHub.
Use a file's raw link to play it in the browser. The Sound designer writes these
(`.claude/agents/sound-designer.md`).

- `<name>.mp3`: at most 30 s, 128 kbps
- `<name>.json`: its measurements (LUFS, true peak, band energy, seam jump)
- `<name>.png`: its spectrogram, at most ~150 KB

`npm run audio:render` writes all three (`npm run audio:check` re-measures any file).
`baseline-*` is the game's sound before the audio overhaul (the Tone.js engine, removed in #416); `../BASELINE.md` reads it.
`music-*` is the score engine playing its scores through
the game's music chain (`--music <id>`; `-seam` renders start 10 s before the first loop seam, `--seam`). The
title ("Neon Marquee") and level1 ("Midway Rush") are Alex's picks (#301), level2 is "Sundown Standoff", its rescore from the
world sound table (#1437: `music-level2-ramp` climbs its layers, `level2-before` is the "Dune Rider" it replaced), levels 3 and 5 ("Lagoon Run",
"Hellgate") his picks from #391 (level4 was "Aurora" until #1439 rescored it as "Ice Rink Waltz") level6 ("Uptown Local") his pick from #565, level7 ("Neon Noir") his pick from #1066, level8 was "Stone Idol" (#1198) until #1443 rescored it as "Temple Drums" from the world sound table (`level8-before` is Stone Idol's first 30 s, `music-level8-ramp` the new score climbing through its layers, `--layers ramp`), and level9 is "Flight Deck at Dawn", its second rescore (#1757, after Alex called #1444's jig set "just OK, boring": liquid drum & bass at 172 with a sky orchestra; `music-level9-before` and `mix-level9-boss-before` are the jig it replaced, `music-level9-drop` the lift and the drop, rendered from the score with `--score <copy starting at L> --chain game`, and `music-level9-ramp` climbs its layers, `--layers ramp`): `music-level2…9` are their first 30 s with every layer,
`-seam` crosses the loop seam with every layer (`--seam --layers 3`) and `-base` is 20 s of the base layer alone
(`--layers 0 --seconds 20`), where the hook already plays. level1's has intensity layers, so it
is rendered per layer: `music-level1` climbs through every layer and loses the combo
(`--layers ramp`, 30 s), and `music-level1-base` / `-full` / `-frenzy` hold intensity 0 / 2 / 3
(`--layers <n>`, 20 s). level4 is the #1439 rescore, "Ice Rink Waltz" (#1430's first world rebuilt from the sound
table): `music-level4` is its ramp like level1's, `-seam` and `-base` as above, `mix-level4-boss` the Yeti's danse
macabre and sting, and `level4-before` the first 30 s of the "Aurora" it replaced (#391's pick). `parity-original-*` / `parity-port-*`
render the same vendored score through the original Scrimshaw page and through the port
(`--score vendored:5 [--engine original]`). `palette-*` is the arcade instrument palette:
each new instrument alone (`palette-melodic`, `palette-drums`) and an 8-bar groove using only
it (`palette-groove`), scores in `../palette/`, rendered with `--score <file> --chain game`.
`sfx-sheet-*` / `mix-*` are the arcade SFX
(`--sfx-sheet`, `--mix <level>`): every sound alone, then 20 s of combat over the
level score; the kills have their own sheet, `sfx-sheet-level1-kills` (`--sfx-sheet --kills`: the world's guns and hit tick, the combo tiers, then every
other sound in `KILL_SOUNDS`, so a new kill sound is in it without an edit, #525), one mix per level (`mix-level6-boss` … `mix-level9-boss`: the Medusa's, the helicopter's, the temple guardian's or the Storm Roc's arrival, boss section and sting, `--mix <level> --boss`); compare them with `baseline-sfx-sheet-*` / `baseline-mix-*`.
`sfx-sheet-level<n>-gun` is the world's prize gun (#2426, `--sfx-sheet --gun`): the blaster and the three shared pickup guns, then it alone, held for a second, a kill
and its ring taken; `mix-level<n>-gun` is its trigger held through 12 s of combat (`--mix <level> --gun --seconds 12`; level 8's is 20 s).
`ride-level1` / `ride-level6` are the ride's own sounds (#697, `--ride <level>`): the countdown, GO's launch whoosh, a crawl,
a chain lift clanking, then the drop's wind and rail rumble up to top speed and easing off. `mix-level1` was re-rendered with them.
`music-title`, `music-level1…5`, `mix-level1…5` and `sfx-sheet-level1` were re-rendered for #416 on the
game's own Web Audio graph; the `-base` / `-seam` / `-full` / `-frenzy` variants are from before it (renamed from `scrim-*`),
and the re-renders match their old numbers to within 0.1 LU.
`music-results-win` / `music-results-lose` (and their `-seam` renders) are the results screen's two cuts (#792): the win cut after a
2 or 3 star run, the lose cut after 0 or 1.
`level5-before` is level5's old score ("Hellgate", #391) as main played it, kept to compare with its rescore, "Slag Engine"
(#1440, industrial metal at 128): `music-level5` (every layer), `-seam`, `-base`, `music-level5-ramp` (`--layers ramp`) and
`mix-level5` / `mix-level5-boss` are the new score.

Listening rounds ended with #1430: a world's rescore ships as its default, judged keep / redo in #1436, with its old score kept as
`<level>-before` (`--music <level> --name <level>-before`) and `<level>-before-mix-boss` beside the new renders. Level 10's
(#1758, "Night Shift Express", the redo of #1243's "Lullaby for the Last Shift") renders as `music-level10` (the first 30 s, every
layer), `music-level10-seam`, `music-level10-base` (30 s of base alone), `music-level10-ramp` (`--layers ramp`) and
`mix-level10-boss`; `level10-before*` are #1243's score it replaced. A listening round's `theme-<slot>-<name>` renders (#1178's three level 10
options) were deleted with their options.

Revisions overwrite the same names, so this folder always holds the current sound.

The night takes (#2471): `music-level{1,2,3}.night` climb the layers (`--layers ramp`; by day `music-level1`, `music-level2-ramp`, `music-level3-ramp`),
`music-level{1,2,3}.night-seam` cross the loop seam on every layer and `mix-level{1,2,3}.night-boss` (`--mix <level> --boss --night`) have the guns, the boss and the sting.
