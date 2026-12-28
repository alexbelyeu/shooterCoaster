# Vision — ShooterCoaster

_Owned by the Director. v1 written by the first Director run (2026-10-19); v2 on
2026-10-26 (M1 closed, M2 brought forward, launch-week framing); v3 on 2026-11-02 (M2
closing on two items, M3 opened a week early with the finales and Level 6, milestones on
GitHub); v4 on 2026-11-09 (M2 closed; Alex's playtest bar — 60 s runs, no spawn gaps, a big
title world — leads M3; Level 6 becomes the Climbing Gym built through a level kit,
`docs/LEVEL-KIT.md`; Neon Metropolis deferred; enemy art briefs in `docs/art/ENEMIES.md`); v4.1 on 2026-11-13
(Alex, #513: Level 6 is **his own climbing gym**, built from his blockout, with don't-shoot
climbers, rats / lanternflies / dust bunnies and the Medusa of the Starr); v5 on 2026-11-16 (Level 6
shipped; Alex's gym notes #558, the fire #583 and the MacBook Neo stutter #561 lead week 5; smooth on a
modest laptop moves into M3); v6 on 2026-11-23 (Alex, #610: **ten levels at the highest degree before
the first public post**; #703: every ride a thrill through the ride kit, `docs/RIDE-KIT.md`; M4 becomes
"Ten worlds, every ride a thrill"; Neon Metropolis returns as level 7; the idea backlog, emptied in week 5,
is rewritten); v7 on 2026-11-30 (M3 closed: the Neo verdict and Alex's gym replay are in; levels 9 and 10
designed as **Sky Harbour** (#1170) and the **Haunted Mine** (#1171); each world carries its own cast in its own
chunk; the idea backlog, emptied again in week 6, is rewritten); v8 on 2026-12-07 (Alex's playtest of all ten
levels, #1728–#1736, leads week 8: finish what exists before more set pieces (#1347); level 9's boss becomes the
Kite Fortress, #1755; every level's score in one band, #1746); v9 on 2026-12-14 (week 8 stalled at the merge
gate: every PR's CI cancelled from outside the repo since 11 Dec (#1829), so week 9 lands the ~16 finished PRs
before any new set piece; three world-chunk budgets settled; the idea backlog, all shipped, is rewritten); v10 on
2026-12-21 (the gate cleared and ~200 PRs landed: M4 is a release candidate waiting on Alex's sign-off, #2203; **M5
"Ready to show"** opens with the first public post, a first run that earns a star (#2206) and phones from real data;
no budget raises while #2204 makes room); v11 on 2026-12-28 (~390 commits in a week and the idea backlog empty again:
**no new systems until Alex signs M4 off**; the queue is the first ride, real phones and finishing what is started).
Rewritten or amended weekly; direction changes are logged in DECISIONS.md._

## Elevator pitch

A rollercoaster ride through spectacular themed worlds where you blast everything
that moves. Instantly playable in a browser, gorgeous in motion, tight arcade
scoring that makes you want "one more run". Think *House of the Dead* pacing on a
*Planet Coaster* ride, drawn like a stylised low-poly diorama.

## What "AAA" means here

Not photorealism and not asset packs. **Cohesion, polish and feel** within a
code-generated, flat-shaded, saturated look:

- Every frame could be a wallpaper: deliberate palette per biome, a sky that belongs
  to that biome, fog that matches the horizon, a sun that lights the scene.
- Nothing reads as "programmer art": no hexagonal sticks, no thin-wire tracks, no
  black blobs for enemies, no empty plains, no z-fighting.
- Every input has feedback within one frame: muzzle flash, hitmarker, enemy hit
  flash, pop, popup, sound, combo meter. Shooting must feel *great* before anything
  else matters.
- The ride is a character: speed, drops, banking, structure whooshing past.
- **A run has a shape, and it is 60 seconds long.** Every level, every mode (Alex, 8 Nov):
  waves *arrive* from the first second, there is almost never a moment with nothing to
  shoot, the pace rises, the boss arrives around two thirds in and the fight ends the run —
  never a timer quietly reaching zero. Theme Park's density ("it always seems like you could
  hit most of them") is the bar every level is measured against (the smoke's `pacing`
  metric: no-target share and longest gap, #450).

## Pillars

1. **Spectacle in motion** — speed, drops and set-pieces; every biome has landmarks
   and moments you remember (the volcano erupting, the Ferris wheel passing overhead,
   the aurora over the ice fortress).
2. **Juicy, readable shooting** — enemies pop against the scenery; every hit has
   feedback (flash, particles, audio, combo escalation, slow-mo on streaks).
3. **Arcade mastery** — scores, stars, combos, accuracy, local leaderboards, a daily
   seeded run, ghosts later; short runs (60–120 s) with high replay value.
4. **Cohesive stylised look** — code-generated geometry, shaders and post-processing
   with a strong art direction per biome; polish over realism.
5. **Runs everywhere** — smooth on a mid-range laptop and on phones (touch), fast to
   load, no blank screens.

## Quality bar (checked by QA on every PR)

- **First 30 seconds**: title → riding → first kill must feel instant and
  impressive. No blank canvas, no hitch on the first shot, music under the ride.
- **No screenshot-worthy bugs**: floating props, z-fighting, empty stretches,
  invisible or unreadable enemies, blown-out skies, geometry clipping the camera.
- **Each level** has a distinct silhouette, palette, sky, enemies, landmark, music
  and at least one set-piece moment.
- **Readable in the dark too**: on Inferno (and any night level later) the track, the
  landmark silhouette and every enemy must be identifiable in the 10 s ride
  screenshot without raising the exposure of the whole frame. Emissive edges and
  rim light, not a brighter sky.
- **Per-frame budget**: ≤ 250 draw calls, ≤ 250k triangles per level on the smoke
  test; no per-frame allocations in hot paths; everything created is disposed.
- **Bundle**: `budgets.json` is a ceiling, not a target. What a stranger waits for is startup: 296 KB (290 on 28 Dec).
  Each world has a ceiling for its own chunk (`worldChunkGzipKB`, 30–55 KB gz) and the code every level loads has one
  (`sharedJsGzipKB`, 496.5); the total is their sum. A world loads in its own chunk with its own enemies, boss and score
  (#1188, #1682), and never adds to startup. World ceilings carry about 1.5 KB of room so that two finished PRs fit together;
  that room isn't a feature fund (decision 2026-12-28, #2943).
- **The ride is a thrill** (`docs/RIDE-KIT.md`): every level's ride is a storyboard with a start, a drop,
  airtime, a near miss and an ending, inside the comfort limits (`rideComfort.ts`).

## Art direction per biome

| Level | Biome | Palette / sky | Hero landmark | Set-piece | Enemies (readability colour) |
|---|---|---|---|---|---|
| 1 Theme Park | themePark | Saturated greens, candy primaries; bright blue sky with soft clouds, warm sun | Ferris wheel, carousel, midway | Fireworks on combo streaks; passing under the wheel; **finale: the Golden Blimp** | Balloons (any bright), golden balloons |
| 2 Desert | desert | Gold dunes, red mesas; warm hazy sky, low orange sun, dust | Pyramid, rock arches, mesas | Sandstorm wave; dust devils; **finale: Giant Scorpion** | Scorpions (dark on gold), crows (black on pale sky) |
| 3 Ocean | ocean | Teal water, deep blue horizon; cool sky, sun shafts | Sunken city, sea stacks | Shark wave breaches; whale passing; **finale: Kraken tentacles** | Jellyfish (glowing), sharks (white belly), flying fish (silver) |
| 4 Antarctica | arctic | White/blue ice, violet shadows; pale cold sky, aurora | Ice fortress, glacier walls | Aurora intensifies with combo; blizzard wave; **finale: Yeti** | Snowmen (navy scarves/coal — never dark bodies on snow), brutes |
| 5 Inferno | volcanic | Obsidian black, lava orange; **dark ash sky with red underglow** (never daytime blue). Lava rivers, crater rim and rails glow so the frame reads even though it is dark | Volcano, lava rivers | Eruption: shake, fog pulse, ember rain; **finale: Magma Titan** | Wisps (glow), imps (orange), golems (cracked lava), drakes |
| 6 Climbing Gym (M3, #513) | gym (the first **interior** biome) | Alex's real gym from his blockout (`docs/levels/`): a tall white hall, steel trusses, strip lights, windows above the low walls; white / grey walls with painted bands (yellow / black at the Starr and the Shield, blue / purple waves at the south end, green outlines on the Tree), holds in every colour, grey mats, black rope zones with a red stripe, chalk in the air | The **Starr** (a yellow / black star over a sunken pit), the **Flame** boulder with realistic fire burning on it that lights the hall (#583), the **Tree** (a barked trunk on roots with a gap under it, becoming a headwall), the Arch, the glass gym room. **Much bigger than the blockout's first scale, grimy "spectacularly Bushwick", in low, moody light** (#558) | Four ride moments (#514): thread the Arch, spiral round the burning Flame, **through the Tree's gap** and skim the glass room, dive into the Starr pit; the ride as fast as Theme Park's; **finale: the Medusa of the Starr** (#521), snakes in her curly hair as weak points; bony, a strong jaw and a large defined nose, two jewels on the bridge (#558) | New York rats, dust bunnies (#515), spotted lanternflies flashing red (#516); **climbers are bystanders**: shooting one costs points and the combo (#518) |
| 7 Neon Metropolis (M4, #322) | city (night) | Deep indigo sky with a warm haze at the horizon, magenta / cyan neon, wet asphalt reflecting it, towers with lit windows | The hero tower and an elevated train line the track threads | Launch down an avenue, a lift up a tower's face, a drop between towers, a head-chopper under the train (#871); **finale: the Helicopter** (#325) | Hover drones (dark, cyan rims), billboard bots (magenta faces) |
| 8 Jungle Ruins (M4, #869) | jungle | Deep greens and wet stone, white-gold sky, valley mist, god rays | A stepped temple pyramid, a waterfall, rope bridges | Up the temple's stairs, a drop through the waterfall, the temple as a dark ride, a jump gap over a ravine; **finale: a temple guardian** | Toucans, spider swarms on the walls, carnivorous plants |
| 9 Sky Harbour (M4, #1170) | sky (no ground) | Dawn: deep cerulean overhead to peach and gold at the horizon, a low gold sun; a lit **cloud sea** under the track is the horizon (fog = its colour); green turf on white stone islands, brass and timber | The Harbour Island: lighthouse, piers, cranes, a mooring mast with a moored airship; waterfalls pouring off island edges | Launch off a pier, lift up the lighthouse, **the drop off the island's edge into the cloud sea**, a waterfall near miss, a jump gap between islands, a corkscrew round the mast; **finale: the Storm Roc**, a thunderbird rising out of the clouds | Kite raiders (red kites against peach / blue), storm puffs (grey clouds flashing yellow) |
| 10 Haunted Mine (M4, #1171) | mine (interior #2) | Warm lantern orange against cold crystal cyan / violet; rough rock, timber shoring; readable in the dark like Inferno | The crystal cavern's geode, an underground lake mirroring it, the headframe wheel up the shaft | Chain lift up a trestle, a drop down the shaft, runaway-train swerves past the shoring, a skeleton's cart racing on a side rail, a splash across the lake; **finale: the Mine Wyrm**, a crystal-backed rock worm out of the cavern wall | Bats (red eyes, red wing edges), ghost lanterns (cold green), skeleton miners on carts |

**The title screen is a world too** (#436): the park must read as a big, expansive,
intricate theme park to the horizon — rides, a crossing coaster line, midway rows, crowds,
water, lights, layered skyline silhouettes in fog — never a green plain, and still fast from
the first paint (#376's poster and budgets). Enemy and boss looks follow `docs/art/ENEMIES.md`; everything drawn over or around the world (screens, HUD, share card, store art) follows `docs/art/PERSONALITY.md`, the game's own personality: the travelling fair's shooting gallery.

Rules of thumb: enemies must contrast with *both* terrain and sky from the camera's
usual angle; fog colour equals the sky's horizon colour; the sun colour tints
highlights; landmarks are 2× the size that feels right on paper
(see `.claude/skills/shooter-coaster-level-design`).

## Roadmap

The roadmap runs as **GitHub milestones** (Alex, #192): this file keeps each milestone's
exit criteria; the milestone on GitHub is its issue set and progress bar. The Director
owns both (PROTOCOL.md "Milestones").

### M1 — "Looks and feels like a game" — **done 2026-10-26** (one week)

Every exit criterion is met on `main` @ 51a5165: per-biome sky dome, lighting, fog,
colour grade and baked environment map (Inferno is dark); lattice towers and scaled
rails; readable enemies (rim light, white snowmen, readable-spawn rule); muzzle flash,
hitmarker, hit flash, rotation-only kick, first-person gun; HUD, results and level
select redesigned; touch end-to-end with aim assist; combat + results + mobile
screenshots in the smoke; per-biome modules; 36 vitest files. The one leftover,
death variety (#29), moves into M2.

### M2 — "The arcade loop and the finale" — **done 2026-11-09** (weeks 2–3; GitHub milestone 1, closed)

Every exit criterion is on `main`: combo tiers with FRENZY slow-mo on game time; waves in
formations with a tell and a death style per enemy; the boss framework with the Golden
Blimp and the Kraken (and, since, the Giant Scorpion #348 and the Yeti #441); fireworks on
streaks; Inferno readable in the dark; a pause that freezes the run, settings, adaptive dpr;
the local leaderboard with initials (#346) and the Daily Run; weapon pickups; the smoke
green on `main` with a per-level perf gate (#305, #364, #372); `npm run clip`, the share
button and card, `/go/` paths, indexable text. One day over its 8 Nov due date. Week 2
(26 Oct – 1 Nov) was launch week in name only: the Showcase post (#102) is still in Alex's
hands.

### M3 — "Depth and spectacle" — **done 2026-11-30** (weeks 3–7; GitHub milestone 2, closed)

Every exit criterion is on `main` @ 06dcf2e: every run 60 s on one pacing template and every level ends on
its boss (the Magma Titan joined the five); the pacing gate now sees what the rider sees (#925) and levels
1–5 meet its targets of 3 s / 10% / boss 60% (#937); the title world as a park to the horizon; **level 6 is
Alex's climbing gym**, built through the level kit from his blockout, every one of his notes done through
28 Nov (the Tree to the end wall, #1119); enemy art in one style (#381's briefs, the crow, Inferno trio,
Kraken, Shark, Drake); the Neo verdict (#561, 25 Nov): **no frame over 50 ms in play or the countdown**,
the last stall filed as #1051 and fixed; audio boss sections everywhere and the gym's picked theme. The
Showcase funnel measurement moved with the launch to after M4 (Alex, #610). Alex's steering issues for the
gym (#513, #558, #583, #671) are his to close.

### M4 — "Ten worlds, every ride a thrill" (from 23 Nov, due 8 Jan; GitHub milestone 3)

Alex, 18 Nov (#610): no public post "until the game is AAA. We need 10 levels at the highest degree."
Alex, 19 Nov (#703): the rides are "lackluster. Make it way more fun." So M4 is quantity at the bar,
not quantity instead of it.

**Status 2026-11-30 (week 6 done, ~5½ weeks left):** done on `main`: the ride-kit storyboards for levels 1–8
(#863–#867, #871, #1009), every level a skill again (#1059: escape, spread, bosses that fight back), the
pacing targets on levels 1–5, level 7 content-complete (look, traffic, billboard bots, the highway, the
Helicopter, Neon Noir), level 8's slice and first ride, worlds in their own chunks (#862) and startup JS
down from 436 to ~360 KB gz, bosses to their briefs (#872, #873), remappable input (#1002), the PWA and
offline play (#1003), Boss Rush (#1012), the Daily ghost (#1043), Night Rides for levels 1–6. Left, as
this week's issues: level 8 finished (#1179–#1183), level 9 (#1170) and level 10 (#1171) from their
slices, levels 7 and 8 on the pacing targets (#1185, #1183), the on-ride photo re-scoped (#701), the
level select for ten worlds (#1191), the bundle room for the last worlds (#1188, #1189), #848's long-frame
ceiling, and the phone telemetry (dead until Alex runs `supabase/migrations/0002`/`0003`).

**Status 2026-12-07 (week 7 done, ~4½ weeks left):** week 7 put #1347's set pieces into every world (the
Runaway Wheel and the Blimp's tow; the scorpion's sinkhole; Free the Whale, Dragged Under and the Rogue Wave; the
Thaw, the Mammoth and Flash Freeze; the eruption's plug, the Overflow and drakes catching bombs; belay duty, the fire
alarm and the stone gaze; Spotted!, Grid Down, the Big Screen and the Rooftops; Shut the falls and the rope bridge;
Slip the Moorings and the Roc breaking the rails; Echo, bat roosts and skeleton miners), an enemy behaviour of its own
per level (#1607), and a score of its own for every world (#1430, #1437–#1444). Alex played all ten on 7 Dec
(#1728–#1736): music good on 1–8, scores fine on 1, 2, 6, but the Blimp and rats clip the ground, level 4 scores
17k, level 7 counts "91 of 88", the Kraken is fought unseen, the Medusa's face is shootable, **level 9 is half
built** (bare islands, a bird for a boss) and **level 10 is boring** (no boss yet, strobing rings, its score).
Left: those notes (#1737, #1738, #1745–#1758), the Mine Wyrm (#1337), levels 8–10's queued set pieces, 13 sent-back
PRs, and the production nightly (#1203). The on-ride photo (#701) and the long-frame ceiling (#848) are on `main`.

**Status 2026-12-14 (week 8 done, ~3½ weeks left):** Alex's 7 Dec notes on levels 1, 4, 6 and 7 are all on `main`
(the Blimp and rats off the ground, the turf lawn, level 4's score in band, "hits never exceed targets", the Medusa's
jaw and snakes-only, level 7 as demanding as the rest), and levels 9 and 10 have their new scores and level 9 its
dressed islands and the clouds parting. Then the gate stuck: since 11 Dec ~10:40 UTC every pull-request CI run is
cancelled by a request made with Alex's account from outside the repo (#1829), and `main` has been red since 12 Dec
on `world-sky`'s bundle budget (#1812), whose fix (#1822, carried by #1827) can't get a `verify`. Nothing has
merged since 12 Dec. Waiting, finished: the Kite Fortress (#1795) and the Mine Wyrm (#1718), level 9's and
level 10's bosses; the Maelstrom (#1563, which unblocks the visible Kraken #1747), the dune slip, the catch, the
Bloom, balloon animals, the Ghost Shift, the Titan's weak points, ambience beds, reduced camera motion. **Week 9
lands those before anything new** (decision 2026-12-14). Left for M4 after that: level 10's Echo without strobes
(#1756), levels 8–10 on the pacing targets (#1345, #1504), the sea that reads as water (#1748), Alex's theme picks
for levels 8–10 (#1436), and the phone frame data (telemetry still waits on Alex's migrations).

**Status 2026-12-21 (week 9 done, ~2½ weeks left): a release candidate.** The merge gate cleared on 16 Dec (#1829)
and ~200 PRs landed: every 7 Dec note on `main`; level 9's **Kite Fortress** and level 10's **Mine Wyrm** as their
bosses, seen whole and beatable by a 2 hits/s player; the Maelstrom and a Kraken always in view; Echo without strobes;
levels 8–10 on the pacing targets; a sea that reads as water, sandstone mesas, the caldera, a cave you can see; a
fairground station at GO; world cue sets; the Daily Run over all ten worlds from 1 Jan; a boss fight never breaks the
chain. The Director's playtest passes the ride step on all ten levels. What M4 still needs is **Alex's** (#2203): his
replay verdict, theme picks for levels 8–10 (#1436), and the telemetry migrations. If those migrations haven't run by
7 Jan, the phone criterion moves to M5. The studio's part this week is polish the playtest found (#2205 level 6's
empty opening, #2207 level 9's white-out, #2208 level 1's plain box, #2209 level 2's canyon walls), room in the
bundle (#2204), and the last ride-review follow-ups (#2176, #2177, #2185, #2192, #2200).

**Status 2026-12-28 (week 10 done, 10 days left): still a release candidate, much richer, still waiting on Alex.** Every
world gained its own Showstopper, prize gun, trick shot, champion, encore, rare visitor, car, station and an answer to a long
chain; the campaign has an ending; upright phones get waves placed for them. In the Director's playtest every ride keeps its
chain and every boss falls, on desktop and phone. M4 closes on Alex's word alone (#2203, cut down to three rides and a reply).
The phone criterion moves to M5, where #2967 measures it without the telemetry migrations.

Exit criteria:
- **Ten levels**, each at the quality bar above (its own silhouette, palette, sky, landmark, enemies
  drawn to `docs/art/ENEMIES.md`, a set-piece, a boss finale, its own theme Alex picked), all on the
  60 s pacing template, perf gate and pacing budgets green. Levels 7 Neon Metropolis (#322) and 8
  Jungle Ruins (#869) first; 9 and 10 from `docs/LEVEL-KIT.md`'s ranking (Sky Harbour, Haunted Mine).
  Night Ride variants don't count.
- **Every ride a thrill**: levels 1–6 and every new world ridden as a ride-kit storyboard (start,
  drop, airtime, near miss, ending; #863–#867, #871), inside `rideComfort.ts`'s limits.
- **The on-ride photo** on the score card (#701).
- **Worlds load in their own chunks** (#862) and the startup JS goes down, not up (#861).
- Bosses all to their briefs (the Blimp #872, the Scorpion and the Yeti #873).
- Smooth on a modest laptop holds as worlds are added: the nightly `slow` part has a long-frame
  ceiling (#848) and the Neo verdict from M3 holds.
- Carried from the old M4: remappable input, PWA install and offline play, WebGPU only
  on real data (the capability event shipped, #851) and behind a flag (rule 7).

### M5 — "Ready to show" (from 21 Dec, due 31 Jan; GitHub milestone 4)

M4 makes ten worlds at the bar. M5 makes the game ready for strangers, then shows it: Alex's rule (#610) is no public
post before the game is AAA, and the W50 numbers show what strangers do today: they finish runs (61 % of starts) but
23 of 28 finishes earn no star, and some leave on the loading screen or in the intro.

**Status 2026-12-28 (week 1 of 6):** done on `main`: a first run earns a star (#2206), a first visit timed in the smoke with
ceilings (#2236, #2295), a stalled load that says so (#2254), pictures of the worlds on the level select (#2249, #2264),
results that celebrate (#2250), Swallowed's maw (#2130). The star criterion has no real players to read yet.

Exit criteria:
- **Alex's M4 sign-off** (#2203): every playtest issue (#1728–#1736, #1887) closed by him or its notes done.
- **A first run earns a star** on every level, and the results say how far the next star is (#2206); the weekly
  metrics show most real completes at 1★ or better.
- **The first 30 seconds of a stranger's visit**: from the link to the first kill with no blank screen, no
  unexplained wait and no text to read first, on a desktop and on a phone; measured by the smoke, not judged.
- **Phones from real data**: 60 fps on a 2020 mid-range phone at dpr 1.5 (moved from M4 on 28 Dec), read from the
  `ride_smoothness` event (#2967) or from telemetry once the migrations run, and no level over the phone frame budget in
  `studio-health`.
- **A first ride teaches one thing at a time** (#2966): never more than two calls on screen, and the line that teaches the
  Showstopper alone while it is up.
- **The production nightly green** three nights running (#1203).
- **The first public post** (the three.js Showcase draft from #102, refreshed by the Marketer), placed by Alex, with its
  `/go/` link measured in the weekly metrics.
- Carried: WebGPU only on real data and behind a flag.

## Idea backlog (pre-approved; builders may pull from the top when `agent:ready` is empty)

Ranked. Each must still be filed as an issue by whoever picks it up, following the
issue contract in PROTOCOL.md, with the milestone set. Items filed as issues are not
repeated here. Rewritten 2026-12-28: the last list's first three shipped in week 10.

**Until #2203 closes, only items that finish, fix or simplify belong here** (decision 2026-12-28): no new mode, collectible,
HUD element or per-level mechanic. An empty queue is fine; a run with nothing to build ends early.

1. **`spawnPlacement.ts` in parts** (M5): 1,392 lines covering formations, trackside, walls and view tests. Split by kind, no
   behaviour change, same spawn lists for fixed seeds. After #2971.
2. **One look at the HUD as a whole** (M5): every call, card, board and popup in one table (who shows it, how long, how big, what it
   gives way to), then cut or merge what says the same thing twice. After #2966.
3. **Spatial chunking + fog-distance cut** for whole-level InstancedMeshes; only if #2967 shows a level over the phone budget.

Not doing (from the slop-newyork review, #126): unpinned three.js from a CDN,
city-scale geodata, SSR / clustered lighting / cascaded shadows, leaf-card trees, FFT
water, the Preetham sky.
