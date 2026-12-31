// The boss step's per-level checks (`bossCheck` in steps/boss.mjs), apart so a unit test can hold them to the levels.

/**
 * The finales the boss check summons: Theme Park's Golden Blimp (#181), Desert's Giant Scorpion (#318),
 * Ocean's Kraken (#183), Antarctica's Yeti (#319), Inferno's Magma Titan (#320), the Climbing Gym's Medusa (#521), Neon Metropolis's Helicopter (#325), Jungle Ruins's Temple Guardian (#1180) and Sky Harbour's Kite Fortress (#1755). `minOnScreen` first-phase weak points
 * must be on screen after the boss alone has moved `settleS` s (the scorpion bursts out of the sand, the Kraken's tentacles
 * rise out of the water, the Yeti has climbed its ridge and thrown, the Titan has climbed out of the lava and opened its heart, the Helicopter has dropped in, the Guardian has torn out of the ground, the Kite Fortress has risen out of the clouds and lit its first lantern); `midSettleS` lets the last phase surface before `midShot`.
 * `firstPhase`: the id prefix(es) of the first phase. `minProjectiles`: thrown things (the Yeti's snowballs) on screen
 * in <level>-boss.png, each then shot through processHit as a normal kill that leaves the boss's hp alone. `midPhases`: phases
 * between the first and the last, each cleared after `midSettleS`. `midShots`: per mid phase, null or `{ name, ids }`: once it
 * surfaces, only weak points whose id starts with one of `ids` may be exposed, and it is shot as `<level>-<name>.png`
 * (the Medusa's stare: only its two snakes, nothing on her face, #1752). `rideTo`: the track fraction to ride to first, for a boss
 * that stays where it is (the Medusa in the Starr; the Guardian ahead of the finale's straight; the Helicopter over the face-off's avenue, #871: summoned wherever the
 * wall clock had taken the car, it hung over the frame's top edge behind the drones) rather than coming to the rider. `passShots`: track fractions ridden to
 * after `midShot`, each a `<level>-boss-pass-<percent>.png` (the ride past the Medusa, ducked for her last phase). `summonAt`:
 * for a boss that picks its place off the rider's (the Yeti's ridge ahead), the track fraction the ride is frozen at when it
 * is summoned, the camera then going back to `rideTo`: the rider's view from a little before where it arrived, far enough
 * back that its lobbed snowball stays inside the frame (#920). All are fractions of the lap, so they move whenever the
 * track is reshaped: `bossChecks.test.ts` holds `rideTo` and `summonAt` to the boss's first 4 s on the ride (#769 moved
 * the Medusa from 0.69 to 0.59 of the lap and the step rode on to 0.7, past her; #926 moved her finale to 0.68–0.75), `summonAt` past `rideTo` and `passShots` after it.
 * `towShots`: `[{ at, name }]`, level 1's catch (#1888): summoned at the first, the ride jumped to each in turn and the boss
 * stepped onto its tow place, shot as `<level>-<name>.png`, before `rideTo`.
 * `openShot`: `{ id, name }`, after `midShot` the boss stepped 2.2 s (recentred) and on until weak point `id` is open on screen, shot as
 * `<level>-<name>.png` and at 390×844 as `<level>-<name>-phone.png`, where it must be on screen too.
 * `handoff`: `{ settleAt, at, name }`, level 1's hand-off (#1890): once the boss is beaten, the ride jumped to `settleAt` on
 * the tow's line and the boss stepped onto its place there (a long jump leaves it lagging), then to `at` past the tow's end and
 * the boss stepped until it lets go of the car (`<level>-<name>.png`) and on until it crashes, then `<level>-boss-down.png`,
 * which must have its centre in the view.
 * `fightSeconds`: the seconds from the boss's arrival to the run's end (`RUN_SECONDS` less its level's `bossAt`) the step's
 * fight must fit, when not `BOSS_FIGHT_SECONDS` (the Kraken comes at 38 s of 60, #2082). `bossChecks.test.ts` holds it to the level.
 * `lastShot`: `{ at, name }`, the track fraction ridden to after `midShot` for the last phase's hits, shot as `<level>-<name>.png`
 * with the last phase on screen (the Guardian's heart from inside its throat, #1419), so the kill and its burst come there.
 * `breakAt`: track fractions whose breakable span (#1498) the step breaks before its pass shots, as a rock landing there does.
 * `holdLevelTime`: the level timer is held from the run's start, for a fight whose level-timed events would otherwise
 * be on: level 9's crosswind (#1398) gusts at 5–10 s, so the step's real bullet, fired ~7 s in, was blown off the storm lantern,
 * where the real fight comes after the last gust.
 * `lastRideTo`: the track fraction ridden to once the first phases are cleared, for a last phase fought somewhere of its own
 * (the scorpion's stinger in its sinkhole beside the final lift, #1365; `midSettleS` then covers its dive and the funnel opening; the Mine Wyrm's heart
 * inside its coils round the helix's last turns, #1414).
 * `killCam`: the step then ends the run and checks the results' kill-cam card (#1309). `faceOffS`: how far past the boss's
 * arrival `rideTo` may be, when not the usual 4 s (the Golden Blimp's second phase shows only over the tow, 46–56 s, #1426:
 * level1-boss.png is the car hanging under it). `ram`: level 3's freed whale (#1486): after `midShot` the step frees it, rides to
 * this fraction (under the sea, the head over the rider) and steps the boss until the ram holds the eye open, `<level>-boss-ram.png`.
 */
