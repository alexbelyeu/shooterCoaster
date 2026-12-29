# Everything the HUD shows during a ride

One row per call, card, board, popup and gauge (#2985), read from the code on 28 Dec 2026. Before adding or changing one, look here for something
that already says it, and update its row in the same PR. Look and voice: `PERSONALITY.md`. Sizes are CSS (`src/app/global.css`); files are under
`src/ui/hud/` unless a path is given.

Who gives way to whom lives in two places:

- `callStage.ts` `callRefused`: which calls show together. On every ride a milestone's call gives way to the Frenzy card. A first ride has two calls at
  most, in the order Showstopper line, Frenzy, wave card, wave line, milestone, Barker, and the Showstopper's line is alone.
- `src/effects/clearOfBoards.ts` and `hitPopupPlace.ts`: where points go. They never cover a sign (milestone, Frenzy, combo meter, Showstopper line)
  or the crosshair, keep off boards and cards where there is room, and off each other.

## Always up

| What it says | Who | When | How long | Size and place | Gives way to |
|---|---|---|---|---|---|
| The score | `ScoreDisplay.tsx` | the ride | all of it | Ultra, top left | nothing |
| "120 ahead of your best", "Best 9,400", "8,000 to beat" | `ScoreDisplay.tsx` (`src/combat/scorePace.ts`) | a best or a score to beat exists | all of it | one small line under the score | the rush's time in a Boss Rush |
| "1:23 on the clock", "1:23, best 3:12.4" | `ScoreDisplay.tsx` (`rushTimeLine` in `src/levels/bossRush.ts`) | a Boss Rush stage | all of it; stops at the stage's clear and in a pause | the same line | nothing |
| "5 of 86 hit" | `HUD.tsx` `KillStrip` | the ride | all of it | small, under the score | "Boss 2 of 8" in a Boss Rush |
| "Boss 2 of 8" | `HUD.tsx` `RushStrip` | a Boss Rush stage | all of it | as above | nothing |
| "World 3 of 10, Frozen Peaks" | `HUD.tsx` `TourStrip` | a Grand Tour stage | all of it | under the hit count | nothing |
| "50 seconds to go" and its bar | `TimerBar.tsx` | the ride | all of it; gilt from 15 s, vermilion from 5 s | Ultra number, top right | nothing |
| The track, the car, the enemies | `TrackRadar.tsx` | landscape only | all of it | bottom left, over pause | nothing |
| Aim, hitmarker, wind sock | `src/combat/Crosshair.tsx`, `SecondCrosshair.tsx`, `ReticleMarks.tsx`, `WindsockTick.tsx` | the ride; the sock only in a gust | hitmarker: a flash per hit | 48 px, at the aim | nothing |
| Last best's aim | `GhostCrosshair.tsx` | a ghost is saved | all of it | at its aim | nothing |
| Pause, sound | `HUD.tsx`, `src/ui/MuteButton.tsx` | the ride | all of it | bottom corners | nothing |

## Up while something lasts

| What it says | Who | When | How long | Size and place | Gives way to |
|---|---|---|---|---|---|
| Chain, multiplier, "combo" | `ComboMeter.tsx` | a chain of 2 or more | while it lives (window 2 s at ×1 down to 1.4 s at ×5) | 64 px ring, multiplier 1.6 to 2.5rem, bottom centre; on a phone held sideways 50 px and 1.7rem, down between pause and sound (#3051) | nothing |
| "combo lost" | `ComboMeter.tsx` | a ×2 or longer chain breaks | 0.9 s, 0.3 s more per milestone reached | the same meter | a new chain |
| "in the bag" | `ComboMeter.tsx` | the boss falls with a chain live | while the chain lives | the same meter | nothing |
| The rosette | `ComboMeter.tsx` `Rosette` | a chain of 25, 50, 75, 100 | while the chain lives | round the ring | nothing |
| The pickup gun and its time | `WeaponBadge.tsx` | a gun is picked up, or a daily's house gun | the gun's time; the whole ride for a house gun | 52 px ring and name, left of the meter; the ring alone on an upright phone and on one held sideways under 780 px wide, clear of the radar (#3059) | nothing |
| The rocket | `Showstopper.tsx` | a Showstopper is loaded | until fired | 64 px, right of the meter; by the thumb on touch | nothing |
| Boss's name and health | `BossBar.tsx` | the boss arrives | until it falls | 220 to 420 px wide, top centre (the Barker's place; he stops at the boss's tell) | nothing |
| "The Kraken is down!" | `BossBar.tsx` | the boss falls | to the end of the ride | the same board | nothing |

## Calls, cards and boards that come and go

| What it says | Who | When | How long | Size and place | Gives way to |
|---|---|---|---|---|---|
| "House rule: …" | `HouseRule.tsx` | a daily or a called rule; intro, Ready, Set | until GO! | one or two lines, 12% down | GO! |
| "Tap to skip" | `Intro.tsx` | the intro tour | until Ready | small, bottom | Ready |
| "Ready", "Set", "GO!" | `Countdown.tsx` | the start, a resume (no "Set") | GO! holds 0.8 s, 0.5 s on a resume | Ultra 3 to 7.5rem, middle | nothing |
| "Blues next!", "Blues now!" | `BarkerBoard.tsx` (level 1) | every 6 s from 3 s to the boss's tell; from 21 s on a first ride | the call 5 s, the next one's tell 1 s | board, 1.1 to 1.4rem, top centre | first ride: every other call |
| A wave's name, a boss's tell, a set piece's word ("Whale Freed!") | `WaveAnnouncement.tsx` card (`wave:incoming`, `wave:announce`) | a set piece or an enemy's first wave; 1 s ahead for a wave, 2 to 3 s for a boss | 1.7 s (`waveCard.ts`) | board, 1.5 to 2.3rem, 24% down | a newer card; first ride: Showstopper line, or Frenzy with another |
| A repeat wave's name, "Spotted!", the encore's "Grab the Gold!" | `WaveAnnouncement.tsx` line | the same events, sent as a line | 1.2 s | one 1.25rem line under the top board | a newer line; first ride: two calls above it |
| Vermilion frame | `WaveAnnouncement.tsx` `wave-tell` | every `wave:incoming` | 1 s | 6 to 12 px round the screen | nothing |
| "×5 Frenzy" and a gilt frame | `FrenzyFlash.tsx` | the chain reaches ×5, at most every 10 s | 1.5 s, the slow-mo's length | gilt board, 2 to 2.6rem, over the meter | first ride: Showstopper line |
| "That's 25!", "50, folks!" … | `ComboMeter.tsx` | a chain of 25, 50, 75, 100, then every 50 | 1.3 s | Ultra 1.75rem, tilted, over the meter | **the Frenzy card** (#2985); first ride: two calls above it |
| "You've earned a Showstopper! …" | `Showstopper.tsx` | the first one loaded, until read once | 4.25 s, or until fired | up to four lines, 1.1 to 1.4rem, over the rocket; on a phone held sideways up to 600 px wide, top centre between score and timer (#3059) | nothing |
| "Climbers are friends. Don't shoot them!" | `BystanderHint.tsx` | the first start ever of a level with bystanders | 3 s | two lines, 1.1 to 1.4rem, under the middle | nothing |
| Snow, sea, lightning or frost on the glass | `SnowSplat.tsx` | a boss's throw reaches the rider | 0.4 to 1 s | the screen's edges | a newer one |
| The on-ride photo's flash | `src/canvas/RidePhoto.tsx` | the photo is taken | 0.35 s | the whole screen | nothing |

## Points over the scene (`src/effects/ScorePopups.tsx`)

Six at most, three of them boss hits. Every kind climbs and fades in 0.35 s once its time is up (a trick 0.9 s).

| What it says | When | Solid for | Size | Gives way to |
|---|---|---|---|---|
| "+375" | a kill on screen | 0.56 s | 1.7rem, room 100×30 px | signs, crosshair, boards; the first to go over the cap |
| "+150 Blind!", "Shatter!" | a small bonus; its name once a ride (`bonusNames.ts`), points alone after | 1.4 s named, 0.56 s bare | room 200×84 px | signs, crosshair, boards |
| "Long Shot! +240" | a trick shot; no words on a first ride | 1.3 s | as above, call in gilt | as above |
| "+600 Sunrise!" | a champion, a prize, a rare or night sight | 1.4 s | Ultra 2.2rem | as above |
| The boss's last hit | the boss falls | 1.4 s | Ultra 3.3rem | as above |
| "−18 Don't shoot climbers!"; a climber pulled off or "Falling!" (no points) | a bystander is shot, a climber falls | 1.4 s | Ultra 1.9rem, vermilion | as above |
| "+100" on a boss | a weak point is hit | 0.56 s | 1.35rem, room 56×28 px, beside the weak point | signs; stops under boards |

## Words in the world itself

Painted on things in the scene, not over the picture: they pass with the ride and nothing makes way for them.

| What it says | Who | When |
|---|---|---|
| "V2" / "V8" and an arrow | `src/track/TrackSwitch.tsx` | the fork's sign, on a track with a junction; shooting it flips it |
| "LIVE", the station, the rider's score | `src/levels/environments/biomes/city/BigScreen.tsx` | level 7's Big Screen, on a tower |
| The park's name | `src/levels/environments/biomes/themePark/EntranceArch.tsx` | level 1's entrance arch |

## What said the same thing twice (#2985)

Cut or merged (`hud-says-it-once.jpg`: before on the left, after on the right):

| Repeat or clash | Now |
|---|---|
| Shooting a climber raised "−18 Don't shoot climbers!" and "Climbers are friends. Don't shoot them!" at once | The hit's popup says it. The hint is for the first start only |
| ×5 stood on every popup while the meter showed ×5; the popup's points already had it in | Points alone. The meter holds the multiplier |
| "That's 25!" was printed over the Frenzy card on a desktop, and hung under it on a phone, when a chain jumped past 15 and 25 together (a Showstopper) | The Frenzy card wins. The count and the rosette still mark the 25 |
| On a phone held sideways under 375 px tall and over 600 px wide, the first Showstopper's line ran under a wave card | The line hangs under the card, left of the rocket, at 1.1rem (#3064) |

Left alone:

| Looks like a repeat | Why it stays |
|---|---|
| "×5 Frenzy" over a meter that reads ×5 | The card names the slow-mo and shows for 1.5 s; the meter is what stays |
| "That's 25!" over a ring that reads 25 | Four calls in a long chain, 1.3 s each, and the only thing that points at the number |
| "Blues next!" then "Blues now!" | The first is a second's warning, the second is when it pays |
| "The Kraken Rises!" then the bar's "The Kraken" | One after the other: the card is gone before the bar hangs |
| "The Kraken is down!", the boss's points, "in the bag" | Three facts: it fell, what it paid, the chain is safe |
| The vermilion frame with a wave's card | The frame is seen while aiming, the card is read |
| Seconds to go, as a number and as a bar | The bar is seen without reading |
