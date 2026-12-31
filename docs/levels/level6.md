# Level 6, Climbing Gym: design brief (#1353)

Steering #1347: the ten levels must stop feeling like the same thing in a different world. This brief says what only the
Climbing Gym has and turns it into build issues. It keeps Alex's blockout, the ride's four moments and his playtest notes
(#513, #558, #583, #671, `README.md` here). Before: `level6-sheet-before.jpg` (the ride review, 2 Dec 2026, a frame every 2 s).

## Identity

Every other world is a place nobody lives: a fairground after hours, wilderness, ruins, the sky, a mine. The Climbing Gym
is a real building, Alex's own, and it is **open**: people are climbing in it while you ride. A small car in a big hall
(#592), it runs up the walls those people climb, through their training cave and over their crash pads. The pests are the
gym's, and the gym's queen sits in its star. What only this level can do is put someone *you care about* inside the shot:
the climbers are friends (#518), and the level's moments are about them, the building reacting, and the Medusa being
Medusa.

## Today's run, honestly

From the review (seed 1337, this session's Chrome, not `--match-ci`): nothing shootable 7% of 57 s (one gap, 36.8 s for
1.3 s), boss framed 80% (ceiling 70%), base score share 77% (cap 80%), bunching p90 3 (level 6's own cap is 3; 4 in one aim
circle for 1 s from 29 s), the Medusa down in 12.4 s (floor 12). The run passes every gate, with almost no margin on
`challenge`.

| Seconds | What happens | What is wrong |
|---|---|---|
| 0–2 | The station under the Arch, "Chalk Dust!", "Climbers are friends. Don't shoot them!" | A good lesson; 0 shootable at 2 s |
| 4–10 | Dust bunnies round the Flame and up its fire's updraft, through the heartline roll over it | The gym's best image (#583). The bunnies are grey puffs that could be anywhere, and the fire is scenery that never affects anything |
| 12–15 | "Rats on the Mats!", the Training Area's cave | The dark section every level has (Desert's tomb, Antarctica's ice cave, Jungle's temple, Sky Harbour's whiteout, the Theme Park's tunnel). The climbers on the mats are only things not to hit |
| 16–18 | "Lanternflies!": groups landing on the walls where you look | A swarm landing in groups, like level 10's bat colonies and level 7's drone rings. The lanternflies ignore the climbers beside them |
| 19–21 | The V2 / V8 sign: shoot it to take the harder branch (#702) | The gym's one rider-triggered moment. Keep it |
| 22–28 | The wall ride up Alaska, the roll at the trusses, "The Pack!", the golden target by the roof | Climbers on the wall beside the car are wallpaper. The roll at 21 m is a thrill with lanternflies on a wall |
| 29–34 | The dyno's jump gap, the auto-belay drop into the pit | The drop is the gym's own mechanic. Nothing changes when it happens; the bunching peak (4 in one circle) is at 29 s |
| 36–38 | The helix up out of the pit | The run's only gap (36.8 s, 1.3 s) and 0 shootable at 38 s, round the crash pads on the pit floor |
| 40–52 | "The Starr Awakens!": the Medusa rises, eight snakes, then the crown snake | A big figure ahead whose weak points you cut in order while the car swings in front of it. That is the Kraken (3), the Yeti (4) and the Golden Blimp (1) with snakes. Neither the ride nor the hall changes |
| 52.5–57 | After she falls: 4.5 s to the end | 0 shootable at 54 and 56 s, 8 pests alive out of sight. The run ends on a cruise, not the fight (`RIDE-KIT.md` rule 4) |

The level's hand-made parts (the hall, the ride, the climbers) are its own. The waves and the boss are where it turns
generic: pests land where you look and wait to be shot, and nothing in the hall reacts to the rider or to the people in it.

## Signature moments

**(a) Special mechanic: belay duty** (#1391, built: `combat/belay.ts`, `belayBoard.ts`, `useBelayHunt`). The pests go *for* the climbers. A lanternfly landing on Alaska or a rat on the
mats picks the nearest climber in reach the rider can see (700 units; a wave of floor pests puts its climbers on the
wall nearest them, `placeWallClimbers` `near`) and crawls towards them in 2.5–4 s, and the climber's green chevron blinks
amber. Shoot it in time
and they are saved ("Saved!", a bonus). If it reaches them, they peel off onto their rope (a whipper: a drop, a swing, a
hang): the run's first is a warning, each later one costs the combo (`hazardHit`, #3199), and none costs points. The shots that matter are right next to a figure you must not hit, so the
rider picks instead of sweeping. No other level puts a friend at stake.

**(b) Set pieces**
- **The catch** (#1393, shot to trigger, ~25–27 s): at the wall ride's top, as the car rolls onto its back under the
  trusses, the climber beside it shouts "Falling!" and peels off. Shoot the lit quickdraw between them and the car within
  ~1.5 s and the rope bites: they swing out in front of the car, upside down like the rider, thumbs up ("Caught!"). Miss and the
  auto-belay lowers them slowly. No climber ever hits the floor.
- **The crash pads** (#1394, built: `crashPads.ts`, `CrashPads.tsx`, the "Crash Pads!" wave's `pads`; shot to trigger, ~33–41 s): the pack's rats sit on the folded crash pads on the pit floor. Shoot a pad's
  buckle and it springs open flat, flipping its rats high over the pit to tumble across the helix's view ("Flipped!").
  It fills the run's one gap, with a thing only a gym has.

**(c) Mid-run twist: the fire alarm** (#1392, ~29 s). The Flame's smoke has been gathering under the trusses since the
station, and the car rolls through it at the wall ride's top. As the car stops on the Shield for the auto-belay drop, the
alarm goes: a bell, the house lights down, white emergency lamps and slow amber beacons down both long walls, green exit signs, and the sprinklers open as the car falls into
the pit. The climbers lower off and file out ("Everybody Out!"); from here the gym is the pests'. In the rain the
lanternflies can't glide and crawl the walls, wings shut. The pit, the helix and the Medusa all happen in the alarm.
The building itself reacts and the people leave; the lights stay on: about a third darker than before it, with floor,
walls and roof still told apart, whatever the chain (#2853).

**(d) The boss: the stone gaze** (#1395, 40–56 s; built: the stare and the stone, her kill at ~55 s (the boss step's 20 s window, decisions inbox). The car's crawl is built (#1627: 49.5–54 s on a short straight facing her, freed when the stare breaks, `gym/stoneCrawl.hot.ts`); stone pests are built (#1892: three rats on the pit floor and four dust bunnies hanging nearer than her snakes (#2260), let loose as her eyes open, and any pest it holds, still and grey, shatter on one hit for a 10-point bonus, not double score: the score band, decisions inbox)). After her first eight snakes two pale jade snakes rear over the
Medusa's brow, the jewels beside her nose light up and her eyes open ("Don't Look!"). Her gaze sweeps the hall, and what it touches turns to stone: holds, walls,
pests (a stone pest shatters on one hit). When it reaches the track, the rails ahead go grey and the car grinds to a crawl
while grey creeps in from the screen's edges. Shoot both snakes of her stare to break it (#1752: only snakes are ever targets, never her face): the stone cracks off the hall, the car lurches
on, and the crown snake's last phase ends the run on her kill.

## Variety row

| Ride elements | Enemy behaviours | Boss mechanic | Special mechanic | Mid-run event |
|---|---|---|---|---|
| Station launch through the Arch, head-chopper, heartline roll over the Flame, dark cave, shoot-to-switch route choice (V2 / V8), wall ride up Alaska with a roll under the trusses, jump gap (the dyno), drop track (the auto belay) into the pit, helix, serpentine at the boss, **the gaze's crawl** | Pests that hunt the climbers (belay duty); dust riding the Flame's updraft; rats flipped into the air by crash pads; lanternflies grounded by the rain; climbers who whip, get caught and evacuate | The Medusa's stone gaze: it turns the hall to stone and stops the car until her jewels are shot | **Belay duty** (protect the climbers from the pests) | **The fire alarm** (sprinklers, alarm light, the gym evacuates) |

Checked against `docs/RIDE-KIT.md`, the levels' configs and the three briefs on `main` (`level1.md`, `level2.md`, `level5.md`);
`docs/LEVEL-KIT.md` has no variety table yet (#1359), and #1360 compares all ten briefs:
- **Belay duty** is the only mechanic with friends at stake. Level 1's Barker's Call picks targets by colour and level 2's
  carrion crows react to kills; here the enemies hunt the people you protect. Level 2 already dropped a decoy idea because
  of the climbers. Any later brief with bystanders gives way: they are the gym's.
- **The catch and the crash pads** are both shot to trigger, and neither sets off scenery the way Ring the Bell (1), the
  sun mirror (2) or level 5's plug do. The catch is a rescue. The pads throw live enemies up to be shot; level 2's dune slip buries a pack, and level 1's
  fireworks are new targets.
- **The fire alarm** is not weather: the haboob (2), blizzard (4) and whiteout (9) are the sky's. The light is white and
  amber, never red (the haboob's red dusk) and never dark (the Haunted Mine and the Night Rides). The Runaway Wheel (1)
  breaks the world; here the building raises an alarm and empties. Level 5's Overflow is the world rising on the car
  (lava the rider uncorks); the alarm is the building emptying, with no threat to the car.
- **The stone gaze** changes the car's speed and the hall's material, on the rails. Level 1's blimp lifts the car off the rails,
  and level 2's scorpion caves the ground in. If level 4's brief (#1351) freezes the car in ice, #1360 picks one; the gaze is
  Medusa's own myth and the gym keeps it.
- **Shared elements, kept on purpose:** the jump gap (2, 8, 9), the drop track (5), the dark section (1, 2, 4, 8, 9) and
  shoot-to-switch (only here so far). They are built from Alex's gym (the dyno, the auto belay, the Training Area), not
  its signature.

## Build issues, in build order

All P1, M4, `agent:blocked` until this brief merges. Each PR shows the review sheet before and after and holds the
`pacing`, `bossFramedShare` and `challenge` gates and the `scene` ceilings.

1. #1391 Belay duty, the special mechanic (built).
2. #1393 The catch, shoot the quickdraw to save a falling climber. **Built**: `gym/theCatch.ts` (the site on Alaska's top from the ride's plan, the 1.5 s window), `gym/theCatch.hot.ts` (the fall, the caught swing upside down with a thumbs-up, the auto-belay's lower at 90 u/s), `gym/TheCatch.tsx` (the climber, a bystander; the gold quickdraw, a `prop` target while the window is open; "Falling!" / "Caught!"), `THE_CATCH` +100 in `maxScore`, the `ropeBite` and `cheer` sounds. The climber peels off as the car climbs Alaska (~25 s on the level timer) and is at the wall's top ahead of it. The review player shoots the nearest target first, so it catches them late in the window (26.3 s), as the car passes them; a rider who shoots the quickdraw at once sees the swing ahead of the car.
3. #1394 The crash pads, shoot a buckle to flip the pack over the pit (built).
4. #1392 The fire alarm, the mid-run twist. **Built**: `gym/fireAlarm.hot.ts` (the timeline on level time: the alarm at the drop track's stop, 28.5 s, pinned to the ride's plan by `fireAlarm.test.ts`), `gym/FireAlarm.tsx` (the smoke's sheets under the trusses, the strip lights' pools down to 15 % and their fittings to 60 %, white emergency lamps and amber beacons (0.8 pulses a second, held steady under Reduced motion) that light the hall through `grimeShader.ts` `ALARM_LIGHT`, #2853, the exit signs, the sprinklers' rain over the pit and the north hall, "Everybody Out!"), the climbers lowering off and leaving (`Climber`, no longer bystanders). #1475 added the bell (`fireBell`) and the sprinklers' hiss (`sfx().rain`), and the lanternflies grounded by the rain, crawling with their wings shut (`rainCrawl`). Still to come (#1881): the Flame doused to steam, splashes on the mats.
5. #1395 The Medusa's stone gaze, the boss's ride-changing phase, and the run ending on her kill (after #1392).

1, 3 and 4 are independent of each other.