export const BOSS_CHECKS = [
  { level: 'level1', minWidthFrac: 0.15, weakPoints: 8, firstPhase: 'balloon-', lastPhase: ['cell-0', 'cell-1', 'gondola'], midShot: 'boss-gondola', minOnScreen: 1, settleS: 0, midSettleS: 0, rideTo: 0.897, faceOffS: 10, killCam: true,
    // The catch (#1888): 45.6 s, the rails' end ahead and the hook coming down, then 46.6 s, the car on the line (the tow from 0.880).
    towShots: [{ at: 0.877, name: 'tow-approach' }, { at: 0.883, name: 'tow-caught' }],
    // The gondola ringed as the gallery's target with its hatch open (#1889), in the desktop and the portrait phone frame.
    openShot: { id: 'gondola', name: 'tow-gondola' },
    // The hand-off (#1890): beaten mid-tow, still on the line short of the tow's end (0.9396), then set down past it, let
    // go, and the crash beside the track.
    handoff: { settleAt: 0.935, at: 0.941, name: 'tow-release' } },
  // On the flats, in his fight: left where the wall clock took it, a slow machine froze the ride over the first drop (0.222), where no part of him is ever in view (#3208).
  { level: 'level2', minWidthFrac: 0.15, weakPoints: 7, firstPhase: ['claw-', 'tail-'], lastPhase: ['stinger'], midShot: 'boss-stinger', minOnScreen: 4, settleS: 2, midSettleS: 4, rideTo: 0.8, lastRideTo: 0.886 },
  { level: 'level3', minWidthFrac: 0.15, weakPoints: 6, firstPhase: 'pad-', lastPhase: ['eye'], midShot: 'boss-head', minOnScreen: 3, settleS: 3, midSettleS: 3, rideTo: 0.56, ram: 0.622, fightSeconds: 22 },
  { level: 'level4', minWidthFrac: 0.15, weakPoints: 3, firstPhase: 'fist-', lastPhase: ['chest'], midShot: 'boss-chest', minOnScreen: 2, settleS: 4, midSettleS: 1, minProjectiles: 1, rideTo: 0.5, summonAt: 0.53 },
  // The Titan's midSettleS covers his dive (`SURGE.diveS`, 0.8 s) and the crest rearing (`riseS`, 1 s), #1781.
  { level: 'level5', minWidthFrac: 0.15, weakPoints: 4, firstPhase: ['vent-', 'heart'], lastPhase: ['crown'], midShot: 'boss-crown', minOnScreen: 3, settleS: 3, midSettleS: 2, rideTo: 0.795 },
  { level: 'level6', minWidthFrac: 0.15, weakPoints: 11, firstPhase: 'snake-', midPhases: 2, midShots: [null, { name: 'boss-stare', ids: ['stare-'] }], lastPhase: ['crown'], midShot: 'boss-crown', minOnScreen: 2, settleS: 2, midSettleS: 1, rideTo: 0.695, passShots: [0.71, 0.73] },
  { level: 'level7', minWidthFrac: 0.15, weakPoints: 3, firstPhase: ['searchlight', 'tail-rotor'], lastPhase: ['hub'], midShot: 'boss-hub', minOnScreen: 2, settleS: 2, midSettleS: 0, rideTo: 0.67 },
  { level: 'level8', minWidthFrac: 0.15, weakPoints: 5, firstPhase: 'chest-', midPhases: 1, lastPhase: ['heart'], midShot: 'boss-lowered', minOnScreen: 2, settleS: 2, midSettleS: 1, minProjectiles: 1, rideTo: 0.82, lastShot: { at: 0.898, name: 'boss-inside' } },
  { level: 'level9', minWidthFrac: 0.15, weakPoints: 3, firstPhase: 'wing-gem-', lastPhase: ['chest-gem'], midShot: 'boss-chest', minOnScreen: 1, settleS: 2, midSettleS: 0, rideTo: 0.8,
    breakAt: [0.843], passShots: [0.843], holdLevelTime: true },
  // The Wyrm's midSettleS covers the longest wait between its beats: the dive's first half and the heart opening (1 s), #2331.
  { level: 'level10', minWidthFrac: 0.15, weakPoints: 11, firstPhase: 'crystal-', midPhases: 4, midShots: [null, { name: 'boss-lunge', ids: ['back-'] }, { name: 'boss-side', ids: ['heart-1'] }], lastPhase: ['heart'], midShot: 'boss-heart', minOnScreen: 2, settleS: 2, midSettleS: 1.2, rideTo: 0.62, lastRideTo: 0.735 },
]
