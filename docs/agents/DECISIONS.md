# Decisions

Append-only log. Newest at the bottom.

**Don't edit this file in a feature PR.** Write each new decision as its own file in
`docs/agents/decisions/inbox/` (see the README there). The Maintainer folds the inbox
into this file every night. One writer means this file never causes merge conflicts.
Older years move to `docs/agents/decisions/<year>.md` once this file passes ~1500 lines.

Entry format:

```
## YYYY-MM-DD — Title (role)
Context · Decision · Consequences
```

## 2026-10-19 — Autonomous studio setup (setup session)

**Context:** Alex wants Claude to improve ShooterCoaster continuously with no human
code review, reporting weekly, within one Claude Max 5x subscription.

**Decision:** Scheduled cloud sessions in five roles (Director on Fable; Builders, QA,
Maintainer on Opus; Reporter on Sonnet), coordinated through GitHub issues/labels and
the docs in `docs/agents/`. Safety comes from CI (build, bundle budget, headless smoke
of every level), independent QA before every merge, revert-first incident handling, a
nightly production smoke test, and a `pause` kill switch in STEERING.md.

**Consequences:** Every merge to `main` deploys to production. Builders never merge
their own work. Weekly usage is calibrated with `builder_parallelism` in STEERING.md.

## 2026-10-19 — Agents approve, GitHub merges (setup session)

**Context:** Claude's auto-mode safety check refuses merges to `main` made by an agent
without human review. Alex chose fully autonomous merging with guardrails.

**Decision:** Agents never call the merge API. QA approves with the `agent:qa-approved`
label; `.github/workflows/automerge.yml` squash-merges approved `agent/*` PRs once
`verify` is green on the head commit, and revokes approval when new commits land.

**Consequences:** The merge gate is repository configuration Alex owns and can disable
from the Actions tab. QA's label is the only approval signal.

## 2026-10-19 — Week 1 leads with art direction and game feel, not new levels (Director)

**Context:** First Director playtest. All five levels run and pass CI, but the
screenshots show the same washed-out sky on every biome (Inferno is daytime blue),
wire-thin tracks on hexagonal stick supports, unreadable enemies (black snowmen on
snow), empty mid-grounds, and shooting with almost no feedback. There is no touch
input. STEERING asks for "AAA in feel, cohesion and polish".

**Decision:** M1 (weeks 1–2) is a polish-and-feel milestone across the existing five
levels before any new level ships: per-biome atmosphere, track as a hero structure,
enemy readability, hit feedback, HUD/results/level-select redesign, touch input, and
test surfaces so QA can see combat in screenshots. New levels start in M2 once the
pipeline produces frames we are proud of.

**Consequences:** Week 1's queue is ~45% visual cohesion, ~30% game feel/UI, ~25%
foundations (touch, test hook, file splits, seeded RNG, vitest). Builders working on
the same biome files must rebase carefully; the `BiomeEnvironment.tsx` split is
scheduled to reduce that conflict surface.

## 2026-10-19 — Procedural sky domes replace drei `Sky` (Director)

**Context:** drei's `Sky` is a physical daytime-sky model; it cannot produce an ash
sky, a night sky or an aurora, and its exposure fights the ACES pass.

**Decision:** Skies are a per-biome gradient/noise `ShaderMaterial` on an inverted
sphere (`SkyDome`), with `fog.color` derived from the dome's horizon colour and sun /
ambient colours configured per biome. drei `Sky` may remain only on the title scene
until it is restyled.

**Consequences:** Every biome owns its atmosphere config; new biomes must define one.
Slight bundle growth (a few KB) within budget.

## 2026-10-19 — No online backend until Alex decides (Director)

**Context:** `api/` stubs for leaderboard/daily/ghost are in-memory. Hard rule 4
forbids new paid services or accounts without a decision.

**Decision:** M2 ships *local* leaderboards and daily runs (seeded RNG + persisted
scores). Online leaderboards wait for Alex to pick a backend (Vercel KV, Supabase free
tier, or none) via STEERING.md.

**Consequences:** `api/` stays a placeholder; nothing in the client depends on it.

## 2026-10-19 — Google Fonts at runtime is an accepted pre-existing network call (Director)

**Context:** `src/app/global.css` imports Lobster + Inter from fonts.googleapis.com
(predates the studio). Rule 4 requires runtime third-party calls to be recorded.

**Decision:** Accepted for now. The game must render correctly if the request fails
(system font fallbacks). Self-hosting the fonts (OFL-licensed, record in ASSETS.md)
is a backlog item if load time or privacy becomes a concern.

## 2026-10-19 — No self-approval, ever (setup session)

**Context:** In the first end-to-end test the Reporter tried to self-approve its
docs-only report PR (which PROTOCOL then allowed) and the platform's safety check
blocked it, as it had blocked agent merges. **Decision:** remove all self-approval:
every PR, including docs-only and reverts, is approved by a separate QA run. Reverts
and prod fixes are reviewed first. The Reporter no longer waits for its PR to merge.
**Consequences:** the Director's plan, reports and reverts land a few hours later
(next QA run) instead of immediately; QA is the single approval path.

## 2026-10-19 — Weekly email via GitHub notifications, not Gmail (setup session)

**Context:** Scheduled sessions calling the Gmail connector's send tool get
`Forbidden`. **Decision:** the Reporter writes the email as the body of the weekly
`report` issue; `.github/workflows/report-notify.yml` reposts it as a
github-actions[bot] comment, which GitHub emails to Alex. QA also no longer needs to
push rebases: GitHub merges approved PRs that are behind `main` if they don't conflict.
**Consequences:** the email arrives from notifications@github.com; no agent touches
Alex's mailbox.

## 2026-10-19 — Atmosphere implementation details (Builder, #12)

**Context:** Implementing per-biome sky domes (see "Procedural sky domes replace drei `Sky`").

**Decision:** Config lives in `src/levels/environments/atmosphere.ts` (`ATMOSPHERES`),
consumed by `BiomeEnvironment` (lights, fog) and `SkyDome` (shader uniforms). The dome
is a 32×16 sphere of radius 0.9 × camera far, follows the camera, `renderOrder -1000`
with depth test/write off, so it costs exactly the one draw the drei `Sky` used.
Exposure is applied through `gl.toneMappingExposure`, which the postprocessing ACES
`ToneMapping` effect reads; it is restored on unmount so the title scene is unaffected.
The smoke test's screenshot timeout was raised to 120 s (`--shot-timeout`) because
SwiftShader on the 2-core cloud box takes ~40 s per screenshot frame even on `main`.

**Consequences:** New biomes must add an `ATMOSPHERES` entry. Level configs can no
longer override fog colour (the unused `environment.fog` field was removed).

## 2026-10-19 — Coaster structure scales with sqrt(scalar); towers sit on the drawn terrain (Builder, #13)

**Context:** Rails were fixed-size while track curves scale with `track.scalar`
(20–60), and supports were Y-scaled hexagonal cylinders. Issue #13 asks for lattice
towers and rails that look equally thick on every level, within +10 draw calls and
+60k triangles per level.

**Decision:**
- `src/track/trackDimensions.ts` derives `trackScale = clamp(sqrt(scalar / 20), 1, 2.5)`
  and scales rails, ties, towers **and the rider eye height** (`CoasterCamera`
  `heightOffset` = 6 × trackScale) by it. Scaling the eye with the steel keeps the
  near view identical on all levels; sqrt (not linear) keeps the steel from dwarfing
  fixed-size enemies on big tracks. `TrackParams` gains optional `railRadius` /
  `tieSpacing` (defaults 0.35 / 10, multiplied by trackScale).
- Towers are spaced by arc length at 50 × trackScale, but the spacing is widened until
  all towers fit `TOWER_TRI_BUDGET` (34k triangles). Long, high tracks (Arctic 37k,
  Volcanic 62k units long, up to ~1200 high) therefore get sparse, very large towers
  (~700–800 units apart); Theme Park / Ocean get one every ~200–240 units. Ties are
  capped at 1600 per track for the same reason.
- One `InstancedMesh` per height bucket (8 quantile buckets). A bucket's geometry is
  the top H units of the same infinite tower, so shorter towers are sunk into the
  ground instead of Y-scaled (level-design rule 2).
- Footings follow the terrain **as drawn** (`createTerrainSurface` in
  `utils/terrainNoise.ts`), not raw `heightFn`. The 128-segment terrain mesh is linear
  between vertices 47–94 units apart and differs from `heightFn` by up to ~55 units on
  Arctic ridges; footings placed on `heightFn` visibly float. Pads and legs extend
  below `min(drawn, heightFn)` so they are grounded under either surface.

**Consequences:** +8 draw calls and ~+45–52k triangles per level (camera-independent
count, `sceneStats()` in the e2e hook). Tower density on Arctic/Volcanic is limited by
the triangle budget; denser support there needs LOD or per-chunk culling (follow-up).

## 2026-10-19 — Live studio status as a self-updating GitHub issue (setup)

**Context:** Alex can't tell whether the studio is working or stuck. Work only moves
when a scheduled run fires, and the evidence is scattered across issues, PRs, CI and
scheduled-task sessions.

**Decision:** One pinned issue labelled `studio-status`, whose body a GitHub workflow
(`studio-status.yml` → `scripts/studio-status.cjs`) regenerates on every issue/PR/label
event and every 15 minutes. It shows: what's being built (claim time, last push, quiet
or stale flags), what's waiting for QA with CI state, approved/sent back/blocked work,
what shipped in 48h, the production smoke result, and when each role runs next.

**Why this shape:** it costs no agent runs, needs no new service or secret, and works
in the GitHub mobile app. A claude.ai page can't read GitHub (its CSP blocks
api.github.com). The schedule is a constant in the script, since the scheduled tasks
live outside the repo; keep it in sync when schedules change.

## 2026-10-19 — Touch input: Pointer Events only, finger is the aim point (Builder, #16)

**Context:** Input was `mousemove`/`mousedown` on `window`, so phones could not play.
Listening to touch *and* mouse events double-fires (browsers synthesize mouse events
after a tap).

**Decision:** `src/input/pointerInput.ts` is the one input source: window-level
Pointer Events, one active pointer at a time (secondary fingers ignored while one is
held), presses on interactive UI (`button, a, input, label, [role=button],
[data-no-fire]`) never fire. Both `useShooting` and `Crosshair` subscribe to it. On
touch, shots go to the **finger** (a tap fires where you tap); the reticle is drawn
1.25x size, 40 px above the finger with a dashed tether down to a small ring at the
real aim point, so it is never hidden. During play `html.is-playing` sets
`touch-action: none` (plus iOS `gesturestart` blocking) so nothing scrolls or zooms.
A HUD pause button replaces Escape on touch. `.play-button` styles are now global
(they were scoped to the title screen, leaving level-select/pause/results buttons as
unstyled browser defaults under 44 px).

**Consequences:** `npm run smoke` runs the `--mobile` touch playtest too (~90 s
extra), so CI guards touch input and the phone HUD layout. Gyro/gamepad would plug
into the same module later.

## 2026-10-19 — Enemy readability: shared rim light, reduced fog, readable spawns (Builder, #15)

**Context:** Enemies blended into terrain (scorpion/golem/drake/imp base colours were
ΔE 6–12 from their biome's terrain), snowmen rendered as dull grey on grey snow, and
balloons spawned up to ~4500 units from the camera (≈5 px on screen).

**Decision:**
- Every lit enemy material is wrapped in `withRim()` (`src/entities/enemies/enemyRim.ts`):
  an `onBeforeCompile` fresnel term added before output, plus the scene fog factor
  scaled by 0.6 for enemies so they keep colour at distance. Parameters are per-material
  uniforms; all rim materials share one program per material type
  (`customProgramCacheKey`). Materials stay module-level singletons.
- Enemy base colours keep ΔE ≥ ~15 from their biome's dominant terrain colours
  (sRGB → Lab, ΔE76). Exception: snowmen are white on white snow *by design*; they read
  by luminance (blue-tinted emissive lift keeps them brighter than the shaded snow) plus
  rim and saturated navy/red/coal accessories.
- Spawns are re-rolled (≤ 30 tries) until the enemy is within `maxReadableDistance(type)`
  of some track sample — the distance at which its silhouette is ≥ 12 px at 1280×720,
  FOV 80 (`src/entities/enemies/enemyReadability.ts`). Spawn radii are unchanged, so
  enemies still cover the whole ride.

**Consequences:** New enemy materials must use `withRim()` and be checked against the
biome palette; new enemy types need an `ENEMY_SILHOUETTE` entry. More enemies are in
view at any moment, so draw calls per smoke screenshot vary more with spawn RNG.

## 2026-10-19 — HUD render policy and UI palette (Builder, #18)

**Context:** The HUD is DOM over the WebGL canvas. Re-rendering React on every
frame (or every score tick) would compete with the render loop, and the HUD,
wave banner and level select need one shared set of per-biome accent colours.

**Decision:** The HUD root subscribes only to `currentLevel`; each widget
subscribes to its own store slice. The score tween bypasses React entirely
(`useGameStore.subscribe` + one rAF loop that writes `textContent` while it is
catching up). The timer bar re-renders ~1×/s (GameTimer writes on whole seconds)
and eases with a 1 s linear CSS transition; the combo ring drains with a CSS
animation keyed on `lastKillTime`. Accent colours live in `src/ui/theme.ts`
(`BIOME_UI`) and reach CSS as `--hud-accent` / `--hud-glow`. Type system:
Lobster only for the game title and screen headers, Inter (tabular numerals)
everywhere in the HUD, countdown and wave banner.

**Consequences:** Measured over a 78 s level1 run: HUD root rendered once, timer
~1×/s, score widget once. New HUD widgets should follow the same pattern
(slice subscriptions, CSS for continuous motion, no per-frame React state).

## 2026-10-19 — Hit feedback: kill pop delays the explosion by 80 ms (Builder, #14 / PR #60)

**Context:** Every enemy dies in one hit, so "hit flash" and "kill" are the same
moment. Flashing an enemy that unmounts in the same frame is invisible.

**Decision:** A hit scores immediately (score, combo and collision removal are
unchanged), then the enemy freezes at 1.2× scale with every mesh swapped to one
shared white `ENEMY_HIT_FLASH_MAT` for 80 game-ms (and at least one rendered
frame). Only then does it emit `enemy:killed`, explode and unmount. The material
swap stores the original on `mesh.userData` and restores it — no per-enemy
material clones. `enemy:hit` is emitted from the collision path with one reused
payload object (listeners must not retain it). Camera kick/shake is an additive
offset applied after the track pose, so it can never drift the ride. Test-only
`holdFeedback` freezes the muzzle flash and hitmarker for screenshots.

**Consequences:** The explosion, `enemy:killed` (score popups, hitmarker gold)
and the final-kill slow-mo arrive 80 ms after the hit — a deliberate hit-stop.
Future multi-HP enemies can reuse the flash helpers in `EnemyBase` for non-lethal
hits.

## 2026-10-19 — Decisions inbox, folded nightly; light re-review after conflict-only bounces (setup)

**Context:** Almost every PR appended to `DECISIONS.md`, so whenever two PRs were open
the second to merge conflicted. Each conflict cost a full builder round (full verify)
plus a full QA review, adding 30–60 min of Opus time per PR.

**Decision:** New decisions are separate files in `docs/agents/decisions/inbox/`; the
Maintainer is the only writer of `DECISIONS.md` and folds the inbox nightly (archiving
past years to `decisions/<year>.md` past ~1500 lines). When QA bounces a PR only for a
merge conflict after a passing full review, the builder just merges `main` and runs
unit tests + build, and QA does a light re-review of the conflict resolution (full
verify only if `src/` or `e2e/` conflicted). CI `verify` still gates every merge.

**Consequences:** The main source of conflicts between parallel PRs is gone, and
conflict round trips take minutes instead of most of an hour. `CLAUDE.md` code-map
edits can still conflict occasionally; those go through the light path too.

## 2026-10-20 — Tone.js trigger times are kept strictly increasing (Builder, #14 / PR #60)

**Context:** CI smoke (mobile run) failed on PR #60 with an uncaught Tone.js
`Start time must be strictly greater than previous start time`. When the audio
clock falls behind (headless CI, a busy phone), Tone clamps late `Sequence`
callback times up to `currentTime`, so two consecutive notes on one mono synth get
the same start. Two shots in one JS turn hit the same thing via `Tone.now()`.

**Decision:** Every mono `Synth`/`NoiseSynth` trigger in the SFX and music managers
goes through `nextTriggerTime(synth, time, ctx.currentTime)` (`src/audio/triggerTime.ts`,
pure and unit-tested). It returns a time that is never in the past and at least
1 ms after that synth's previous start. PolySynths allocate voices, so they don't need it.

**Consequences:** A late note plays up to 1 ms late instead of throwing out of the
Transport tick. New audio code that triggers a mono synth should use the helper.

## 2026-10-20 — Arctic aurora and track-biased, ground-settled props (builder, #19)

**Context:** Level 4 needed an aurora and a mid-ground of crystals/drifts. Uniform
`scatterPositions` rings leave the area the rider actually sees sparse, and props
placed on `heightFn` float or sink on Arctic's ridged terrain (the drawn mesh is
linear between vertices, up to ~55 units off).
**Decision:** Biome `Decorations` now also receive `groundFn` (createTerrainSurface)
and the track's `ArcTable` (`track`, shared with #20; there is no second track prop).
New props that frame the ride use `shared/trackScatter.ts`: `scatterNearTrack`
(offsets from arc-table samples, seeded, kept clear with `trackClearance.buildTrackIndex`) and `settleOnGround` (base at
the lowest drawn-ground point under the footprint, rejecting spots that bury more than
a set fraction). The aurora is a camera-following ribbon ring (like `SkyDome`) with
additive blending; the Arctic sky zenith was darkened (0x5a84c2 → 0x34508e) because an
additive effect barely reads on a pale sky. Its intensity is driven by the
`aurora:intensity` event (number, 1 = default).
**Consequences:** Lighten the Arctic zenith again only together with a non-additive
aurora. Other biomes can adopt `trackScatter` for grounded props instead of
`scatterPositions` + `heightFn`.

## 2026-10-20 — Track-aware prop layout; batched rides; only live bullets drawn (builder, #20)

**Context:** Level 1 was at 277 draw calls / ~197k triangles before adding the midway
(budget in #20: ≤ 215 / ≤ 200k). Each Ferris wheel was ~88 meshes and each carousel ~27;
the bullet pool drew all 350 instances (~39k triangles) even when idle. Theme Park props
were scattered by radius from the origin, so two rides and several tents sat under the
track, with support towers running through them.

**Decision:** Props that must avoid the track are planned as pure data against
`shared/trackClearance.ts` (`buildTrackIndex`, a 2D XZ query: towers reach the ground, so
height does not make a spot safe) and unit-tested against the real track
(`biomes/themePark/layout.ts` + `layout.test.ts`). Anything hung across the track (arch,
bunting) must also have the rider already below it for a stretch of approach, so it is
ridden under and not dived through. Biome `Decorations`/`Features` now receive `groundFn`
and the track's `ArcTable`. Multi-part props are one draw call per part type: InstancedMesh, or
`shared/paintedParts.ts` (vertex-coloured parts merged into one geometry). The Ferris
wheel is now 4 draws and the carousel 2. `BulletPool` sets `mesh.count` to the live bullets.

**Consequences:** Level 1 now renders ~100–130 draw calls and ~165k triangles with the
full midway in view. Moving a ride means updating `RIDES` in `themePark/parkSpec.ts`; the
layout test fails if it lands on the track. Don't go back to one `<mesh>` per prop part.

## 2026-10-20 — Biome environments are per-biome modules behind a registry (builder, #31)

**Context:** `BiomeEnvironment.tsx` and `BiomeDecorations.tsx` were ~1000 lines each of
five biomes' worth of switch cases, so every level task edited the same two files and
parallel builders conflicted.

**Decision:** Each biome owns a folder `src/levels/environments/biomes/<biome>/`
(`config.ts` with terrain `COLOR_RAMP` + `TREES`, `Decorations.tsx`, `Features.tsx` for
landmarks / terrain features / events, `index.ts` exporting a `BiomeDefinition`).
`biomeRegistry.ts` maps `BiomeType → BiomeDefinition` as a `Record`, so a missing biome
is a compile error. Biome-agnostic code (terrain mesh + colour-ramp sampler, tree field,
water shader, atmosphere/lights/fog wiring, `scatterPositions`, `safeHeight`) lives once in
`shared/`. `BiomeEnvironment.tsx` is a thin host that renders atmosphere, terrain, water,
trees, then the definition's `Decorations` and `Features` — in that order, which preserves
the previous scene-graph order. No file under `src/levels/environments/` should exceed
~400 lines; split large decoration sets into sibling components (as `desert/Cacti.tsx`).
Terrain noise (`BIOME_TERRAIN_CONFIGS`) and sky/fog (`ATMOSPHERES`) stay where they were.

**Consequences:** New biome work touches only its own folder plus one registry line, so
parallel level PRs stop colliding. Never add per-biome `if (biome === …)` branches back
into `BiomeEnvironment.tsx`; put them in the biome's `Features.tsx`. Landmark components
(FerrisWheel, Pyramid, Volcano…) still live at the `environments/` root because the title
scene reuses some of them.

## 2026-10-20 — Camera feedback is rotation-only; recoil lives on a weapon view-model (builder, #65)

**Context:** The #60 kill shake translated the camera up to 3 units at ~8–11 Hz, so the
rails directly under it visibly jumped, and the muzzle flash floated at bottom-centre
with no gun. Alex flagged both in playtest.

**Decision:**
- The coaster camera is **never translated** for feedback. Kills add "trauma" (0..1,
  combo-scaled, linear decay to 0 in 240 ms) that drives smooth value-noise pitch/yaw
  (≤ 0.6°) and roll (≤ 1°) on top of the track pose (`src/combat/screenShake.ts`).
  World events use the same system: `eventBus.emit('camera:trauma', amount, durationMs)`
  adds trauma with a longer decay (the volcanic eruption: 0.8 over 3 s). Overlapping
  sources keep the stronger level and the later end time.
  Setting **Screen shake: Off / Reduced / Full** (persisted, default Reduced = half);
  `prefers-reduced-motion` forces Off. The e2e hook reports translation off the track
  pose and smoke fails if it is ever non-zero.
- Fire recoil moves a code-generated **first-person weapon** (`WeaponViewModel.tsx`),
  not the camera. It is one merged mesh (1 draw call, ~200 tris) parented to the camera,
  anchored bottom-right from the viewport's short side (`weaponLayout.ts`), and its
  barrel points straight at the aim point, so the tracer leaves along it. The only
  guard is an ~8.6° cone around straight up (`clampWeaponAim`), where the gun would be
  seen end-on; smoke fails if the tracer leaves the barrel more than 25° off. Its vertex shader squeezes its depth into the front
  2% of the depth range, so it never clips into the world but still self-occludes.
- The muzzle flash sits at the barrel tip, and each shot draws a short tracer from the
  barrel to the aim point. Bullets still fly from the camera along the aim ray (hit
  logic unchanged). Shots publish their aim NDC through `lastShot` in `hitFeedback.ts`
  rather than an event payload, so nothing is allocated.

**Consequences:** Don't reintroduce camera position offsets for feedback or world
events (the smoke fails for feedback); anything that should shake the camera emits
`camera:trauma`, so the Screen shake setting and `prefers-reduced-motion` apply. New
HUD elements in the bottom-right must leave room for the gun (smoke checks
`.hud-panel`, `.hud-combo`, `.hud-pause-button` and `.mute-button`).

## 2026-10-20 — Camera aspect + portrait FOV, time-based bullets, touch aim assist (Builder, #66)

**Context:** On phones the world looked squashed and taps missed. Root cause confirmed
with the e2e hook: `CoasterCamera` mounts its own camera and calls `set({ camera })`,
and R3F only re-applies `camera.aspect` when the canvas *size/dpr changes*, so the
gameplay camera kept three.js's default aspect of 1 on every screen (squashed on a
390x844 phone, stretched 1.78x wide on 1280x720 desktop) until a resize. Bullets moved
14 units per frame with a point-in-sphere hit test, so they were slow at phone frame
rates and could tunnel through small targets on a long frame.

**Decision:**
- `CoasterCamera` sets `aspect` (and FOV) from `useThree(s => s.size)` on mount and on
  every resize/rotation. The level FOV stays the *vertical* FOV (80°); on narrow screens
  `fovForAspect` (`src/track/cameraFov.ts`) widens it to keep a 60° horizontal FOV,
  clamped at 100° vertical (390x844 → 100° x 58°, was 80° x 42°). Desktop/landscape keep 80°.
- Bullets travel `BULLET_SPEED_PER_SEC` (840 = old 14/frame at 60 fps) scaled by the frame
  delta, and hit-test the swept segment prev → position (`bulletMotion.ts`).
- Touch shots (only) snap to the nearest enemy whose screen centre is within 44 CSS px
  of the finger and get a 1.25x hit radius (`aimAssist.ts`). Mouse/pen aim is unchanged.

**Consequences:** Desktop now renders with correct proportions too, which means a wider
horizontal view (112° at 16:9 instead of 80° stretched): enemies look round and slightly
narrower, and a few more objects are in view (draw calls up a little; scene totals
unchanged). Don't "fix" desktop back to aspect 1. Smoke asserts camera aspect == canvas
aspect (±0.01) on desktop and on phone portrait/landscape/rotated back, and requires
kills from taps offset up to 30 px from enemies (game time frozen while tapping).

## 2026-10-20 — Pause switch, independent code reviews, runbooks in the repo (setup)

**Context:** Alex needs to stop all agent work quickly when his Claude usage runs low,
wants Story Pitcher's `/deslop` and `/wrap-pr` review discipline on every PR, and
changing a scheduled task's prompt needed his hands or hit permission checks.

**Decision:** An open issue labelled `pause` (or `pause: true` in STEERING.md) stops every
agent at its next checkpoint, via `scripts/pause-check.sh`, which fails closed;
`PAUSE until <time>` resumes by itself. QA combines a playtest reviewer with two
fresh-context reviewers (`pr-correctness`, `pr-consistency`) reading one review bundle,
for code diffs of ~300+ lines, and posts one decision; builders deslop before shipping.
Scheduled-task prompts become a bootstrap that runs the pause check and follows
`docs/agents/runbooks/<task>.md`.

**Consequences:** Pausing needs no PR and works from a phone. Big PRs cost two extra
read-only reviewer runs (~30k tokens of bundle each), offset by fewer QA round trips.
Behaviour changes to any role now ship as reviewed PRs; the task prompts should rarely
change again.

## 2026-10-22 — Ocean archipelago terrain, wave-riding foam, warm-only coral (builder, #21)

**Context:** Level 3 needed sea stacks on the horizon beyond 1.2× the track extent,
but the ocean terrain was ~90% land there (green hills ringing a flat lagoon), so
there was no open water to stand them in. The terrain ramp is sampled by |y|, so
shorelines (y ≈ 0) were getting the darkest "deep seafloor" colour.
**Decision:** Ocean terrain exponent 1.8 → 3 and amplitude 300 → 400: the peaks keep
their height but about half the sea beyond the lagoon is open water. The ocean ramp
was redone for |y| sampling: sand at the shorelines, a teal-green that serves as both
lagoon floor (y = -40) and low scrub (y = +40), grass and rock higher up. Foam rings
displace with the water's own wave function (`shared/waterWaves.ts`, same
`clock.elapsedTime`) instead of sitting at a fixed y, so the waves never swallow them.
Coral uses only warm hues (orange/red/gold), not the magenta the issue suggested,
because the jellyfish are pastel pink/blue/lilac/mint.
**Consequences:** Changing the wave formula in one place moves the water and the foam
together. Sea stacks and rocks only spawn where the whole footprint is under water;
re-tuning the ocean terrain can change how many stacks fit (the unit test requires 6–10).

## 2026-10-22 — Camera-wrapped particle field and baked terrain glow (builder, #22)

**Context:** Inferno needed ash/embers in the air, a glow on the ground near lava and a smoke column, with no per-frame CPU cost, and other biomes will want snow/dust/bubbles next.
**Decision:** `shared/ParticleField.tsx` is the one ambient-particle system: a `Points` cloud whose seeds wrap inside a box around `cameraPosition` in the vertex shader, driven by a `ParticleFieldPreset` (two layers + share). Both layers share one draw call through premultiplied blending (`One, OneMinusSrcAlpha`): opaque-ish layers write alpha, additive layers write alpha 0. Ground glow is a `terrainGlow` on the `BiomeDefinition`, baked once into a `glow` vertex attribute and added as emissive by the shared terrain material (`onBeforeCompile`), not a vertex-colour tint, because vertex colours are albedo and the volcanic lighting left them almost black. The old volcano plume sphere is replaced by `SmokeColumn` (camera-facing puffs in one geometry, reusing the lava shader's `noiseGlsl`).
**Consequences:** New biome particles are a preset, not a new component. The glow band is ~140 units wide (not ~60) because the terrain grid is ~94 units. Smoke gets half the scene fog so it stays readable against the sky.

## 2026-10-22 — Desert terrain material hook, CPU-occluded sun flare (builder, #23)

**Context:** Level 2 needed sand ripples on the terrain, which every biome drew with
the same inline Phong material in `BiomeEnvironment`. The issue also asked for a lens
flare hidden "by a depth test on an occlusion probe", but a depth test result only
comes back to JS through WebGL2 occlusion queries, which three.js doesn't wrap and
which answer a few frames late.
**Decision:** `BiomeDefinition.createTerrainMaterial` (optional) lets a biome swap the
terrain material; the desert's patches Phong with `onBeforeCompile` (`sandRipples.ts`).
Its sand mask compares vertex-colour g/r in **linear** space (THREE.Color stores hex
colours linear), so retuning the desert ramp can turn ripples on the red rock or off
the sand. The flare is two additive quads: a depth-tested core billboard at the sun
(the GPU hides it behind terrain, mesas and the pyramid pixel-exactly) and a
screen-space ghost/streak quad whose strength comes from a CPU ray march against the
drawn terrain (`groundFn`) plus cone occluders for the mesas and pyramid
(`sunOcclusion.ts`), smoothed over ~0.2 s. `buildRingedRock` moved from the ocean
biome to `shared/ringedRock.ts` so mesas and sea stacks share it.
**Consequences:** A new tall desert landmark should be added to the flare's occluder
list in `biomes/desert/Features.tsx`, or the ghosts will show through it (the core
still hides).

## 2026-10-22 — Vercel Web Analytics, page views only, off for test traffic (Builder, #59)

**Context:** Alex wants to see real players on the live site, and the weekly Marketer
reads Vercel Web Analytics. Hard rule 4 needs an entry for a new runtime network call.
**Decision:** Add `@vercel/analytics` and mount `<Analytics />` in `src/main.tsx`. The
call is first-party and same-origin (`/_vercel/insights/script.js`, then
`/_vercel/insights/view`), cookieless; it sends the page URL, referrer and the
country / browser / OS / device type Vercel derives from the request. No custom events:
the project lives in the default personal team, which we take to be Hobby (the API
does not report the plan): 50,000 events/month shared across all projects, 1-month
reporting window, and custom `track()` events need Pro. The component is mounted only when the
build ran on Vercel (`VERCEL=1` → `__BUILT_ON_VERCEL__` via `define`) and the URL has no
`e2e` param (`src/app/analyticsGate.ts`), so dev, `vite preview`, CI and both smoke runs
(CI and nightly production) send nothing and never hit a missing `/_vercel` route.
**Consequences:** One page view per load (the app has no routes). Collection starts only
after Web Analytics is switched on in the Vercel project's Analytics tab, a dashboard
action for Alex. If the plan moves to Pro, `level_start` / `level_complete` / `share`
events can be added with `track()` from `@vercel/analytics` (Pro allows 2 properties per
event). Do not add another analytics tool (Alex, 2026-10-22).

## 2026-10-22 — Share card and SEO head; Google Analytics removed (Builder, #86)

**Context:** Links to the game unfurled with no image and a "voxel" description. Alex
chose Vercel Web Analytics as the only analytics (`2026-10-22-setup-marketer.md`), so the
Google Analytics `gtag` block in `index.html` was a leftover third-party runtime call.

**Decision:** The `gtag` script is removed; the game makes no Google network calls. The
`<head>` carries one block of share/SEO tags with absolute `https://scoaster.com/` URLs
(canonical, `og:url`, `og:image`), even while the vercel.app alias also serves the site.
The card is a real gameplay frame rendered by `npm run og` (`scripts/og-image.mjs`) and
committed as `public/social/og-1200x630.jpg`. It is a JPEG, not a PNG: a PNG of a rendered
scene at that size is far over the 300 KB budget for unfurl images. `robots.txt` and
`sitemap.xml` are static files in `public/`, which Vercel serves before the SPA rewrite.

**Consequences:** Re-run `npm run og` and commit the result when the game looks better.
Portal builds edit only that head block. Adding analytics or any other third-party script
back needs its own decision entry.

## 2026-10-22 — Weekly Marketer; scoaster.com; Vercel Analytics only (setup)

**Context:** Alex bought scoaster.com and wants an expert marketer agent that decides when
and how to advertise within a budget and tracks how the game performs.

**Decision:** A weekly Marketer (Fable, Mon 5:13 New York, before the Reporter and Director)
measures with Vercel Web Analytics only, keeps `docs/marketing/` (strategy, weekly metrics,
budget ledger, channel log), files up to 3 `type:growth` issues a week for builders, and
drafts posts and campaigns as `marketing` + `needs-alex` issues. Agents never spend, post or
create accounts: Alex places everything until an ad platform is connected and STEERING.md
allows the Marketer to run campaigns. The cap is `ad_budget_usd_per_month` in STEERING.md:
$0 for the first organic month, then about $100. Public name stays ShooterCoaster.

**Consequences:** Growth work competes with game work in the Director's plan. Paid spend is
always bounded by a number Alex sets, and every public action has a human on it.

## 2026-10-23 — Audio never throws to the page (Builder, #115)

**Context:** Tone.js asserts that a source's start is strictly after its previous one. `nextTriggerTime` (#63) assumed the audio clock is frozen within a JS turn; it is not (`currentTime` ticks every ~3 ms mid-task), so a late music note that Tone clamped to the live clock could be followed by one landing exactly on it, and the throw escaped from Tone's clock callback as a page error (#114).
**Decision:** `nextTriggerTime` pushes late times `LATE_MARGIN` (20 ms) past `currentTime`, so Tone never clamps a start we scheduled. Every SFX play function and music loop callback also wraps its Tone calls in `try/catch` into `soundGuard.ts`: one sound is dropped and counted, nothing reaches the page. The smoke's `audioBurst` fails on any drop.
**Consequences:** Route every new trigger through `nextTriggerTime` and every new play function / loop callback through `dropSound`. Don't remove the margin: the guard alone would hide the bug as silent drops.

## 2026-10-23 — Gameplay SFX: one pre-built kit per level, master limiter, music duck (Builder, #24)

**Context:** Kill sounds now layer up with the combo, hits tick, waves get a per-biome
stinger. Creating Tone.js nodes per shot or kill leaks and stutters on phones, and
stacked layers + music can clip.
**Decision:** `SFXManager` builds every gameplay SFX node once per level (`prepareLevelSFX(biome)`,
from `MusicController`) into an `owned` list, reuses them for every shot / hit / kill / wave,
and `disposeSFX()` frees the list on level exit. The smoke test's mobile run checks
`__SC_TEST__.audio().sfxNodes` stays flat across taps. All audio goes through
`sfxChannel` / `musicChannel` (so mute covers it) into one `Tone.Limiter(-1)`; the music
bus has a low-pass (`setMusicDucked`) that closes to 800 Hz whenever `timeScale < 1`.
Sound-design numbers live in pure `src/audio/sfxDesign.ts`. No `PolySynth` for SFX: it
allocates and garbage-collects voices on its own.
**Consequences:** New SFX get a node in `createKit` (via `own()`), never in a play
function. Anything new must connect to one of the two channels, not to the destination.

## 2026-10-23 — Seeded RNG: fixed seeds for layouts, a run seed for spawns (builder, #33)

**Context:** Enemy spawns and most decoration scatter used `Math.random`, so no two runs or
QA screenshots matched, and daily runs / ghost replays (#11) need reproducible spawns.
A mulberry32 `createRng` already lived in `shared/trackScatter.ts`.

**Decision:** One PRNG, `src/utils/rng.ts` (`createRng(seed)` is callable like
`Math.random` and has `next`/`range`/`pick`; `hashString`; `seedFromQuery`). Anything that
shapes the world uses it:
- Decorations, trees, landmarks and title props use **fixed seeds in code** (a literal per
  scatter, trees `hashString('trees:<biome>')`), so every visit looks the same. Each scatter
  creates its own rng, so adding or reordering props never reshuffles the others.
- Enemy spawns use the game store's **`runSeed`**, set by `startRun(levelId, seed?)`, the
  single way to start or restart a level: explicit seed > `?seed=` > `Date.now()`. Replay
  gets a fresh seed. The smoke test pins seed 1337 and checks `spawnDigest()`.
- `Math.random` stays for per-frame cosmetic jitter (particles, SFX pitch, muzzle flash,
  explosion colour) and, for now, the per-enemy motion parameters inside the enemy
  components (`useMemo(() => Math.random()…)`): spawn positions are seeded, movement is not.

**Consequences:** Never add `Math.random` to scatter/layout code; take an rng. Changing a
seed or the order of draws from one rng changes that layout (and the screenshots). Ghost
replays will also need the enemy motion parameters seeded (derive a per-enemy seed from
`runSeed` + enemy id).

## 2026-10-23 — Analytics custom events from store phase changes, 2 properties max (Builder, #98)

**Context:** The team is on Vercel Pro (Alex, 2026-10-22), so Web Analytics custom events
are available. They count against the plan's event allowance, and Pro records at most 2
properties per event.
**Decision:** `src/app/analyticsEvents.ts` maps game-store phase transitions to
`level_start` {level}, `level_complete` {level, stars} and `level_quit` {level,
progress_pct in tens}. `src/main.tsx` subscribes to the store and calls `track()` only
behind the existing `analyticsEnabled` gate, so dev, `vite preview`, CI and smoke runs send
nothing. Events come from the store, not from UI buttons, so every way into or out of a run
is covered once. `level_complete` carries `stars` rather than a score bucket because a third
property would be dropped on Pro; stars is the game's own score bucket. No `share` event
until the game has a share action. Pause/resume and tab close send nothing.
**Consequences:** A run sends at most two events. Adding an event or property means
checking the 2-property limit and updating the table in `docs/marketing/README.md`. If the
team adds Web Analytics Plus (8 properties), a `score_pct` property can be added to
`level_complete`.

## 2026-10-24 — Countdown phase + shader warm-up behind it (Builder, #119)

**Context:** The Ready / Set / GO `<Countdown>` was dead code, and a level's materials
compiled the first time they drew mid-play (first kill, explosion, a later wave's enemy
type), a visible hitch on phones.

**Decision:** Starting a run enters a new `countdown` game phase (`startRun`; `?e2e=1`
goes straight to `playing` unless `&countdown=1`). The level is mounted during it; the
timer, wave timers, enemy motion, the coaster car and shooting all wait for `playing`,
which GO sets. `canvas/ShaderWarmup.tsx` (the approach of mrdoob's MIT-licensed
slop-newyork `precompileShaders` + warm-up frame, written from the issue's description
since that repo isn't readable from agent sessions; credited in its header) runs
`compileAsync` on the scene plus one hidden mesh per shared enemy material, then draws one
off-screen frame with culling off, everything visible and empty instanced pools given one
instance. Both target an off-screen float render target, because programs compiled for
the canvas (sRGB output) differ from the ones the EffectComposer's render pass uses
(linear output). The countdown holds Ready until the warm-up reports `sceneReady` (at
most 4 s); a tap after 1 s skips to GO.

**Consequences:** Enemy materials must stay module-level exports of
`SharedEnemyAssets.ts` to be warmed; a material created per component is not. Code that
gates on `phase === 'playing'` is right for the countdown too; code that should run while
the level is on screen must also accept `countdown`. Pausing during the countdown resumes
straight into `playing`.

## 2026-10-24 — Each level's sky is baked into scene.environment (Builder, #121)

**Context:** Nothing set `scene.environment`, so metallic Standard materials (rails and
towers, the gun, golden balloons, eyes, stingers, the pyramid capstone) reflected black
and looked flat and dark. Idea from a review of mrdoob's MIT-licensed slop-newyork
(`lighting.js:bakeEnvironmentMap`); no code was copied, the bake uses three's own
`PMREMGenerator.fromScene`.
**Decision:** `SkyEnvironment` in `shared/Atmosphere.tsx` renders the biome's sky shader
(shared with `SkyDome` via `createSkyMaterial` / `setSkyUniforms`, sun disc off, glow
kept) on a unit dome into a PMREM once on level mount and sets `scene.environment` +
`scene.environmentIntensity` from `AtmosphereConfig.envIntensity` (0.45–0.6). The
render target is disposed on unmount. The bake is static: clouds don't scroll in the
reflections.
**Consequences:** Phong materials ignore `scene.environment`, so terrain, trees, props
and most enemy bodies keep their low-poly look. The crows are the exception: their
body, wing, breast, head and tail materials are `MeshPhysicalMaterial`, so they now pick
up the sky lighting too. Switching a material to Standard makes it reflect the sky
(tune with `metalness`/`roughness`). Every new biome needs an `envIntensity`. The smoke
fails a level without `scene.environment`. Cost: a one-off bake on mount (72 ms to
~5 s under SwiftShader on a loaded 2-CPU box), plus
shading cost every frame, because each Standard/Physical fragment now samples the env
map. QA measured level1 under SwiftShader at roughly 556 → 684 ms/frame (72 vs 56 frames
in a 40 s ride, bake subtracted); not yet measured on a real GPU.

## 2026-10-24 — Per-biome colour grade replaces the stock Vignette and the exposure knob (Builder, #122)

**Context:** Every biome went through the same Bloom → stock `<Vignette>` → ACES chain, so
the only per-biome colour control was `renderer.toneMappingExposure`, and the stock
vignette measured distance in UV space, so it stretched into an ellipse on portrait phones.
Idea from a review of mrdoob's MIT-licensed slop-newyork (`post-processing.js` "looks");
that repo was not reachable from this session, so no code was copied: the grade is written
from scratch and carries no third-party notice.
**Decision:** One custom `postprocessing` Effect, `src/canvas/post/ColourGradeEffect.ts`,
sits between Bloom and ToneMapping in the composer's single EffectPass (no extra
full-screen pass). It works on linear HDR colour: exposure, white balance (luminance-
preserving gains), split tone weighted by `l / (l + 0.18)`, contrast as
`0.18 * pow(c / 0.18, k)` per RGB channel, saturation + vibrance, and a vignette whose
distance is aspect-corrected and divided by the corner radius (round on any screen, 1 at the
corners). Values live in `AtmosphereConfig.grade`; `AtmosphereConfig.exposure` moved into
`grade.exposure` and the `AtmosphereExposure` component that set
`renderer.toneMappingExposure` is gone (it now stays 1). The three duplicated
`EffectComposer` blocks are one `PostEffects` component; the title uses `TITLE_GRADE`
(vignette only).
**Consequences:** Every new biome needs a `grade` (the `Record<BiomeType, …>` type and
`colourGrade.test.ts` enforce the keys and sane ranges). Don't re-add `toneMappingExposure`
anywhere: it would multiply with `grade.exposure`. Switching title ↔ level remounts the
composer (keyed), as before; switching between levels only updates uniforms.

## 2026-10-24 — Coaster camera weight is rotation only and follows Screen shake (Builder, #123)

**Context:** The coaster camera was a bare `lookAt(pos + tangent)`. Alex asked for bank, pitch, look-ahead and a speed FOV without breaking the rotation-only camera rule from #65.
**Decision:** `src/track/cameraRig.ts` computes bank from curvature × v² along the camera's right axis and pitch from the change in world speed, both soft-capped with tanh (8° / 3° on Full) and eased with `1 - exp(-dt·k)` in game time. They are applied with `rotateX` / `rotateZ` after `lookAt`, and the eye looks half way to a point 30 × trackScale units ahead (capped 12° off the tangent). Bank, pitch and the speed FOV kick (5°) scale with the Screen-shake setting (Off and prefers-reduced-motion disable them); the look-ahead always applies, since it only aims the view along the track. A frozen game clock freezes the rig, so frozen-time taps hit what is on screen.
**Consequences:** The default ('reduced') rides at half the gains. The smoke fails if bank, pitch or the FOV kick exceeds those caps; keep `CAMERA_WEIGHT_CAPS` in `e2e/smoke.mjs` in step with the constants.

## 2026-10-24 — Tree wind sway is a vertex patch on one shared clock (Builder, #124)

**Context:** Trees were static. Idea from Alex's review of mrdoob's MIT-licensed
slop-newyork (`createTreeMaterial`); its source was not read in this session, so the GLSL
was written from the issue's description and carries no third-party notice.
**Decision:** `shared/treeWind.ts` patches the trunk and canopy Phong materials at
`<begin_vertex>`: a world-space push of H·(h/H)² along a fixed wind direction, gusts as a
travelling wave over `instanceMatrix[3].xz` plus a per-tree hashed flutter. h/H comes
from a per-part uniform (`TRUNK_PART` / `CANOPY_PART`, which also build the instance
matrices), so both parts bend as one field and share one program. Every tree material
reads the module-level `treeWindTime`, set once per frame by `TreeField` from the R3F
clock (wall time, so trees keep swaying while paused or in slow-mo, like the kelp).
Canopy geometries now get a baked `color` attribute (darker underside): the canopy
material had `vertexColors` on with no such attribute, so every canopy rendered black.
**Consequences:** Tree instance matrices must stay translate + scale (the shader divides
the sway by the instance's X/Z scale). A new canopy geometry is shaded by `bakeCrownShade`
automatically; don't add `color` attributes in `canopyGeoFactory`.

## 2026-10-24 — Token ledger per run; QA trusts CI verify (interactive session for Alex, #147)

**Context:** Weekly Claude usage hit 40% in two days. Nothing measured tokens per run, and the
same full `npm run verify` ran several times per PR (CI, builder iterations, QA, QA again
after merging `main`), while on-label tasks bootstrapped twice (session + one subagent).
**Decision:** Every run logs its token use with `scripts/run-usage.cjs --post` to the
`token-ledger` issue; the status page and weekly report sum it. A green CI `verify` on the PR
head is QA's pass/fail: QA builds and smokes only the affected levels, and re-tests on top of
`main` only when `main`'s changes since the branch point overlap the PR's files. On-label
QA/Fix work in the main session. Independent reviewers re-run on a fix only if the fix is
≥~300 lines. Builders run the full verify once, before review.
**Consequences:** Semantic conflicts between a PR and unrelated `main` changes can reach
`main` and are caught by the post-merge production smoke (revert first). Don't restore the
repeated full verifies without checking the ledger for what they cost.

## 2026-10-25 — Bullets are drawn apart from their hit test, with a screen-size cap (Builder, #165)

**Context:** Bullets spawned on the camera and drew at full `bulletSize`, so Antarctica's radius-4 snowballs covered up to half the screen for a frame after every shot. The hit test has to stay on the camera ray: aim and touch aim assist are tuned against it.
**Decision:** `bullet.position` is still the hit test (camera ray, swept). Only the drawn copy changes (`combat/projectiles/bulletVisual.ts`): it starts at the muzzle tip the view-model placed on the bullet's first frame (the tracer's start) and merges into the ray over `TRACER_RANGE`, so it flies along the tracer. Its radius is capped by view depth to 1.5% of the canvas height, so it grows from small at the lens to full size. The smoke fails above 2%.
**Consequences:** For its first ~160 units a drawn bullet is up to one muzzle offset away from where it can hit. A new projectile type, or a bigger `bulletSize`, gets the same cap for free.

## 2026-10-25 — Results-screen run stats: where hits and best combo come from (builder, #25)

**Context:** The results screen shows accuracy and best combo, and `savedScores` now keeps `bestCombo` per level.
**Decision:** A hit is counted in `processHit` (`combat/CollisionManager.ts`), the one path both the bullet pool and the e2e hook use, so accuracy = `hits / shotsFired` (capped at 100%, "—" with no shots). `saveScore` still keeps the higher score's entry, but `bestCombo` is the max over every run, so a lower-scoring run with a longer streak still updates it. `bestCombo` is optional on `ScoreEntry`; entries saved before it read as 0. The results screen snapshots the run on mount (and reads the previous best before saving), so NEW RECORD is right and the screen doesn't repaint with the next run's zeros during its exit fade.
**Consequences:** Anything that adds another hit path must go through `processHit` or accuracy drifts. Don't make `saveScore` replace whole entries again without carrying `bestCombo` over.

## 2026-10-25 — Sense of speed stays rotation-only; streaks draw in the opaque pass (Builder, #27)

**Context:** #27 asked for 18° banking, +6° / +4° FOV kicks, wind streaks and a head bob. #123 had already shipped rotation-only bank (8°), pitch and a 5° speed FOV kick, and the smoke requires zero camera translation (#65).
**Decision:** Keep #123's bank cap; add a 3° drop FOV kick on steep descents (total cap 8°, `CAMERA_WEIGHT_CAPS` in the smoke) and camera-space wind streaks above 70% of top speed, both scaled by the Screen-shake setting. No head bob: it is a translation. `WindStreaks` builds its quads in clip space and is *not* `transparent`, with additive blending, no depth test and renderOrder 9: it sorts in the opaque list after the world (renderOrder 0) and before the gun (10), so the world never hides it and the gun stays on top.
**Consequences:** Transparent world objects (water, particles) draw over the streaks. A gun or other camera-attached opaque mesh must keep renderOrder above 9 to stay over them.

## 2026-10-25 — Contact shadows: one merged terrain-following mesh fed by a registry (Builder, #125)

**Context:** Nothing in the game casts a shadow, so towers and props float. The issue suggested one InstancedMesh of terrain-aligned quads, after slop-newyork's `createContactShadowMaterial` (MIT, Copyright (c) 2026 Mr.doob, https://github.com/mrdoob/slop-newyork).
**Decision:** `shared/ContactShadows.tsx` wraps the track and the biome in `SceneManager`; any component below it calls `useContactShadows(casters)` with footprints it already has (tower plan, theme park layout, mesas, cacti, sea stacks, ice crystals), and all of them are merged into one indexed geometry, rebuilt once when the set changes (`shared/contactShadows.ts`). Each footprint is a grid on `groundFn`, every triangle lifted over the terrain folds it crosses. An InstancedMesh was rejected: one flat quad per instance can't follow ridged ground (Arctic, Volcanic) under a 100-unit tower without clipping. The shading follows slop-newyork's rounded-box distance-field idea and was written from its description, with no code copied.
**Consequences:** One draw call per level, whatever the caster count. New props get shadows by calling the hook, not by editing the shadow module. The shadows darken, fade out with the fog and draw before other transparent meshes (`renderOrder -1`), so water and ponds blend over them.

## 2026-10-25 — Music crossfades on one never-stopped Transport; title start is any key, not any tap (Builder, #28)

**Context:** #28 asked for a 1 s title → level music crossfade, a "press any key / tap to start" hint and a cinematic title. Both music managers used to `transport.stop()` + `cancel()` on stop, which cut whatever else was scheduled, so two tracks could never overlap.
**Decision:** Each track plays into its own gain stage (`audio/musicBus.ts`) that ramps in over 1 s on start and out over 1 s on stop, then is disposed with its loops and synths. Nobody stops or cancels the Transport any more: a track only disposes its own loops. New loops start on the next bar line (in ticks), so a track always begins at the top of its phrase, and the tempo ramps when a track starts under one still fading. Start is any key (letters, digits, Space, Enter, arrows; not S, which mutes, and never Tab / Escape / function keys / shortcuts) or PLAY. A tap anywhere does not start, because the title invites you to shoot balloons and a missed one would throw you into level select, so on touch screens the hint reads "Tap PLAY to start". The fly-by blends two camera shots in position (with a lift) rather than a dissolve, which would need a second render target.
**Consequences:** The Transport runs from the first audio unlock for the whole session. Any future music source must use a `musicBus` and must not stop or cancel the Transport. During a crossfade both tracks' synths are alive for about 1 s.

## 2026-10-26 — Week 2: M1 closed, M2 starts early as "launch week", bosses enter the roadmap (Director)

**Context:** Second Director playtest. Every M1 exit criterion is met on `main` (per-biome
atmosphere + grade + env map, lattice track, readable enemies on 1–3, hit feedback and a
gun, HUD / results / level select, touch, combat screenshots, per-biome modules, vitest).
The first public post goes out Mon 2 Nov (Marketer, #102). The screenshots still show
three things a visitor would screenshot back at us: no visible enemies on Antarctica,
a vertical rail into the sky on levels 4 and 5 (`TrigCurve2` doesn't close), and an
Inferno that is a black triangle on dark red. And a run has no shape: waves are static
scatters, nothing arrives, every level ends on a timer.

**Decision:** M1 is closed a week early and M2 ("the arcade loop and the finale") starts
now, framed as launch week: P1 is whatever makes the first Theme Park run better or
removes a screenshot-worthy bug (the three above, the smoke flake that blocks honest
verification in every cloud session, combo tiers, spawn choreography, fireworks, and the
clip). **Bosses enter the vision**: every level gets a finale through one boss framework
(multi-hit, weak points, HP bar, tell, reward), Theme Park and Ocean first. Alex's
slop-newyork backlog (#126) is split: the launch-safe foundations (perf gate, lazy
Tone.js) become issues now; the feature items (positional SFX, drone orbit, gamepad, photo
mode) are ranked at the top of the VISION backlog for the week after launch; the
structural ones (baked SFX buffers + voice budget, aerial fog, chunk culling, Metropolis,
helicopter boss, Night Ride, WebGPU capability event) sit lower with a trigger each. The issue queue is consolidated: QA follow-ups that touch the same files are
merged into one issue each, fixed bugs are closed, and the total stays near the
~30-issue weekly capacity.

**Consequences:** Builders touching `EnemySpawner`, `EnemyBase` and `CollisionManager`
this week (choreography, death variety, boss framework) must keep the pure parts in
separate modules so parallel PRs don't collide; the boss framework PR goes first and the
two boss issues depend on it. Changing `TrigCurve2` changes the level 4 / 5 track shape,
tower layout and the pinned curve test; the skill's track-extent formula must be
re-checked. The budget stays 700 / 260 KB; the Desert draw-call overage (268 > 250) is a
P2 fix, not a budget raise.

## 2026-10-28 — Gameplay clips render in virtual time, outside the game (builder, #100)

**Context:** `npm run clip` needs every frame to be exactly 1/30 s of game time while
SwiftShader takes ~1.5 s to draw one. The issue suggested a fixed-step mode in the e2e hook
(R3F `frameloop="never"` + `advance()`), but much of the game reads wall time, not the R3F
delta: wave timers and FRENZY reset (`setTimeout`), explosions, bullets, the golden balloon
and the shot-aim hold (`performance.now()`), framer-motion HUD tweens. A delta-only mode
would play those in real time, so an explosion would vanish within one captured frame.

**Decision:** `scripts/clip.mjs` fakes time for the whole page instead: Playwright's
`page.clock` (paused) owns `performance.now`, `Date` and timers, an init script replaces
`requestAnimationFrame` with a queue the script flushes once per captured frame, CSS
animations / transitions are paused and stepped through `document.getAnimations()`, and
`Math.random` is seeded. No game code changes, so nothing ships to players. Loading waits
run frames with the clock frozen (boot excepted), so the ride always starts at `--from` with
the full timer. Screenshots go through CDP `Page.captureScreenshot`: Playwright's
`page.screenshot` waits for a real animation frame and stalls ~20 s per shot here.

**Consequences:** any new time source in the game is captured correctly as long as it
reads `performance.now`/`Date`/timers/rAF or is a Web Animation. Anything on another
clock (the Web Audio clock, a Worker's timers) runs in real time during the clip; keep
gameplay-visible motion off those. Frames step 33 ms (the fake
clock ticks whole ms), so a 30 fps clip plays 1% slow.

## 2026-10-28 — Formation waves are placed at activation, relative to the rider (builder, #30)

**Context:** Formations (V, line, school, spiral, ring) only read if they appear where the
player is looking, and the rider's position when a wave activates depends on coaster speed
and frame timing, so it can't be precomputed at level load like scatter spawns.

**Decision:** `entities/spawning/spawnPlacement.ts` (pure) lays a formation wave out in two
steps: at load each member gets a seeded slot in its group's local frame; at activation the
spawner anchors each group on the track ahead of the rider (first point in the rider's
forward cone, else straight ahead) and turns slots into world positions plus an entry start.
`spawnDigest()` hashes the slots, not world positions, so `seed-check` stays deterministic.
An enemy with an `entry` is not a collision target until it reaches its slot (no shots or
touch aim assist on enemies still flying in). #179's ground-enemy placement should build on
the same module (frame + slot → position) rather than in `EnemySpawner.tsx`.

**Consequences:** A formation's world positions differ run to run with the same seed (the
layout doesn't). Formation members get a shared `heading` (crows, scouts, fish) or hold their
slot (ring balloons), so the shape survives after the entry. Waves still activate on the
wall-clock `setTimeout` schedule until #36 moves them to game time; the `wave:incoming` tell
is a second timer 1 s earlier on that same schedule.

## 2026-10-28 — Combo tiers on a game-time clock (builder, #34)

**Context:** Combos added +0.25× per kill up to 4× inside a 2 s `performance.now()` window, so
a pause or slow-mo could break a chain, and nothing told the player when one dropped.

**Decision:**
- One tier table, `src/combat/comboTiers.ts`: 1–3 kills 1×, 4–7 2×, 8–14 3×, 15+ 5×; windows
  2.0 / 1.8 / 1.6 / 1.4 s. The kill-sound layers (`sfxDesign.killTier`) and HUD colours
  (`theme.comboColor`) read the same tier index; don't add a second table.
- Windows are measured on a game clock (`src/core/gameClock.ts`, `delta × timeScale`), advanced
  only by `GameTimer` on playing frames through `combat/comboRuntime.ts`. That module also breaks
  lapsed chains (`combo:broken`) and runs the 5× FRENZY slow-mo (`combo:frenzy`).
- The frenzy writes `timeScale` only while it runs, and gives up when anyone else sets a
  different value (the last-enemy 0.1 slow-mo, a test freeze). `startRun` resets `timeScale` to 1.
- Score includes the multiplier, `maxScore` stays the base (no-combo) score, and `computeStars`
  clamps the fraction at 1. A kill is registered before it is scored, so it scores at the tier it reaches.

**Consequences:** Pause holds the combo exactly. Kill-sound layers now start at 4 / 8 / 15 kills
(were 3 / 6 / 10). Anything new that changes `timeScale` should set it once and leave it, not
fight the frenzy every frame.

## 2026-10-29 — Ground enemies stand beside the track ahead of the rider; smoke gates readability (Builder, #179)

**Context:** Antarctica's snowmen (and Inferno's imps and golems) were scattered over a
disc of radius ~2,400 around the origin while the track runs high over the ridges.
`pickReadableSpawn` only guarantees an enemy is near *some* track point once per lap, so
the ride screenshot showed 0 readable snowmen and a scout was 9 px at 1,000 units.

**Decision:**
- Scatter waves of `snowman` / `snowmanScout` / `snowmanBrute` / `lavaGolem` / `fireImp`
  (`placedBesideTrack` in `spawnPlacement.ts`) get seeded trackside slots at load (arc
  distance 700–2200 ahead, 60–400 to either side) and are placed on `groundFn` from the
  rider's track index when the wave activates. `spawnDigest` hashes the slots, as for
  formations. Other scatter types keep `pickSpawn` + `pickReadableSpawn`.
- Snowman model scale 1 → 1.3, scout 0.6 → 0.9 (silhouettes 65 and 48 units; `RADII`
  scaled to match).
- `npm run smoke` fails a level whose ride screenshot has fewer than 2 enemies ≥ 12 px
  on screen.

**Consequences:** A new ground enemy that should be in the player's face goes in
`placedBesideTrack`, not a bigger `pickSpawn` radius. Removing a type from that list
brings back the "nothing to shoot" ride. The readability gate means a level design that
leaves the opening seconds empty now fails CI.

## 2026-10-29 — Dark levels read by emissive edges, not exposure (Builder, #180)

**Context:** Inferno was a black cone on dark red with a dotted yellow line beside the track. The line was a lava river: its UVs ran 0..1 along 2 km, so the lava shader's crust cells were 500 units long and their cracks drew one long yellow line that aliased into dots.
**Decision:** Lava strips (rivers, volcano streaks) use `uv.x` 0..1 across and `uv.y` = distance along in strip widths, and `LavaShader` fades its crack pattern to an average heat once a cell is a few pixels wide (`fwidth`). The volcano is one vertex-coloured rock mesh with a baked `glow` attribute (reusing `createTerrainMaterial`): HDR crater lip, dim red upper slopes. `TrackParams.glow` adds the track's own (squared, ≈ linear) vertex colours as emissive, so a bright `color2` spine and ties glow while dark rails stay dark. The volcanic grade and sky are unchanged.
**Consequences:** New lava geometry must follow the UV convention or the stripe comes back. Other dark levels can opt in with `track.glow`; it changes the track's shader program (`track-glow` cache key), which `ShaderWarmup` compiles with the level.

## 2026-10-29 — Boss framework: weak points in phases, mounted dormant, timed on the level timer (Builder, #181)

**Context:** Each level gets a finale boss (VISION; Theme Park's Golden Blimp first, Ocean's Kraken next).
Bosses need several hit zones, phases, their own HUD and score, without forking the enemy, combo,
score-popup, SFX or kill-counter paths.

**Decision:**
- Rules are pure in `src/entities/bosses/bossModel.ts`: a `BossSpec` is a list of weak points
  (`id`, `radius`, `offset`, `hp`, `score`, `phase`) plus a `reward` and a `tell`. Only the
  lowest phase with a live weak point is exposed; the boss is defeated when every weak point is
  destroyed. Total hp is derived (`maxHp`), not stored. Specs live in `bossSpecs.ts`;
  `computeMaxScore(waves, boss)` adds `bossMaxScore` (Σ weak point scores + reward), so `maxScore`
  and stars include the boss.
- `BossBase.tsx` registers one `CollisionManager` target per *exposed* weak point, and re-syncs
  them inside the hit itself (not in an effect), so the next hit in the same frame or JS turn
  already sees the new phase and aim assist never snaps to a hidden one. Each destroyed weak point
  is a normal kill (`registerKill` + `addScore`, kill pop, explosion, `enemy:killed`), so combos,
  popups, SFX and kills/accuracy work unchanged; the last one also scores the reward. Boss
  events: `boss:spawn`, `boss:hit`, `boss:defeated`. HUD state is `boss` in the game store
  (reset by `startRun`), so the bar survives the HUD remounting after a pause.
- A concrete boss supplies `move(frame)` (root and weak point groups, game time, time since
  defeat), `body`, `rigging` and `renderWeakPoint`. A Kraken's independently moving tentacles
  animate their part groups in `move`; a retract phase can be a new `retracted` set on
  `BossState` filtered by `exposedWeakPoints`.
- `BossSpawner` mounts the boss **dormant** (invisible, no targets) with the level, so
  `ShaderWarmup`'s warm-up frame compiles its programs (incl. the instanced confetti); it shows
  the tell at `at - tell.seconds` and activates at `at`, both read from GameTimer's
  `timeRemaining` (pause- and countdown-safe), not `setTimeout`.
- The Golden Blimp rides with the coaster (a fixed distance ahead of the camera's smoothed
  horizontal heading) rather than holding a world position: the ride covers thousands of units
  in the ~20 s finale, and a fixed boss would be behind the rider in seconds.

**Consequences:** A new boss is a spec, a component around `BossBase` and an entry in
`BOSS_COMPONENTS`; its geometry/materials go in `bossAssets.ts` (walked by `ShaderWarmup`).
The boss's kills count toward `kills` but not the HUD's wave kill strip (`totalEnemies`).

## 2026-10-29 — Streak rewards trigger on the store's combo count, not the `enemy:killed` payload (builder, #182)

**Context:** `enemy:killed` is emitted after the ~80 ms kill pop and reads `combo.count` then, so several kills resolved in one frame (a spread shot, `killNearest`) all report the final count. A "every 5th kill" check on the payload skipped the 5th.
**Decision:** The combo-streak fireworks subscribe to `useGameStore` and fire when `combo.count` rises by exactly one onto a multiple of 5 (a real kill; `primeCombo` jumps don't count). They are mounted by the Theme Park's `Features.tsx`, so other biomes have none, and their whistle + pop voices are only built into the kit for `FIREWORK_BIOMES`.
**Consequences:** Future streak rewards should use the same store edge. The payload's `combo` is still the count at the pop, not the kill's own count (follow-up if anything else needs exact per-kill counts).

## 2026-10-29 — Enemy models are merged vertex-coloured geometries; crows flap in the vertex shader (builder, #92)

**Context:** Desert was over the draw-call budget: each scorpion was 37 meshes and each crow 16, so level 2 had ~1,200 scene objects with only scorpions alive and far more once the crows came.
**Decision:** A multi-part enemy is one merged, vertex-coloured geometry per material (`paintedAt` + `pose` from `shared/paintedParts.ts`, which also bake nested groups, scale and mirroring) built at module level in `SharedEnemyAssets.ts`. Parts that animate as a rigid group stay a child mesh (scorpion tail). Crow wings are in the merged geometry, tagged by an `aWing` attribute, and flap in the feather material's vertex shader. Each crow gets its own material instance from `createCrowFeatherMaterial(flap)` so its flap phase is its own uniform; all instances share one program through `customProgramCacheKey`, and the exported `CROW_FEATHER_MAT` exists so ShaderWarmup compiles that program.
**Consequences:** Crow = 2 draw calls, scorpion = 3. Parts merged into one material lose per-part material settings (the crow beak is no longer Phong, scorpion legs lost their faint emissive); colour differences live in the vertex colours. Don't split these back into per-part meshes; add a part to the merged list instead.

## 2026-10-29 — Audio moves to a port of Scrimshaw Jukebox; Sound designer role (Alex, interactive session)

**Context:** Sound is the game's weakest area: about a dozen basic Tone.js synths
playing hard-coded note arrays, and no role owns audio. Alex pointed at Scrimshaw
Jukebox (Simon Willison, built with Claude Opus 5.5): a plain-text score format that an
LLM writes reliably, played by a 65-instrument Web Audio synth with no samples. Its
source is Apache-2.0 (simonw/tools).

**Decision:** Port Scrimshaw's parser, synth and look-ahead scheduler to TypeScript in
`src/audio/scrim/`. It runs in parallel with Tone.js behind a flag until it reaches
parity (hard rule 7), then Tone.js is removed. All new music is written as scores (the
source of truth), not as code. The original is vendored, unmodified, in
`docs/audio/reference/` with its licence. Ported files keep a credit header naming the
source and saying they were changed. This is third-party *code* under Apache-2.0, not an
asset, so it doesn't fall under the CC0-only assets rule. Every sound is still our own
synthesis, and scores are original compositions. `type:audio` issues go to a new Sound
designer role. Direction is late-90s Sega arcade rail-shooter (`docs/audio/SOUND-BIBLE.md`).
Agents can't hear, so sound is checked by offline renders plus measurements. Alex
listens weekly and picks the first theme for each level in a `Listen:` issue.

**Consequences:** Tone.js work that only polishes the old engine is superseded (#109,
#168, and the Tone lazy-load half of #187). Audio PRs commit small MP3 renders to
`docs/audio/renders/` (overwritten in place). The Maintainer unblocks `Waiting on #<n>`
issues once what they wait on is closed.

## 2026-10-30 — Audio is checked by rendering the game's own code offline (Sound designer, #213)

**Context:** No agent can hear. The toolkit has to render what the game really plays, deterministically and
faster than real time, without depending on software GL's ~1 fps.
**Decision:** `src/audio/offlineRender.ts` swaps Tone's global context for an offline one for the length of a
render and builds a fresh master chain in it (`AudioEngine.swapInOfflineChain`; the channels are live
bindings), so the unchanged music and SFX managers play into it. The offline context keeps Tone's live 0.1 s
look-ahead, so loop callbacks schedule notes exactly as in the game, and `Math.random` is seeded for the
render. SFX throttles now run on the audio clock (`Tone.now()`), not `performance.now()`, since an offline
render runs its whole timeline in one JS turn. A render only runs on the title screen before audio unlocks.
Loop seams are judged against the closest bar line inside the loop, not as a raw level jump: music swells on
every downbeat. Mix targets are mirrored in `scripts/audio/metrics.mjs`.
**Consequences:** Capturing real-time output is not needed. Anything that adds a module-level Tone node outside
`createMasterChain` would not follow the swap. The future score engine plugs in as one more render kind
(`RENDERS` in `src/testing/audioRender.ts`).

## 2026-10-30 — The score engine runs on Tone's context, in its own stereo channel, loaded only under ?audio=scrim (Sound designer, #214)

**Context:** The Scrimshaw port has to run beside Tone.js until it reaches parity (hard rule 7), share the
game's ducking, volume and limiter, and leave default players' sound and bundle untouched.
**Decision:** `src/audio/scrim/` creates its Web Audio nodes on Tone's raw context (standardized-audio-context's,
so they connect to Tone nodes) and plays into `AudioEngine.scoreChannel`, a second music channel built with
`channelCount: 2`: Tone's channels fold their input to mono, which would flatten the scores' panning. It is
silent and unused without the flag (renders of the default sound match the baseline to −142 dB). The engine
and the scores are one lazy chunk (`musicEngine.withScrim`), so `?audio=scrim` costs default players nothing.
The `game` voicing (`GAME_VOICING` in `synth.ts`: 32 Hz high-pass, −6 dB limiter, out 0.53) sets scores to
−18…−16 LUFS through that channel; the port's `jukebox` voicing stays the original's, for parity renders.
Unlike the Tone.js music, a score holds its position while the run is paused and resumes there, and the results
screen gets its own score.
**Consequences:** When the score engine becomes the default, `musicChannel` and the Tone music managers can go;
`scoreChannel` stays. Offline renders seed `Math.random` the same way for the original page and the port, so a
parity render of the same score is near bit-identical; any change to the port's call order of `Math.random`
shows up there.

## 2026-10-30 — Death effects: one pool, styles as data, shared meshes (Builder, #29)

**Context:** Every enemy died in the same random-coloured fireball. Each type needs its own
death (confetti, feathers, splash, shards, motes…), and the boss framework reuses the pool
for weak points.

**Decision:** `ParticleExplosion` stays the one pooled effect, with `explode(position, style)`.
A `DeathStyle` (layers of shape / colours / speed / drag / gravity / size / spin, plus
lifetime, scale, lift, flash, kill timbre) per `EnemyType` lives in pure `effects/deathStyles.ts`.
All 8 slots share two InstancedMeshes (unlit boxes for every glow / flat shape via per-instance
stretch, and lit dodecahedra for chunks), with per-instance colour, instead of meshes per slot:
2 draw calls instead of the old 10. Ages run on game time (frenzy slow-mo slows a death; pause
holds it) and `holdFeedback` stops them at `HOLD_LIFE` so combat screenshots show the style.
Kill timbre per family (pop / flutter / crunch / splash / hiss) reshapes the existing snap +
ping voices (`KILL_TIMBRES`), so no new Tone nodes.

**Consequences:** A new enemy type needs a `DEATH_STYLES` entry (the `Record` enforces it; the
unit test checks it fits a slot and differs from the other types in its level). New effect
looks are new data, not new components. Particle fade is a size shrink (one shared opaque
material per mesh), so no per-particle opacity.

## 2026-10-30 — Graphics quality presets and one-way adaptive resolution (builder, #35)

**Context:** Weak GPUs and phones needed a way down; the issue asked for a quality setting, an automatic dpr scaler and an in-game Reduced motion toggle.
**Decision:** `quality: 'auto' | 'low' | 'medium' | 'high'`, default `auto`, which renders like `high`. The presets live in pure `src/canvas/graphicsQuality.ts` (dpr cap, MSAA, Bloom, particle scale, contact shadows), and consumers read them with `useQualityProfile()`. Only `auto` adapts. It times frames in `playing` only (the countdown's shader warm-up and pauses are left out). After 2 s of a smoothed frame time over 24 ms it scales the pixel budget by 0.7, at most 4 times. It never steps back up within a page load, so the resolution never flips back and forth, and it is off under `?e2e=1` so the smoke's dpr checks stay fixed. An explicit preset turns adaptation off. The Reduced motion setting is ORed with the OS query inside `prefersReducedMotion()`, so every existing consumer follows it, and `html.reduce-motion` mirrors the CSS `prefers-reduced-motion` rules.
**Consequences:** A new pixel-heavy effect should read `useQualityProfile()` and add a field to the presets instead of checking the quality name. Code that needs the OS-only value uses `systemPrefersReducedMotion()`.

## 2026-10-30 — Pause freezes the world; runs reset on `runId`; resume stays `paused` until GO (Builder, #36)

**Context:** Only the level timer stopped while paused: the coaster kept riding, bobbing enemies jumped
(they read the render clock), and Restart from the pause menu under `?e2e=1` (`paused` → `playing`) looked
like a resume to `GameTimer` / `EnemySpawner`, which reset on phase transitions.

**Decision:**
- Gameplay systems keep gating on `phase === 'playing'` (they already did); the coaster camera additionally
  holds at `effectiveDelta = 0` while `paused`. Enemy `updatePosition` gets game time (`gameTime()`, playing
  frames × `timeScale`) instead of `clock.elapsedTime`. Ambient scenery (water, trees, sky, particles) keeps
  wall time on purpose, so the frozen scene behind the menu still breathes.
- A run starts when `startRun` bumps `runId`, not on a phase change. `GameTimer`, `EnemySpawner` and
  `CoasterCamera` reset on it; wave 1 is announced on the run's first `playing`.
- Resume is a store flag, not a phase: `resume()` sets `resuming` while the phase stays `paused`, so
  everything stays frozen through the ~1.2 s Ready / GO and no gate needs a new phase; `Countdown` sets
  `playing` on GO. Any `setPhase` clears `resuming`, so a tab hide or Esc during it pauses again.
- Pause mix: dedicated gain stages after the music duck and on the SFX bus (`setPauseMix`), driven from a store
  subscription (a hidden tab gets no frames): music −12 dB with the slow-mo low-pass, SFX silent.

**Consequences:** New gameplay code that moves things must gate on `playing` (or use game time) to respect
pause. Code that resets per run should key on `runId`.

## 2026-10-31 — Arcade SFX are baked into AudioBuffers per level and played on a fixed voice pool (Sound designer, #217)

**Context:** The Tone.js kit reuses one synth per sound, so overlapping shots and kills cut each other off, every
trigger needs `nextTriggerTime` to dodge Tone's "start time must be greater" error, and "never create Tone nodes in
a play function" keeps it to a handful of voices. The new SFX (behind `?audio=scrim`, beside the Tone kit until
parity, hard rule 7) should be arcade-loud, layered and positional.
**Decision:** `src/audio/arcade/` renders every one-shot once per level (`bake.ts`: one OfflineAudioContext, the
score engine's instruments and helpers, the level score's key and tempo) into mono AudioBuffers, and plays each as a
fresh AudioBufferSourceNode on one of `VOICE_BUDGET` (24) pre-built voices (gain → low-pass → pan, send to a
per-biome convolver). The source node is the only thing created per sound; it is single-use by design, so there is
no start-time collision to guard. A full pool steals its lowest-priority, oldest voice with a 4 ms fade, or drops a
sound ranked below everything playing (`pickVoice`). For this engine that replaces the "no Tone nodes in a play
function" rule: long-lived node count is fixed (`4 × (24 + 1) + 4`), checked by the smoke under `audioBurst(64, 32)`.
Under the flag the master limiter is a hard-knee compressor (−3 dB, ratio 20, its make-up gain trimmed back), because
Tone's Limiter has a 30 dB soft knee that let kills loud enough to sit 6 dB over the music clip; the default
(Tone.js) sound keeps the old limiter and renders match `main` to −147 dB.
**Consequences:** Changing a sound means changing its recipe or `ARCADE_SOUNDS` and re-rendering
`scrim-sfx-sheet-level1`; a level costs one bake (~25 s of mono audio, a few MB) while its countdown runs. When the
arcade engine becomes the default, `SFXManager` and the soft limiter can go.

## 2026-10-31 — Biome particles are a BiomeDefinition field; a boost fades extra points, never re-layers them (Builder, #37)

**Context:** `ParticleField` was mounted by hand in the volcanic `Features.tsx`, and its eruption boost raised the secondary layer's share, so points switched layer and velocity mid-flight and teleported (#95).
**Decision:** Every biome sets `BiomeDefinition.particles` to a preset in the pure `shared/particlePresets.ts` (bounds unit-tested so no field reads as noise); `BiomeEnvironment` renders it. A point's layer is fixed by its seed. A preset `boost` adds a separate set of secondary points (seed `aRand` in [1, 2)) that are clipped away until its bus event, then fade in over `riseS`, hold, and fade out; a repeat event restarts the rise from the current strength. Touch screens draw half the points (until a quality setting lands, #35). The always-on seeds come first from the same LCG, so the volcanic field's normal look is unchanged.
**Consequences:** No biome code mounts particles itself; a new biome adds a preset. Don't drive a boost by changing `uSecondaryShare` or any per-point layer input at runtime: that brings the teleport back.

## 2026-10-31 — Results Share links land on /go/share and send a `share` event (builder, #87)

**Context:** #87 asked for `https://scoaster.com/?utm_source=share&…`, but UTM dimensions are
paywalled on Vercel Pro (docs/marketing/README.md), so a root link with only `utm_*` would be
unattributable. The README already reserves the campaign landing path `/go/share` for this button.
The Marketer's rule keeps custom events at ≤ 2 per run.

**Decision:** The shared link is `https://scoaster.com/go/share?utm_source=share&utm_medium=organic&utm_campaign=results`
(path for Vercel, UTM kept for other tools), built in `src/ui/share.ts`. A completed share or copy
(not a dismissed sheet) sends one `share` event (`level`, `stars`) through the `results:shared` bus
event, which only `main.tsx` turns into `track()` behind the analytics gate. It is player-initiated
and rare, so it is outside the ≤ 2 per run count.

**Consequences:** Changing the link or the copy is a one-file edit to `share.ts`; the smoke pins the
URL (`SHARE_URL` in `e2e/smoke.mjs`) and the text format, so update both together.

## 2026-10-31 — Self-hosted OFL fonts; portal build (builder, #88)

**Context:** The portal zip (itch.io, Newgrounds, CrazyGames) may not call other origins,
and `global.css` loaded Lobster + Inter from Google Fonts (the 2026-10-19 decision that
accepted that call named self-hosting as the way out). ASSETS.md allows only our own or CC0
assets without a decision.

**Decision:** Vendor the latin-subset woff2 files of Lobster and Inter (SIL OFL 1.1, which
allows bundling and redistribution with the licence) in `public/fonts/` beside their licence
texts, and use them in **every** build, not only the portal one. Both builds then make no
third-party request at runtime; this supersedes the 2026-10-19 Google Fonts exception. OFL
fonts are an accepted exception to the CC0-only asset rule; any other font still needs its
own entry. The portal build is `vite build --mode portal` (`base: './'`, no analytics, no
share-card tags); the normal build keeps `base: '/'`.

**Consequences:** ~80 KB of fonts come from our origin instead of Google's. Characters
outside the latin subset fall back to system fonts, as before for anything our English text
uses. The smoke fails if either face does not load, or on any request that leaves the
page's origin in a local run.

## 2026-10-30 — Arcade instrument palette in the score engine (Sound designer, #215)

**Context:** The arcade sound (`SOUND-BIBLE.md`) needs instruments the Scrimshaw port lacks:
FM bass, supersaw, distorted guitar, orchestra hit, synth brass, a 909 kit, risers. The
port's original instruments leave every note's nodes to garbage collection, and a power
chord distorted note by note doesn't sound like one.

**Decision:** The palette lives in `scrim/synth.ts` beside the originals (which stay
untouched), and its instruments are our own code, not Scrimshaw's. Each arcade note or hit
collects the nodes it creates and disconnects them all from its last source's `onended`
(`ownedNote` / `ownedHit`). An instrument may declare a channel `insert`, built once per
session voice and disconnected with the session; `distguitar` uses it so all of a voice's
notes go through one amp and cab. The instrument list in `SCORE-FORMAT.md` is the
contract: `palette.test.ts` checks it against the synth and the compiler both ways.
`audio:render --score <file> --chain game` measures a score through the game's music
chain, the same numbers as `--music <id> --engine scrim`.

**Consequences:** A new instrument needs a row in `SCORE-FORMAT.md`, a name in the
compiler's lists and a lint range, or the test fails. Melodic scores keep the existing
mix numbers; nothing in the game plays the palette until a theme uses it.

## 2026-10-31 — The ride wind belongs to each SFX engine; kill sounds come off the bus; music loops are `guarded` (sound designer, #109)

**Context:** The wind whoosh built its own Tone nodes on `CoasterCamera` mount, outside the level kit: `sfxNodeCount()` missed
them, it never started when Tone's chunk landed after the level mounted, it ramped (two Tone automation events) every frame,
and under `?audio=scrim` it was the only Tone SFX left. Kill sounds were played by `EnemyBase` / `BossBase` while every other
gameplay sound came from `LevelAudio` (was `MusicController`) bus listeners. The nine music loop callbacks each hand-copied a
`try/catch` into `soundGuard`.
**Decision:** `SfxEngine.wind(speed)`. The Tone kit builds the wind chain through `own()` (it runs silent for the kit's
life) and the arcade engine builds the same chain (looped seeded white noise → band-pass → gain) in its graph, so each
engine's `nodeCount()` covers it and the scrim path no longer needs a Tone SFX node. Both re-aim the wind only when pure
`windUpdateDue` says so (speed moved ≥ 0.02, at most every 0.1 s, and always to 0). `enemy:killed` carries the kill timbre
(`sound`) or the boss weak point (`bossPart`), and `LevelAudio` plays it. Music `Sequence` / `Loop` callbacks are wrapped
once in `guarded(where, cb)`. `SFXManager.test.ts` fails any bare `new` in `SFXManager.ts`, the limit of the smoke's
node-count check. `audioBurst` spaces its kill steps 35 ms apart on the audio clock across every combo tier and reports
`killsPlayed`; the smoke requires all 10.
**Consequences:** A new Tone kit node must go through `own()`. A new kill source emits `enemy:killed` with its sound
instead of calling `sfx().kill` (the Kraken's slam splash is a world effect, not a kill, and still calls it directly).

## 2026-10-31 — Which enemy parts reflect the sky env map (Builder, #139)

**Context:** The 2026-10-24 sky env map entry (#121) says "The crows are the exception"
among enemies picking up `scene.environment`. That was wrong: the level5 `fireImp`
(`FIRE_IMP_BODY_MAT`) and `infernalDrake` (`DRAKE_BODY_MAT`) bodies are
`MeshPhysicalMaterial` too, so they reflect the Inferno sky at its `envIntensity` 0.6.
Most other enemy bodies were `MeshPhongMaterial`, which ignores the env map, so glossy
parts read flat.
**Decision:** Glossy parts move to `MeshStandardMaterial` (in `SharedEnemyAssets.ts`): the
shark skin (body, snout, fins, belly), the scorpion shell and tail, and the snowmen's coal
eyes, mouth and buttons. Matte or soft parts stay Phong (balloons, jellyfish, flying
fish, snowman bodies, carrot, scarf and hat, wisps, golem, horns, spikes, wings). The full
list of enemy materials that reflect the sky: crow feathers, fire imp and drake bodies
(Physical); the parts above, golden balloons and knots, the scorpion stinger, the
jellyfish cores, every eye except the flying fish's, and every lit boss material (Standard).
**Consequences:** Moving a material between Phong and Standard changes how it looks in every
biome that uses it; Standard has no `specular` colour, so tune `metalness` / `roughness`
against the level's `envIntensity`. Each Standard fragment samples the env map, so keep
large or numerous enemies (Theme Park's ~150 balloons) on Phong unless the look needs it.

## 2026-10-31 — Wind streaks draw after the world's transparents, depth-tested just behind the gun (Builder, #144)

**Context:** The 2026-10-25 entry "Sense of speed stays rotation-only; streaks draw in the opaque pass" (#27) put `WindStreaks` in the opaque list with no depth test, so water, particles and explosions drew over it (the sea dimmed the streaks on water levels). The streak / gun order also hung on two magic numbers in two files.
**Decision:** Supersedes that entry's streak pass (the rotation-only rules stand). The streaks are `transparent` (still additive, no depth write) at `CAMERA_LAYER_ORDER.streaks` (100), so they draw after every world transparent. They are depth-tested at a fixed clip z just behind the gun's depth range (`BEHIND_VIEWMODEL_CLIP_Z`): the gun's vertex shader squeezes it into the front `VIEWMODEL_DEPTH_RANGE` (2%) of the depth buffer, and the world sits behind that, so the streaks pass over the world and fail only on gun pixels. `src/core/cameraLayers.ts` holds the camera-attached render orders (streaks / gun / tracer / muzzle flash) and both depth constants.
**Consequences:** World objects keep renderOrder below 100. A new camera-attached layer takes its order from `CAMERA_LAYER_ORDER`; one that must sit over the streaks either writes depth inside the gun's range or draws after them.

## 2026-10-31 — The Kraken surfaces at fixed spots in front of the rider and resurfaces, instead of riding along (Builder, #183)

**Context:** The Golden Blimp follows the camera because a fixed boss is behind the rider within seconds. Tentacles sliding across the water with the rider would look wrong, and a moving base would sweep through the rails and towers. The ride also loops over most of the sea in front of it, so few spots are clear, and spots chosen along the track's arc were often off screen in its knots.
**Decision:** Each tentacle (and later the head) surfaces at a fixed world spot 550–1150 units out within ±0.45 rad of the camera's view, checked against `trackClearance` (base and slam landing), the drawn seabed and the sea stacks / breaching rocks (`seaObstacles`, from the shared `oceanLayout` cache). It slams away from the rider, so its sucker side faces back. It stays up ~6.5 s or until it falls behind the camera, sinks, and surfaces again further on. A weak point not out of the water parks at y −9999, so it cannot be hit or aimed at.
**Consequences:** Exposure windows come and go (the pacing the issue asks for), and the boss never moves through the track. A spot can fail in a tight knot of the ride; the boss retries (`krakenMotion.test.ts` bounds the head's retries). A future ocean prop that stands out of the water belongs in `seaObstacles`.

## 2026-10-31 — Daily Run: UTC day, levels 1–3, saves kept apart from the campaign (builder, #184)

**Context:** The Daily Run gives everyone the same seeded run each day, offline (no backend until Alex decides).

**Decision:** The day is the UTC date (`levels/daily.ts`: seed `hashString('daily-YYYY-MM-DD')`), so every
player shares the same run; the card shows the local date and the rollover time in its tooltip. The level
rotates through levels 1–3 only, so a new visitor can play it without unlocking anything. A run carries a
`runMode` in the game store; daily results go to `savedDaily` (per UTC day, last 30 days) and `dailyStreak`,
never to `savedScores`, so dailies cannot change campaign stars, bests or unlocks. Seed precedence is
`seed` > `?seed=` > daily seed > `Date.now()`, so `?seed=` still pins a daily for testing. `restartRun()`
(Replay, pause-menu Restart) keeps the mode, and a daily keeps its seed.

**Consequences:** A future online daily leaderboard can key on the same UTC date and seed. Changing the
seed formula or the level rotation changes every past day's run; bump the key prefix deliberately if ever needed.

## 2026-10-31 — Weapon pickups: accuracy, pacing and targets that aren't enemies (Builder, #185)

**Context:** Spread fires 3 bullets per pull and a piercing bullet can hit 3 enemies, so the results screen's accuracy (`hits / shotsFired`) could pass 100% or stop meaning anything. Pickups are shot like enemies, but they are not enemies.
**Decision:** Every bullet is a shot (a spread pull counts 3), and a bullet counts as a hit once, on its first target, however many it pierces (`CollisionTarget.firstHitThisFrame` → `processHit(target, countHit)`), so `hits ≤ shotsFired` always. Shooting a pickup counts as a hit too. The fire interval moved from `BulletPool` to `fireAtNDC`, which reads it from the active weapon; the held trigger re-times itself each pull. Pickups are ordinary collision targets with `kind: 'pickup'`: `processHit` skips `enemy:hit` (no hitmarker, hit tick or combo) for them, aim assist weighs them at 0.6, and the e2e hook's enemy counts leave them out. They sit in the track parameter range 0.05–0.33, which every level's run reaches before its timer ends.
**Consequences:** Anything new that walks `getCollisionTargets()` as "the enemies" must skip `kind === 'pickup'`. Moving pickups past t ≈ 0.38 means some levels never reach them.

## 2026-10-31 — Rails and lattice have a pixel floor, done in the vertex shader (builder, #186)

**Context:** Past a few hundred units the rails and tower lattice thinned to sub-pixel hairlines that broke into
dashes and shimmered. LOD meshes or thicker steel would change the near view, triangles or draw calls.

**Decision:** `withMinThickness` (`src/track/minThickness.ts`) patches the track and tower steel materials: each
vertex moves outward along its cross-section direction (`aThick` attribute: unit direction + real radius) until the
part projects to at least `RAIL_MIN_PIXEL_RADIUS` (1.5 px) or `LATTICE_MIN_PIXEL_RADIUS` (0.5 px) in drawing-buffer
pixels. The FOV is read from `projectionMatrix[1][1]` in the shader, so portrait, rotation and the speed FOV kick need
no uniform update; only the drawing-buffer height (`trackViewportHeight`) is set, on resize / dpr change. Ties and
footings carry a zero `aThick` and keep their size. Up close the real radius is larger and nothing moves.

**Consequences:** Far track reads as a solid line (its rails merge into one ribbon; the tie colour fades out of it).
Any new track or tower geometry drawn with these materials must set `aThick` (zeros if it should not grow), and tower
instances must stay unscaled (the push is in instance-local units). Hit tests and the camera use the curve, not the
mesh, so gameplay is unchanged. The Low preset has no MSAA, so some crawl remains there; FXAA/TAA would be a separate issue.

## 2026-10-31 — Tone.js loads on the first gesture, in its own chunk (builder, #187)

**Context:** Tone.js (~64 KB gz) sat in the main chunk although no sound can play before a user gesture.
**Decision:** `src/audio/tone.ts` owns it. Every `initAudio()` call creates or resumes the page's own `AudioContext`
synchronously in its gesture handler (`unlockAudioContext`; iOS Safari starts a context only there, and a touch `pointerdown`
is not an activation, so the PLAY `click` after it must resume again); the first call also `import('./toneLib')`s Tone and
hands it that context with `setContext`. `loadTone()` only loads (offline renders use it before any gesture). Main-chunk
modules import Tone's types only and reach it through `tone()`, guarded by `isAudioReady()`; the master chain is built after
the load, and code that must start sound once it lands (title music, a level's music + SFX kit) uses `whenAudioReady`. PLAY
waits at most 300 ms for the chunk. `toneLib.ts` re-exports just the parts the main chunk uses, because a dynamic
`import('tone')` keeps the whole namespace (+16 KB gz). `vite.config.ts` `manualChunks.tone` holds Tone and `toneLib`.
Lazy chunks (score player, arcade SFX, offline render) import `tone` statically and gate on `isAudioReady()` / `loadTone()`.
**Consequences:** The main chunk drops by ~63 KB gz, total unchanged. A new Tone class used from the main chunk needs an export
in `toneLib.ts` (tsc says so). The smoke's title step fails if `tone-*.js` is fetched before the key press.
**For the Director:** consider a `jsStartupGzipKB` budget in `budgets.json` (startup JS is printed by `check:bundle`: 470 KB gz
at merge) so it can't creep back; builders may not add it (hard rule 6). The #187 target "main chunk ≤ 150 KB gz" is not met
(182 KB gz): the rest needs level / biome code splitting.

## 2026-10-31 — Per-level scene ceilings in budgets.json (builder, #188)

**Context:** The VISION bar (≤ 250 draw calls, ≤ 250k triangles per level) was not enforced. On `main` tonight
levels 4 and 5 draw 393 and ~290 calls at the ride screenshot, over that bar, and no open issue covers them, so the
issue's `knownOver` route (ceiling at 250, warn until a fix lands) had nothing to point at. Draw calls also swing
between runs (level 2 measured 91 and 112 on the same commit).

**Decision:** `budgets.json` `scene` sets each level's ceilings from today's measurements: draw calls +20% over the
higher of two runs, scene and track objects / triangles +15% (those are camera-independent and exact). Levels 4 and 5
get plain ceilings above 250 (472, 353) that stop further growth; the smoke fails a level past any ceiling, or one
with no entry. `knownOver: "#<issue>"` on a level's entry turns its failure into a warning, for use once the
Director files an issue to bring a level under the VISION bar (the ceiling can then drop to 250).

**Consequences:** A PR that grows a level's scene past its ceiling fails `verify` with the number in the log.
Raising a ceiling is a budget raise (Director, with a decision entry); a new level adds its own entry. Levels 4 and 5
stay over the VISION draw-call bar until the Director plans that work.

## 2026-10-31 — Real 404s, site headers, no CSP yet (builder, #193)

**Context:** `vercel.json` rewrote every path to `index.html`, so any URL answered 200 with the game: soft 404s and endless duplicate URLs for Google. Lighthouse also lists CSP and clickjacking checks.

**Decision:** Rewrite only `/api/*` and `/go/(.*)` (campaign landing paths, #171); every other unknown path gets `public/404.html` (`noindex`) with status 404. Campaign links must therefore start with `/go/`. Every response gets `nosniff`, `strict-origin-when-cross-origin`, a deny-all `Permissions-Policy` for unused powerful features and `COOP: same-origin`; only Vite's hashed `/assets/*` get a one-year `immutable` cache, so `public/assets/` must stay empty (the favicon moved to `/favicon.ico`). No CSP: the strict, nonce-based policy Lighthouse recommends needs a per-response nonce that a static Vercel site can't mint, and an allowlist CSP would need `'unsafe-inline'`. No `X-Frame-Options`, so the game stays embeddable. Lighthouse gates SEO 100 and Accessibility / Best Practices ≥ 95 in `verify`; Performance is reported only (software GL).

**Consequences:** A new client-side route (if the game ever gets one) needs its own rewrite in `vercel.json` and a case in `scripts/site.test.ts`. Revisit CSP and framing with a Vercel middleware if the site starts taking user input or accounts. Details and sources: `docs/marketing/SEO.md`.

## 2026-11-01 — Tone.js music tracks start on the next beat, not the next bar (Builder, #168)

**Context:** `startTransportAt` started a new track on the next bar line (2.2 s at 108 bpm, 3.3 s at 72 bpm) while the
outgoing bus faded to 0 in `MUSIC_FADE_S` (1 s), so a switch was often a fade out, silence, then the new track: a gap.
**Decision:** a new track starts on the next beat (≤ 0.83 s at the slowest tempo), and the Transport's tempo steps to the
new bpm on that beat instead of ramping, so the incoming track is in time from its first note (the step lands under the
outgoing track's last ~fraction of its fade). Both gain ramps still start at the switch, a constant-sum crossfade. The
fade log records each ramp's start and the incoming track's `firstNote`; the smoke fails a switch whose first note lands
after the outgoing fade ends.
Entering a run, the title track is handed over (`fadeOutMusicBus(..., untilNextTrack)`, scrim `handOverScore`): it keeps
playing until the level's track opens once its scene has mounted, and only then fades out under it (a 20 s fallback fades
it if no track opens). The smoke requires every checked switch to have an overlapping fade-out / fade-in pair.
**Consequences:** tracks no longer line up with the old track's bar grid (inaudible: it is fading out). Do not go back to
bar-aligned starts without also delaying the outgoing fade to the new track's first note.

## 2026-11-01 — Legacy v1 game and the api/ stubs removed from main (builder, #283)

**Context:** Alex asked for the repo to hold only what the game and studio use. The 2015
game (`js/`, `assets/`, `index.legacy.html`, `package.legacy.json`, `gulpfile.js`,
`.jshintrc`, `base.css`) was ~100 MB of the working tree that nothing built. The `api/`
serverless stubs (leaderboard, daily seed, ghost) were in-memory placeholders that only
the unimported `src/utils/api.ts` called; scores and the Daily Run are local.

**Decision:** Delete both from `main`. The last `main` commit that still has them is
`e78bd27d9a5b6bd2d776358f50b2c1a0d16a0bf8` (`git show e78bd27:index.legacy.html`,
`git checkout e78bd27 -- js assets` to get them back). The playable 2015 game stays on
the `gh-pages` branch (http://alexbelyeu.github.io/shooterCoaster/), which is kept.
`vercel.json` drops the `/api/*` rewrite and its `noindex` header, so `/api/*` is now a
plain 404 (the 404 page is `noindex`). The `/assets/*` immutable cache rule stays: it is
for Vite's hashed bundles in `dist/assets`, not the old folder.

**Consequences:** An online leaderboard or ghost backend (VISION 24, 26) starts from
scratch with Alex's backend decision (hard rule 4), not from these stubs. `.git` does not
shrink (no history rewrite, hard rule 2); fresh clones' working trees do.

## 2026-10-30 — Arctic trees get an unlit fill instead of a brighter scene (Builder, #62)

**Context:** Arctic pine canopies rendered as near-black "umbrellas" that players took for
enemies. Their colours (sRGB lightness 20–30%) were dark, but the bigger cause was light: the
low sun backlights the cone sides the rider sees, and ACES plus the arctic grade crush those
low values while the bright snow beside them stays pale. Even pale canopies (lightness ~60%)
rendered at about (27, 40, 76).
**Decision:** `BiomeTreeConfig.fill` adds that fraction of a tree's own lit colour (instance
tint × crown shade) as emissive light in the shared tree shader (`patchTreeFillFragment`,
uniform `uTreeFill`, same program for every tree). Arctic uses 0.35 with lighter blue-green
canopies (lightness 36–46%) and a lighter trunk. Raising the hemi light or exposure was
rejected: it would wash out the snow that makes the Antarctica frame. Volcanic keeps fill 0
(its trees are meant to be charred black).
**Consequences:** A biome whose trees read too dark can set `fill` without touching its
lighting. Draw calls, triangles and shader program count are unchanged.

## 2026-11-01 — Token efficiency: context budget, quiet logs, ledger diagnostics, builder run cap (Alex's session)

**Context:** The ledger's 168 runs (24 Oct – 1 Nov, ~226M weighted tokens) showed Builders at 71% of spend (~6M per run), cache writes at 48% of all spend, and builder runs re-writing their whole context ~15 times each, at ~157k tokens of context per turn. Spend went from ~12M/day to 82M on 31 Oct when Builders were fired back to back, which exhausted the old account.
**Decision:** The ledger records a `diag` per run (peak context, compactions, cache misses by cause, heaviest tool results). Noisy commands run through `scripts/quiet.sh`. CLAUDE.md gained a "Context budget" section, stopped being re-read by role files, and moved the smoke spec and test hook to `e2e/README.md` (47KB → 30KB). Builders stop once `builder_runs_per_day` (STEERING.md) is reached. QA (on label) no longer polls for the merge.
**Consequences:** Don't move the smoke spec back into CLAUDE.md or add "Read CLAUDE.md" to role files. Read the `diag` in new ledger entries to find what still drives cache misses before changing models or parallelism.

## 2026-10-31 — Local leaderboard: saved at once, renamed in place; persisted data is sanitised on load (Builder, #40, landed by #317)

**Context:** The results screen asks a placing run for arcade initials. A player can leave
(Levels / Replay / tab close) before confirming, and localStorage can hold anything: an older
build's shape, a hand edit, a half-written value.
**Decision:** `leaderboards` (top 10 per level, `store/leaderboard.ts`) and `lastInitials`
persist beside `savedScores` under the same `shootercoaster-scores` key; `ScoreEntry` is
unchanged. The run's entry is stored the moment the results screen mounts, under the last
initials used, and every letter change renames it in place (`setEntryInitials`), so no exit path
loses it; confirming only closes the entry. A tie ranks below the entries already there. The
persist `merge` runs everything loaded through `sanitizeSavedScores` / `sanitizeLeaderboards` /
`normalizeInitials`, and the Daily Run's `savedDaily` / `dailyStreak` through
`sanitizeSavedDaily` / `sanitizeStreak` (a custom `merge` drops any key it doesn't return), so bad
data loads as valid or empty, never as a crash; a level with a saved best but no board (saves
from before this) starts its board with that best under `---`.
While the entry is open it owns the keyboard (R and S are letters, Enter confirms) through a
window capture listener, except inside the open share menu; the screen's Enter = next / R =
replay return once it is confirmed. Settings "Clear local data" wipes scores, stars (so
unlocks), boards and the daily bests and streak, not settings. A daily run keeps its own best
(decision `2026-10-31 — Daily Run`) and never enters these boards: its results show no board.
**Consequences:** Anything new in the persisted game store needs its own sanitiser in that
`merge`, or it bypasses the guard.

## 2026-11-02 — Theme options live beside the scores, behind `?theme=` (Sound designer, #216)

**Context:** The taste gate needs two or three candidate themes per slot playable in the game before Alex picks one, without changing what anyone hears by default.
**Decision:** Candidates are ordinary scores named `<slot>.<name>` in `src/audio/scores/themes/`, listed in `SCORES` with their own `SCORE_KEYS` entry. `?audio=scrim&theme=<name>[,<name>]` swaps them in through `scoreIdFor(slot)`, read by the score player and the arcade SFX bake only; tracks keep their slot id, so crossfades, hand-overs and the e2e checks are unchanged. Once Alex picks, the winner's text replaces `<slot>.scrim` and the losing options are deleted with their `SCORE_KEYS` rows.
The title brief changes from a 20–30 s attract-mode theme to the same form as the level themes, a 1–2 bar intro then a 32-bar loop (about 45–50 s), so the title can hold someone browsing the menus for minutes without the loop wearing thin; Alex's pick in #301 confirms or reverses that.
**Consequences:** The lazy score-engine chunk carries the options until the pick (about 5 KB gzipped); default players never download it. Any later listening round (levels 2–5) reuses the same flag and folder.

## 2026-11-02 — Results share menu: own menu on desktop, `share` event carries `method` instead of `stars` (Builder, #271)

**Context:** The desktop system share sheet (macOS Safari: the page and Notes) read as broken. Vercel Pro records at
most 2 properties per custom event, and the `share` event already used both (`level`, `stars`).
**Decision:** The Web Share sheet is used only on a coarse pointer (phones, tablets) and when it works; everywhere
else Share opens our own menu of Copy link + plain share-intent links (no SDKs, scripts or runtime requests; a link
the player clicks is not a runtime call by the game). The `share` event now sends `level` + `method` (`native`,
`copy` or the network), dropping `stars`: which network brings players is the question the Marketer asked. Each
method gets its own `utm_campaign=share_<method>` (the native sheet moved from `results` to `share_native`).
**Consequences:** `share` events before 2026-11-02 have `stars`, later ones `method`. A network link's event means
the player opened that network's composer, not that they posted. Adding a network = one `SHARE_TARGETS` entry and
one `shareTargetHref` case, plus the smoke's `SHARE_TARGETS` list.

## 2026-11-02 — Auto-merge hands conflicting approved PRs back to Fix (Builder, #299 / #241)

**Context:** When an approved PR conflicted with `main`, `scripts/automerge.cjs` commented
`Auto-merge failed:` and left `agent:qa-approved` on it. No role watches that label, so the
PR waited for the nightly Maintainer (#276 stalled twice this way).

**Decision:** A conflict is detected from the PR's `mergeable === false` (checked before
`verify`, since CI doesn't run on a conflicting PR) or a merge answered "not mergeable".
The workflow then comments a conflict-only change request ("merge conflict only; full
review passed") and swaps `agent:qa-approved` → `agent:changes-requested`, which starts Fix
(on label); QA follows with the light re-review. Other merge failures (for example "Base
branch was modified") keep the label and are retried by the sweep. Conflict hand-backs
don't count towards the 3 sends back: nothing was wrong with the change. Each PR in a run
is handled in its own `try/catch`, so one API error can't skip the CI dispatch on `main`
after an earlier merge.

**Consequences:** Conflicts cost one light Fix + QA round instead of a stall. A PR that
keeps conflicting can loop Fix ↔ auto-merge without hitting the bounce limit; each loop
needs `main` to move again, so it ends once the queue drains.

## 2026-11-02 — The Giant Scorpion rides along on the sand; a broken tail segment closes up (Builder, #318)

**Context:** Desert's finale. The Kraken surfaces at fixed spots because it needs water; the scorpion can walk, and
the desert track loops over most of the ground ahead of the rider, so a fixed offset (the Blimp's) would often
stand it on the rails or a tower.
**Decision:** It rides like the Blimp (smoothed heading, a fixed distance ahead and to one side) but picks its spot
from a ranked list of [ahead, side] slots on either side (`scorpionMotion.ts` `PERCH`), keeping its current slot
while it stays clear of `trackClearance` (2D, towers included), the landmarks and mesas (`desertObstacles`); it
scuttles to the next clear slot when blocked. Its tail is laid from the live segments only, so breaking any segment
(not just the tip) shortens the tail and the stinger stays on the end, sitting on a bare stub for phase 1. Bosses
now get `incoming` (their tell) as a prop: the scorpion's dune heaves and the desert dust boosts
(`scorpion:burrow`) during it.
**Consequences:** At the highest points of the ride (~480 above the sand) the tail top (~480) is level with the
horizon rather than above it. Any new ground boss should reuse `pickPerch`'s slot approach rather than a fixed offset.

## 2026-11-02 — Score intensity layers: per-voice level gains, intro plays everything, wind-down a layer a bar (Sound designer, #321)

**Context:** The score engine's level music should follow the combo (base / +drums / +lead / FRENZY), for any score,
without breaking parity with the original Scrimshaw compiler or growing the node count.
**Decision:** A voice joins a layer with `layer=` (untagged = `base`; the field is absent otherwise, so parity
`toEqual` holds). Intensity is the combo tier index, sent by `LevelAudio` every frame. A layer is each voice's own level
gain ramped over 50 ms ending on a loop beat line, so no new nodes; silent voices keep playing their notes so a layer
comes in mid-phrase. A layered score gets one low-pass per track, 7 kHz below FRENZY, opened to 20 kHz at FRENZY;
untagged scores get none. The intro always plays every layer (it is the countdown fanfare). A rise lands on the next
beat; a fall drops one layer on the next beat and one per bar after, each asked for once the previous one has landed.
**Consequences:** Scores must make `base` stand alone (`scores.test.ts` checks it plays in every loop bar). The music
bus compressor keeps loudness nearly level across layers (level1: −16.6 → −17 LUFS), so layers read as density and
brightness, not volume. A FRENZY lost a fraction of a beat after it was asked still sounds for a bar. A pause keeps the layers: a session resumed before a scheduled step lands (a pause
during the intro, or just before a beat line) opens on what was playing and still takes the step on its beat line
(`resumeLayers`). FRENZY keeps both lifts: the arcade's `frenzyLift` loop is the SFX riser, the score's low-pass opening
is the music's; the slow-mo duck hides the opening for its 1.5 s, and the score stays bright for the rest of FRENZY.

## 2026-11-02 — Shaders feeding the composer must output finite, in-range values (Builder, #344)

**Context:** The title went fully black for a frame whenever a pixel centre landed exactly on one of drei `Sparkles`' point centres: its glow is `0.05 / distance - 0.1`, so alpha was Inf, blending made the pixel NaN, and Bloom's `mipmapBlur` carried that one pixel into every mip and back over the whole frame. Only with Bloom on, and only on frames where the alignment happened (random sparkle positions), so it read as an intermittent smoke failure blamed on the sun.
**Decision:** The title glints are our own `src/canvas/TitleSparkles.tsx` (seeded layout, glow clamped to [0, 1], negative corners discarded) instead of drei `Sparkles`. Any point/sprite shader that divides by a distance must floor the divisor and clamp alpha. The title smoke draws a sparkle centred on a pixel (`pointCentreColour`) and fails on anything outside [0, 1].
**Consequences:** Don't bring drei `Sparkles` back (or any third-party shader with an unbounded falloff) without the same check. A composer-wide NaN guard ahead of Bloom was left out: the source fix plus the check cover the one producer found; the five level scenes render no non-finite pixel along the ride.

## 2026-11-02 — Week 3: M3 opens early with the finales and Level 6; milestones on GitHub; small issues are bundled (Director)

**Context:** M2's content landed in week 2 (combo tiers, formations, death variety, two
bosses, pickups, daily run, pause, settings, share, launch tooling); only the leaderboard
(finished on a branch, lost to a conflict) and a green smoke on `main` remain. The queue
held 27 `agent:ready` issues, almost all P3 review follow-ups, and no player-facing work.
Alex asked for the roadmap to run as GitHub milestones (#192) and for sound to keep pace
(#212), whose next steps all waited on his theme pick (#301). Builder runs cost ~6M tokens
each regardless of issue size (ledger diag, #298).

**Decision:**
- M2 closes on #317 (re-land the leaderboard branch) and #316 + #305 (Ocean opening, fixed
  level-time sampling in the smoke). M3 ("Depth and spectacle", milestone #2, due 6 Dec)
  opens this week rather than next: the three remaining finales (#318 Scorpion P1, #319
  Yeti, #320 Magma Titan), the Level 6 Neon Metropolis epic (#322) as three vertical slices,
  the Ocean's water (#326), far-rail depth (#327), Inferno's lava (#331), a swoop intro and
  results orbit (#328), tunnels and a loop (#332).
- Audio engine work is decoupled from Alex's picks: intensity layers + FRENZY lift (#321,
  P1, any score) come first; #302 shrinks to swapping in the picked themes.
- The PLAY-straight-to-ride funnel change (#329) is filed but held until the Showcase
  week has been measured against the W44 baseline (Marketer, 9 Nov).
- Milestones: the Director owns them (REST only), sets one on every issue, closes and
  creates them against VISION.md's exit criteria (`.claude/agents/director.md`,
  PROTOCOL.md). #330 makes them visible on the status page and in the weekly report.
- Related small follow-ups are bundled into one issue per session (#333–#339 cover 16
  P3 issues, which lose `agent:ready` and close with the bundle's PR). #241 folded into
  #299; #187 closed as done; #40 superseded by #317.
- `budgets.json` was not lowered to the VISION 250-draw bar on levels 4–5: `knownOver`
  would silence the whole level's gate while #260 is open. #260 lands the ceiling itself.

**Consequences:** 29 `agent:ready` issues for the week (6 P1, 11 P2, 12 P3 of which 7 are
bundles) plus 7 blocked ones with named unblockers, against ~29 expected builder
completions (21 runs × parallelism 2 × ~70 %). If the Showcase week shows the
mobile start rate under half of desktop's on ≥ 20 mobile visitors, the next Director
run puts a phone title → PLAY → ride issue at P1 ahead of the finales.

## 2026-11-03 — Arcade SFX: a placed sound keeps its louder channel at its level (Sound designer, #321)

**Context:** The arcade engine pans each mono one-shot with a StereoPannerNode (equal power), so a sound at the centre
of the screen plays 3 dB down in both channels, while one at the side is up to 3 dB hotter in its near channel. The
enemy just shot is usually near the crosshair, so the most common kill was the quietest: in the level1 combat mix a
centred 1× kill read 4.6 dB over the music (target ≥ 6), against 7–8.7 dB for kills off to the side.
**Decision:** A placed sound (kills, hits) gets `panGain(pan)` (`sfxDesign.ts`): the louder channel stays at the sound's
level wherever it pans (+3 dB at the centre, 0 dB at the edges). Unplaced sounds (gun, cues, UI) stay as they were. The
kill bodies come down 1 dB (−3 dB, the hiss −4 dB), so the edges, which already met the master limiter, sit under it.
**Consequences:** Every kill clears the music by ≥ 6.7 dB in the level1 mix (seeds 1–3: 6.7 / 6.8 / 6.9), true peak
stays at −1.0 dBTP and short-term max at −13.0 LUFS, the top of its −15…−13 range. Centred hits are up to 3 dB louder
than before. The SFX sheet renders sounds unplaced, so it shows each sound 1 dB under the mix's centred kills.

## 2026-11-02 — Enemies: one mesh per material and moving part (Builder, #260)

**Context:** Formation and ground-scatter waves put 25–40 enemies of one type on screen at once. With one `<mesh>` per part (eyes, smile dots, buttons, shards, tendrils), Arctic drew 393 calls and Inferno ~290, over the VISION bar of 250.
**Decision:** In `SharedEnemyAssets.ts`, parts that share a material and move together are baked into one module-level geometry with `placedParts` (positions, rotations and scales as the meshes had them). Only parts with their own animation stay separate meshes (snowman arms, imp tail, golem arms, wisp core pulse). The ember wisp's six tendrils now flicker as one crown instead of each on its own. `budgets.json` holds level4 / level5 at 250 draw calls.
**Consequences:** New enemy models should follow the same rule; a new per-part animation means splitting that part back out deliberately. Hit flash and the warm-up are unaffected (they walk meshes and module exports).

## 2026-11-02 — The smoke's level steps run on capped level time and a paced ride (builder, #305)

**Context:** The level steps sampled the ride stats and the perf gate after 10 s of wall time, while the level timer
advanced by the raw frame delta and the coaster by at most 3/60 s a frame. On a 2-core runner (~2.8 s frames) the
level was ~20 s in when sampled, later waves were on screen (`scene objs` over budget), and level3 reached its Kraken
during combat; main went red without a code change. The ride, bound to the frame count, also left level3 with one
readable enemy on slow boxes (#250).

**Decision:** The level steps set `__SC_TEST__.timerStepMax` (a per-frame cap on level time + game clock; faster
frames pass through): `--seconds / --min-frames` on the ride, which stops at `--seconds` of *level* time with game
time frozen for the stats, shot and enemy probe; 0.25 s in combat. During the ride `rideRate` 0.14 rides that share
of the level time (CI's ~2.8 fps × 0.05 s, where the budgets were set). The perf gate keeps counting enemies and the
budgets are unchanged. The readability probe samples the same moment; before this it ran a frame or more after the
stats, past the 15 s second waves on CI, which hid that level3 shows one readable enemy at 10 s from this track point (#250). `hidden-pause`'s wave slack is 1 s (whole-second timer store) + 2 × the longest frame since
Resume, not a fixed 3 s.

**Consequences:** Don't go back to wall-clock waits for level checks: the budgets and readability gate assume that
moment and track point. Players keep the frame-delta timer and ride (`levelTimeStep` / `e2eRideSeconds` only act
under `?e2e=1` with the knobs set). If CI's runners get much faster, its natural ride no longer matches 0.14, which
is fine: the smoke now sets it.

**Addendum (2026-11-04, Alex's chat):** The cap alone still let level time advance through the combat checks, so on
a slow runner a level could time out (or its boss surface) before the leaderboard and kill checks, which failed
docs-only PRs (`leaderboard: run ranked 0`, `kill used the bossPart death effect`, `fireShot() fired nothing`). The
level steps now also set `holdLevelTime` for the combat checks: the level timer stops while the game clock, enemies,
effects and combo run on, and the step releases it in the turn it ends the level. The readability gate needs an enemy
on screen and min(2, on screen) of them readable, so one readable enemy of one passes (#250).

## 2026-11-02 — Sea enemies float beside the track, in a band sized to the ride (Builder, #316)

**Context:** Ocean's jellyfish and sharks were scattered over a 1,100-unit disc around the origin, so the
first 10–15 s of the level showed an empty sea (#250). The ground trackside band (700–2200 arc units
ahead, #179) does not fit the Ocean: its ride averages ~250 units/s, so a wave placed 700–2200 ahead is
behind the rider within ~9 s, and its tight turns put much of that band behind the rider in plan.

**Decision:** `jellyfish` and `shark` use `'trackside'` placement on the water. `TRACKSIDE` has a band per
surface: ground stays 700–2200 ahead, water is 300–3600 ahead (60–400 to the side for both), about the
ride between Ocean's waves, so a wave stays in view until the next one lands. Half of each water wave
is drawn within 1500 ahead (`near` in the band), so the wave is on screen as it arrives: spread evenly
over 300–3600, at most 3 of the 20 opening jellyfish were ever in frame, and CI's readability gate
failed. A water slot searches across the track, then nearer or further within the band, for a point
over the sea that is in view on its approach: inside the formation anchors' 40° cone and within the
type's readable distance (`maxReadableDistance`) from the rider 1100 arc units before it (or at
activation) and 400 further on; failing that, the first point over the sea. With ~10 jellyfish in view
at once, a jellyfish's 7 draw calls (bell, core, five tentacles) took level3 to 131 draws (budget 89),
so its bell and tentacles are one merged geometry (2 draws with the glowing core; the whole bell rocks
instead of each tentacle swaying): 81 draws at the smoke's ride sample. Sharks
circle a 25–60-unit orbit through their spawn point instead of drifting (their old drift had radii up
to ~2,000 units). Ocean gets a second jellyfish wave (12, at 28 s) so the stretch before the flying
fish and the Kraken isn't empty; `maxScore` 2045 → 2261.

**Consequences:** A trackside band is about how far the rider travels while the wave is live, not just
view distance: re-check it when a level's speed or wave gaps change. Water slots are always over the
sea when there is sea within the band. `spawnPlacement.test.ts` checks level3's opening (ride t
0–0.025, the smoke's ride sample at any runner speed) keeps ≥ 4 readable jellyfish in view at seed 1337
and ≥ 2 (the smoke gate) at seeds 1–20. The trackside unit test now checks each enemy is in front of
the rider on the approach (600 arc units before it), not at placement time.

## 2026-11-03 — Production: a deploy health check, the full smoke nightly, alerts on transitions (Builder, #352)

**Context:** The post-deploy production run replayed the whole smoke against scoaster.com. Its runtime crept past its cap
(1465 → 1932 s), so every deploy "failed" with no failed check and emailed Alex through #297.
**Decision:** After a deploy, `e2e/prod-check.mjs` checks only that the deploy arrived intact (every built file served with
its headers, routes, title, one level to a kill, a phone run; ~3 min, 8 min cap). The full smoke runs against prod nightly
(60 min cap). Both run under `timeout`, so a slow run is a reported timeout, and a deploy run superseded by a newer deploy
is cancelled and says nothing. `scripts/prod-alert.cjs` keeps one `agent:prod-broken` issue per suite and uses it as the
state: it opens on green → red, stays silent while open and closes on the next green run. Choices that look arbitrary:
- The deploy check's kills go through `killNearest` (the bullet pool's hit path). Whether a tapped bullet lands depends on
  the software frame rate, and the nightly smoke and `verify` already gate touch aim assist.
- The files to expect come from a local `VERCEL=1` build of the deployed commit, matched to the deployed files by name
  without the hash, because Vercel's hashes can differ.
- CI's red-`main` report never comments on a production suite's issue, because that issue closes itself when prod goes green.
**Consequences:** A green → red change sends one email per outage. A timeout says "no check failed". The full suite still
catches CDN / runtime drift within a day. Don't move the full smoke back onto `deployment_status`, and don't just raise the cap.

## 2026-11-01 — Marketing clip: re-render for pushes only, no GIF in git (builder, #203)

**Context:** every `npm run clip` re-render committed to `docs/marketing/media/` adds its files
to git history for good; the GIF alone is ~7 MB, twice the MP4, and is made from the same frames.
**Decision:** re-render only for a launch or marketing push, committing the MP4 and stills.
`scripts/clip.mjs` writes the GIF next to the frames in `e2e-results/clip/<size>/` (gitignored);
the README has an ffmpeg line to make one from the committed MP4. The 2026-10-28 GIF already
committed stays (deleting it would not shrink history).
**Consequences:** ~3.4 MB of history per re-render instead of ~10 MB. Whether `docs/marketing/media/`
gets a size budget line is left to the Director.

## 2026-11-04 — Score card image: canvas, story on phones, feed on desktop (Builder, #272)

**Context:** The results Share button should share a picture of the run. Options were a WebGL capture of the scene, a server-rendered Open Graph image, or a 2D canvas drawn in the browser.
**Decision:** A 2D canvas card (pure layout in `src/ui/scoreCard.ts`, drawing in `scoreCardImage.tsx`) built from the level-select postcard SVG and the self-hosted fonts, drawn only when the player opens Share. Touch devices get the 1080×1920 story card (on the share sheet when `canShare({ files })`, else from the menu); desktops get the 1200×630 feed card (Save image / Copy image). The menu item reads "Save image", not "Download image", so it fits one line in the 2- and 3-column menus; its analytics method is still `image_download`.
**Consequences:** No WebGL readback, no server, no request. Per-score link previews would still need a server (out of scope). The sheet needs the click's user activation, so the story card starts drawing on the Share button's pointerdown.

## 2026-11-04 — CI smoke runs as parallel shards behind a `verify` gate, with a `smokeSeconds` budget (builder, #353)

**Context:** The smoke ran serially inside the one `verify` job: ~25 min of a 40-min cap, growing with every level,
boss and step, and every PR waited ~30 min for CI. The `main` ruleset requires a check named exactly `verify`.

**Decision:** `ci.yml` runs `unit + build`, `lighthouse` and one `smoke (<shard>)` job per shard in parallel, then a
`verify` job that needs them all and passes only if every one succeeded (it runs when one failed or was cancelled,
and then fails). The shard table is `SHARDS` in pure `e2e/shards.mjs` and the shards are named steps of the one
smoke, not a second runner (`--shard`, `--steps`). `shards.test.ts` holds them to running exactly what the full
`npm run smoke` runs:
`ui` (title, landing, levelSelect, daily, settings), `level1` (ride, frenzy, seed, boss, pickup), `level1-steps` (quality,
pause, countdown, speed, scrim), `level2`…`level5` (every per-level step on that level) and `mobile` (the phone run). Each
shard job builds the commit itself (~30 s), which is quicker than waiting on a shared build job.
New budget `budgets.json` `smokeSeconds`, per shard, checked on CI only (a 2-core session is slower): over budget fails
with `<shard> shard took X min, budget Y`, and a shard still running at twice its budget writes its results and exits
before the 25-min job timeout. The numbers are 1.5x the slower of each shard's smoke time on two CI runs of #364,
rounded up to 30 s (the short shards swung by up to ~50% between runs; budgets at 1.4x one run failed ui and level1):

| shard | run 1 / run 2 (smoke only) | budget |
|---|---|---|
| ui | 2.1 / 3.2 min | 300 s |
| level1 | 3.3 / 5.3 min | 480 s |
| level1-steps | 5.3 / 4.7 min | 480 s |
| level2 | 5.6 / 5.6 min | 510 s |
| level3 | 4.1 / 2.8 min | 390 s |
| level4 | 2.7 / 2.5 min | 270 s |
| level5 | 1.8 / 2.6 min | 240 s |
| mobile | 7.7 / 7.7 min | 600 s (1.3x: steady, and it sets the wall time) |

GitHub creates the `verify` check only when its needs end, so `automerge.cjs` and `studio-status.cjs` treat a head
with CI jobs still running and no `verify` yet as "verify waiting", not "no verify".

**Consequences:** `verify` took 8 min 46 s and 8 min 50 s wall on #364 instead of ~30. A new level needs a shard, a matrix entry in
`ci.yml` and a `smokeSeconds` entry (the unit test fails until all three exist). The phone run (`runMobile`, one
continuous session) is the long pole: the next big addition to it should split it into two shards instead of
raising its budget. Only the Director raises these budgets.

## 2026-11-06 — Online leaderboard: Supabase behind Vercel Functions (Builder, #365)

**Context:** Alex decided on 4 Nov 2026 (#365) to add an online leaderboard. This supersedes the
2026-10-19 decision "No online backend until Alex decides". He owns the account side: a dedicated
Supabase project on his free plan, its env vars in Vercel, and running the migration.

**Decision:**
- The browser only ever calls same-origin `/api/leaderboard`; `api/leaderboard.ts` (Vercel Function,
  Node runtime) is the only code with the Supabase secret key. It talks to PostgREST with plain fetch,
  no supabase-js. `check:bundle` fails if Supabase's URL, key names or REST path reach the browser.
- Only the production build calls it (`__BUILT_ON_VERCEL__`, not `?e2e=1`); dev, preview, CI, the
  smoke (stubbed with `page.route`) and the portal build never do. Every failure (no env vars, a
  paused project, timeout after 3 s) falls back silently to the local board; the API answers 503,
  never a 500 or details.
- Score ceiling = every kill at the top 5× combo multiplier, golden balloons included
  (`src/levels/scoreLimits.ts`), not the level's `maxScore`: `maxScore` is the no-combo score, so real
  runs pass it. api/ can't import `src/` at runtime (Vercel builds functions without the `@/` alias),
  so `scripts/gen-level-limits.mjs` generates `api/_lib/levelLimits.ts` and a unit test fails when it
  is stale.
- Rate limit (5 accepted POSTs per IP per 10 min) is a count over the `scores` table by `ip_hash`, an
  HMAC-SHA256 of the IP keyed by the secret key: no extra table, no raw IP stored.
- Only runs that place on the local board go online, once, after initials entry (or as the results
  screen closes). A run that misses the local board fetches and shows the World board.

**Consequences:** The game has one backend dependency, optional by design. New levels or score
changes need `node scripts/gen-level-limits.mjs`. Schema changes need Alex to run SQL by hand.
Scores are only plausibility-checked (no replay validation): a determined cheater can still post a
high but possible score; Alex can delete rows (docs/LEADERBOARD.md).

## 2026-11-04 — Studio-health watchdog: a plain Action that files the studio's own problems (builder, #370)

**Context:** Every flake, timeout and stuck PR in the week of 2 Nov was found by Alex reading GitHub
emails. Agents waved red checks through as "known flakes", and nothing noticed when scheduled runs
stopped.

**Decision:** `.github/workflows/studio-health.yml` runs `scripts/studio-health.cjs` every 2 h as a
plain Action, not an agent task, so it still runs when the agents are what's broken. Pure rules in
`scripts/studioHealthRules.cjs` keep one `studio-health` issue per problem (body marker), `agent:ready`
+ P1, ahead of feature work. Thresholds: runtime creep at a median of ≥ 75 % of a job's limit over ≥ 3
green runs; stalled when ≥ 2 scheduled Builders / QA slots (studio-status.cjs `SCHEDULE`, 2 h grace
each) pass without a token-ledger post, counting only slots after that role's work was queued (its
oldest queue label), after the last pause ended (pause state read once, `readPauseState` in
studio-status.cjs, honouring `PAUSE until`) and, for Builders, while `builder_runs_per_day` wasn't spent;
a flake is a failed job whose *same job* passed on the same commit (one workflow can run different jobs
on one commit), or one failing on a docs-only PR; approved PRs unmerged 3 h after
the label, `needs-qa` waiting 24 h; escalation to Alex once, when open 24 h and still seen in the last
24 h. It never duplicates the existing alerts: red `main` in ci.yml's `verify` and every prod-smoke
failure already open `agent:prod-broken` (revert first, PROTOCOL "When main breaks"), so the watchdog
only escalates those in place after 12 h. Runs older than a key's last close don't count, so closing an
issue after its fix sticks. PROTOCOL "No known flakes": a check failing without the change causing it is
a P1 bug in the check; QA never approves past it.

**Consequences:** Builders and the Maintainer spend runs on CI health before features. Findings about
the current state (stalled, stuck PRs, QA backlog) refile while the state holds even if closed by hand.
Workflow limits are read from main, so a job that ran well past one (an unmerged PR on an older
workflow file) is ignored for timeouts and creep.

## 2026-11-06 — Theme options are written in intensity layers; the registry reads `themes/` by glob (Sound designer, #303)

**Context:** The first listening round (#216) wrote its options without `layer=` tags, so a pick
needs rewriting before it can follow the combo. #303 adds twelve options for levels 2–5 while
PR #386 (the #301 picks) also edits `scores/index.ts`.
**Decision:** Every level option tags its voices base / drums / lead / frenzy, so Alex's pick
replaces `<level>.scrim` unchanged. Its seam render holds every layer (`--layers 3`), since a
seam render opens inside the loop at intensity 0. `scores/index.ts` reads `themes/*.scrim` with
`import.meta.glob`, the same change as #386, so a listening round adds only score files and their
`SCORE_KEYS` rows.
**Consequences:** The scores add ~43 kB (~7.5 kB gzip) to the lazy `?audio=scrim` synth chunk
until the losing options are deleted. A theme option's file name is its `?theme=` id, so names
must stay unique across slots.

## 2026-11-06 — Enemy turntable: real components, own build, own workflow (Builder, #380)

**Context:** Art review of enemies needs close-ups from every side and in motion, on every PR that touches them, without slowing the other PRs (#371/#372) or reaching the game's bundle.
**Decision:** `turntable.html` + `src/dev/turntable/` mount the shipped enemy and boss components (not copies) and are built only by `vite build --mode turntable` into `dist-turntable/`. Motion is real game-time animation with each subject's travel cancelled every frame; the Kraken alone is shown as `KrakenPose` (its parts around its head, posed by its real motion code) because the fight scatters its tentacles around the rider. `Math.random` is seeded per subject so images are byte-identical between runs. CI runs it in its own `turntable` workflow, path-filtered to `src/entities/**` and death styles, outside the required `verify`.
**Consequences:** A new enemy type must be added to `src/dev/turntable/subjects.ts` (its test fails otherwise), with its `front` yaw and motion window. The turntable never gates a merge: QA reads its artifact. Bloom and the biome colour grade aren't applied (no post-processing), so emissive enemies look flatter than in play; `?biome=` / `--biome` gives the biome's sky, lights and fog.

## 2026-11-06 — Picked title + level1 themes are the default; `?theme=` stays for later rounds; the title has no layers (Sound designer, #302)

**Context:** Alex picked "Neon Marquee" for the title and kept "Midway Rush" for level1 (#301). Decision
`2026-11-02 — Theme options live beside the scores` says later listening rounds (levels 2–5) reuse the flag and folder.
**Decision:** `title.neon` replaced `title.scrim` (A minor in `SCORE_KEYS`); every option file, its `SCORE_KEYS` row
and its renders are deleted. `scores/index.ts` reads `scores/themes/*.scrim` by `import.meta.glob`, so the `?theme=`
mechanism stays with an empty folder and a new round only adds files plus their `SCORE_KEYS` rows. The title score is
not tagged with `layer=`: nothing sets an intensity on the title, so a layered title's loop would open on whatever
intensity the last run left (the player's intensity is global), often base alone. Only level scores carry layers.
**Consequences:** `?theme=<name>` does nothing until a round adds options. Tagging the title would need the player
to hold the title at full intensity first.

## 2026-11-07 — Two smoke depths: PR shards render, the nightly runs everything (builder, #372)

**Context:** every PR ran the whole smoke (~400 checks on SwiftShader, ~10 min of CI), and its game-logic checks
rode on wall-clock timing: they caused the week's flakes (#305, #250, #367).
**Decision:** the CI shards (`e2e/shards.mjs` `SHARDS`) are the PR depth: rendering and integration, the ride and combat
on every level, the level-independent ride checks (`shot`, `results`) on level1 only, the title / level select /
settings UI, quality, speed and the phone run's touch play. Everything else (`nightlyOnly()`: daily, frenzy, seed,
pause, countdown, wave, boss, pickup, scrim, share, the phone menus) runs only in the full smoke, which the nightly
production run makes; game logic among it is covered by unit tests next to its pure module (e2e/README.md table).
The full run stays the default of `node e2e/smoke.mjs`; `shards.test.ts` holds the shards and `nightlyOnly()` to it.
**Consequences:** a PR that breaks only a deep check goes green and is caught by the next nightly (`agent:prod-broken`,
P1), up to a day later; builders and QA run the deep step their diff touches by hand (`--steps`). Don't add a check to
a PR shard unless it is about what the frame shows or how the pieces connect; put new logic in a unit test.

## 2026-11-07 — Real-player telemetry is first-party: one beacon per page load to `/api/telemetry`, read back as a public 24 h summary (Builder, #373)

**Context:** Nothing told the studio how the game runs for real players (CI renders on SwiftShader; Web Analytics
counts pages and level events). Hard rule 4 allows a new runtime network call only with an entry here; the issue rules
out third-party SDKs and anything identifying.
**Decision:** The game sends at most one `navigator.sendBeacon` per page load to its own `/api/telemetry` (a Vercel
Function next to the leaderboard, same Supabase project and env vars, table `telemetry_reports`), when the page is
first hidden or closed and only if it has something to say: up to 5 deduped errors (message + first stack frame, URLs
cut to their path), WebGL context losses, and per level played its median / p95 frame time with the quality and dpr,
plus touch / desktop, `hardwareConcurrency` and the GPU renderer string. Same gate as Web Analytics (Vercel builds
only; never `?e2e=1`, `?internal=1` or the portal build). No ids or cookies; the rate limit (10 reports per IP per 10
min) keys rows by an HMAC of the IP under a salt that changes every UTC day, so rows can't be linked across days, and
rows older than 30 days are deleted. `GET /api/telemetry` serves only an aggregate of the last 24 h (CDN-cached 5
min), and the status page and the watchdog read that over HTTPS: no Supabase secret in GitHub. Errors from other
origins and extensions are dropped. A level's phone budget is the new `budgets.json` `playerFrameMs.touchP95` (33.4
ms: past two vsyncs at 60 Hz), judged on the median of phone sessions' p95 once 3 sessions played it in 24 h; an error
is filed once seen in 3 sessions.
**Consequences:** The summary is public: it shows the game's own error messages and GPU names, nothing about a
player. Errors after the beacon has gone (the tab came back) are not reported. Alex runs
`supabase/migrations/0002_telemetry.sql` once; until then the endpoint answers 503 and the status page says
telemetry is unavailable. Only the Director changes `playerFrameMs`.

## 2026-11-07 — Title poster, lazy level scene, title and startup budgets (Builder, #376)

**Context:** On a cold load the page was black until ~485 KB gz of startup JS had run and the title scene had drawn (4.4 s on a throttled phone profile; Lighthouse mobile FCP 4.2 s, LCP 6.1 s). Alex asked for no empty or black frame ever, and for the title's cost to be budgeted.
**Decision:** index.html paints a poster before any JS: the title scene's still (`public/poster/*.webp`, rendered by `npm run og` with the title camera held at 0.3 s) under a copy of the title's logo laid out like `.title-screen`, so the live logo lands exactly on it; it fades once the canvas has drawn two frames. The level scene (`LevelScene.tsx`) is its own lazy chunk, prefetched when the title is idle. New budgets: `startupJsGzipKB` 440 (398 measured, enforced by `check:bundle`) and `scene.title` (drawCalls 114 = 95 × 1.2, objects 89, triangles 11356 = measured × 1.15, enforced by the smoke's title step), set like the level entries.
**Consequences:** Anything new on the title (the riding coaster of #376's second part) must fit `scene.title` or have the Director raise it. Anything imported by the title's modules is startup JS: level-only code goes through `LevelScene.tsx`. If the title's look changes, re-render the posters (`npm run og -- --poster`) so the crossfade still matches; the poster's text mirrors `.title-screen` in global.css, so changing one means changing the other.

## 2026-11-08 — Picked level 2–5 themes are the default, with the hook in `base` (Sound designer, #392)

**Context:** Alex picked `dunerider`, `lagoon`, `aurora` and `hellgate` (#391). The options were written with the
hook on `layer=lead` (heard only from a 3× combo), which #415 rules out: level scores keep their melody in `base`,
layers only add. #415 had not merged yet.
**Decision:** each pick replaced `level2…5.scrim` with its hook voice untagged (`base`), and the voice that doubled or
answered it moved down one layer to `lead` (Dune Rider's octave-down twang, Lagoon Run's horn stabs, Aurora's bell;
Hellgate's horns were already `lead`), so 3× still adds a line. FRENZY keeps its hats (and Hellgate's choir) plus the
filter opening. The full-mix renders are unchanged by the retagging. Every option file, its `SCORE_KEYS` row and its
renders are deleted; `SCORE_KEYS` holds each pick's key.
**Consequences:** at FRENZY, Dune Rider, Lagoon Run and Aurora add only hats and the open filter. A follow-up can
write a FRENZY counter-line for them if it feels thin in play.

## 2026-11-08 — The Ocean's water: a patched Standard material over a seabed height texture (Builder, #326)

**Context:** The sea was a transparent `ShaderMaterial` with no fog and no knowledge of the ground under it, so it read as a flat teal swamp the colour of the seabed showing through it.
**Decision:** `OceanWater` is a `MeshStandardMaterial` (so it reflects the baked sky env map) patched through `onBeforeCompile`: swell ripples plus two scrolling `vnoise` normal layers, each faded by its on-screen size (`fwidth`) so nothing shimmers without MSAA; a Schlick Fresnel that raises the alpha at grazing angles; a tight sun glint capped so the sun path doesn't out-shine a target; colour by the depth of the drawn seabed, read from a 129² R8 `DataTexture` of the terrain grid's vertex heights (`waterSurface.ts`), so shallows go turquoise with a foam lace at the shore and deep water goes blue. The plane reaches past the camera's far plane (even 75-unit cells over the terrain, ten growing cells each side beyond: +7 200 triangles) and caps its own fog at 0.6, so a darker sea meets the sky in a horizon line. The scene fog stays `sky.horizon` (fogging every far island to a bluer colour than the dome would open a seam).
**Consequences:** Still one draw call. Anything floating on the sea must keep using `WATER_WAVE_GLSL` with `clock.elapsedTime`. The depth colours assume the seabed sits within `SEABED_MIN_Y`..`SEABED_MAX_Y` (-60..20); a deeper biome would read as uniformly deep.

## 2026-11-08 — One audio engine: the score engine + arcade SFX; Tone.js removed (Sound designer, #416)

**Context:** Alex, 2026-11-07: once the melody fix (#415) and the level 2–5 themes (#392) were in, the score engine
becomes the only engine, "no need for fallback ?audio=tone. this can be fully removed". The score engine and the
arcade SFX already drew everything in plain Web Audio; Tone.js was left supplying only the context, the master
chain and the offline renders.

**Decision:**
- No `?audio=` flag: every visitor gets the score engine and the arcade SFX. `tone` is out of `package.json`; the
  context and master chain are plain Web Audio in `src/audio/AudioEngine.ts` (main chunk, tiny), and both engines
  stay lazy chunks loaded after the first gesture. `?theme=` stays for listening rounds.
- Offline renders (`npm run audio:render`) use an OfflineAudioContext on a scripted clock (`offlineRender.ts`).
  `--engine scrim` is gone; `--engine port|original` stays for `--score` parity renders. Renders lose the
  `scrim-` prefix.
- Every game stereo panner is an `upmixPanner` (`channelCountMode: 'explicit'`: a mono voice is copied to both
  channels before panning, no 3 dB centre dip). Every score and SFX level was mixed and measured on renders
  through Tone's offline context, i.e. standardized-audio-context, whose StereoPannerNode is always 'explicit'.
  On the spec's 'clamped-max' the SFX came out 3 dB quieter, kills under the 6 dB-over-music target, and the
  scores 0.7 LU quieter and narrower. With it, the re-renders match the old ones within 0.1 LU. The jukebox
  voicing (parity with the original page) keeps the spec's panner.
- Parameter ramps that start mid-ramp use `cancelAndHoldAtTime` (`AudioEngine.rampParam`): an offline context's
  `AudioParam.value` is still the start value, so reading it there jumped the slow-mo duck open with a click.
- Budgets lowered to lock in Tone's size: `jsTotalGzipKB` 700 → 630, `startupJsGzipKB` 440 → 435.

**Consequences:** One engine to maintain and measure; renders hear exactly what players hear. Switching a panner
back to the spec's mode changes the whole mix by 3 dB: don't, without re-measuring every level's `--mix`. The
`baseline-*` renders (the Tone.js sound) can no longer be re-rendered and stay as a record.

## 2026-11-08 — The title's coaster, beat-locked cuts and attract mode (Builder, #419)

**Context:** #376 part 2 asked for a coaster riding the title park inside budgets.json `scene.title` (114 draw calls, 89 objects, 11 356 triangles, ~1 500 triangles free), camera cuts and the logo on the music's beats, and an attract mode.
**Decision:** The coaster reuses the game's rails (`buildTrackGeometry`, 90 rings, ties 22 apart) on a light loop of sine hills outside the tent ring, with single steel columns instead of lattice towers and a four-car train: three draw calls, ~4 900 triangles. The room came from cheaper string-light bulbs and balloons (same look at title distances). The Ferris wheel moved 30 units in x and 15 in z so the track passes under its gondolas and outside its legs (`titleCoaster.test.ts`); the flag poles moved inside the loop. Camera cuts land on bar lines by running the camera's clock up to ±10% fast or slow (`beatLockedRate`), never by jumping it, so a cut still blends. Attract mode is a camera sequence and a CSS state on the same title scene (no level load); under `?e2e=1` it never starts unless a test sets `titleAttractIdleMs`.
**Consequences:** The title scene now sits at ~11 200 of its 11 356 triangles: anything more on the title needs triangles found elsewhere or a Director raise. The title clips are 9 s because a 1280×720 title frame takes ~0.8 s under SwiftShader and a builder's command stays under 4.5 min.

## 2026-11-09 — Bosses: retracted weak points and thrown projectiles (Builder, #319)

**Context:** The Yeti (Antarctica's finale) exposes its chest only while it roars, and throws snowballs the player
can shoot. The boss framework (2026-10-29) had phases but no way to hide a live weak point, and no notion of
anything a boss throws.

**Decision:**
- `BossState.retracted` (a set of weak point ids) hides a weak point without changing its phase: `exposedWeakPoints`
  filters it out, `applyHit` ignores it, `setRetracted` returns the same state when nothing changes. A boss toggles it
  from `move` through `BossFrame.retract(id, on)`, which re-syncs the collision targets at once, like a hit does.
  The Yeti keeps its chest un-retracted during phase 0 (its phase hides it anyway), so the hit that breaks the last fist
  exposes the chest in the same JS turn, and the next frame starts a roar at once (`roarNowEpoch`).
- Projectiles are not weak points: they never move `hpFraction` or the boss bar. Each is its own collision target with
  an id prefixed `boss-projectile:` (not `boss:`, so e2e `bossHit` skips them and they are shot like enemies), and a
  hit is a normal kill (`registerKill` + `addScore`, explosion, `enemy:killed`). They are bonus kills, so the level's
  `maxScore` (and stars) leave them out, but `BossSpec.projectiles` (`score`, `max`) adds them to the leaderboard's
  server limits (`scoreLimits.ts`), and the boss never throws more than `max` in a fight.
- A snowball homes on a point beside the camera as it moves (its arc is laid between its release point and that point
  each frame), so it always passes the rider instead of landing where the camera was.

**Consequences:** A boss that hides a part (a shell, a dive) or throws things reuses these two pieces. Raising a
projectile's score or `max` changes `api/_lib/levelLimits.ts` (`node scripts/gen-level-limits.mjs`).

## 2026-11-09 — Smoke shard time budgets scale with the runner's measured speed (Builder, #394)

**Context:** `smoke (level5)` failed `verify` on its `smokeSeconds` budget alone (4.2 vs 4.0 min, every check passing) on
a slow CI runner. Over ~35 CI runs per level shard (7-9 Nov) the same commit's shard took 1.0 min on one runner and
1.9 min on another (level3 up to 2.8 of 3.0), and the time follows the ride's wall ms per rendered frame: ~265-320 on
normal runners, ~440-545 on slow ones. A fixed budget either fails passing PRs on slow runners or is too loose to
catch a real slowdown on a normal one.

**Decision:** The smoke judges a shard's time in pure `e2e/shardTime.mjs`: the budget is multiplied by the ride's ms per
frame over a normal runner's 300 (`NORMAL_RUNNER_MS_PER_FRAME`), clamped to 1..2 (`MAX_RUNNER_SLOWNESS`). Over the
budget but within that allowance passes with a warning annotation; past it, or over budget on a normal-speed runner,
fails as before. Shards with no ride (ui, menus, mobile, level1-steps) keep their plain budget. The watchdog that
stops a stuck shard moved from 2x to 2.5x the budget so it never cuts off a run a slow runner is allowed to finish.
`budgets.json` is unchanged.

**Consequences:** The reference ms per frame and the cap loosen every level shard's budget when changed, so they are
the Director's, like the budgets. A PR that makes the ride render slower on SwiftShader also earns up to 2x time; CI
frame times swing ~2x between runners anyway, so the time budget never could catch that, and real-device frame time
is watched by player telemetry (`playerFrameMs`). Steps, waits and load time a PR adds still fail on a normal runner.

## 2026-11-09 — Week 4: Alex's bar before the player posts; the Climbing Gym is Level 6 through a world kit; M2 closed (Director)

**Context:** Week 3 landed 50 PRs: the Scorpion and the Yeti, the Ocean's water, the title coaster, the online board, the score card, Alex's picked themes on one engine. Alex then played every level (#439, 8 Nov) and set a bar of his own: runs of 60 s, no stretches with nothing to shoot (the Desert), a title world that looks big, and after that many more worlds made procedurally, the first a massive climbing gym. Nothing was posted in week 3 (the Showcase draft #102 waits on him); the Marketer's strategy v1.4 holds the player posts (#308) to that bar and keeps the dev post (#102) unblocked. M2's exit criteria are all on `main` (the leaderboard #346, the smoke green on `main` since #305 / #364).

**Decision:**
- **M2 closed** (milestone 1, one day over); its two flake bundles moved to M3. The epics #176 / #177 closed.
- **M3's exit criteria rewritten** (VISION.md): every level ends on a boss (the Titan #320 remains), every run is 60 s on one pacing template (#452), no level has a no-target gap over 3 s with a smoke metric and budget guarding it (#450, #451), the title park fills the frame (#454, #459), **Level 6 is the Climbing Gym** built through the world kit (#453 → #457, theme round #456), the enemy-art briefs exist and the three worst enemies are upgraded (#462, #463), lint runs in CI (#455, #461). Due date unchanged (5 Dec).
- **Neon Metropolis is deferred** (#322–#325 leave M3 and the ready queue): Alex's ask is a system that makes worlds, not the next hand-built one, and the world he wants first is the gym. The city comes back as a kit-built world (M4 candidate). `docs/LEVEL-KIT.md` is the design doc for #437: landmarks, bosses, the look and music stay hand-authored; pacing, placement, the biome scaffold and every registration are templated or generated.
- **Leaderboards under the 60 s rules** (#458): filter, don't wipe. Old long-run scores above a level's new limit drop off both boards on load / GET; comparable ones stay; Alex may truncate later. No database action needed for the switch.
- **`scene.title` raised** to 140 draw calls / 130 objects / 60 000 triangles (was 114 / 89 / 11 356) so #454 / #459 can fill the title world with instanced rides, crowds and silhouettes; the first-paint rules of #376 (poster, lazy level chunk, `startupJsGzipKB`) are untouched and the phone must still hold 30 fps on the title.
- **Queue:** 28 `agent:ready` issues (6 P1, 9 P2, 13 P3) plus 6 blocked with named unblockers (`Waiting on #n`, the Maintainer swaps them to ready), against ~29 expected completions. 16 P3 refactor / follow-up issues that touch the code the P1 work changes are parked without `agent:ready` until 16 Nov; #414 folded into #432; #338 re-scoped (no `?audio=scrim`); #328 to P3.
- STEERING.md's sound item is ticked: the engine is ported, Tone.js is gone (#431), every level and the title play Alex's picked themes (#386, #421). The sound epic #212 stays open for boss / results variations and acoustics.

**Consequences:** This week's builders' work is spread over `LevelRegistry.ts`, `spawnPlacement.ts`, the smoke and `TitleScene.tsx`, so conflicts between #451 / #452 and between #454 / #459 are expected: the title pair and the gym chain are serialised with `Waiting on`; #451 and #452 are not, and whichever lands second merges `origin/main`. If the Showcase post goes out this week, next Monday's Director reads its funnel before anything else and may put the phone title → PLAY → ride path at P1.

## 2026-11-09 — Pacing is measured on a fixed 0.5 s step, by targets inside the viewport (Builder, #450)

**Context:** Alex's playtest (#435, #439): some levels have stretches with nothing to shoot. The smoke's new nightly `pacing` step rides each level's whole run and fails a level over its `budgets.json` `pacing` ceilings.
**Decision:** The run advances a fixed `timerStep` of 0.5 level seconds a frame (`rideRate` 1), not the `timerStepMax` cap the other level steps use: a cap gives a different run on a faster runner, and between two capped local runs level2's longest gap moved from 4 s to 2 s. 0.5 s instead of 0.25 keeps the five runs (~800 frames) inside the nightly's 60-minute cap. "Nothing to shoot" is `stats().onScreenEnemies == 0`: any live target inside the viewport, however far away or small. The first 2 s after GO and the boss tell count neither way and end a gap. The ceilings are today's measured numbers plus headroom (enemy motion isn't seeded, so counts move a little between runs); the Director lowers them, to 3 s once the wave placement fix lands.
**Consequences:** Gaps are resolved to half a second. A level can pass while its targets are specks on the horizon: if the Director wants "readable" targets only, that is a change to what counts, made in one place (the sample in `pacingCheck`).

## 2026-11-09 — Waves are placed for the view the rider will have, spread over the wave's window (Builder, #451)

**Context:** The `pacing` step (#450) showed 8 s stretches with nothing on screen in Antarctica and Inferno (25% and 14% of the run): every group of a formation and every trackside slot sat within ~2 km ahead of the rider at activation, so on the bigger tracks the rider rode past a whole wave long before the next one. Formation anchors were also checked against the rider's heading at activation, which on a turn is not where the camera looks once the group has flown in.

**Decision:** Placement predicts the ride. Pure `track/ridePhysics.ts` holds the coaster's speed rule (`CoasterCamera` rides it) and `rideProfile` rides it from GO over the level time; `EnemySpawner` hands each wave a `RideAhead`: the arc the rider covers during the entry (1.8 s) and over its window (until the next wave, the boss or the end). A formation group's centre must be inside the rig's look direction (`cameraRig` look-ahead, 0.8 × half of `MIN_HORIZONTAL_FOV`) from where the rider is once it has flown in, else the other side, else straight ahead of that view; groups are `max(groupGap, window / groups)` apart. Ground trackside slots are stratified over the band and the band is stretched over the window (never under 700–2200, never past 3/4 of a lap), each on the side of the track in view on its approach. Water trackside bands and world-scatter waves are unchanged.

**Consequences:** Pacing (seed 1337): Antarctica 25% / 8 s → 4% / 2 s, Inferno 14% / 8 s → 3% / 3 s, Desert 4% / 2 s → 0% locally; Antarctica's and Inferno's `pacing` budgets ratchet down (Desert's stays: the nightly on CI measured an 8 s gap in its untouched scatter opening, so local and CI runs disagree). A change to the coaster's speed rule changes placement too (that is the point: keep it in `ridePhysics.ts`). Theme Park's first two waves are world scatter and keep their gaps.

## 2026-11-09 — Every run is 60 s, timed by one pacing template (Builder, #452)

**Context:** Alex (#434): every run should last 60 s. Levels ran 60 / 65 / 75 / 75 / 120 s with
hand-typed wave seconds and bosses at 40–55 s, so some ended in a long tail with nothing to shoot.

**Decision:** `RUN_SECONDS = 60` in `src/levels/pacing.ts` is the level timer's one source
(`LevelConfig.timerSeconds` is gone). A level lists a roster; `paceLevel` times it: waves spread
over the first 45 s by `weight` (default 1), the first at 0 s, the last in by 33 s (shootable by
35 s after its ≤ 2 s fly-in), and the boss at 40 s. 40 s = two thirds in: the bosses were already
built for ~20 s fights (Blimp and Yeti 20 s, Scorpion 18 s, Kraken 25 s), and the smoke's boss step
now times each fight at 2 hits a second (Blimp 6.5 s, Scorpion 10.3 s, Yeti 11.5 s, Kraken 14.3 s),
so 20 s leaves room for a player who misses; a later boss would cut it, an earlier one would thin
the waves. A level without a boss names a `finale` wave in the boss's place (Inferno's drakes until
the Magma Titan, #320). Hand-timed `enemies` are still accepted as an escape hatch; no level uses it.
Density: Theme Park, the bar, keeps its 3 × 50 balloons (on-screen density is the feel Alex likes;
fewer balloons left 4 on screen at 10 s and failed the smoke); the others come up to 2–3 enemies a
second, held where the draw-call ceilings bind (Ocean 82 / 89, Antarctica 226 / 250 at the ride
shot). Star thresholds stay fractions of the new `maxScore`s.

**Consequences:** No per-wave seconds in `LevelRegistry.ts`; a new world gets the shape for free
(epic #437). The ride is *not* timed by the run: a 60 s lap would mean 2.2–3.8× today's average
speed, a different ride, so laps stay 99–228 s (pinned in `track/ridePhysics.test.ts`); any change
there is a deliberate design call. Leaderboard scores from before this change are on other rosters
(the reset is its own issue).

## 2026-11-10 — The Climber: a `wall` surface, the escape rule, the chalk puff (Builder, #453)

**Context:** The Climbing Gym (#438) needs enemies that climb walls, a fourth placement surface beside air, ground and water.

**Decision:**
- **Wall surface.** A level lists its climbable walls as `LevelConfig.walls` (`WallSurface`: id, `origin` = bottom-left
  corner, unit `right` and `up`, `width`, `height`; the face points along `right × up`, towards the ride). `ENEMY_PLACEMENT`
  gives wall enemies `surface: 'wall', scatter: 'wall'`: the spawner starts each at the foot of a seeded wall
  (`wallSlots`, the run's rng), `WALL_STANDOFF` off its face, never pushed out of the near field and never flown in. A
  level with wall enemies and no walls, or a wall wave with a formation, throws.
- **Escape rule.** A climber that tops out escapes: it despawns unscored, with no penalty. `maxScore` still counts it, so
  letting one go costs only its points. `EnemyBase` supports this generally: `updatePosition` returning `'escaped'`
  unmounts the enemy through `onEscape`; the spawner takes it off the remaining count without the last-kill slow-mo.
- **Chalk puff.** Its death style is pale motes that drift slowly down plus a few helmet / harness flecks, no lit chunks
  and no flash; its kill sound is the new `KillSound` `'chalk'` (a dry pop, then a dust hiss). Nothing falls off the wall:
  the brief is friendly, no falls and no ragdoll.

**Consequences:** A gym level only adds walls and climber waves. The climb's pace (~1 m/s, `climbMotion.ts` `METRE` = 33
units) and the wall's height set how long a climber stays shootable: a level tunes its walls' heights, not the motion.

## 2026-11-10 — The title park fills the frame (Builder, #454)

**Context:** Alex (#436): the title's world read as "a weird green plain and the theme park". The scene had ~94 draw calls and 11k triangles of the 140 / 60 000 the Director allowed it.
**Decision:** The park is one seeded layout (`src/canvas/titlePark.ts`): ring paths (plaza r 15, 92, 177, the midway boulevard r 205, 330) and six avenues between the tents; level 1's `Midway` draws the stalls (all facing the park centre, where every camera shot stands), lights, bunting and paths; crowds, trees, woods, hedges and flower beds are one `StaticInstances` draw call each. A second coaster (`CROSSING_LOOP`) stays at y 13 wherever it runs inside r 215, so it ducks under the hero loop's hill, the orbit camera and the tracking shot (moved to r 205, over the boulevard), and climbs its hills outside. The drop tower stands out at (250, -90): every spot inside the loop sat in a camera blend's path or across the Ferris wheel in the dolly shot. The grass is a baked 512² texture, not shader noise: three noise calls a pixel cost ~25% of the phone's frame under SwiftShader. Tents and flag poles became `StaticInstances` (36 draw calls to 4), which paid for most of the new pieces: the title now draws ~94 calls and ~55k triangles at most.
**Consequences:** Triangles, not draw calls, are the title's limit now (~8% headroom): add detail as instances of few-triangle shapes, or drop elsewhere. `titlePark.test.ts` holds the camera clear of the tower, the swing ride and the second coaster over every shot; moving a ride or a shot means re-running it.

## 2026-11-10 — Conventions move into ESLint; enemies draw from a run-seeded stream (builder, #455)

**Context:** Steering #351: rules that live only in CLAUDE.md are enforced by nothing. Thirteen enemy
components drew their speeds, headings, phases and colours from `Math.random`, so the same run seed
moved enemies differently on every machine.
**Decision:** `npm run lint` (ESLint 9, typescript-eslint recommended, not type-aware) runs in `verify`
and CI's `unit + build`, with the repo's own rules in `scripts/eslint/`: `sc/no-math-random` (allow-list
of whole cosmetic files in `eslint.config.js`, single lines by a `-- cosmetic:` disable comment) and
`sc/no-src-in-api`. Enemies draw once per mount from `useEnemyRandom` (`createRng(runSeed ^ hash(id))`).
Audio keeps the global `Math.random` on purpose: offline renders swap it for a seeded one.
**Consequences:** A new convention that a check can enforce lands as a lint rule or test with its fix.
Seeding the audio or particles per call site would break that swap; extend the allow-list instead.

## 2026-11-10 — Shard time over budget warns; the watchdog dispatches a late nightly (Builder, #487)

**Context:** On 9-10 Nov every red run and escalation was noise: `ui shard took 2.1 min, budget 2.0` and `mobile 4.0 / 4.0`
failed runs with every check green (shared runners swing ±60%); #469 stayed open after its fix because GitHub's 06:00 cron
ran 9.5 h late and then not at all, and the watchdog escalated it; `smoke (level2)` failed its enemy probe at 10.7 s of
level time where other runs probed at 10.2.

**Decision:** Asked for by Alex (#487). A shard over its `smokeSeconds` allowance (scaled for a slow runner, #394) is a
warning; it fails only past `FAIL_FACTOR` 1.5x (`e2e/shardTime.mjs`), and the stuck-shard watchdog moved to 3.45x the
budget to stay past that, inside the 25 min job timeout. Trends stay the watchdog's `creep:` findings. The studio-health
watchdog (now `actions: write`) dispatches `prod-smoke.yml` `suite=nightly` when the newest nightly started over 26 h
ago, and doesn't escalate an `agent:prod-broken` issue whose linked PR merged with a green deploy check since (unless a
nightly went red after the fix). A job red on main and green on the next main commit that touched nothing a check
depends on is a `flaky:` finding. The smoke's ride stops at exactly `--seconds` of level time (`stopAtLevelTime`), so
the enemy probe sees the same moment on any runner.

**Consequences:** A shard getting slower shows as a warning annotation and a `creep:` issue, not a red PR. Changing
`FAIL_FACTOR` loosens or tightens every budget at once: the Director's call, like the budgets.

## 2026-11-13 — Level 6's authored track: the pit is the run's end, not 40 s (Builder, #514)

**Context:** #514 asks the gym track to dive into the Starr pit starting between 34 and 40 s, to keep the star in view at least 80% of 40–60 s, and notes the pit "must be where the rider is at 40 s". The pit is 20 m long: a rider in it at 40 s cannot keep facing the star for 16 more seconds at any ride speed.
**Decision:** The dive starts at the crest after the Arch (~39 s, at the glass gym room) and runs the length of the hall's west side into the pit, the star ahead all the way (84% of 40–60 s); the rider reaches the pit's low point as the run ends (~56 s) and the U-turn under the star closes the lap after it (lap ~61.5 s). The Medusa fight is the run-in at her. A `spline` track's `t` is arc length (`SplineCurve.ts`), and the gym's speeds are nearly uniform (tiny `rollerSpeed`): with gravity, the run-in (the lowest part of the lap) would ride fastest and leave less than 16 s of star.
**Consequences:** #517 / #521 should place the Medusa for a rider approaching from the south-west, not one already in the pit. The four moments are proven by `gymTrack.test.ts`; changing the track means re-running it and re-drawing `docs/levels/gym-track.svg`.

## 2026-11-13 — Level 6 from Alex's blockout: authored track, bystanders, the Medusa (Director)

**Context:** Alex built a blockout of his real climbing gym (#513, 12 Nov) and closed #503 (a generic hall for #457): Level 6 is to be that gym, massive, with four must-have ride moments (dive into the Starr pit facing the star, thread the Arch, spiral the burning Flame, climb the Tree and skim the glass gym room), rats / spotted lanternflies / dust bunnies as targets, climbers you must not shoot, and a Medusa boss rising from the star, modelled with her blessing on a real person.
**Decision:** The blockout is data (`docs/levels/gym-blockout.json`, moved into `biomes/gym/` by #514), scaled uniformly to landmark size. The ride is an **authored** closed `spline` curve built from the blockout's anchors, proven by tests to hit the four moments with a 60 s lap and the pit at ~40 s (#514); trig curves stay for generated worlds. Build order: track ∥ enemies (turntable-first, #515, #516) → the hall and the playable level without climbers (#517) → climbers as **bystanders**, the game's first don't-shoot rule, as a wave/enemy role (−≈ one enemy's points, combo reset, chalk puff, friendly look, taught in the first seconds; #518) ∥ the Medusa (#521) ∥ the Flame's fire (#520) ∥ the Tree and rugged walls (#519). The Boulderer and the "Gym boss" backlog items are dropped (Alex chose the enemies and the boss). The real gym is never named in the game or docs.
**Consequences:** M3's Level 6 criterion is rewritten (VISION v4.1). Level 6 takes four sequential builder rounds at best; with M3 due 5 Dec it is the critical path, so its issues lead the queue (P1: #514, #515, #517, #518, #521). The `npm run new-world` scaffold (#460) waits on #517. A bystander role is general, so later worlds can reuse it.

## 2026-11-13 — The smoke steps level time only once React has settled (Builder, #471)

**Context:** The pacing step and the ride shot gave different enemy counts for the same seed run to run and between a
local session and CI. Level time was stepped in fixed amounts per frame, but waves, enemy mounts, fly-ins ending and boss
arrivals go through React state, which lands a varying number of frames later; bosses also moved on the frame's delta.
**Decision:** `e2e/settledSteps.mjs` defines a minimal React devtools hook before the page loads (`addInitScript`) to
count commits, and the ride and pacing step level time once, then hold it until a held frame sees no commit and a posted
message answered. Bosses step on the game clock (`gameClockStep`), never the frame's delta. The game itself is unchanged
for players; nothing reads the devtools hook outside the smoke.
**Consequences:** Same seed, same pacing timeline and ride count on any runner (checked locally with 3x CPU throttling).
A run costs about one held frame per step on top of its steps. Don't go back to per-frame `timerStep` / `timerStepMax`
for anything that counts enemies; gameplay motion added later must use the game clock, not `delta`.

## 2026-11-13 — The title logo holds still; logo concepts behind `?logo=` (Builder, #476)

**Context:** Alex: "the 'ShooterCoaster' title is like pulsating in a weird way." The wordmark scaled and grew its
blurred glow on every beat of the title music (`--logo-beat`, set per frame), on top of an idle float, a light sweep
and the build-in, so the big Lobster text re-rasterised at a new size every frame. He also asked for a new logo that
says ride + shoot.
**Decision:** No title logo motion tied to the music, no animated scale or blur radius: one build-in, then still, with
at most one gentle idle touch (the wordmark keeps the light sweep; the float and `titleBeat.ts` are gone). Logo
concepts go live as `?logo=<name>` (`ui/screens/logo/`), a lazy chunk loaded only under the param, until Alex picks in
the `Look: pick the new logo` issue; the pick then becomes the default (poster, score card, share card) and the rest
are deleted. A concept's car ride runs on rAF, not SMIL, so `npm run clip`'s virtual time steps it like the page.
**Consequences:** Don't put a beat-driven pulse back on the logo. The startup JS carries no concept code.

## 2026-11-13 — Measuring hitches before fixing them (Builder, #536)

**Context:** Alex's MacBook Neo stutters and freezes in Safari, even on `?quality=low`. Nothing in the studio measured single long frames: the smoke runs on a fast unthrottled runner and telemetry kept only p50 / p95.
**Decision:** `?perf=1` turns on a hitch recorder for that page load only: no storage, no network, lazy chunks (only the flag check is in the startup JS). The smoke reports programs compiled after each level's warm-up (ride and `pacing`) and, with `--cpu-throttle`, the longest frame and the frames over 100 ms. Neither fails yet: they are the baseline the fix issues work against, and a later PR makes them gates. Telemetry's `maxMs` / `longFrames` are optional on the server, so cached older clients still validate.
**Consequences:** `eventBus.taps` sees every event name. Keep a tap cheap (a Set add): it runs on every emit while `?perf=1` or `?e2e=1` is on.

## 2026-11-14 — The Magma Titan: the final eruption, a phase-0 heart, one crack material (Builder, #320)

**Context:** Inferno ended on a drakes wave; #320 asks for the Magma Titan on the final eruption, re-timed for the 60 s run (tell ~38 s, arrival at 40 s).
**Decision:** The Titan's tell fires `eruption:start` itself (label "Final Eruption!"), so the mid-run 'Eruption!' wave keeps its own eruption and the finale is the second, bigger one. Its eruption passes a fog floor of 3500 (the wave's closes to 200), or the fog pulse would hide the Titan for most of its fight. The drakes stay in the level as a normal wave before 'Golems Return!'. The heart is a **phase-0** weak point (with the vents) that is `retract`ed except while it beats its chest open (2.2 s every 5 s, at once when the vents go); the smoke's boss check waits for it to open (`minOnScreen: 3`). Every part shares one material (`TITAN_OBSIDIAN_MAT`): Voronoi crack glow and painted lava in one `onBeforeCompile` program, so `uGlow` / `uHeat` move the whole body at once and `ShaderWarmup` compiles one program.
**Consequences:** The volcanic fog pulse takes an optional far floor on `eruption:start`. Level5's `maxScore` is 2914. A boss placed further than ~2000 ahead would miss the smoke's real-bullet check (8 frames of 0.25 s bullet steps), so the Titan's rise spots stay within 1250–2300 ahead.

## 2026-11-14 — Level 6: the Climbing Gym's hall from the blockout (Builder, #517)

**Context:** Level 6 is the first interior and the first world built from a real place's blockout (#513, #514). The noise terrain, sky and scatter of the outdoor biomes don't fit a hall with a sunken pit, and the terrain's track suppression would dent an authored floor.
**Decision:** A biome may give an authored `floor` (`BiomeDefinition.floor`) in place of the noise terrain; `createHeightFunction` returns it as is (no track suppression: an authored track is laid round its floor and tested against it). The gym's floor is the main floor plus the Starr pit (`floorAt`), drawn by the ordinary terrain mesh sized to the hall (1280 units, so the pit's edge falls on a grid line, `getTerrainMeshSize`). The hall is built in the blockout's metres from its typed pieces (`hallGeometry.ts`) and scaled to the world once: three merged vertex-coloured meshes (solid, lights, glass) and two instanced meshes (holds, volumes) scattered area-weighted on each climbing face (`holds.ts`). Pieces outside the hall that nothing looks into (the upstairs stairs and landing, the bathrooms) are not drawn. Crows stand in for the air enemy until the lanternflies (#516): the first seconds climb the Tree with the camera on the rafters, where no ground enemy is in view. Level 6 plays level 5's score until its theme round (#456).
**Consequences:** ~44 draw calls and ~167k scene triangles (`budgets.json` `scene.level6`). The blockout JSON (with Alex's notes) is in the startup chunk because the registry's track is built from it (+5 KB gz, inside `startupJsGzipKB`). Trackside ground enemies on the gym's tight spline are in front of the rider on their approach ~70% of the time, not the trig tracks' 85% (`spawnPlacement.test.ts` holds it there; follow-up). A ground enemy pushed out of the near field stays on the ground (`groundedOutsideNearField`): over the pit the camera is close above the floor.

## 2026-11-14 — The track's pixel floor thins with distance, and the track fogs early (Builder, #327)

**Context:** The 2026-10-31 pixel floor kept every far rail 3 px wide with no depth cue, so on bright levels
(Theme Park, Ocean, Antarctica) the whole far loop read as bold white cables over the landscape.

**Decision:** The floor is a `PixelFloor` (`near` / `far` px, `trackDimensions.ts`): the near value out to
`PIXEL_FLOOR_FADE_START` (200 units of view depth), smoothstepped to the far one by `PIXEL_FLOOR_FADE_END` (1,200):
rails 1.5 → 0.5 px, lattice 0.5 → 0.3 px. MSAA resolves the sub-pixel lines as fainter strokes. `withTrackHaze`
(`minThickness.ts`) fogs the track and tower steel as if the scene's linear fog ended at `TRACK_FOG_REACH` (25%) of
its span, so far track takes the sky tint before the landscape does. Theme Park's rail is a warm off-white (`0xf3ece0`).

**Consequences:** Raising the far floor back to 1.5 px or dropping the haze brings the cables back. Near rails (under
~200 units) are unchanged; no geometry, draw call or hit test changes. Exponential fog is left as three draws it.

## 2026-11-14 — Lava rivers are arcs draped on the drawn ground (Builder, #331)

**Context:** Inferno's "glowing wall" beside the track was a radial lava river lying along a spoke of the ride: seen from the coaster, a strip running down the line of sight stands up the screen. The rivers also sat each row at the max of a 3×3 neighbourhood + 8 (the skill's safeHeight rule), which floated them up to 126 units over steep ground.
**Decision:** Rivers are arcs round the centre that cross the ride's spokes, ~2× wider, draped on `groundFn` (1.5 lift, each triangle raised by its worst deficit, negative polygon offset), shaded as a channel (bright core, dark banks). `lavaRivers.test.ts` fails any river that runs down the rider's sight line for 400+ units at any half second of the ride, or that floats over 25 units or dips under the ground.
**Consequences:** Don't go back to radial rivers or row-flat strips for wide features. Re-laying the rivers moves the Magma Titan's river spots with them (they read `riverRow`).

## 2026-11-14 — App's screens work round a framer-motion AnimatePresence stall (Builder, #367)

**Context:** The frenzy-end smoke check (and #382 on `main`, #370's portal job) failed with `phase results, results
screens [none]`: the results screen never mounted. Reproduced locally (about every second run that ends while the last
results screen is still fading out, on slow frames): when an exit finishing and a phase change land in one React batch,
`AnimatePresence mode="wait"` restores its stale list of waiting screens and mounts the HUD already leaving. A motion
element mounted mid-exit never runs its exit, so the wait never ends. framer-motion 12.43 behaves the same.

**Decision:** Every screen in App's `AnimatePresence` is a `Screen` (`src/app/Screen.tsx`): a `motion.div` that drops
its `exit` when it mounts leaving, so its presence completes at once and the next screen mounts. The results screen is
keyed per `runId`, so a run ending during the last results screen's fade gets a fresh screen, not that one back.

**Consequences:** A new screen in that `AnimatePresence` must be a `Screen`, not a bare `motion.div`. If a framer
upgrade fixes the stall, `Screen` can go back to `motion.div`; the scratch repro is described in the PR.

## 2026-11-14 — A new world's first budgets come from its first local smoke (builder, #460)

**Context:** `npm run new-world` scaffolds a level, but its `budgets.json` `scene` and `pacing` ceilings
can only be measured once the level renders, and a level without them fails the smoke.
**Decision:** the scaffold writes `{ "placeholder": "…" }` for both. A local smoke run of that level writes
the first ceilings from what it measured, by the budgets' own headroom rules (`sceneCeilings` /
`pacingCeilings` in `scripts/newWorldPlan.mjs`: draw calls +20%, objects and triangles +15%; the longest
gap +1 s, the share +2 points rounded up to 5%). On CI (`CI` set) a placeholder fails with the numbers to
paste, so no level reaches `main` unbudgeted. This sets a new level's first ceilings only; raising an
existing one is still the Director's.
**Consequences:** the builder of a new world commits the budgets its local smoke wrote. `smokeSeconds`
starts at the previous level's value (it only warns, and only on CI).

## 2026-11-14 — The Medusa's snakes stay shootable between strikes; three phases (builder, #521)

**Context:** #521 suggested snakes "retracting into the hair between strikes (`retract`)", and three phases (four snakes,
four more, the crown snake). The smoke's boss check knew only two phases and clears a phase by hitting every exposed weak
point at once.
**Decision:** A snake recoils between strikes but never leaves the bossModel's exposed set: only later phases are hidden
(coiled into the curls until their phase begins). Three phases, with the smoke's `bossCheck` taught `midPhases` (phases
between the first and the last) and `rideTo` (the Medusa stays in the Starr, so the check rides to 0.75 of the lap first).
**Consequences:** At the smoke's 2 hits a second the fight is ~10 s of hits plus her rise; a retract-between-strikes
mechanic would need the check (and a player) to wait for each snake, and is a separate design change.

## 2026-11-15: Long-run scores leave the leaderboards through a filter, not a wipe (Builder, #458)

**Context:** #452 (merged in #473) cut every run to 60 s. Scores from the old 75–120 s runs are
still in the World `scores` table and in players' local boards, and a 60 s run can't beat them.
**Decision:** Nothing is deleted. The World board and its `rank` count only rows with
`score <= LEVEL_LIMITS[level].maxScore` (`api/_lib/rules.ts` `boardCeiling`). On the device, new
entries carry `ruleset: '60s'`, and the store's persist `merge` drops an entry without it when it
is over the same limit. The store reads the generated `api/_lib/levelLimits.ts` table. Computing
`scoreLimits()` in the store would add the boss specs to the startup JS (+6 KB gz).
Old runs under the limit stay on both boards, because a 60 s run can still beat them.
Stars, unlocks and the Daily record are left alone.
**Consequences:** Alex has no database step to do. The optional SQL to delete the old rows is in
`docs/LEADERBOARD.md`. The board's cut-off follows the generated limits, so a later rebalance
that lowers a level's `maxScore` also hides World rows above the new limit. A rebalance PR has to say so.

## 2026-11-15 — The title's far world: flat silhouettes on rings, one fog, camera far 3500 (Builder, #459)

**Context:** Alex asked for a title world that "must look big" (#436). The park ended in a flat line of grass against the sky, and `scene.title` (140 draws / 130 objects / 60 000 triangles) left ~5 600 triangles.
**Decision:** Past the park, `titleHorizon.ts` lays out seven hill rows (valley, ridge, valley …) whose ridges rise higher in view each step out, ride silhouettes in the first valley and a skyline in the second as flat vertex-coloured shapes facing the park (the camera never leaves r ≈ 205, so a plane reads as a ride), and every light in one `Points`. The title scene now has a linear fog (`HORIZON_FOG`, 350 → 4200) the colour of the sky's horizon, so each band reads a step paler; the camera's far plane went from 2000 to 3500 to reach the last ridge (r 2750). About 2 500 triangles and four draw calls in all (`scene.title` 54 359 → 56 838 triangles).
**Consequences:** Don't swap the silhouettes for 3D props without the triangle budget for them. A title material that should stay crisp in the haze sets `fog: false`; the park itself sits inside the fog's near distance. The posters (`npm run og -- --poster`) must be re-rendered whenever the horizon or the orbit shot changes.

## 2026-11-15 — Per-frame helpers live in `*.hot.ts`, linted by `sc/no-hot-path-alloc` (Builder, #461)

**Context:** Hard rule 8 (no allocations in per-frame hot paths) was prose only; a lint rule can see a `useFrame` body but not which helpers that body calls.
**Decision:** The file name marks a hot module: every function in a `*.hot.ts` file is checked as a hot path (its module scope is where scratch objects go), as is every `useFrame` callback. Once-per-mount factories inside a hot module (`createRigState`, `newRatPose`…) and cold, guarded branches stay allowed one line at a time with `// eslint-disable-next-line sc/no-hot-path-alloc -- <why>`, not by moving them out, so a module keeps its state type and its factory together.
**Consequences:** A new per-frame helper module should be named `*.hot.ts`; renaming one back drops it from the check. Setup-heavy modules that also have per-frame functions (`krakenMotion`, `medusaMotion`, `climbMotion`, `arcLength`, `ridePhysics`, `titleCoaster`, `windStreaks`) are not hot yet: they need their builders split from their steppers first.

## 2026-11-15 — The crow's hit flinch is its flash material (Builder, #462)

**Context:** The brief asks for the crow's wings to snap up on a hit. A crow dies on its first hit: `EnemyBase` stops
its motion and swaps every mesh to `ENEMY_HIT_FLASH_MAT` for the kill pop (`ENEMY_HIT_FLASH_MS`, 80 ms), so the
wings, which flap in the feather material's vertex shader, snapped to their rest pose (#206).
**Decision:** A mesh can name its own flash material (`hitFlash.ts` `setFlashMaterial`). The crow's is
`CROW_FLINCH_MAT`: the flash colour with the same wing patch and one fixed wings-up pose, so the flinch needs no
per-crow state and lasts exactly the flash (80 ms, not the brief's 120 ms: making it longer would delay every
enemy's death). It is a module export, so `ShaderWarmup` compiles it.
**Consequences:** Any enemy whose vertex shader moves it needs a flash material with the same patch, or it jumps
to its rest pose when hit.

## 2026-11-15 — Ready waits for the level chunk; smoke steps wait for `levelReady()` (Builder, #464)

**Context:** Since #376 the level scene is a lazy chunk prefetched once the title is idle. A run started before it lands
(slow network, cold cache, a quick PLAY) left the countdown's Ready waiting at most 4 s for the warm-up, so GO could open
on the composer alone: a black scene, 17 draw calls. The smoke's `quality` and `pickup` steps measured exactly that on slow
sandboxes (`?e2e=1` starts in `playing` at once), and `hidden-pause` primed a combo the late mount then reset.
**Decision:** Ready holds until the chunk has arrived, however long that takes (a failed load still returns to the title
through SceneManager's boundary); the 4 s warm-up cap counts from the chunk's arrival (pure `ui/hud/countdownGate.ts`).
Every smoke step that starts a level waits for the hook's `levelReady()` before it measures, and `--level-chunk-delay <ms>`
reproduces the slow runner on any machine.
**Consequences:** On a slow connection the player sees Ready for longer instead of GO over nothing. A new smoke step that
starts a level goes through `startLevelReady`, never a bare `startLevel` evaluate.

## 2026-11-15 — The Tree's gap runs cave to cave; wall relief stays inside each footprint (Builder, #519)

**Context:** Alex (#558) asked for a gap through the Tree "like the Arch", big enough for the coaster, and for rugged, varied walls. The Tree backs onto the hall's east wall, so an opening front to back leads nowhere a track can go; and the gym track's clearance tests are written against each piece's footprint box (`pieceBoxes`).
**Decision:** The trunk stands on four buttress roots, front pair at the lip, back pair at the wall: the gap under it runs along the Tree, cave to cave (`TREE_GAP` in `treeTrunk.ts`, 3.25 m wide and 3.1 m high, room for `RAIL_CLEARANCE` either side), and from the pit it reads as the arch the front roots make. Routing the track through it is a separate issue. Every panel's relief, the Tree's wood and its branches are clamped inside the piece's existing footprint box (roots may sink below the floor), so `pieceBoxes` and the track's clearance tests stay unchanged; `wallPanels.test.ts` checks both.
**Consequences:** A track through the gap must clear `TREE_GAP`, not the Tree's whole box (`pieceBoxes` still treats the Tree as solid: carve the gap out of it when the track goes through). A bigger relief needs a bigger footprint in `blockout.json`, not a looser clamp.

## 2026-11-16 — Week 5: Alex's gym notes, the Neo stutter and the fire lead; level 6's scene ceiling raised (Director, #558, #561, #583)

**Context:** Week 4 shipped all of M3's Level 6 build order (#514–#521 except the bystanders,
#518), the Magma Titan, the 60 s template, the title world, lint and the far-rail fix: 50
merges. Alex then played the gym (#558: much bigger, grimy Bushwick in low light, a bonier
Medusa, a ride through the Tree's gap), saw the fire (#583: "100x more realistic") and sent a
`?perf=1` report from a MacBook Neo (#561: 200–370 ms frames in bursts every ~0.4 s during
the ride, 0.7–1 s frames in the countdown). The bystander climbers (#518, PR #555) were
blocked on `scene.level6.drawCalls` 60, set from level 6's first smoke before it had
climbers, the Medusa on screen or fire (#554, #557).
**Decision:** Week 5 leads with those three steering issues as P1s: #592 (scale-up + the
Tree's gap), #593 (Bushwick grime, low light), #594 (Medusa face, folds #557), #595 → #599
(the fire in two parts; #583 stays open for Alex's verdict on the clip), #596 / #597 (the
stall bursts, then the countdown / level-start freezes). The audio epic gets boss sections
(#598) and enemy art the Kraken (#600) and the Inferno trio (#463, now P2). `scene.level6`
goes from 60 / 110 to **130 draws / 160 objects** (triangles unchanged): the climbers measure
76–78 draws, the Medusa 72–75, and Alex said the fire is worth spending on; 130 stays well
under the VISION bar of 250 that levels 4 and 5 sit at. Small P3 follow-ups are bundled
(#601–#606) instead of queued singly. Done steering issues #434, #435, #436, #438 are closed.
**Consequences:** Level 6's builders this week share files (`biomes/gym/*`): #592 owns sizes
and positions, #593 looks, #601 waits on #592. The 130 ceiling is a ceiling, not a target:
lower it once #592 / #595 settle. Perf work in #561 is M3, not M4: smooth on a modest laptop is
part of "ship quality" now that Alex measured it.

## 2026-11-16 — The gym's strip-light pools are a shader term, not scene lights (Builder, #593)

**Context:** Alex wanted the Climbing Gym lower and moodier: warm pools under the strip lights, darker corners, no flat fill. Real point or rect-area lights would light every material in the scene, enemies included, cost per fragment on every lit shader, and the 36 fixtures would need either many lights or a few that don't match the fixtures.
**Decision:** The level's light rig (`atmosphere.ts` gym) stays a dim hemisphere plus cool window daylight. Each fixture's warm downlight pool (plus a little spill up onto the roof) is computed in `biomes/gym/grimeShader.ts` and added to the direct diffuse light of the hall's solid, floor and hold materials only. The pool's layout comes from the same `STRIP_LIGHTS` config the fixtures' geometry is built from, so moving the fixtures moves the pools.
**Consequences:** Enemies aren't lit by the pools. They read by their rims against the darker hall, the way Inferno's enemies do. A new hall material that should catch the fixtures' light has to use `withHallGrime`. Changing the fixtures in `hallGeometry.ts` without `STRIP_LIGHTS` puts the pools in the wrong place.

## 2026-11-16 — The gym grows to GYM_SCALE 32 and the coaster shrinks to level 1's structure scale (Builder, #592)

**Context:** Alex (#513 / #558): the gym "has to be much much bigger so that we still have the speedy rollercoaster that we have in other levels. Keep it proportionate." The lap is fixed at ~61.5 s and ride velocity is a track fraction per frame, so scaling hall and track together alone changes nothing on screen: hall structure passes at the same rate. What reads as speed is the ride against the rider's own size: level 1 rides ~139 units/s at trackScale 1 (eye 6 units), about 23 eye heights a second; level 6 rode ~59 units/s at trackScale 2.5 (eye 15), about 4.
**Decision:** The hall scales uniformly ×2 (`GYM_SCALE` 16 → 32, blockout proportions exact, hall 2560 units long) and the track's structure scale drops from 2.5 to level 1's 1 (`scalar` 125 → 20). Together the hall is 5× bigger against the car (the rider's eye 0.19 m up instead of 0.94 m) and the ride runs ~117 units/s, ~20 eye heights a second, like level 1. A ×5 hall at trackScale 2.5 would look the same but put the hall at 6400 units and every wall enemy 5× further away; ×2 keeps the world inside the other levels' extents and the enemies at level 1's size against the car. The Medusa keeps her size against the star (`MEDUSA_SIZE`), the fog doubles with the hall, the floor mesh is the hall's length. The longer track's rails, ties and towers are sparser (`TrackParams.segments` / `tieSpacing` / `towerSpacing`) to stay at main's triangle count.
**Consequences:** The ride through the Tree's gap is a follow-up: a route through it costs ~4–8 s before the dive (which must start by 40 s), and an eastward pass needs the lap's last stretch to reach the left cave past the Medusa.

## 2026-11-17 — The Flame's fire is instanced flame tongues, not a raymarched volume (Builder, #595)

**Context:** #583 / #595 asked for fire with volume and motion on the Flame, choosing between a raymarched
volume in a box round it, a GPU fluid grid, layered soft sheets / particles on a noise field, or a baked flipbook.
**Decision:** ~260 soft flame tongues in one instanced draw (`gym/FlameFire.tsx`, layout in pure `gym/flameFire.ts`):
each a camera-facing (round the vertical) quad on a three-point path that hugs the Flame's flare, with its own
life, sway and fbm flame shape, re-seeded every life; premultiplied blending (adds light, dims what's behind by
its alpha) and a blackbody ramp past 1 for Bloom. Low quality and touch draw fewer (`tongueCount`, the quality's
`particleScale`, half on touch) with the quality's `fbmOctaves`: same program, only the octave define differs.
A raymarch would cost a fill-bound full-screen-ish pass of 3D noise per step over a Flame that fills half the
screen on the spiral (SwiftShader and the MacBook Neo, #561), needs a depth texture for the boulder and track,
and an extra render target; a fluid grid adds per-frame simulation passes and float render targets. Tongues
get parallax and overlap for free from real 3D positions, are depth-tested against the boulder, cost one
draw call and scale by instance count.
**Consequences:** the fire is fill-bound by tongue count × size: thin it with `MAX_TONGUES` or the widths in
`buildFlameTongues`, not by removing noise. Part 2 (light on the surroundings, smoke, heat haze, scorch) builds on
these tongues. `FBM_OCTAVES` for every shader on `noiseGlsl.ts`' `fbm` (the fire, the volcano's smoke and lava) comes from
`graphicsQuality.ts` `fbmOctaves` (#582); the sky and aurora run their own fixed-octave noise.

## 2026-11-14 — Bystanders ride on their wave, never in the counts (builder, #518)

**Context:** The game's first don't-shoot rule: the Climbing Gym's climbers are people. They had to share the wall
code with the climber enemy (#453) without a second spawner, and leave every score rule (`maxScore`, the server's
kill and score limits, accuracy) as it was.

**Decision:** Bystanders are a property of a wave, `EnemyWave.bystanders: { type, count }`, spawned by
`EnemySpawner` with their wave on the level's `walls` and mounted with `bystander` on `EnemyBase`. They are a
`kind: 'bystander'` collision target: no `enemy:hit`, the bullet a miss for accuracy, aim assist weight 0, skipped
by the e2e autofire and `killNearest`. A hit runs `combat/bystanderHit.ts` once per bystander (the store keeps the
ids): `BYSTANDER_PENALTY` (one rat, 18) off the score, floored at 0, and `breakCombo()`. They count in no HUD total
and add nothing to `maxScore` or `scoreLimits.ts`, so the leaderboard needs no new rule. A bystander climber climbs at
half pace (~15 s on a wall) so it stays long enough to be seen and spared. An escaped enemy now leaves the kill strip's
total instead of reading as a kill (#480, `waveSchedule.ts` `enemyCounts`).

**Consequences:** A later world's bystanders (any wall type) need only a `bystanders` entry and a noun in
`combat/bystanders.ts`. Level 6's climbers cost ~5 draw calls each, past its first-smoke scene ceiling (see the PR):
a budget raise or climber instancing is the Director's call.

## 2026-11-17 — The gym's lanternflies are its second wave, not its first (Builder, #575)

**Context:** #575 asked to swap level6's first crow wave ("In the Rafters!", at 0 s) for a lanternfly swarm. The gym's
`GYM_WALLS` stand on the hall's perimeter, far off the track's middle: over the first 13 s (up the Tree, camera on the
rafters) only Lagoon N is ever in view within a lanternfly's reading distance (1073 units), for about one second at 5–7 s, and
from 9 to 13 s no wall is. As the first wave the swarm sat ~1000+ units off at the smoke's 10 s probe (6 on screen, largest
10 px: the level6 shard failed), and with dust bunnies first nothing was on screen at 10 s.
**Decision:** The crows keep the opening (the rafters, where no wall or ground enemy reads) and keep the first climbers;
the lanternflies take the second slot (8 s), whose window brings the rider face-on to Alaska at 370–460 units from 14 s,
where `placeWallSwarm` lands them. The second crow wave ("Round the Flame!") is dropped; dust bunnies and the first rats
move up a slot. `maxScore` is unchanged (14 lanternflies and 14 crows at 15 each).
**Consequences:** The swarm lands on the wall where wave 1's climbers are still climbing, so the bugs are shot round the
bystanders. Moving the lanternflies earlier needs a wall the opening can see (the Tree's headwall reads only at 19–21 s).

## 2026-11-17 — The countdown hides the level until its warm-up is done (builder, #597)

**Context:** The MacBook Neo froze for ~1 s in the countdown (#561): the level was drawn behind Ready while
`ShaderWarmup` compiled, so a visible frame waited on every program still linking; the sky's PMREM bake, the
compile and the new scene's React render all landed in the mount's one task; and the title froze while the level
chunk evaluated just after the poster left. #464 made Ready wait for the chunk and the warm-up; #376 is the poster.
**Decision:** Until the warm-up ends, the countdown draws nothing of the level (the camera's layer mask is 0, so
Ready sits on black and the level appears at the end of the warm-up, at the latest on GO). The warm-up's compiles
and draws take a slice of each frame (20 ms, or half the rest of a slow frame) and run in one go once the run is
playing (the countdown's cap ran out, `?e2e=1`). The env bake moves to the frame after the mount; scene swaps render
in a React transition; the poster waits for the level chunk (2.5 s at most).
**Consequences:** Don't show the level behind Ready again without making those frames independent of the compile.
`ShaderWarmup` must start after the env bake, or every Standard material compiles twice. The countdown's 4 s cap
still bounds the wait: a device too slow to warm up in it finishes the warm-up in one long frame after GO, as before.

## 2026-11-17 — The Flame's light is an analytic term in the gym's grime shader, not a point light (Builder, #599)

**Context:** #599 asked for a flickering warm light from the Flame on the mats, walls and holds: one point light or a cheap analytic term. A point light changes every lit program in the level (enemies, bosses, the track), and from inside the Flame it would leave the Flame's own outward faces dark (no light reaches a face turned away from it).
**Decision:** The firelight is a term in `grimeShader.ts`, lit from the nearest point of a segment through the Flame (`flameFire.ts` `fireLightSource`), lighting every face within `FIRE_LIGHT.shell` m of it whichever way it faces (the tongues are on it), driven by one shared uniform (`FIRE_FLICKER`). Only the hall, the floor and the holds receive it; enemies flying past the Flame are not lit by it. It replaces the additive light-pool mesh on the mats (one draw call, spent on the smoke).
**Consequences:** No new programs outside the gym materials, programs after warm-up stay +0. If enemies near the Flame should catch its light, that is a separate change (a point light, with every enemy program warmed with it).

## 2026-11-18 — The Kraken's slam reaches the camera as a screen-edge spray (Builder, #600)

**Context:** The brief asks for "a splash that reaches the camera", but the Kraken's slams land 550–1150 units out, too far for the pooled death particles to fly that far.
**Decision:** Each slam emits `sea:spray` with the side of the view it landed on (0 on the defeat, both edges). `ui/hud/SnowSplat` (the Yeti's snowball edge flash) draws it as sea foam and drops over that edge. The splash in the world stays `KRAKEN_SPLASH_DEATH_STYLE` plus camera trauma as before.
**Consequences:** Any future water hit on the camera reuses `SEA_SPRAY_EVENT`; no new particle system and no extra draw calls.

## 2026-11-18 — Control center, usage brake, code map out of CLAUDE.md (Alex's session)

**Context:** Firing scheduled tasks from a chat stopped working; Alex had no live view or
on-demand runs. A week of the token ledger (105M weighted, 143 runs) showed: QA (on label)
91 runs for ~46 PRs (its GitHub trigger starts a session on every label event while
`agent:needs-qa` is on: four on #647); approved PRs that conflict with `main` sat for hours
(GitHub runs no `pull_request` workflow on a conflicting PR and throttles automerge.yml's
cron); and every session and subagent loaded a 60 KB CLAUDE.md, 40 KB of it the code map.

**Decision:**
- Alex runs the studio from the control center (control.scoaster.com, repo
  `alexbelyeu/studio-control`): status, Run now through each task's API trigger, the PR
  train, and an autopilot that sweeps auto-merge for waiting approved PRs, brakes Builders
  at a weekly Claude-usage ceiling (it sets `builder_runs_per_day`: 0, then back), and can
  start QA / Fix (on label) once per label change instead of the tasks' GitHub triggers.
  Agents never call it (CLAUDE.md hard rule 10).
- QA never approves a PR that conflicts with `main`: it hands it to Fix as "merge conflict
  only; full review passed" (review-one-pr.md step 5).
- The code map moved to `docs/CODEMAP.md`; agents grep the rows for the areas they touch.
- `scripts/studio-status.cjs` SCHEDULE matches the tasks' real times (and the control
  center's `src/lib/config.ts`).

**Consequences:** `builder_runs_per_day` is now managed by the control center while its usage
meter works; edit it there (the site writes STEERING.md), or the autopilot puts its own
value back. If the QA / Fix dispatch switch is on, the tasks' GitHub triggers must be off,
or every PR is reviewed twice. CLAUDE.md is ~20 KB; keep the code map in CODEMAP.md.

## 2026-11-18 — Review bundle: code diff only, no repeated CLAUDE.md (Alex's session)

**Context:** QA (on label) averaged ~310k weighted tokens a run; both independent reviewers read
the same bundle, which pasted CLAUDE.md (already in their context), the 26 KB level-design skill,
and a 30-line-context diff in which one edited CLAUDE.md / code-map row (each a very long line)
cost 30-40 KB. Bundles for #649 / #653 / #654 were 258 / 193 / 102 KB.

**Decision:** `.claude/scripts/review-bundle.sh` diffs code only, with 10 lines of context; docs
(`*.md`) and audio render data are listed by name with the command to diff one; CLAUDE.md is
not repeated; the heap rules stay inline for `src/` changes; the level-design skill is a pointer
reviewers grep. Same PRs: 86 / 30 / 21 KB.

**Consequences:** Reviewers open a file (Read with offset/limit) when a concern needs more than
10 lines around a hunk, and diff a doc by hand when its content matters. Don't re-add whole
files to the bundle; point to them.

## 2026-11-18 — The intro swoop rides the countdown's own clock (Builder, #328)

**Context:** The swoop from over the landmark into the seat must land exactly at GO, but Ready waits for the level
chunk and the shader warm-up (up to 4 s, the camera seeing nothing until it ends), so the time before GO isn't fixed,
and the countdown's timing was out of scope.
**Decision:** The swoop is not a fixed 3 s clip. Once the level shows, it eases toward 40% of its path through Ready;
when Set starts, `Countdown` publishes GO's time (`core/introShot.ts`) and a Hermite carries it from where it is, at its
speed, to the seat with zero speed exactly at GO (`introCamera.hot.ts` `stepSwoopClock`): ~1.7 s on a warm start. A
skip tap cuts to the seat. The results screen's backdrop is lighter at the edges so the orbit behind it shows.
**Consequences:** Lengthening Ready / Set lengthens the swoop with no camera change; a fixed-length swoop would land
early or late. Darkening the results backdrop again hides the orbit.

## 2026-11-18 — Track tunnels: one merged mesh, dark by geometry, carried on the arc table (Builder, #332)

**Context:** #332 asked for tunnels (a lit tube the track dives through) and a loop-the-loop. The trig curves are one
closed parametric formula: a vertical circle can't be spliced in without changing the whole track, so the loop is a
follow-up issue; tunnels shipped.
**Decision:** A tunnel is `TrackParams.tunnels` (`{ from: t, length: arc units }`). `setPieces.ts` `withTunnels` puts
the spans on the level's `ArcTable` (`tunnels`), so everything that gets the table knows them without a new prop:
`trackClearance.ts` counts a tunnel sample as wide as the tube (props stay out), the coaster camera eases a 2° FOV kick
and denser wind streaks in and emits `track:tunnel` ('enter' | 'exit', index), and `buildTrackGeometry` shades the
track 0.3× inside. Every tunnel of a level is one merged, world-space mesh (not an InstancedMesh of arches: a swept
tube has no seams on bends and the portals join the same draw call), with a per-vertex `aEmissive` for its lights.
The darkness is the near-black inner wall; fog and exposure stay the level's.
**Consequences:** A level without `tunnels` gets the same table object and byte-identical track geometry. Keep a
tunnel short (~2 s of ride): nothing outside is shootable from inside, and the nightly `pacing` gate counts it.

## 2026-11-18 — Countdown and UI blips bypass the pause gate; arcade graphs fade out on replacement (Sound designer, #338)

**Context:** The pause mix silences every SFX while `paused`, and the resume Ready / GO runs while the run is still `paused`, so it was mute (#246). The arcade graph was rebuilt for a new biome before the new bank landed and hard-stopped what was ringing (a click under level select's launch blip).
**Decision:** The master chain is now `arcadeChannel` → pause gate → effects volume (`arcadeUiChannel`) → limiter; the countdown and UI blips play on two voices of their own (outside `VOICE_BUDGET`) into `arcadeUiChannel`, so they keep the volume setting but skip the pause gate. `setPauseMix` is unchanged. The graph's biome is the installed bank's, and a replaced or disposed graph fades out (`STEAL_FADE_S / 3` time constant) before it is disconnected. `stats.live` counts started budget sources until they end, are stolen or disposed, instead of reading the fixed pool. The click check is `audio:check`'s `clickMax` (steepest 1 ms level drop at a cut, ≤ 15 dB), rendered by `npm run audio:render -- --launch <level>`.
**Consequences:** A new menu or countdown sound must join the engine's `UI_ROUTED` set to be heard while paused; every other SFX stays silent while paused.

## 2026-11-18 — Warm-up draws: one batch a frame, into a target like the composer's (Builder, #625)

**Context:** After #597 the first frames of play still took 1.5–3.5 s, nearly all "outside" our JS. Measured on
SwiftShader (`?perf=1`, CPU 1× and 4×): the long frame always came straight after the warm-up's draws. A first
draw's cost is mostly the GPU's (pipeline builds), which `gl.render`'s JS time never shows, so the time-budgeted
slices put every draw batch into one frame and the GPU held the next one for seconds. Once the warm-up had fully
finished, the next visible frame took a normal frame's time.

**Decision:** `ShaderWarmup` draws one batch a frame, and keeps doing so after GO instead of finishing in one go
(the compiles still finish in one go at GO, because a visible frame would wait on them anyway). A run that is already
playing when the level mounts (`?e2e=1`) draws them all at once, as before. The draws go into a 64×64 target with
the composer scene target's samples, format and depth attachment (`composerSceneTarget`), because Metal and Vulkan
build a pipeline per program for each of those.

**Consequences:** `sceneReady` can now arrive a few frames after GO on slow devices; nothing during play reads it.
Don't put the draws back on a time budget. The SFX bake (`bake.ts`) is built and cut in 8 ms tasks for the same
reason: it lands in the countdown.

## 2026-11-18 — Heat shimmer: a depth-tested composer term, in only on the gym (Builder, #627)

**Context:** The Flame's heat shimmer could be a term in the composer's EffectPass or refracting sheets reading a
copy of the frame. A plain screen-rect `mainUv` also wavered the gun and the track in front of the fire.
**Decision:** `HeatShimmerEffect` is a `mainUv` in the one EffectPass with `EffectAttribute.DEPTH`: only pixels
past the hot air's nearest point (and past the gun's depth range) waver. Because depth gives the composer a depth
texture, the effect goes in only on a level whose atmosphere sets `heatShimmer` (the gym), on medium / high and
never on touch; it joins as the level mounts, so its program compiles before `ShaderWarmup` ends.
**Consequences:** Don't make it always-on to save the recompile: every level and phone would then pay for the
depth texture. Another fire that wants it sets `heatShimmer` in its atmosphere and aims `HEAT_SHIMMER` itself.

## 2026-11-19 — Level 6 rides the Tree's gap eastward, its lap closing round a hairpin (Builder, #659)

**Context:** The ride had to go through the Tree's gap (#613) with the crest by 40 s and the star in view for 80 % of
40–60 s. Every moment's time is its share of the lap, so length before the crest costs star view. The work-in-progress
route ran the gap westward and turned 180° in the left cave to come back east, ~18 m before the crest: the crest landed at ~44 s.
**Decision:** The run starts in the gap heading east and climbs straight out of the right cave towards the Flame. The lap
closes after the run: south out of the dive at x ≥ 11 (outside the Medusa's bust until 60 s), west along the roots'
front and a 2.3 m hairpin in the left cave's mouth into the gap. Gravity stays nearly off (`rollerSpeed` 4e-7): with it on,
the run-in's descent speeds the star window up more than the spiral speeds the climb. Lap ~63.7 s.
**Consequences:** The margins are thin (crest 39.4 s, star in view 0.806, lap 63.7 of 65): adding length before the
crest, moving the dive's turn earlier or speeding the lap up fails `gymTrack.test.ts`. `docs/levels/README.md` explains
the budget.

**Countdown swoop (QA round 1):** with the seat inside the Tree, the swoop's usual last leg (down from behind and above
the seat) passed through the front roots and the trunk. The gym's `hero.approach` (12 m) makes the swoop land on the
roots' front 12 m back along the track and ride the hairpin into the gap, easing out into the seat: the track's own
clearance is the camera's. Other levels keep the old swoop (`approach` is optional). `gymTrack.test.ts` samples the whole
swoop against `BLOCKOUT_BOXES` at `RAIL_CLEARANCE`.

**The gap beside the trunk (QA round 2, Alex's playtest, #671):** the gap first went *under* the trunk (#558's four
buttress roots). Alex: the trunk is solid, and the gap is between it and the wall, like the Arch's opening. The trunk now
stands on the pit floor in front of the gap (`TREE_GAP` f 2.85–5.4, two front buttress roots), and over the gap (5 m) it
swells back into the wall under the limbs. The gap runs between the back wall (f 0.75) and the trunk (f 2.85), so the
track's line through it moved 0.6 m towards the wall. The hairpin keeps its outer side on the roots' front (radius
`(ROOTS_FRONT_F − GAP_F) / 2`, 2.3 m), so the lap stays 63.7 s. A tighter hairpin (≤ 6.28 m out) would win the star a
frame but cuts the front roots' clearance.

## 2026-11-19 — Lanternflies show red at rest, not only in flight (builder, #665)

**Context:** A real spotted lanternfly at rest is a beige wedge: its forewings hide the red hindwings, which show only
when it opens them. On the gym's pale walls, from the ride and on a phone, that wedge read as nothing at all (Alex's
18 Nov playtest).
**Decision:** Readability over accuracy. Folded, the hindwings fan just past the forewings (`Lanternfly.tsx` `FOLDED`),
so each wedge is edged red; every sit has one wing flick (`hopGlideMotion.hot.ts` `sitWings`, `HOP.flash*`) as well as
the open wings of every hop; and the model is drawn at x7 (was x4), with the hop distances, swarm spacing and hit
radius scaled with it.
**Consequences:** Don't fold the hindwings back under the forewings or drop the flick to match the real insect: the swarm
goes back to being invisible. A smaller lanternfly needs `HOP` distances, `SWARM_SPACING` and its `RADII` scaled down with it.

## 2026-11-19 — The gym's floor: shader mats, axis-aligned walkways cut through the raised mats (builder, #668)

**Context:** Alex wanted every floor padded, black walkways from the entrance to the Flame and round it, and an all-grey pit with crash-pad benches.
**Decision:** The main floor's mats and the walkways are painted by the floor shader (`grimeShader.ts` `matFragment`, `config.ts` `FLOOR`), not geometry. The walkways are axis-aligned rects (`floorPaths.ts`): a ring along the inside edge of the Flame's raised mats and an L from the entry floor along the Slab's mats; the raised mats (`hallGeometry.ts` `pad`, rot-0 pads only) are cut back round them with `subtractRects`, so a path lies at floor level between mat edges and never on top of a mat (no z-fighting). Contact shadows follow: `shadows.ts` `standingSurfaceAt` puts them on the pit's mats and at floor level on a walkway.
**Consequences:** A walkway must stay axis-aligned and cross only rot-0 pads (`floorPaths.test.ts`); moving the Flame's mats moves the ring with them. Benches are blockout props `p-pitblock*` (a third added at 8, 31), drawn as folded crash pads on the pit's mats.

## 2026-11-19 — A run opens loading → intro → countdown (Builder, #674)
**Context:** The intro swoop was squeezed into Ready / Set / GO, which waited up to 4 s on the warm-up: a 1–2 s blur on fast devices, a stall then a hitchy landing on slow ones (it supersedes the 18 Nov #328 swoop-timing entry).
**Decision:** Two new phases before `countdown`. `loading` shows a loading screen until the level chunk, the scene, the whole shader warm-up (no cap) and the audio (SFX bake, score started; skipped while audio is still locked) are done and the level has drawn a few frames under it. `intro` runs the swoop on the wall clock for a fixed `INTRO_SECONDS` (6 s), not on frames, so it lasts the same on every device; a tap or key skips it. The countdown never moves the camera. A restart of a warm level goes straight to the countdown; a new start of a warm level passes the loading screen in a few frames (its stages are kept, not reset). `?e2e=1` still starts in `playing`.
**Consequences:** Anything that must finish before play belongs under the loading screen (report it to `core/loadProgress.ts`), never in the intro or countdown. #675 replaces the swoop path with a tour on the same clock.

## 2026-11-19 — Trackside enemies on a blind approach; scorpions circle their spot (Builder, #494)

**Context:** Desert's opening climb pitches the rider at the sky while the track past its crest drops and turns away:
no spot within the trackside band (400) of the slots' stretch of track is in view from it, so 4–7 s showed one
scorpion. Scorpions also crawled in a straight line at 48–120 units/s, hundreds of units out of the view their
placement chose within seconds.

**Decision:** A ground trackside slot whose near-track spots are all out of view on its approach stands out along the
look from the middle of that approach (`spawnPlacement.ts` `whereTheApproachLooks`), beyond the band, off every rail by
`sideMin` and out of the biome's `keepOff` circles (`BiomeDefinition.keepOff`), when more of the approach's looks see it
than the best near-track spot. Not in an interior (bounds): its boulders and pieces have no `keepOff`. The scorpion
scuttles round a 20-unit loop through its spawn instead of crawling away.

**Consequences:** A biome with ground trackside enemies and a landmark or big prop off the track lists it in `keepOff`
(desert, volcanic, arctic do). Making the scorpion wander off again undoes the placement.

## 2026-11-19 — The new-world templates are real TS in their own tsconfig project (builder, #553)

**Context:** `npm run new-world`'s templates were `.tmpl` text and its atmosphere / terrain / reverb / postcard entries were strings in `newWorldPlan.mjs`, so neither `tsc -b` nor lint saw them and a rename in the shared biome API broke the scaffold silently.
**Decision:** The templates are `.ts` / `.tsx` under `scripts/new-world/` (the record entries in `<kind>/registrations.ts` and `postcard.tsx`, typed by the game's own record types; the planner copies each record's one entry). They import shared code through the `@/` alias (relative `../../shared` paths only resolve from inside `src/levels/environments/biomes/`), so scaffolded biomes do too. They are their own tsconfig project (`scripts/new-world/tsconfig.json`, whose `env.d.ts` declares the `__SEED__` token, kept out of the game's globals), built by `tsc -b . scripts/new-world` in `build`, `build:portal` and `typecheck`; not a root `references` entry, because a referenced project must be `composite`, which requires listing every `src/` file the templates import. Lint applies the `src/` rules to them.
**Consequences:** Any new `tsc -b` call meant to cover the whole repo needs both projects. A template must stay valid TS: tokens other than `__SEED__` go only where an identifier, string or comment can be.

## 2026-11-19 — The intro is a generated tour of the level (Builder, #675)

- **Decision:** the intro (now 10 s, `INTRO_SECONDS`) flies a tour built from each level's track and hero landmark
  (`src/track/introTour.ts`): reveal high round the landmark, pass it, glide in over the track behind the seat looking
  down the track ahead, land on the seat. The camera runs along a dense Catmull-Rom path by distance, eased at both
  ends, at most `TOUR_SPEED_CAP` (450 world units × trackScale per second); its look direction is averaged along the path.
- **Why:** Alex wanted a paced, wider fly-by on every level, including new ones from `npm run new-world`. A hand-tuned
  path per level would not scale; one fixed recipe swerved on levels whose landmark lies ahead of the seat, so
  `buildIntroTour` tries a few layouts (side round the landmark, glide length and heading, a swing out) and keeps the
  one whose view turns least.
- **Not following the track's bends behind the seat:** level 1's track comes into the seat through a hairpin; flying it
  made the view whip round. The glide comes in straight and the landing settles onto the ride's heading. An interior
  seat (`hero.approach`) still rides its track in, looking out past the seat.
- **Follow-up:** the gym's tour turns faster (up to ~150°/s near the Tree) than the outdoor levels (under 75°/s); a
  hand-picked `hero.tour` for it is the next step.

## 2026-11-19 — The gym's ride is held clear of the drawn hall, not only the blockout's boxes (Builder, #695)

**Context:** `gymTrack.test.ts` checked the ride against `BLOCKOUT_BOXES` (one box per blockout piece), so what `hallGeometry.ts` draws beyond them (the pit edge's railing, the stairs' railings, benches, holds and volumes) was never checked, and the ride went through the pit's railing.
**Decision:** The test also measures the track against every triangle `buildHall` returns, the holds as their drawn shape (`holdGeometry`), through `geometryChecks.ts` `meshClearance`: a new prop or railing is checked the moment it is drawn. The box check stays (it is what the intro tour test uses and what reads a piece by name).
**Consequences:** A route change that grazes anything drawn fails the unit test with the nearest triangle's position. The gym's intro tour now flies hand-picked reveal and pass shots (`index.ts` `hero.tour`): its automatic layout chooser flipped to the Tree's side when the route changed and came down through the Tree's head.

## 2026-11-19 — The v2 ride is a solved plan, ridden by time (builder, #696)

**Context:** Real speed (gravity, launches, lift hills, brakes) changes when the rider reaches each part of the
track, but a level's timed beats (waves, the boss at 40 s) must still land on their seconds, and spawning predicts the
ride ahead (`rideProfile`).
**Decision:** `rideV2.ts` simulates the free ride from GO once per level mount and the live camera reads the result
by ride time instead of integrating per frame. The solver then warps that ride's time: each stretch between two beats
rides at a scale `a` (speed × a, eased in from the stretch before's over its first quarter), which is the same ride with
gravity × a² and zone speeds × a, so slow crests and fast drops keep their shape while each beat moves onto its second.
It does not re-simulate each stretch with scaled gravity: a fast stretch then carries its speed into the next, and on the
gym a second beat could not be slowed onto its second even at 1/16 gravity. Opt-in per level (`TrackParams.ride: 'v2'`);
today's rule is untouched.
**Consequences:** The ride and its prediction are identical at any frame rate. A stretch asked to be much faster or slower than the
track rolls feels floaty or heavy (its effective gravity is a² × the real one): place beats the track can roughly reach. The smoke's `rideSpeed` override has nothing to hold on a v2 level.
A v2 ride takes each frame's whole time: today's rule caps a long frame at 3 ride frames (a hitch slows it), which on a
15 fps phone would leave the plan ~25% behind the level clock and spawning's prediction (`ridePhysics.ts` `rideStepFrames`).
Slow-mo (combo FRENZY, the last kill) still slows the car, as it does on today's rule, while the level clock runs on: the
ride falls behind by the slow-mo's lost time (a few seconds a run at most), the same drift today's rule has, and
`rideProfile` doesn't model it on either rule. Keeping slow-mo's feel won over a ride locked to the level clock.

## 2026-11-19 — Ride feel reads the ride's zones on v2, the ride itself on today's rule; the wind takes the share of top speed (Builder, #697)

**Context:** #697 wants the camera and sound to react to launches, chain lifts, drops and airtime. #696's v2 ride has
`launch` / `lift` zones; levels on today's rule have none.
**Decision:** The ride's inputs live in pure `ridePhysics.ts`, one rule for both rides: `rideLaunches` is the one launch
signal (GO leaving the station, or a v2 ride entering a `launch` zone) that calls `triggerLaunch` and the whoosh;
`rideOnLift` is a v2 ride inside a `lift` zone, or on today's rule "climbing while held at the minimum speed" (that clamp
is what pulls the car up); `rideTopShare` (the wind's input) is the plan's speed over its `maxSpeed`, or velocity / max,
never 0 while moving, so the crawl (and the gym) still has wind and rail rumble. Airtime is the crest's downward
acceleration (`airtimeAmount`); the drop's dip is a fast minus a slow follower of `dropAmount`. All camera terms go
through the Screen-shake scale (Off and reduced motion: none) and the smoke's caps come from `RIG_MAX_ROLL_DEG` /
`RIG_MAX_PITCH_DEG` / `MAX_FOV_KICK_DEG`. The chain clank has the lowest voice priority (`PRIO.ambient`), so a full pool
drops it before a gunshot.
**Consequences:** A level moved to v2 (#700) gets its clank and launch shove from its zones with no camera change.

## 2026-11-19 — Special ride mechanics are track data on the v2 ride; stops are never warped (Builder, #699)

**Context:** The station launch, drop track, jump gap and backwards turntable each need the ride to do something the
v2 plan (#696) had no word for (stand still for a while, face backwards, fly) while the storyboard's beats still land.

**Decision:** Each mechanic is one entry in `TrackParams.mechanics` (arc shares), built with its track by
`src/track/elements/mechanics.ts`. Pure `mechanics.ts` turns them into ordinary v2 zones plus a new `RideV2Spec.holds`
(a stop: the car halts for its seconds); the solver warps only moving time, so a stop lasts its seconds whatever the
beats ask of the stretches round it. Mechanics need `ride: 'v2'` (`rideModel` throws otherwise). The jump's flight is a
fixed ballistic arc built for one speed, and a booster (brake, then launch at 2 g) delivers that speed at the lip; the
solver's warp keeps it physical (speed × a under gravity × a²). The seat faces back by turning the look about the rails'
up; spawning still lays waves ahead along the track.

**Consequences:** A level that rides backwards must place its waves for a rider facing back (a follow-up); changing a
jump's speed means rebuilding its arc, not just its zone.

## 2026-11-19 — Junctions share the track's t (builder, #702)

**Context:** Shoot-to-switch needs a track with two ways round one stretch, but the whole game (ride physics, the v2 plan,
`rideProfile`, spawn windows, pacing, the camera's arc table, the e2e `rideTo`) reads one closed curve's t.
**Decision:** No general track graph. A junction is a ride mechanic (#699's `TrackParams.mechanics`, `kind: 'junction'`,
`src/track/mechanics.ts`), a branch over one span [from, to] of the lap's arc share (a spline's t): the ride's speed and
timing always follow the main curve, and only the seat rides the hard route (`seatPose` on the run's `route` in
`useGameStore`, 'hard' once the sign is shot). Unlike the other mechanics it sets no zones, so it runs on either ride. Both routes reach every t, so every beat, wave window and the boss land on
the same second whichever way the car went; the longer branch is ridden faster, its arc eased so the speed matches at the
fork and merge. On a spline track that doesn't roll, never over another mechanic from its sign to its merge (`checkMechanics`: the
branch's seat would miss a drop's or turntable's turn), and the switch closes when the car reaches its sign. The switch's
hit sphere is the board's half height and it gets no aim assist, so a shot or tap meant for an enemy never picks the route.
The gym's sits on the east-side run (~25–33 s), where there is room for it today, not the storyboard's cave mouth (that ride
isn't built yet).
**Consequences:** Spawn placement and the arc table stay on the main route (the branch keeps within ~7 m of it, so the
waves still fly in to the rider's view). Hard-branch-only waves, their `maxScore` and the server limits are a follow-up;
until then the hard way changes the ride, not the score, so `levelLimits.ts` is unchanged.

## 2026-11-20 — Hard rule 1 names CI's `verify`, the PR depth (Builder, #414)

**Context:** Hard rule 1 said `main` must "pass `npm run verify`", which is the full smoke. Since #372 / #411 CI's
`verify` gate runs the PR depth (unit + build, Lighthouse, one job per smoke shard) and the full smoke's deep checks
run nightly on production (`prod-smoke.yml`).
**Decision:** Rule 1 now reads: `main` passes CI's `verify` (the PR depth); the full smoke runs nightly, and a red
nightly opens `agent:prod-broken` at P1. The agent definitions say "`verify` (the PR depth)" instead of "full `verify`".
**Consequences:** A merge is gated on the PR depth only; a deep check that breaks shows up in the next nightly and is
fixed or reverted as a P1, not by running `npm run verify` before every push.

## 2026-11-20 — The loop logo is the default; no light sweep, no `?logo=` (Builder, #538)

**Context:** The #476 entry (2026-11-13) kept the wordmark's light sweep and put logo concepts live behind
`?logo=<name>` (`ui/screens/logo/`) until Alex picked one. He picked the loop logo in #532, and #537 made it the
default and deleted both the sweep and the concepts.
**Decision:** The loop logo is the logo everywhere: title, poster, score card and share card. Its shapes live only in
`src/ui/logoArt.ts`, drawn twice from there: as SVG by `screens/TitleLogo.tsx` and on canvas by `scoreCardImage.tsx`
`drawLogo`. The poster in `index.html` inlines `TitleLogo`'s still markup, kept equal by `src/app/indexHtml.test.ts`.
The score card draws with the 2D canvas API on purpose: an SVG drawn as an image can't use the page's Lobster font.
This supersedes the #476 entry's "the wordmark keeps the light sweep" and `?logo=` clauses; its rule of no
music-driven logo motion stands.
**Consequences:** Change a logo shape in `logoArt.ts` and both renderers follow; change how one renderer draws and
check the other. Don't add an SVG-as-image path to the score card, and don't bring back a `?logo=` switch for a
settled logo.

## 2026-11-19 — The game's own personality: the travelling fair's shooting gallery (Alex, via his Claude session)

**Context:** Alex: the UI's accents (a coloured stripe on a card's top edge, glows, a spaced-out caps label over each
title) read as AI-generated, never use them; the game needs its own personality. The UI had no design doc, so every
screen fell back to the same generic look: 51 glow shadows, 31 letter-spaced labels, 13 gradients, frosted glass,
pill buttons and Inter.

**Decision:** `docs/art/PERSONALITY.md` is the UI's identity: the travelling fair's shooting gallery bolted to a
rollercoaster, from fairground signwriting (block and shadow, gold leaf, lined-out panels), the midway shooting
gallery (star targets, notched prize tickets, chaser bulbs) and the ride's enamel boards and operator buttons. House
palette (oxblood, gilt, vermilion, sky, cream, tar), Ultra and Big Shoulders, notched boards, hard shadows, plates that
press, the showman's voice, and a list of banned tells. `scripts/uiTells.mjs`, run by `npm run lint`, fails when a
banned tell's count in `src/` goes up; its baseline only goes down. Fonts: Big Shoulders is SIL OFL 1.1 like Lobster
and Inter (#88); **Ultra is Apache 2.0**, a permissive licence accepted here for a self-hosted font file (licence
text in `public/fonts/LICENSE-Ultra.txt`). Lobster stays in the logo's wordmark (Alex's pick); Inter goes as screens
move over.

**Consequences:** UI PRs are reviewed against `PERSONALITY.md`. Each remaining screen moves over in its own issue;
the baseline in `scripts/uiTells.baseline.json` drops as they land. Changing the personality's direction is Alex's call.

## 2026-11-20 — A new world's first budgets come from two clean local runs (builder, #552 via #606)

**Context:** The 2026-11-14 entry (#460) had the smoke fill a scaffolded level's `scene` / `pacing` placeholder from
its first local run, whatever that run measured: a run that had already failed (blank frame, stalled loop, truncated
pacing) set the level's permanent ceilings, a missing `stats.scene` saved `null`, and one run is noisier than the
higher-of-two-runs rule the existing ceilings were set by.
**Decision:** (supersedes that entry's "first local smoke") A local run records its numbers in the placeholder's
`runs` only when the level had no other problem (page errors included) and every number is finite; otherwise it
prints `placeholder not set` and writes nothing. The second recorded run sets the ceilings from the higher of the two,
by the same headroom rules. The rule lives in `e2e/placeholderBudget.mjs` (`placeholderAfterRun`), moved there from
`scripts/newWorldPlan.mjs`. No opt-in flag: only a placeholder is ever written, CI never writes, and the builder of a
new world reviews and commits the diff anyway.
**Consequences:** The scaffold's checklist and `docs/LEVEL-KIT.md` say to run the level's shard and its pacing step
twice. A half-filled placeholder (`runs` of one) still fails CI, like an empty one.

## 2026-11-20 — UI routing comes from the sound table; UI voices get their own room return (Sound designer, #650)

**Context:** #338's UI voices skipped the pause gate dry but still sent to the shared convolver, whose return sits behind the gate, so the resume GO's reverb swelled in as the gate opened. Which sounds were UI-routed was a hand-kept `UI_ROUTED` set in `engine.ts`.
**Decision:** `ArcadeSound.bus: 'ui'` in `ARCADE_SOUNDS` (`sfxDesign.ts`) routes a sound to the UI voices; `arcade.test.ts` holds it equal to the `PRIO.ui` sounds. The UI voices send to a second convolver on the same IR buffer, returning into `uiOut`, so their room keeps the biome's sound and is heard while paused. The master chain's fields are `sfxGate` (pause gate) and `sfxVolume` (effects volume).
**Consequences:** Supersedes #338's consequence line: a new menu or countdown sound gets `prio: PRIO.ui, bus: 'ui'` in `ARCADE_SOUNDS` to be heard while paused (the test fails if one is set without the other). The second convolver costs three nodes per arcade graph and is silent outside UI blips.

## 2026-11-20 — A hard-route wave waits on the switch, and lines the branch up to the merge (Builder, #720)

**Context:** The gym's V8 branch is ridden 18.9–21.5 s and only ~840 units long, while a ground trackside wave sits 700–2200 units ahead of the rider. A wave arriving once the car is on the branch would land past the merge.
**Decision:** A route wave (`EnemyWave.route: 'hard'`, a roster's `branch`) is due from its second (level6: 17 s, before the sign at 18.7 s) and arrives the first tick the route is hard; it gives up once the car passes the sign on the easy route. It is placed on the hard route's own arc table, its trackside spread capped at the merge (`RideAhead.until`), and joins the kill count only when it arrives. It stays out of the other waves' windows, so the every-run waves place as before. `maxScore`, the star thresholds and the server's limits count it.
**Consequences:** An easy-route run's best score is under `maxScore` by the wave's points (144 on the gym); three stars there want the V8 way or combos.

## 2026-11-20 — The share menu lives outside the results board (builder, #729)

**Context:** A `FairBoard` cuts its notched ticket corners with a CSS `mask`, which clips everything inside it. The
share menu hangs off the Share plate past the board's edge, so inside the board it was cut in half.
**Decision:** `ShareMenu` portals its menu to `document.body`, `position: fixed` at the viewport point
`popoverPlacement.ts` returns (`{ side, left, top }`), and closes on scroll or resize like it already did on resize.
Any other popover that hangs off a fair board needs the same.
**Consequences:** the menu's DOM no longer sits inside `.share-anchor` / `.results-actions` (the smoke finds it by
`.share-menu`); outside-click checks test the anchor and the menu.

## 2026-11-20 — The HUD's keyline, and the combo tier colours moved to CSS (builder, #730)

**Context:** The HUD now stands on the scene with no panel behind it (`docs/art/PERSONALITY.md` "Over the ride").
A hard cast shadow alone leaves cream letters at under 2:1 against the theme park's pale sky. The combo meter's tier
colours were a table in `ui/theme.ts` (`comboColor`: white, gold, orange, red) outside the house palette.

**Decision:**
- HUD lettering carries a tar keyline: eight zero-blur `text-shadow` copies 1.5 to 2 px out plus the cast shadow
  (`--hud-ink`, `--hud-ink-thin` on `.hud`). Zero blur, so it is a painted outline, not a glow (`scripts/uiTells.mjs`
  agrees). Its contrast is cream on tar, ~15:1, whatever the scene behind.
- Ultra only where a number is ~30 px and up (score, seconds, the combo multiplier); the small counts are heavy
  Big Shoulders, since Ultra's counters close up behind the keyline (a 0 becomes a blob).
- Combo tier colours are CSS on `.hud-combo--tier<n>` (1× cream, 2× and up gilt, a lapsed chain vermilion) and
  `theme.comboColor` / `HUD_COLORS` are gone. They still read the one tier index from `combat/comboTiers.ts`.

**Consequences:** New HUD text uses `var(--hud-ink)` / `var(--hud-ink-thin)`, never a blurred shadow or a panel.

## 2026-11-20 — The ride's big moments are show cards in the house colours, not the level's (builder, #731)

**Context:** The wave banner and its tell were tinted with the level's biome accent and glow; FRENZY glowed red.
`docs/art/PERSONALITY.md` keeps a level's own colour to its level select name plate and the 3D world, and vermilion
for danger and loss.
**Decision:** The wave banner is an oxblood `FairBoard` show card with its name in gilt; its tell (a warning) flashes a
hard vermilion frame round the screen. FRENZY (a reward) is the one gilt card, tar letters, with a hard gilt frame.
Ready / Set / GO! are gilt Ultra with a hard tar outline (so the gold reads against a white cloud), block and shadow.
Every sign arrives with the shared `fair-hook` drop (`src/app/global.css`), none under reduced motion.
**Consequences:** No HUD moment takes the biome accent any more; `biomeTheme` stays for the always-on HUD (#730).

## 2026-11-20 — Inter retired; Big Shoulders is the page's default face (builder, #735)

**Context:** The score card was the last screen drawn in Inter. `html, body, #root` still named Inter as the default, so any element without its own `font-family` (and two canvas textures: the track switch sign and the `?perf=1` panel) fell back to it.
**Decision:** Remove Inter (font file, licence, `@font-face`, ASSETS row). The page's default face is Big Shoulders; the track switch sign and the perf panel use it too. The score card draws in Ultra and Big Shoulders from `FAIR` (`src/ui/theme.ts`), the `--fair-*` colours for canvas code, which `theme.test.ts` pins to `global.css`.
**Consequences:** `uiTells` `defaultSans` is 0, so lint now fails any `'Inter'` or monospace face in `src/`. Don't add Inter back as a "neutral" fallback: an element that needs a face picks Ultra or Big Shoulders (docs/art/PERSONALITY.md "Type").

## 2026-11-20 — Dark sections dim the whole level's light, and the muzzle flash is a real point light (builder, #752)
**Context:** Level 6's Training Area cave rides as a dark section (RIDE-KIT.md). The level has one hemisphere + one sun for everything, and the gym's strip-light pools are shader terms.
**Decision:** `TrackParams.darkSections` (by track t) dims the level's hemisphere, sun, sky reflections and fog while the rider is in one (`DarkSections.tsx`, eased by pure `darkSection.hot.ts`), and publishes the depth as the `DARKNESS` uniform for a level's own shaders (the gym's pools, blacklight fill, glowing holds). The muzzle flash lights enemies with one `pointLight` (decay 0, `flashReach`) that is mounted for the whole level at intensity 0, never added or hidden on a shot: three's light count is part of every lit material's program, so adding it mid-run would recompile every shader outside `ShaderWarmup`. Levels without dark sections mount none of it.
**Consequences:** The whole hall darkens while the rider is in the cave (seen from inside, that reads as the cave). A level 6 lit material shades one more light every frame. Another level's dark section is data plus its own shader response to `DARKNESS`.

## 2026-11-20 — The gym grows to GYM_SCALE 48 and its ride runs at the rider's scale, slower and spread out (builder, #761)

**Context:** Alex found level 6's rebuilt ride dizzying: its view turned at 100–280°/s for seconds and snapped at up
to 900°/s; the comfort gate (`src/track/rideComfort.ts`, #762) failed it. The ride ran at real-coaster speeds in an
80 m hall, and the v2 solver warps time so each beat lands on its second, so scaling the art alone changed nothing.
**Decision:** `GYM_SCALE` 32 → 48 (the hall 3840 units long, everything derived from it; the hall's haze ×1.5). The ride
keeps level 1's gravity and speeds in world units (6.25 m/s² in the hall; 2–7 m/s through the elements, 12 m/s across
the hall, ~14 m/s at the drop's bottom) and is reshaped so its natural, unwarped timing already lands the beats
(solver scales 0.9–1.15): a slow heartline roll over the Flame (~5 s) instead of a zero-g roll, the cave as one loop,
the wall ride on Alaska at x 32 m, a level braking helix into a 2 m/s face-off, a gentler dive, and a slow roll through
the Tree. The Arch's head-chopper moves to the ride home after the run (no time for the detour in 60 s), and the
comfort measure rides a drop track upright, as `seatPose` does.
**Consequences:** Every level passes the comfort gate with no known-over entry. The station moves 10 m north on the
black path; the intro tour's landmark pass moves to the hall's south end. Level 6's spawns still leave the wall ride
and the drop with nothing to shoot (#768).

## 2026-11-20 — The results screen's win and lose cuts are two scores (Sound designer, #792)

**Context:** #792 asked for a results score that differs by stars earned, as two sections of `results.scrim` or its intensity layers. Layers only add over a base that is the whole song, and the intro plays every layer, so a lose cut could only be the win cut with parts missing: same fanfare, same cadence. A new section kind would mean a score-format and compiler change for one screen.
**Decision:** Two score files, `results-win.scrim` (2–3★) and `results-lose.scrim` (0–1★), each its own score slot. `LevelAudio` picks one with the pure `scores/resultsCut.ts` when the results phase starts; both play on the `results` music bus, so the crossfade and the smoke's bus checks are the same as before. Hyphenated ids, because a dotted id means a theme option (`<slot>.<name>`).
**Consequences:** Each cut can have its own fanfare, tempo and cadence. A theme option for the results screen names its cut (`results-win.<name>`). A third cut (a 3★ one) is another file and one line in `resultsCut.ts`.

## 2026-11-20 — Weather pulses: streaks in view space, fog colour unchanged (Builder, #798)

**Context:** The Desert's sandstorm and Antarctica's blizzard (`EnemyWave.weather`) close the fog in and drive streaks across the view for one wave.
**Decision:** The streaks live in view space (placed and moved in the vertex shader, one instanced draw, 0 instances outside the pulse) so they always sweep across the screen whatever way the coaster faces; only fog near / far change, never the fog colour, which stays the sky's `horizon` so the terrain's edge never shows against the dome. The weather sits on its wave beside `isEruption`; the spawner emits `weather:start` with the kind, and the pulse's rise / hold / fade is a particle boost's envelope (`stepBoost`), on game time.
**Consequences:** Streaks don't parallax with the ride; tinting the fog would need the sky dome tinted with it.

## 2026-11-20 — Biome acoustics live in the impulse response, boss cues placed (Sound designer, #802)

**Context:** Each biome's SFX room was `makeIR` with a different length and tone. The issue asked for a pre-delay,
early reflections and a desert slapback per biome, and for the boss's cues to be placed like hits and kills.
**Decision:** The arcade engine builds its room from its own pure `roomImpulse` (`sfxDesign.ts`), seeded per biome,
instead of the score engine's `makeIR` (which the music keeps): the pre-delay is leading silence, the early
reflections and the slap are impulses in the IR, sized as a share of the tail's energy. No delay or filter nodes
were added, so the node and voice counts are unchanged. A placed sound's send is multiplied by `wet` (1 near,
`SPATIAL.farWet` far, `placedSend` caps it at 1). `bossArrival` / `bossHit` / `bossDefeat` dropped 3 dB in
`ARCADE_SOUNDS`: placed, `panGain` gives that back at the centre, so the boss mix holds its level; `boss:spawn` is
now emitted on the boss's first placed frame (not its activation effect) so the event carries where it arrives.
**Consequences:** Convolver normalisation keeps each room's wet energy about the same whatever its early / slap
share, so retuning those changes the room's character, not its loudness. A new biome needs the three new fields
(the `new-world` templates have them); `sfxDesign.test.ts` fails a biome whose room is the same as another's.

## 2026-11-21 — Title PLAY starts a run; `level_start` carries `from` instead of `mode` (Builder, #329)

**Context:** Title PLAY now starts the player's next level straight away (WORLDS opens the level select). The
Marketer needs to know which screen started each run, but Vercel Pro allows at most 2 properties per event and
`level_start` already had `level` and `mode`.
**Decision:** `level_start` is `{ level, from }` with `from` one of `title`, `select`, `results`, `pause`, `daily`.
`daily` stands for any Daily Run start, so it carries everything `mode` did (`from: daily` ⇔ `mode: daily`); a
Daily Run's Replay is `daily`, not `results`. The store keeps `runFrom` per run and a persisted `lastLevel`
(the last campaign level started), which `nextLevelForPlayer` falls back to once every level has a star.
**Consequences:** Dashboards reading `mode` stop getting it from this release (docs/marketing/README.md says so).
Adding a third `level_start` property means dropping one of these two.

## 2026-11-21 — Support towers merged into one mesh; the dust bunny's roll is a morph (builder, #806)

**Context:** Level 6's ride shot drew 136 against its 130 budget after the bigger gym (#761). At 10 s about 40
dust bunnies are on screen, each two meshes (the rolling fluff, the eyes kept on its front), and every level's
support towers were one `InstancedMesh` per height bucket (8 draws; DECISIONS "one InstancedMesh per height bucket").
**Decision:** `buildTowersGeometry` (`src/track/supportTowers.ts`) merges every placed tower, its bucket's geometry
turned and moved (its `aThick` turned with it), into one mesh: one draw, the same triangles. The dust bunny is one
mesh, `DUST_BUNNY_GEO`: its fluff rolls about x by two relative morph targets (`dustBunnyRoll`: weights cos − 1 and
sin), its eyes have none, and an `aGloss` attribute keeps the eyes' roughness and metalness in `DUST_BUNNY_MAT`.
`ShaderWarmup` compiles the morph variants of its paint and of the hit flash.
**Consequences:** Level 6's ride shot 136 → 94 draws (objects 123 → 78), no new programs after the warm-up; every
level with towers draws 7 fewer. The towers are no longer culled per bucket (they rarely were: a bucket spans the
ride). Budgets unchanged.

## 2026-11-21 — The gamepad drives the mouse's aim and the keyboard's keys, not its own paths (Builder, #819)

**Context:** #819 adds controller play. Combat, the crosshair and every screen already answer the mouse (`pointerInput`) and the keyboard (each screen's `keydown` handler, the pause menu's and level grid's arrow rules).
**Decision:** `gamepadInput.ts` writes the right stick's cursor and RT into `pointerInput`'s shared state (`gamepadAim` / `gamepadTrigger`, as a mouse: whichever moved last owns the aim), calls the store for Start (pause / resume, the Escape key's actions), and sends synthetic `keydown`s for the menus: B is Escape, the d-pad / left stick are the arrow keys, A clicks the focused control (a synthetic Enter doesn't activate a button) or sends Enter. An arrow no screen handles (not default-prevented) moves focus to the next / previous control in the open dialog, as Tab would. B on the title does nothing unless its Settings dialog is open, because Escape there opens the worlds.
**Consequences:** A screen's keyboard behaviour is its gamepad behaviour: a new screen gets controller support by handling Escape / arrows / Enter, with no gamepad code. Range sliders in Settings can be focused but not adjusted by the pad (synthetic arrows have no default action); countdown skipping (#818's file) is a follow-up. The poll runs only while a pad is connected.

## 2026-11-21 — A nightly part that production redeployed under is inconclusive, not re-run (builder, #822)

**Context:** The nightly full smoke runs against https://scoaster.com around 15:00Z, when QA approvals merge and
deploy. Vercel deploys atomically, so the old build's hashed chunks vanish mid-run and a part fails on a stale lazy
chunk (run 44759142920: `Failed to fetch dynamically imported module …/engine--LMLsimo.js`) with no regression.
**Decision:** With `--url` the smoke fingerprints `index.html` (entry script + modulepreloads) at the start and again
when the run fails or throws. If it changed, the part is **inconclusive** (exit 3): its failed checks are marked
`inconclusive`, a `build` check says `production redeployed mid-run (A → B): no single build tested`, the `nightly`
job stays green with a warning, and `prod-alert.cjs` neither opens nor closes `agent:prod-broken`. Chosen over a
re-run because one part already takes most of its 60 min cap, so a re-run in the same job would hit it; the next
nightly (or a manual dispatch) is the fresh test of the new build. A failure on an unchanged or unreadable fingerprint
stays red as before, and any other part's real failure still makes the whole verdict red.
**Consequences:** A nightly that races a deploy confirms nothing; a fix waiting on a green nightly waits one more day
(or a dispatched run). No retries or timeouts were added.

## 2026-11-21 — A deploy mid-session reloads the page, once, between runs (Builder, #823)

**Context:** Vercel deploys are atomic, so a tab opened before a deploy loses the old build's hashed lazy chunks; the
game cached the failed import and played the session with no SFX or music. Skew Protection is a paid feature.
**Decision:** Lazy chunks load through `core/staleBuild.ts` `lazyChunk`, which forgets a failure. A failed import (or
Vite's `vite:preloadError`) makes `app/staleReload.ts` fetch the page again (same origin, `no-store`, at most every
30 s) and compare its module entry script with the running one: only a different entry counts as a new build, so an
outage or offline tab never reloads. The page reloads on the title or level select, or as the player leaves results
(never mid-run, never with initials open; the online submission goes first with `keepalive`), at most once per session
(a sessionStorage guard; no storage, no reload).
**Consequences:** Don't add a bare `import()` that memoises its promise: use `lazyChunk`. A player who taps Replay or
Next on results after a deploy lands on the title of the new build instead.

## 2026-11-21 — Photo mode: the camera hands over, the PNG comes from the composer's frame (Builder, #828)

**Context:** Photo mode orbits the paused ride's camera and saves a PNG of the composited frame. The canvas has no
`preserveDrawingBuffer`, and the EffectComposer renders in a priority-1 `useFrame`.
**Decision:** CoasterCamera returns early while the store's `photo` is on and `track/PhotoCamera.tsx` writes the camera;
the ride's own state is never touched, so Back restores the seat exactly on CoasterCamera's next frame (the smoke checks
the pose to 1e-4). Save is answered by a priority-2 `useFrame` (after the composer, same rAF task) calling
`gl.domElement.toBlob`. The photo UI is a lazy chunk; its pure helpers import `PlacementBounds` as a type only so
`spawnPlacement` doesn't follow them out of the level chunk.
**Consequences:** Photo mode costs ~2.7 KB gz of total JS (0.44 KB startup, 1.1 KB the lazy `PhotoMode` chunk, the rest
the level chunk), which needs a `jsTotalGzipKB` raise: `main` sits at 629.05 KB (the whale, #796, already merged). The Director raised it 630 → 633 on this branch (entry `2026-11-21-828-total-js-633.md`).
Anything else that must run after the composer's render uses a `useFrame` priority above 1.

## 2026-11-21 — Total JS 630 → 633 KB gz for photo mode (Director, #828)

**Context:** Photo mode (#828, PR #831) adds ~2.7 KB gz of total JS (0.44 KB startup, the rest lazy). `main` is at
629.05 / 630 KB after #816's cut and the whale (#796). The earlier request, #809 (630 → 636), was opened on a
`claude/*` branch that auto-merge never takes, and is closed in favour of this.
**Decision:** `jsTotalGzipKB` 630 → 633, the smallest raise that fits photo mode with ~0.2 KB to spare. `startupJsGzipKB`
(435) and `jsLargestChunkGzipKB` (260) are unchanged. A player-facing M3 feature at 0.4 % of the bundle is worth it;
a blanket 636 is not.
**Consequences:** The next PR that needs total JS cuts code first (as #816 did) before asking for more; the Director
weighs any further raise against a cut.

## 2026-11-21 — Night Ride is a whole second atmosphere, keyed by biome (builder, #829)

**Context:** The Night Ride needed a darker sky, lights, fog and grade, lit props and enemies that still read, with
the day look untouched and no new lights or draw calls.
**Decision:** A night preset is a complete `AtmosphereConfig` in `levels/environments/nightPreset.ts`
(`NIGHT_ATMOSPHERES`, keyed by biome), not a set of offsets on the day one. `atmosphereFor(biome, runVariant)` is the
one switch: every reader of the atmosphere (dome, env bake, lights, `combineFog`'s base, the post grade) follows it.
Two optional fields carry the rest: `lampGlow` (props' emissive, through their existing materials) and
`enemyRimLift` (scales every enemy rim uniform scene-wide via `enemyRim.ts` `setRimLift`, reset to 1 when the
environment unmounts). The run option `runVariant` is not persisted, scores and stars stay one board per level, and a
daily is always by day.
**Consequences:** A level gets a Night Ride by adding its biome's preset (`nightPreset.test.ts` covers each entry);
two levels sharing a biome would share it. Anything that reads `ATMOSPHERES[biome]` directly during a run (the
turntable stage, the Kraken's foam fog) stays on the day values; new run-time readers should use `atmosphereFor`.

## 2026-11-21 — Build target: mid-2021 browsers instead of Vite's default floor (Builder, #834)

**Context:** The track radar (#834) adds ~1.2 KB gz of JS and `main` was at 632.69 / 633 KB gz total, with the #828 entry
asking the next PR to cut before asking for more. Vite 6's default `build.target` (es2020, Chrome 87, Edge 88, Firefox 78,
Safari 14) makes esbuild rewrite every `?.` as `a == null ? void 0 : a.b` (for a V8 bug before Chrome 91) and lower class
fields with helpers (Firefox 78, Safari 14), across the whole bundle.
**Decision:** `build.target` in `vite.config.ts` is `['es2020', 'chrome91', 'edge91', 'firefox90', 'safari15']` (mid-2021
browsers). Total JS drops ~1.7 KB gz (632.21 KB with the radar in), the startup JS a little too. No budget is raised.
**Consequences:** Chrome/Edge 87–90, Firefox 78–89 and Safari 14 are no longer guaranteed to run the game: in late 2026
these are a vanishing share, and the game already needs WebGL 2. Don't put the default target back without a budget for
the bytes it costs.

## 2026-11-22 — Aerial fog patches three's fog chunks once, globally (Builder, #836)

**Context:** The fog should take on the sky in the view direction (warmer towards the sun, the zenith's blue away).
Many materials already carry an `onBeforeCompile` patch, so a per-material patch would mean touching every one.
**Decision:** `src/levels/environments/shared/aerialFog.ts` `installAerialFog()` appends to `ShaderChunk.fog_*`
and adds three uniforms to every fogged `ShaderLib` shader and `UniformsLib.fog`. `GameCanvas` calls it at module
load, before any program compiles (three caches a built-in material's program by its parameters, not its source).
The uniform values are plain `{x, y, z[, w]}` objects, which `UniformsUtils.clone` passes by reference, so one write a
frame (`BiomeEnvironment`, damped by `sceneFog.ts` `aerialDamp` while a dark section, the eruption or a weather pulse
closes the fog) reaches every material. Strength 0 (the default, the title, the gym, Night Ride, the dev pages that
never install it) is three's own fog exactly.
**Consequences:** Never swap those values for `Vector3`s (each material would get its own copy and the tint would
freeze at its first value). Custom fog code that wants the tint calls `aerialFogColorGlsl()` (the track's haze, the
ocean); shaders with their own fog maths (smoke, flame, contact shadows, enemies) stay flat.

## 2026-11-22 — Total JS 633 → 634 KB gz for colour-blind safe enemies (Director, #840)

**Context:** `main` measures 632.98 / 633 KB gz total JS after photo mode (#828). PR #839 (#838, colour-blind safe
enemy palettes, an accessibility item from the VISION.md backlog) adds ~70 bytes gz (a shared `WATER_COLOURS` table and
less compressible hex colours) and lands at 633.05 KB.
**Decision:** `jsTotalGzipKB` 633 → 634. Asking an accessibility fix to find 70 bytes of cuts costs a builder session for
0.01 % of the bundle; 1 KB leaves ~0.9 KB of room for small fixes. `startupJsGzipKB` (435) and `jsLargestChunkGzipKB`
(260) are unchanged.
**Consequences:** The 2026-11-21 rule stands for anything bigger: a PR adding more than ~0.5 KB gz total JS cuts code
first (as #816 did) before asking for a raise, and the Director weighs every raise against a cut.

## 2026-11-22 — The throttled pass is an extra nightly part, and the nightly gates programs after warm-up (Builder, #539)

**Context:** Slow machines hitch where CI runners don't, and a shader compiled after `ShaderWarmup` is a mid-ride freeze
on a slow driver (#536 / #596). PR shards need a Director-set `smokeSeconds` budget each, and a red nightly part opens a P1.
**Decision:** `e2e/shards.mjs` `NIGHTLY_PARTS.slow` reruns level1 and level3's ride + results under `--cpu-throttle 4`
(the part sets the rate, so prod-smoke.yml's one smoke command stays generic). It is marked `extra`: not counted in the
"parts make the full run once" check, only held to be a subset of it. It shares the other parts' 60 min cap and needs no
`smokeSeconds` entry (two levels; CI rides one level in ~3 min unthrottled). `slow` and `pacing` set `gatePrograms`:
a level with `programs after warm-up` > 0 fails there; PR shards keep reporting the count only. Frame numbers go to
`throttle.json` and fail nothing until a few nightlies give a CI baseline (follow-up issue).
**Consequences:** A new material whose shader the warm-up misses turns the nightly red (P1) within a day, on `pacing`
for any level. Move the gate onto PR shards only with a Director decision on their time.

## 2026-11-22 — Enemy readability bar: OKLab ΔE under colour-vision deficiency replaces "ΔE ≥ ~15" (Builder, #838)

**Context:** The 2026-10-19 enemy readability rule asked for base colours "ΔE ≥ ~15 from the biome's terrain ramp", unmeasured and silent on colour blindness. Several pairs (the golden balloon vs the lime and yellow balloons, the dust bunny vs the climbers' shirts) were near-identical to a deuteranope or protanope.
**Decision:** Every enemy's read colours (its main paints, glow and rim band; `enemyPalette.ts`) keep `MIN_DELTA_E` = 0.1 OKLab (five JNDs) under deuteranopia and normal vision and `MIN_DELTA_E_PROTAN` = 0.07 under protanopia (Machado 2009 simulation) from its biome's sky, ground, sea or walls; gym targets also from the climbers, and the golden balloon from every plain balloon. `src/entities/enemies/colourVision.ts` holds the bar and why; `enemyColourVision.test.ts` enforces it and fails for any `EnemyType` (except the bystander `climber`) it doesn't check. This replaces the ΔE 15 rule; the `withRim()` rule stands.
**Consequences:** A new enemy, hand-made or from `new-world`, adds its read colours to `enemyPalette.ts` and an entry to the test, or the test goes red. A repaint that fails is fixed by the smallest OKLab shift (lightness, then chroma) in the same colour family.

## 2026-11-22 — `jsTotalGzipKB` 634 → 635, `startupJsGzipKB` 435 → 436 for ghost replay (Director, #845)

**Context:** Ghost replay (#844, PR #846: recorder, codec, HUD ring, Settings toggle) adds ~0.9 KB gzipped and lands at 634.12 KB total / 435.17 KB startup, over both budgets by 0.1–0.2 KB after the builder's trims; further cuts move the gzip sum by noise. The recorder runs inside the ride (`GameTimer`) and the store saves the ghost with the best score, so it sits in the startup graph like the rest of the HUD.
**Decision:** Raise both by 1 KB, the smallest round step that fits. Startup JS is still under the 440 it had before Tone's removal; first paint is held by the poster (#376), not by this byte count. Total has now been raised three times in two days (630 → 633 → 634 → 635) for small features.
**Consequences:** About 0.8 KB of room on each. The next feature that would cross either budget brings its own trim or moves code into the lazy level chunk (`LevelScene.tsx`) instead of asking for another raise; Monday's plan should look for a startup-JS cut rather than keep stepping these up.

## 2026-11-23 — The Daily Run's World board: same table, no initials entry (Builder, #854)

**Context:** The Daily Run competed only with the player's own record. #854 asked for a per-day World board on the existing leaderboard API, with no new service.
**Decision:** Daily rows live in `scores` with a nullable `day` (`0004_daily_board.sql`); every campaign query filters `day is null`, and retries without it while the column is missing, so the campaign board never depends on Alex running the migration (daily calls 503 until he does). The server takes a daily score only for today or yesterday on its own UTC clock (a run started before midnight still counts) and only on that day's `dailyLevel`, mirrored in `api/_lib/daily.ts` because `api/` can't import `src/`. The daily results screen opens no initials entry: a new best of the day goes up at once under the player's last initials, any other run just fetches the day's board.
**Consequences:** A player who never signed a campaign board shows as `AAA` on the daily board. An initials entry for dailies would need a local daily board to edit in; it is a possible follow-up, not a fix. Changing `DAILY_LEVELS` or the rotation means changing `api/_lib/daily.ts` too (`daily.test.ts` fails until both agree).

## 2026-11-23 — Neon Metropolis: every tower is one instanced unit box, windows in the shader (Builder, #323)

**Context:** The city needs a few hundred towers with lit windows near the track and a skyline ring, inside the
VISION per-frame bar, and a first v2 ride on a trig curve.
**Decision:** Every tower (and the skyline, and the hero tower's tiers) is an instance of one axis-aligned unit box,
scaled per instance; `cityShaders.ts` draws the windows from the fragment's world position and the instance's
translation (a per-tower seed, base and top), so there is no window geometry and one program. Windows fade to the
facade's average glow once a cell is a few pixels (`fwidth`), so the far towers don't shimmer. The asphalt paints the
same `STREET_GRID` the layout keeps the towers inside. All neon is one merged vertex-coloured `MeshBasicMaterial` mesh
burning past white so the bloom takes it. The ride is `ride: 'v2'` on level1's curve with a station launch at the crest
and `crawl` / `drag` set so gravity alone never stalls it (no beats needed).
**Consequences:** Towers must stay unrotated boxes (the shader reads the face from the object normal); a rotated or
non-box tower needs its own material. Neon flicker, the elevated highway, traffic and the boss are follow-ups.

## 2026-11-23 — Ten worlds before the first post; M4 is "Ten worlds, every ride a thrill" (Director, #610, #703)

**Context:** Alex answered the Marketer's first-post question on 18 Nov (#610): "until the game is AAA.
We need 10 levels at the highest degree." On 19 Nov he rode the gym and asked for every ride to be "way
more fun" (#703, `docs/RIDE-KIT.md`). Week 5 also emptied the idea backlog (17 of 17 shipped or filed).
**Decision:** No public post until the game has ten levels at the quality bar. M4 (GitHub milestone 3, due
8 Jan) is four new worlds through the level kit and the ride kit (7 Neon Metropolis, 8 Jungle Ruins, then
9 and 10 from `docs/LEVEL-KIT.md`'s ranking) and levels 1–5 rebuilt as ride-kit storyboards. A new world
is built with the ride kit from its first slice; one world is scaffolded at a time (the next waits on the
previous slice) so the registries don't conflict. The Marketer keeps measuring and preparing, not posting.
**Consequences:** VISION v6. Night Ride variants don't count toward the ten. The share of the week that
goes to new content rises; the bundle grows with each world, so worlds load in their own chunks (#862).

## 2026-11-23 — Total JS 635 → 665 KB gz for worlds 7 and 8 (Director, #862)

**Context:** Total JS sat exactly at its ceiling after five +1 KB raises in four days; levels 7 and 8
each add a biome, enemies and a boss (~10–15 KB gz each, level 6 added about that).
**Decision:** `jsTotalGzipKB` 665 (still under VISION's 700 ceiling). `startupJsGzipKB` stays 436 and
#861 must lower it by 20+ KB; worlds never add to startup. Per-feature +1 raises stop: a feature that
crosses a budget first takes the bytes back elsewhere (the startup diet, lazy screens).
**Consequences:** the next raise comes with world 9 and is judged against #862's per-world chunks.

## 2026-11-23 — Startup JS 436 → 390 KB gz: lazy screens and framer-motion's `m` (Builder, #861)

**Context:** Startup JS sat at its 436 KB gz budget after five +1 KB raises in four days. framer-motion's full `motion`
component (its whole animation engine) and every screen past the title (level select, Settings, HUD, countdown, pause,
results with its share / score card / leaderboard) were in the entry chunk.
**Decision:** UI code uses framer-motion's `m.*` under `<LazyMotion features={…} strict>` (App.tsx); the features
(`domAnimation`) are a lazy chunk fetched as App mounts. Level select + Settings and the run's screens are two lazy
chunks (`app/lazyScreens.tsx`), preloaded when the title is idle after the level chunk; the loading screen waits for
the run's. `startupJsGzipKB` lowered to 392 (the new 390 + 2).
**Consequences:** Writing `motion.div` throws at runtime (`strict`): use `m.div`. A new screen the title doesn't show
belongs in `menuScreens.ts` or `playScreens.ts`, not as a static import in App. A screen whose chunk fails to load
goes back to the title (Settings closes), where `staleReload.ts` reloads the page (#823, #888). three's chunk (173 KB) is
`three.core` + `three.module` with no `examples/jsm` addon in it: nothing more to tree-shake there short of a renderer swap.

## 2026-11-23 — One lazy chunk per world, fetched by the level core (Builder, #862)

**Context:** Every level's biome, enemies and boss sat in the one `LevelScene` chunk (158 KB gz), and ten worlds (#610) would push it toward the 260 KB largest-chunk budget.
**Decision:** Each biome has `biomes/<biome>/world.ts` (its biome, the enemies its levels spawn, its boss), a chunk of its own (`world-<biome>-*.js`) listed in `WORLD_CHUNKS` (`levels/environments/worlds.ts`). Only the level core imports `worlds.ts`: the world `import()`s then sit inside the core chunk, so Rollup keeps whatever a world shares with the core in the core instead of splitting it into shared chunks (with the imports in the startup code it made ~15 small chunks and pulled `terrainNoise` into startup). The loading screen fetches the world as soon as the core is in; `LevelScene` suspends on it. The all-biome registries (`biomeRegistry.ts`, `enemyComponents.ts`, `bossComponents.ts`) stay for tests and the turntable only, and `worlds.test.ts` fails a game module that imports one. The enemies' shared assets (`SharedEnemyAssets.ts`, `bossAssets.ts`) stay in the core, so `ShaderWarmup` still compiles every enemy and boss material.
**Consequences:** A run loads core 95 + its world 8–24 KB gz (was 158). Total JS +14 KB gz from code no longer shared in one chunk. A new world lands in its own chunk via `npm run new-world`; a new enemy or boss goes in its world's `world.ts`.

## 2026-11-23 — Generated ride data is rounded to fit the startup JS budget (builder, #863)

**Context:** The level registry is startup JS, so ride-kit levels ship their tracks as generated plain numbers (`gymLevel.ts`, `parkLevel.ts`). Level 1's v2 ride did not fit the 436 KB gz startup budget at full precision.
**Decision:** (Superseded in part: level 6's precision is the #866 entry's, 0.01 units, and both generators are now `gen-ride-levels.mjs`, #890.) `gen-park-level.mjs` rounds level 1's control points to whole world units (delta-encoded); `gen-gym-level.mjs` writes level 6's numbers to 6 significant digits (under 0.01 units in the hall). Ride tests check the shipped (rounded) track, not only the authored one, so rounding can't quietly break a drop angle or a clearance.
**Consequences:** Every new v2 level hits the same pressure. The lasting fix is to load each level's track from its lazy chunk and keep only level 1's eager for the title; until then, a ride test against `getLevelConfig(id).track` is required for anything the rounding could move.

## 2026-11-23 — Dark sections take a `look`; level 6's ride data packed harder for level 4's (builder, #866)

**Context:** Level 4's ice cave is a dark section, but the gym's blacklight look (light almost out, violet) would hide the white snowmen inside it. Level 4's ride as generated numbers also put the startup JS 0.8 KB over its 436 KB budget.
**Decision:** `DarkSectionSpec.look` names a row in `DarkSections.tsx`'s table of looks: `blacklight` (default) or `ice` (45% of the light kept, a blue hemisphere). A new look is a new row, not a new component. For the budget, the generator (`gen-gym-level.mjs` then, `gen-ride-levels.mjs` since #890) writes level 6's control points to 0.01 world units and its ups to 4 decimals (float dust to 0) instead of 6 significant digits each, which saves ~1.4 KB gz; `gymLevel.test.ts` and the gym's ride tests check the shipped numbers.
**Consequences:** Startup JS is back at ~435.4 KB. The next kit ride (levels 2, 3, 5) will not fit without the lasting fix from #863's entry: load each level's track from its world chunk and keep only level 1's eager for the title.

## 2026-11-23 — The Inferno ride's holes in the volcano are cut by the rock's shader, not the mesh (builder, #867)

**Context:** Level 5's v2 ride enters the volcano through its flank, falls on a drop track inside the hollow cone and leaves through a second hole. The cone is one procedural mesh (`buildVolcanoRock`) shared with its lava streaks and glow.
**Decision:** `Volcano.tsx` discards fragments within `CONE_HOLE.radius` of each crossing (`volcanoGeometry.ts` `coneCrossings`, fed the track by `volcanic/Features.tsx`) and draws the rock two-sided so the inside of the cone reads. One extra program (`terrain-glow-holes`), warmed like the rest (programs after warm-up +0). Cutting the mesh would have meant re-triangulating round each hole and re-deriving the streaks on the cut surface for a hole the rider sees for about a second.
**Consequences:** The holes are round and soft-edged rather than framed; at most four. A ride that passes through other landmarks can reuse the same cut. The track inside the cone is checked by `infernoTrack.test.ts`, not by a mesh clearance test.

## 2026-11-23 — No Share in the portal build; a Daily Run's share is level `daily` (Builder, #875)

**Context:** The portal zip (`build:portal`, itch.io / Newgrounds / CrazyGames) shipped the results Share button, whose
line links to `https://scoaster.com/go/share`: it sends the portal's players off the host (CrazyGames limits outbound
links) and mixes portal shares into the site's `/go/share` attribution (#254). Daily Run shares sent the campaign line
and an indistinguishable `share` event (#268), and the event is capped at 2 properties.
**Decision:** Portal builds hide Share (`__PORTAL_BUILD__`, from `mode === 'portal'` in `vite.config.ts`); `smoke:portal`'s
results step fails if it shows. A Daily Run's share line names its date, and its `share` event sends `level: 'daily'`
(as `level_start` sends `from: 'daily'`): the day's level follows from the date (`src/levels/daily.ts` `dailyLevel`).
**Consequences:** No share traffic from portals until a portal-safe share (no outbound link) is wanted; a daily share no
longer names its level in the event, so per-level share counts are campaign-only from 2026-11-24.

## 2026-11-23 — Night Rides for the Desert and the Ocean: night-only props mount, the moon doesn't flare (builder, #880)

**Context:** #880 gives levels 2 and 3 a Night Ride through `NIGHT_ATMOSPHERES` (#829). The desert's lit props are
new (torches on the Pyramid), and its `SunFlare` would flare and streak off the moon in the sun slot.
**Decision:** A night-only prop mounts only when the atmosphere's `lampGlow` is above 0 (the Pyramid's `Torches`, one
instanced draw), so the day's scene, draw calls and programs are untouched; the warm-up compiles it on a night run
because it is in the scene from the first frame. The desert's `SunFlare` is not mounted at night. The ocean needs no
new prop: its jellyfish already have emissive cores, the rim lift makes their bells glow, and the water's sun glint
under a lowered moon is the moon path. The smoke's nightly `night` step runs on every level in `STEP_LEVELS.night`
and reports programs after warm-up.
**Consequences:** The nightly `deep` part rides two more Night Rides (~40 s each). Levels 4–6 follow the same way:
a preset, their own lamps through `lampGlow`, and their id in `STEP_LEVELS.night`.

## 2026-11-23 — A failed lazy chunk recovers by reload, not by retry (Builder, #888)

**Context:** Chromium keeps a failed dynamic `import()` failed for the page's life, so `importWithRetry` (#823) never
reached the network: one dropped request for the level chunk at startup made every PLAY fail back to the title until a
reload. Importing a cache-busted URL (`?retry=1`) does reach the network but is no fix: Rollup reads a shared chunk's
exports under mangled names (`import(x).then(n => n.f1)`), and the world and boss chunks import the level chunk by its
own URL, so they would still fail (tried, #888: `forgetWorldFailures is not a function`).
**Decision:** `importWithRetry` is gone. Any chunk failure (not only a new build) makes `app/staleReload.ts` fetch the
page; if it still serves the game it reloads at a safe moment (title, level select, leaving results), once per session.
**Consequences:** a same-build network blip now costs one reload instead of a dead PLAY button. Don't bring back
same-URL retries or cache-busted imports; the smoke's `chunkRetry` step checks the reload.

## 2026-11-23 — One format for generated ride data (builder, #890)

**Context:** Two generators wrote ride data in two formats, each file carrying its own decoder: level 6's absolute flat lists to
0.01 units, the kit rides' whole-unit steps. Every new ride-kit level would have added a copy.
**Decision:** `src/levels/rideData.ts` is the one pure pack / unpack / rounding module; `scripts/gen-ride-levels.mjs [levelId…]`
is the one generator, a `RIDES` row per level with its precision (`{ position, up }` decimals). Positions are stored as whole-number
steps in units of 10^-position, so level 6 moved to steps too (0.01 units, as before): ~1.4 KB gz less startup JS. Rounding is
`Math.round(v * 10^d) / 10^d` (not `toFixed`), which moved a few of level 6's points by 0.01 at a half.
**Consequences:** A new generated ride is a `RIDES` row and a `rideLevels.test.ts` row. The precision rules of the #863 entry stand.

## 2026-11-23 — Pacing counts what the rider can shoot, played as a player; budgets re-measured (Alex's session, #925)

**Context:** Alex's playtest of level 6 (23 Nov) found 9 s and 16 s stretches with nothing to shoot and the Medusa on screen
for 2 s, on a ride every gate passed. The `pacing` step counted every live enemy whose centre projected into the viewport
(no occlusion, no size limit) on an unfired run, so enemies behind walls, specks across the hall and the leftovers of earlier
waves all counted.

**Decision:** The `pacing` step counts `__SC_TEST__.sight()` (in view, at least `MIN_ENEMY_PX`, a clear line from the camera)
on a run played as a player (`PLAYER_HITS_PER_SECOND`, 3 hits a game second on the nearest shootable targets, on the game
clock, every hit through `processHit`: the shot has its look but no colliding bullet, whose fire interval runs on wall-clock time), and fails a level whose boss is shootable less than its `pacing.bossFramedShare` of the fight. Each level's `pacing`
budget was re-set from its first CI run under the new count (seed 1337) by Alex's session, so nothing gets worse: levels 1–5
on what they measure (#937 has the targets, 3 s / 10% / boss 60%), level 6 on what it measures with its boss floor on the target, `knownOver: "#926"` with `knownOverOnly: "boss"`. Every
PR that changes a ride, its waves, a boss or a level's effects also runs `npm run review` and posts its sheet.

**Consequences:** A pacing number from before #925 is not comparable with one after it. Lowering a level's ceilings toward
the targets, or removing level 6's `knownOver`, is part of the issue that fixes it, not a budget raise. Don't go back to counting projected centres or to an unfired run: both
pass rides a player finds empty.

## 2026-11-24 — Neon Metropolis: traffic as light rods on lane runs, signs animated per vertex (Builder, #324)

**Context:** The city needed traffic and animated signage inside `scene.level7` (147k triangles of 195k at the ride
sample before this), with no per-frame allocation and no collision with towers or the coaster's supports.
**Decision:** Each car is a dark box run through by one light rod reaching 18 units past both ends (white ahead, red
behind): at ride distance a lone box light was a speck, the rod reads as a headlight / tail-light streak. 32 triangles a
car, 863 cars at high quality (~28k triangles), thinned by `particleScale` through the instance count (the cars are
shuffled, so any prefix spreads evenly). Lanes are cut into runs that stop 10 units short of every tower footprint and 44
units from the track's ground projection (where its support towers stand) instead of planning around the supports
themselves (`planTowers` needs the curve and dimensions the biome never sees); a car sinks into the road over a run's
last 26 units and rises at its start. The CPU writes the yaw-only matrices straight into the instance array
(`traffic.hot.ts`) rather than a vertex-shader traffic, so the pure poses are unit-tested against `yawScaleMatrix`.
Signs take their pattern (steady, chase, blink, flicker) from a hash of their index, so the seeded city layout is
unchanged; the neon material reads it from a per-vertex `aNeon` attribute and one shared time uniform.
**Consequences:** No car crosses under the track: the streets go dark for ~90 units where the ride passes over. The
elevated highway (and its traffic) is still a follow-up.

## 2026-11-24 — The explosion pool has 10 slots, sized by the busiest boss defeat (builder, #909)

**Context:** The boss-defeat confetti (#907) takes 4 slots of the shared `ParticleExplosion` pool. The Magma Titan's defeat adds its crown's part burst and 4 break bursts: 9 live explosions, and the 8-slot pool recycled the crown's burst early.
**Decision:** `DEATH_SLOTS` is 10: the worst boss defeat (last part + confetti + the boss's own defeat bursts) plus one slot for a kill alongside. `deathStyles.test.ts` adds that up per boss from `TITAN_BREAK_POINTS` and `MEDUSA_DEFEAT_BURST_YS`, so a boss that bursts more fails the test rather than cutting its effects short.
**Consequences:** The pool's two InstancedMeshes (`death-glow`, `death-chunks`) hold all 10 slots but draw only up to the highest live one (`drawnSlots`; `pickDeathSlot` fills the lowest free slot first), so an idle pool draws 1 slot (~1k triangles) instead of all of them at zero scale. That cut level 6's scene count from 195,090 to 186,018 (budget 195,000), where 10 always-drawn slots had put it over. No extra draw calls. A boss given new defeat bursts must add them to the test's table.

## 2026-11-24 — Budgets raised for four finished PRs, ride data to be paid back; early boss wins end the run (Director, #895, #903, #955, #937)

**Context:** Four finished PRs were blocked on budgets alone: the desert ride (#892, +0.85 KB gz startup), the ocean ride (#893, +0.9 KB and 95 draws at level 3's ride shot against 89), medals (#904, ~+1.7 KB) and the on-ride photo (#887, ~+2 KB). The #861 diet set `startupJsGzipKB` to 392 the day before and `main` already measures 391.5. Level 1's pacing fix (#956) puts balloon rings up the lift hill, where the 10 s ride shot used to see an empty sky: 169 draws against 101; mid-run level 1 already draws that many.
**Decision:** `startupJsGzipKB` 392 → 398 and `jsTotalGzipKB` 665 → 672, temporarily: #960 (P1) moves every ride's generated track data except level 1's out of the startup JS (~10 KB gz with the desert and ocean) and lowers the startup budget back to at most 392. `scene.level1.drawCalls` 101 → 200 (169 + ~20%, still under the VISION bar of 250); `scene.level3.drawCalls` 89 → 98 (95 measured, the new pieces are 2 draws). For #937's open question: when the boss falls and nothing is left to shoot or still to come, the run ends after the defeat's sting (#961), with no time bonus, so scores and stars don't change.
**Consequences:** The next feature that needs startup JS waits for #960, not for another raise. Balloons are a draw call or more each; if level 1's ride shot creeps toward 200, instance them rather than raise again.

## 2026-11-23 — The Desert ride's frame faces the Pyramid; its scorpions come in two packs (Builder, #864)

**Context:** Level 2's v2 ride runs straight at the Pyramid, drops at its foot and rides a passage through tier 1, so the
ride, the passage and the Pyramid have to share one axis. The Pyramid stood axis-aligned at (2000, −1600), off any line
from the middle of the level. With the old wandering curve gone, the straight run to the lift also put all thirty
scorpions of the opening wave in one view: the ride step drew 163 calls against level 2's `scene` budget of 135.

**Decision:** The ride is authored in its own frame, +x from the middle of the level toward the Pyramid
(`landmarks.ts` `RIDE_FRAME`, `PYRAMID.yaw = atan2(1600, 2000)`), and turned into the world; the Pyramid group, its
contact shadow and the canyon's mesas turn with it. `desertLevel.ts` ships the points in that frame (straights repeat
there, so they gzip smaller) and turns them on load. The opening wave is split into two scorpion packs, 12 at GO and 18
at 11 s on the sand before the door, rather than raising the budget: the ride step (at 10 s, with the crow V below in
view) then draws 127.

**Consequences:** Anything placed relative to the ride (the passage, the canyon) is written in the ride's frame and
mapped with `rideFrameToWorld`. Level 2's roster has five waves; `maxScore` is unchanged. The climb's crest (9–10 s) is
pitched at the sky with no scorpion in view, so nine of the 78 crows come as their own V at 5 s, over the crest
(#925's line-of-sight pacing gate; `spawnPlacement.test.ts` #494 counts the packs and that V together, every second).

## 2026-11-23 — Level 3's ride: no U-turns after the corkscrew, the whale moved to the first drop (builder, #865)

**Context:** Level 3's v2 ride (`oceanTrack.ts`) first ended in a 1.5-turn helix and a hairpin into the station. With those, only ~81% of its trackside sharks and jellyfish were in front of the rider on their approach (`spawnPlacement.test.ts` wants over 85%). At 30 s the corkscrew runs north into the lagoon's northern mountains, so the whale breach (#793) had land in its sightline whatever its lead or aim.
**Decision:** The finale is a quarter helix (hand -1) north, passing under the first lift, then west along the north shore and round the station's west end. The lap turns 360° in all. The whale breaches down the south channel as the car crawls south along the first lift's crest (`startSeconds` 11, mid ~12.4 s). `whaleBreach.test.ts` now pins its middle to 10–14 s instead of 29–33 s; the issue asked for it to be re-timed onto the new route.
**Consequences:** A compact lap's in-front share drops by a few points with each U-turn it makes (a hairpin or a half helix). Ocean's open sightlines run south from the lagoon, so a later re-route has to keep a stretch facing that way. Two budgets need the Director. The generated level data adds ~0.9 KB gz to the startup JS (435.9 → 436.8 KB against 436). Level 3's ride shot at 10 s draws 96 against a `scene.drawCalls` ceiling of 89: the same build on the old route draws 78 with 11 enemies on screen, the new one 95 with 16, as the car climbs the first lift and looks over the whole lagoon (the glass tube is one draw, the arch one). Asked: `startupJsGzipKB` 437 and `scene.level3.drawCalls` 98, or lazy-loaded tracks as #863's entry proposes.

**Addendum (2026-11-24):** The pacing review measured the Kraken shootable only 25% of its fight on that finale (floor 35%): each turn made it sink and rise again behind the rider, and west along the north shore the hills hid it. The crest of the second lift now runs on east for 10 s, slowly down across the open lagoon facing the Kraken and under the first drop's crest, before the quarter helix north. The lap is ~6,000 units (was ~5,100) and ends ~70 s, after the run. The route's spawn and whale tests are sensitive to the exact numbers, because the terrain follows the track: `FINALE.helixFrom` 410 and `fightY` 40 sit where the values either side of them pass too.

**Addendum (2026-11-24, later):** The 11.2 s gap after the fight run (48.8 s on) was the measurement, not the ride: `sight()` raycast against the boss's weak-point meshes, and the Kraken's eye (its pupil and glint stand ~1 unit past its 50-unit hit radius) hid itself, so a player could shoot an eye the gate counted as hidden. `readSight` now skips every weak point's part as an occluder, as it already skipped the body. Level 3's review: longest gap 5.4 s, no-target share 31%, the Kraken shootable 8.6 of its 10 s fight. Other bosses' numbers can only go up (fewer false hides).

## 2026-11-24 — Total JS 672 → 682, startup 389 → 391 KB gz, `scene.level2.drawCalls` 135 → 170 (Director, #992, #1001, #974)

**Context:** Three finished PRs were blocked on budgets alone. `main` (6dacdb1) measures 671.8 KB gz total, 387.7 startup.
Level 8's slice (#870, PR #959) adds ~6.6 KB gz, nearly all in its own `world-jungle` chunk plus the shared
`GoldenBlimp` / `FlapBird` chunks, and ~0.75 KB startup (its registry entry, theme, postcard). Remappable controls
(#998, PR #1002) add ~1.8 KB, ~0.8 of it startup (`bindings.ts` and the call sites that read it). Together they put
startup at ~389.2 against 389. Level 2's pacing pass (#937, PR #975) puts a second crow V up the lift hill, in the
ride shard's 10 s frame: 145 draws against 135, set against an empty sky (the level-1 twin was #955).
**Decision:** `jsTotalGzipKB` 682 (~680 with both, still under VISION's 700 ceiling), `startupJsGzipKB` 391 (still
under the 392 #960 promised). `scene.level2.drawCalls` 170 (145 + ~20%, as #962 did for level 1; under the 250 bar).
#990 (level 7's ride) closed unused: #966 landed inside 672.
**Consequences:** Total JS has ~18 KB left before the 700 ceiling, about one more world. Worlds 9 and 10 need the
world-chunk diet (shared shaders, packed ride data, `rideData.ts`) before another total raise; per-bird crow cost is
the next step for level 2's draws, not another raise.

## 2026-11-24 — Production deploys daily, not on every merge (Alex, #1015)

**Context:** Vercel bills Standard build minutes from 8 Dec 2026, and every merge to `main` was a production build
(~400 in 30 days). Supersedes "Every merge to `main` deploys to production" (2026-10-19).
**Decision:** Vercel builds no push (`git.deploymentEnabled: false`). `deploy.yml` (`scripts/deploy.cjs`) ships main's
head at 05:00 UTC, when Alex starts it (Deploy now in the control center), and after every green CI on `main` while an
`agent:prod-broken` issue is open. It calls a Deploy Hook (secret `VERCEL_DEPLOY_HOOK`): it can only build `main`, so no
Vercel token lives in this repo.
**Consequences:** A merge is live by the next morning, not at once; the deploy check covers a day's merges together, so
a red one names a range, not one PR. Don't turn `main` deploys back on to see a change live: start Deploy instead.

## 2026-11-24 — Jungle Ruins' slice: terraces, toucans on the crow's wings, a borrowed boss (builder, #870)

**Context:** Level 8's first playable cut needed a hero landmark on hill terrain, a new flying enemy and a boss slot,
without the guardian (#869) or a new shader program.

**Decision:** `NoiseTerrainConfig.terraces` flattens shelves into the noise (blended at their rims) so the temple and the
waterfall's pool sit on level ground instead of each landmark sinking or floating on its own `safeHeight`. The toucan is a
second body on the crow's wings: `FlapBird.tsx` flies both from a body and eyes geometry, with the crow's feather
material, flap shader and flinch, so it costs one draw per bird and no program. Its Vs are one group of 9: on this
curve a second group sits within reading range of the rider from activation (`spawnPlacement.test.ts` #472). The Golden
Blimp holds the boss slot until the guardian; level 8's medals leave out a boss medal for that reason.

**Consequences:** A later landmark on any noise terrain can take a terrace. A toucan look that needs its own motion (a
glide between flaps) means its own pose function, not a new material. Replacing the boss adds its medal.

## 2026-11-24 — Level 6's Shield top is held by late lanternflies, not the Pack (Builder, #957)

**Context:** From the Shield's top (27.9 s) to the bottom of the auto belay's fall (31.5 s) the rider sees no floor, so the
Pack's rats can't be put in frame there (measured in #957's Blocked comment). The review had 3.6 s with nothing to shoot.
**Decision:** The lanternfly swarm runs on past its window: `SWARM_LAST_LATE` 1 → 5.5 s and up to 12 groups
(`SWARM_GROUPS`), with level 6's lanternflies 24 → 36, so groups of three keep landing on the Starr and the Shield the car
looks at from the stop and on the fall. Level 6's `maxScore` goes 2472 → 2652 (`api/_lib/levelLimits.ts` regenerated).
**Consequences:** Lowering `SWARM_LAST_LATE` or the count reopens the gap; check `npm run review -- --level level6` for no
gap over 0.6 s between 20 and 32 s. Level 6's old high scores are now easier to beat by up to 180 points.

## 2026-11-24 — Every generated ride but level 1's lives in its world's chunk (builder, #960)

**Context:** The Director raised `startupJsGzipKB` 392 → 398 on 2026-11-24 so the desert and ocean rides could land: every
generated ride (`<name>Level.ts`, ~1.2–4.2 KB gz each, the gym's with its walls) was imported by the level registry, which is
startup JS. The #863 entry named the fix.

**Decision:** A level's ride is a `LevelRide` (`track`, `walls`, `seaArch`), split out of `LevelConfig`. Only level 1's and the
hand-written trig tracks (level 7, new-world starters: a few hundred bytes) sit in the registry as `LevelConfig.ride`; every
other generated ride is its world's: `biomes/<biome>/world.ts` `rides`, so it arrives with the chunk the loading screen already
fetches and `LevelScene` already waits for (no extra request, no new failure path). The game reads a ride only through
`worlds.ts` `levelRide(id)`: the registry's, else the loaded world's (#980: the registry keeps no load-order state). Tests and dev pages read every level whole from
`shippedLevels.ts`, which no game module may import (`worlds.test.ts`); `rideLevels.test.ts` holds it to the worlds' chunks.
The title never reads a level's track, so level 1's ride could move too; it stays because the issue scoped it so and it is
the first run most players start.

**Consequences:** Startup JS 393 → 386 KB gz; `startupJsGzipKB` lowered 398 → 389 (measured + 2, rounded up; lowering needs no
Director). A new generated ride goes in its world's `rides.ts` (#980: `shippedLevels.ts` gathers them), never the registry (`docs/LEVEL-KIT.md`).
Nothing before a run (title, level select, postcards, `maxScore`, stars, `nextLevel`, the HUD's radar) may need a ride.
Total JS is ~2 KB gz more: each ride now compresses in its own world chunk.

## 2026-11-24 — A boss win with nothing left ends the run (Builder, #961)

**Context:** A fast boss kill left the rider up to 12 s of empty ride before the results (#925's review, #937).
**Decision:** Once the boss is beaten, the run ends 3 s of game time later (`src/levels/bossWin.ts`) if no enemy is left
to kill, no wave is still due and no golden balloon is still up; the check runs every frame after the defeat, so a run
cleared by a later kill ends too. A golden balloon still up counts as something left (it is in `maxScore`'s bonus); one
that floated off counts as gone. An enemy still alive counts as left even when the rider has passed it, so no scorable
target is ever cut off; a looser "nothing shootable" rule is a follow-up. The end goes through GameTimer's own path; a clear in the run's
last 3 s is left to the timer. Golden balloon pops no longer count against the spawner's enemy tally (they never were in
its total, so a pop read as an enemy kill and could fire the last-kill slow-mo early).
**Consequences:** Results can show "N seconds to spare". Scores, `maxScore` and stars are unchanged. A level without a
boss (a `finale` wave) still always runs to the timer.

## 2026-11-24 — The city's ground enemies stand on its pavements (Builder, #963)

**Context:** Trackside ground placement (`placeTracksideWave`) knows only `keepOff` circles, and only on its blind-approach fallback. Neon Metropolis's towers stand 30 units off the rails, so a billboard bot at a trackside slot's 60–400 side offset often landed inside a tower.
**Decision:** A biome hook `clearGround` (next to `clearAir`) moves every trackside ground spot onto open ground after it is chosen. The city's (`cityLayout.ts` `onPavement`) puts it on the nearest street's kerb, `KERB_OFFSET` (22) off the centre line, past the traffic lanes (11), clear of the rails (44) and every tower; the bot then marches along that street (`streetAxis`).
**Consequences:** A new ground enemy in the city needs nothing more to stay out of the towers. Other biomes leave `clearGround` unset and place as before. Of the kerb spots on the nearest streets either way, it takes the one the most of the approach's looks have in their cone with no tower across the line to the bot's face (the nearest of equals), so a bot is not placed behind a corner; `GroundClearer` hands the biome `eyesSeeing` for that. The 0.2 KB it costs is paid by one shared clamped `smoothstep` (`src/utils/ease.ts`) in place of eleven copies, keeping the 672 KB total under budget.

## 2026-11-24 — A Night Ride's `lampGlow` is whatever the biome lights after dark, even lights going out (builder, #994)

**Context:** Antarctica, Inferno and the Climbing Gym got Night Rides. Inferno's day sky is already near black, and the gym is an interior with no sky to darken, so a darker dome alone would make neither night different from its day.
**Decision:** Each biome reads `lampGlow` as its own night light: the arctic aurora burns a little brighter (kept small: the aurora is in the smoke's sky band, which must stay under `NIGHT_CHECK.maxSkyLuma`), Inferno's lava rivers burn hotter while the sky loses its red and the fill comes up off the lava (`hemiGroundColor` brighter than `hemiSkyColor`), and the gym turns its house lights down to its work lights (`grimeShader.ts` `HOUSE_LIGHTS` scales the strip lights' pools, `GymFeatures` dims the fittings' glow) with the Flame still burning. Every change is a uniform or material colour, so a night run compiles no program the day doesn't.
**Consequences:** A new night prop goes through `lampGlow` in the biome's Features, never a separate night flag; `HOUSE_LIGHTS` is module state like `DARKNESS`, reset to 1 when the gym unmounts.

## 2026-11-24 — A service worker for offline play: network-first page, versioned precache, no update prompt (Builder, #999)

**Context:** Players on a phone should be able to install the game and play it with no signal. A service worker that
serves a stale page ships an old build to every returning player, and one that caches the 404 page or `/api/*` breaks
the site or the online board.
**Decision:** `src/sw/sw.ts` is TypeScript bundled by esbuild in a Vite plugin (`serviceWorker()` in `vite.config.ts`),
not a hand-maintained `public/sw.js`, so its routing is the tested `src/sw/swRoute.ts` itself, not a mirror. The page is
always network-first, falling back to the `index.html` this worker precached and never to one fetched since (a page stored at runtime by the last deploy's worker would sit next to the old build's chunks, and every level it didn't load would fail offline; `keepAtRuntime` stores back only this worker's own precached files); hashed bundles and the precached public files are
cache-first. One cache per build, named after a digest of the precached files' contents: any deploy changes `sw.js`,
which `vercel.json` serves `no-cache` and the page registers with `updateViaCache: 'none'`; the new worker
`skipWaiting`s, claims and deletes the old cache, with no "update available" prompt. A page still running the old build
that then asks for a chunk the new cache lacks falls through to the network, where `app/staleReload.ts` already handles
a removed chunk. It registers only on the Vercel build without `?e2e` (or with `?sw=1`, for prod-check's `offline` check),
never in the portal build. `serviceWorkerEnabled` must not call `isLiveSite`: a second caller stops Rollup folding
`analyticsEnabled` to false in non-Vercel builds and put the analytics code (+3.5 KB gz) back into the startup JS the
bundle budget measures.
**Consequences:** Every online load runs the deployed build. To retire the worker, deploy a `sw.js` that deletes the
`sc-*` caches and calls `self.registration.unregister()`; deleting `sw.js` alone leaves installed workers serving their
cached shell offline only (online they still fetch the page first).

## 2026-11-25 — Total JS 682 → 684 KB gz for #937's pacing passes (Director, #1021)

**Context:** `main` (cfe99ad) measures 681.99 KB gz total against 682. Two finished #937 pacing PRs are blocked
on it alone: level 2's dark-ride scorpions (#1019, +0.46 KB, mostly lazy `LevelScene` / `world-desert`) and level 3's
jellyfish lines (#1025, +0.1 KB, mostly startup `LevelRegistry`). Both were trimmed already. Startup (389 of 391)
is unaffected.
**Decision:** `jsTotalGzipKB` 684, not the 683 asked for: with both PRs in, main sits at ~682.55. 683 would block
#937's next passes (level 4's boss share, level 5) within a day, and every +1 KB round trip costs a blocked
builder run. Still 16 KB under VISION's 700 ceiling.
**Consequences:** No more total raises for gameplay tweaks. The world-chunk diet (#1026, target 675 or less, then the
budget lowered to match) comes before any further raise, and certainly before world 9.

## 2026-11-25 — Terser minifies the build, JS budgets lowered to 659 / 378 KB gz (builder, #1026)

**Context:** `jsTotalGzipKB` had been raised step by step to 682 KB gz, with two more worlds (M4) still to come under VISION's 700. #1026 asked for at least 7 KB gz cut without growing the startup JS.
**Decision:** `vite.config.ts` minifies with terser (`ecma: 2020`, `module: true`, two compress passes; a dev dependency, nothing ships with it) instead of Vite's default esbuild minifier. Measured on cfe99ad: total JS 681.99 → 658.03 KB gz, startup 389 → 376.61 KB gz, every chunk smaller or level; the build takes ~8 s longer. `budgets.json` is lowered to what it measures + 1: `jsTotalGzipKB` 659, `startupJsGzipKB` 378.
**Consequences:** Don't switch back to `minify: 'esbuild'` (or drop the option) to speed up the build: it costs ~24 KB gz and breaks both budgets. The source-level diet #1026 listed (shared world helpers, packed ride data, dead exports) is still open and comes on top of this.

This lowers `jsTotalGzipKB` to 659 and supersedes #1027's raise to 684 (measured on this PR merged with #1027: total 658 KB gz, startup 377).

## 2026-11-25 — Fold sub-1 KB shared chunks into their importers (builder, #1030)

**Context:** `jsTotalGzipKB` sat at main's own size (659 KB vs 658.98), so level 5's pacing PR (+0.33 KB gz) went red. Rollup split tiny shared modules (bossAim, trackScatter, the score layers, the service worker's registrar) into chunks of 0.1–0.6 KB gz, each paying its own gzip frame and import/export lines.
**Decision:** `build.rollupOptions.output.experimentalMinChunkSize: 1000` in `vite.config.ts`: 0.59 KB gz less JS in all, +0.08 KB at startup (the registrar joins the entry chunk; it still runs on `load`). Any value from 600 to 1600 gives the same result; 2000 folds more into the startup JS (+0.43 KB there), 4000 pushes startup over its 378 KB budget.
**Consequences:** Raising the threshold trades startup JS for total; check both `check:bundle` lines before changing it. The portal build's no-service-worker rule still passes (its entry never imports the registrar).

## 2026-11-25 — Total JS budget 659 → 663 KB gz, about 4 KB of standing room (Director, #1034, #1036)

**Context:** #1028 (terser) set `jsTotalGzipKB` to main's size + 1 KB. Main used that up within a day (658.68 KB gz on 3ea55e0), so three finished drafts are blocked on sub-2 KB costs: remappable controls #1002 (#998, +1.63 KB, already approved for the budget by #1001), level 6's dust #1035 (#945, +0.36 KB) and its pacing follow-up #1038 (#1033, stacked on it). Blocking each feature on a Director run costs more than the bytes.
**Decision:** 663 KB: the three drafts (~2.2 KB) plus ~2 KB for the next change. Trimming those features was ruled out (#998). `startupJsGzipKB` (378) stays tight: that budget is the one players feel at first paint.
**Consequences:** About 4 KB is the room to keep the total budget at; the Director lowers it toward measured + 4 when a cut (like terser) lands, not to measured + 1. A change of more than ~1 KB gz still needs its own Director raise.

## 2026-11-25 — The Blender crow: a working pipeline, not adopted (Builder, #1040)

**Context:** #381 step 4 asked whether a scripted Blender pipeline makes better enemies than our hand-coded primitives,
at a cost the game can afford. `tools/art/crow.py` (bpy 5.3.0, run by hand) builds a raven deterministically: a metaball
body and head, the hand-coded crow's wing and tail outlines as plates, six bones, one `flap` clip sampled from
`birdWingPose` (so both crows flap alike), AO cast per vertex into its colours, then gltf-transform `quantize`.
`BlenderCrow.tsx` flies it through `FlapBird` (its `model` and `pose` props). Measured on level 2 (the crows' level; the
issue said level 1, which has none):

| | hand-coded crow | Blender crow |
|---|---|---|
| download | 0 (in the world chunk) | GLB 75 KB raw / 30 KB gz, plus a 46 KB / 13.5 KB gz chunk (GLTFLoader, SkeletonUtils) |
| triangles | 544 (416 feathers + 128 eyes) | 2 940 (5.4x; 30 crows on screen: +72 000) |
| draw calls | 2 a crow | 2 a crow (one skinned feather mesh, the eyes) |
| per-frame CPU | one uniform | an `AnimationMixer` and a 7-bone skeleton a crow |
| load, Lighthouse mobile (150 ms RTT, 1.6 Mbps, CPU 4x) | — | chunk 224 ms, GLB 516 ms (vite preview, uncompressed), the first wave unseen until both arrive |
| level 2 ride review, flag on | — | no errors, 120 kills, up to 20 crows shootable at once, nothing shootable 9.6% of the run |

On the turntable (`npm run turntable -- --only crow,blenderCrow`) the Blender crow's body and head are rounder and
smooth-shaded, the AO darkens the wing roots and the belly; the wings, tail and beak read the same, since they are the
same outlines. At play distance (a crow is ~40 px) the two are hard to tell apart.

**Decision:** don't adopt it for wave enemies. The look gain is the body's roundness, which a lathe or a subdivided
three.js geometry can give at a tenth of the triangles; the costs are real: `jsTotalGzipKB` has no room (#1034) for the
13.5 KB loader, every enemy would add a GLB to fetch before its first wave shows (or a preload to manage), skinned
programs ShaderWarmup doesn't cover yet, and an art step outside CI. The spike stays behind a build-time gate
(`__BLENDER_CROW__`: `npm run dev` and `SC_BLENDER_CROW=1` builds only, then `?blenderCrow=1`), so production builds
carry none of it. Worth reconsidering for a one-off hero model (a boss), where one GLB and loader amortise over a single
large, close-up subject; that boss would first need its skinned material and skinned hit-flash programs in
ShaderWarmup (the spike's aren't).

**Consequences:** the game's default builds are unchanged (no chunk, no GLB, the same bundle). Deleting the spike is
`Crow.tsx`'s two lines, `BlenderCrow.tsx`, `models/`, `tools/art/`, the turntable's `blenderCrow` subject and the
`__BLENDER_CROW__` define.

## 2026-11-25 — The Daily Run ghost is the day's best run that carries one (Builder, #1042)

**Context:** #1042 has a daily run post its ghost with its score and every daily run ride with "the day's #1 ghost".
Rows posted before the feature deploys, or before Alex runs `0006_daily_ghost.sql`, and any whose ghost the server
dropped, have no ghost.

**Decision:** `GET /api/leaderboard?daily=<day>&ghost=1` answers the ghost of the day's highest-scoring run *that has
one* (`ghost is not null`, the board's order and 60 s ceiling), not strictly the #1 row's. A #1 without a ghost would
otherwise leave everyone ghostless for the rest of the day. A bad ghost (anything `decodeGhost` would refuse, checked by
`checkGhost` in `api/_lib/rules.ts`) is dropped and the score kept, never a 400: the score is the board, the ghost is
decoration. Only a daily POST may carry one, so it alone may be up to 12 KB; a campaign POST keeps the 2 KB cap. The
client fetches the ghost once per run (keyed by `runId`, so a pause doesn't refetch) through the board's own endpoint,
same CDN cache, no new host.

**Consequences:** each daily row can hold up to ~9.6 KB, at 5 posts per IP per 10 minutes. Only the best is ever read;
if the table grows, older days' ghosts can be nulled without touching the boards. The total-JS budget was 133 bytes
from its ceiling on main; this leaves 17.

## 2026-11-25 — The control center starts every deploy (Alex, #1047, studio-control#2)

**Context:** #1015 gave `deploy.yml` a 05:00 UTC cron and a run after every green CI on `main` while production was
broken. Neither fired: GitHub ran this repo's crons hours late or not at all (the first daily deploy never ran; the
06:00 nightly started at 17:09), and CI on `main` started by auto-merge (GITHUB_TOKEN) starts no `workflow_run`.
**Decision:** `deploy.yml` keeps only `workflow_dispatch`. The control center's autopilot (Vercel cron, every 3 min)
starts it once a day after 05:00 UTC and at once while the deploy check's own `agent:prod-broken` issue is open (the
live site is broken), on a green `main` only. A red nightly or red `main` (#707, #991 were open at the switch) waits.
**Consequences:** If the control center is down, nothing deploys until Alex starts Deploy; its Needs you warns when
merged PRs wait on a deploy over 26 h old. Don't add a cron back to `deploy.yml`: it fires hours late.

## 2026-11-25 — Challenge limits in their own budgets.json section (Builder, #1058)

**Context:** #1058 measures how easy a run is for the model player (score share, bunching in one aim-assist circle, the boss's
time to kill) and gates them per level. The issue put the limits in `budgets.json` `pacing`, but a level's `knownOver` there
turns every pacing problem into a warning, so excusing an easy level would also excuse a gap; and #937's level PRs edit the
same `pacing` entries in parallel.
**Decision:** The limits live in a separate `challenge` section: `_default` (`baseScoreShareMax` 0.8, `bunchingP90Max` 2,
`bossSecondsMin` 12) under each level's own entry, which only needs `knownOver` (or an override). Bunching counts targets
within 44 px (the blaster's touch snap, `TOUCH_ASSIST_RADIUS_PX`) of one of them in a 720 px tall view, like `MIN_ENEMY_PX`,
so the review's 960×540 and the smoke's 1280×720 agree. The score ceiling is on the base share (the kills' points before the
combo multiplier): the final score the issue named runs 1.7–4.3 times `maxScore` for the model player, so 0.8 of it is out of
any level's reach; it is still reported as `scoreShare`. The base share is what matches Alex's "90–95% of the max is easy"
(measured 77–100%).
**Consequences:** A new world needs no `challenge` entry (the default holds it). Levels over the start limits carry
`knownOver: "#1059"` until #1059 retunes them; the limits are budgets, so only the Director raises them.

## 2026-11-25 — City voices in the arcade palette, and a level's theme never sounds like the title (Sound designer, #1053)

**Context:** Alex turned down all three Neon Metropolis themes of #868 (#900) because they sounded like the title: the
brief had asked for its supersaw / gated snare / FM bass colours. Round 2 needed a future-city sound the synth didn't
have: a talking robot voice, a drum & bass bass, metallic bells, an 808, glitch hits and city texture.

**Decision:** Seven voices join the arcade palette (`synth.ts`, `SCORE-FORMAT.md` "Arcade palette"): `vocoder` (saw +
square through four gliding formant band-passes, no vibrato), `reese` (two saws ±19 cents and a sine sub), `fmbell`
(FM at an inharmonic 3.5×), `siren` and `rain` (base-layer textures held for their written note), `kick808` and `glitch`
(a 3-bit WaveShaper staircase). Like the rest of the palette they free their nodes when their last source ends
(`palette.test.ts`), and each `level` is set from a calibration render against its nearest voice (vocoder vs synbrass,
reese vs fmbass, fmbell vs bell, kick808 vs bigkick, glitch vs clap909: 0–2 dB louder at the same `vol`). The sound bible
gains a rule: a level's score takes its genre, lead, kit and texture from its world and never leads with the title's
signature.

**Why not a real vocoder or a bitcrusher worklet:** a carrier/modulator vocoder needs a second signal and a filter bank
per voice; an AudioWorklet would be the first one in the engine. Fixed formant glides and a WaveShaper staircase give the
colour with the same node types the synth already uses.

## 2026-11-26 — level8 ride draw calls 93 → 114 (Director, #1017)

**Context:** #959 set `scene.level8.drawCalls` to 93 from a ride sample read one frame early. Since #1014 the smoke samples the stopped frame itself, where "The Flock!" wave arrives, and level 8 measures 95 on every run (seed 1337); #1014 excused it with `knownOver: "#1017"`.
**Decision:** 114, the `scene` rule (+20% over the measured frame), and `knownOver` dropped. Not a content change: the same frame, measured correctly. Far under the VISION bar of 250.
**Consequences:** level 8's ride is gated again; a later wave that adds draws on that frame needs its own raise.

## 2026-11-26 — Total JS budget 663 → 668 KB gz (Director, #998, #945, #1033)

**Context:** #1045 raised `jsTotalGzipKB` to 663 a day ago for remappable controls (#1002, +1.63 KB) and level 6's waves (#1035 / #1038, ~0.5 KB). Main grew 2.7 KB in that day (level retunes, #1059 and others) and measures 661.6 KB gz on 42c8130, so neither draft fits again.
**Decision:** 668: main (661.6) + the two drafts (~2.2 KB) + the ~4 KB standing room the 663 entry set. The total counts every lazy level chunk, which grows with each world; `startupJsGzipKB` (378, main 377) stays tight because it is what players feel at first paint.
**Consequences:** Total JS grows ~1–3 KB a day with level work; Monday's plan weighs a cut (the next terser-sized win) against raising it weekly. A single change over ~1 KB gz still needs its own Director raise.

## 2026-11-26 — Level 6's lanternfly swarm runs 2 s longer, in more groups (Builder, #1039)

**Context:** After #1038 the level 6 review still had 1.3 s with nothing shootable as the car tipped over the top of the
auto belay's fall (30.6 s): the swarm's last group landed at 29.5 s and the pack is out of sight in the pit until 32 s.
**Decision:** `SWARM_LAST_LATE` 5.5 → 7.5 s and `SWARM_GROUPS` 12 → 14, with level 6's lanternflies 36 → 42, so groups
of three still land about a second apart and the last one lands on the fall. The perched dust (24 → 27) and the mats'
rats (22 → 26) hold the cave's entry and the U-turn out of it. Review: 13% → 6% nothing shootable, longest gap 0.7 s.
**Consequences:** Raising `SWARM_LAST_LATE` without more groups spreads them and opens sub-second gaps through the wave
(14% in a run with 12 groups). Level 6's bunching p90 went 4 → 5 (the extra rats in the cave; excused by #1059's
`knownOver`, which retunes it).

## 2026-11-26 — A boss win counts an enemy the run can no longer shoot as gone (Builder, #983)

**Context:** #961 ends the run 3 s after the boss falls only when no enemy is alive. A real run rarely gets there: on
level 4 the Yeti falls with 16 enemies alive and none shootable, so the run rode out 15 s of empty valley. The Director
decided (issue #983, comment of 2026-11-26T06:03) that an enemy the rider can no longer reach counts as gone: no point of
the rest of the run's track within its shootable range (`maxReadableDistance`), followers never gone. Built exactly that
way, level 4 still ran to 60 s: all 16 were within ~400-1900 units of the rider, inside their 1700-3200 readable range,
but behind the seat or behind the valley's snow ridges.

**Decision:** `bossWin.ts` `outOfReach` keeps an enemy only when some point of the ride left has it in range, **in view**
(less than ~78° off the track's heading, cosine 0.2; either way on a backwards stretch) and **in sight** (no terrain over
the line from the eye to its top, `sightClear`). The rider's own spot is the first point, so an enemy in range and in view
now is still never gone; one behind the seat or hidden by the ground can be. The ride left is the profile's from the
current level time plus a quarter. Crows and toucans (`FOLLOWS_RIDER`, `FlapBird`'s fly-back) never count as gone; an
enemy not yet emerged isn't a collision target, so it never counts either. `EnemySpawner` checks every 0.25 s once the boss
falls. Walls and buildings are not modelled, so an interior keeps more enemies than it strictly could: it errs toward
riding on.

**Consequences:** level 4's review run ends at 54 s (the Yeti down at 44.7 s), not 60: the last ~7 s is one snowman scout
that stays at the edge of readable range ahead, in view, until it marches off. Scores, `maxScore` and stars are unchanged.
Tightening the cone or dropping the sight test would cut off enemies a player could still shoot.

## 2026-11-27 — Level 6: the Medusa's hp sits in the crown snake, and her snakes shut between strikes (builder, #1059)

**Context:** #1059 asks for a boss fight of 12 s or more. The Medusa arrives at 40 s. From about 51 s the ride turns so her side snakes (phase 1) leave the frame, and only the crown snake stays in view to the end of the run (`gymTrack.test.ts`, #856). When the hp went into her side snakes (4 / 3, crown 5), or she arrived at 39 s, the fight was not beaten. When she arrived at 38 s, the rider missed the first second of her rise (#926's test).
**Decision:** Her eight side snakes are 2 hp each. The crown snake has 12 hp, the most of any weak point, because it is the one the rider can see until the end. One of her first four snakes is shut (`retract`) while it sways coiled, as long as another of the first four is rearing or striking (`snakeShut`). That rule always leaves one snake open, so shutting never leaves the rider with nothing to shoot. The next four never shut, and neither does the crown snake. The boss stays at the template's 40 s.
**Why not more:** The first version also shut the next four and gave the first four 3 hp. CI's pacing step kills more slowly than the review (the review beat her in 12.7 s). It still had the next four alive at 49 s, when they leave the frame, so it saw nothing to shoot for 11 s and never beat her.
**Consequences:** To make her fight longer, add hp to the crown, not to the side snakes. Don't shut the next four, and don't move her arrival earlier than 40 s.

## 2026-11-27 — Level 4: snowmen stand in lines, and the Yeti has to be down before the 53.5 s turn (builder, #1059)

**Context:** #1059's challenge targets for level 4 were over on bunching (p90 5): trackside waves strung snowmen out down the valley, and the far ones of a wave stacked up in one aim-assist circle (13 at the ice cave's exit, 12 on the ridge). The Yeti arrives at 40 s, and from about 53.5 s (track 0.63) the ride turns so it is out of sight for 4–4.5 s.
**Decision:** Every snowman wave is a `line` formation at `formationSpread` 3 (bunching p90 2 in the pacing step). Scout waves are 8, not 9: with 9 the lines put 38 snowmen in view at 10 s, 254 draw calls against the scene budget's 250. The Yeti's `YETI_ROAM.unseenS` goes from 2 s to 1 s: with lines, the fight at 2 s ran past the turn (beaten at 57.5 s, shootable about half of it, a 4 s gap); at 1 s it is down at 53 s (13 s, shootable 73%).
**Why not more:** The fight's end has a cliff at the turn: the chest only opens in a roar (every 6 s from 40.6 s), and a fight that misses the 52.6 s roar before the turn runs to ~58 s and fails the framing floor. Fists 5–7 hp, chest 7–8 hp and an earlier arrival (38 or 39 s) all either fell under 12 s, missed the window, or made the Yeti's ridge picks vary run to run.
**Consequences:** To lengthen the Yeti's fight, first make it visible through the 53.5–57.5 s turn (a perch the ride faces after it); don't add hp until then.

## 2026-11-27 — Startup JS budget 378 -> 380 KB gz (Director, #1085, #998)

**Context:** Remappable controls (#998, PR #1002) fit the total-JS budget (665 of 668) but not `startupJsGzipKB` (378). The builder already moved rebinding, saving and pad labels into the lazy Settings chunk; what is left (+0.54 KB gz) is what the title needs to honour saved bindings from the first frame. Main measured 377.78 KB gz on 0e80dec, so 379 would have left ~0.2 KB and sent the next startup change back for a fifth budget round on the same feature.
**Decision:** 380: main (377.8) + #998 (0.5) + ~1.7 KB headroom. The title using default keys until the menu chunk loads was rejected: a rebound mute or pause key that silently doesn't work on the title is a bug, not a saving. Startup stays far under its pre-terser 389.
**Consequences:** Startup is still the budget players feel at first paint: anything that lands at startup should say why it can't be lazy. If startup reaches 380 again, the next step is a cut (a startup audit issue), not another raise.

## 2026-11-27 — The `?e2e=1`-only test hook chunk is listed but not counted in total JS (Director, #1114, #1113)

**Context:** #1113 moves `window.__SC_TEST__` (`src/testing/e2eHook.tsx`) out of the startup JS into a chunk only `?e2e=1` loads: startup JS -19356 B gz, but total JS +3554 B (1642 B over `jsTotalGzipKB` 668), because the hook now compresses alone (8260 B) and the modules it held at startup sit in small shared chunks. No player ever downloads the hook chunk; it ships in `dist/` only because the smoke and prod-check drive the production build with `?e2e=1`.
**Decision:** `scripts/check-bundle.mjs` prints the e2e hook's chunk (identified by its name, `e2eHook-*.js`) but leaves it out of the `jsTotalGzipKB` sum, and fails if that chunk is ever in the startup JS (index.html). `jsTotalGzipKB` stays 668: it measures what a player can download. Without the hook, #1113's branch totals 661.5 KB, below `main`'s 666.1. No budget is raised. Only that one named chunk is excluded; anything else test-only that wants out needs its own entry.
**Consequences:** If the hook chunk is renamed, it is counted again (stricter, never looser). Once #1115 (#1113) and #1002 (#998) are on `main`, the next Director lowers `startupJsGzipKB` to the measured startup + ~2 KB (it should land near 361, from 378/380), so the 19 KB that #1113 frees stays a real saving.

## 2026-11-29 — Level 4's lift skuas take two scout slots, eight birds each (builder, #1060)

**Context:** Antarctica's chain lift (5.5–9 s) pitches the car ~34° up, so every snowman is under the frame. The Director picked an arctic flier (#1060). Adding waves re-times every later wave, and growing a wave's count shifts every later enemy's seeded id: with two skua waves of 12 the pacing step's lift filled but a 3.5 s gap opened at 22 s, over the 3 s ceiling.

**Decision:** The 3rd and 4th scout waves (4 s and 7 s) became skua rings of 8 (`liftSkuas` in `LevelRegistry.ts`), the same weights and counts, so later waves keep their seconds and ids and `maxScore` stays 4530. Skuas fly off once seen like the crow (`SKUA_FLEE`) and follow the rider (`FOLLOWS_RIDER`).

**Consequences:** Pacing step (seed 1337): the lift's longest gap is 1 s (main: 2 s from 6.5 s), no-target share 26% as on main. A retune of level 4's roster should keep the skua slots on the lift.

## 2026-11-29 — Level 4: the Yeti arrives at a point on the track, not at its seconds (builder, #1145)

**Context:** Bosses arrive on the level timer, which slow-mo (FRENZY, the last kill's) does not slow, while the ride does. Kills before 40 s left the rider at track 0.477 or 0.486 when the Yeti rose, and its fight played out on other ridges: 13.5 s and beaten before the blind helix exit at track 0.66, or 19 s and into it (2.5–3 s with nothing to shoot). Any roster change before the boss could flip it.
**Decision:** A boss spec may set `arriveOnRide` (only the Yeti does): its tell and arrival come once the ride reaches the track point the full-speed ride is at `RIDE_ARRIVAL_LEAD_S` (1.5 s) before those seconds, or `RIDE_ARRIVAL_GRACE_S` (3 s) after them at the latest (`stageDue`). The lead is about what a run's slow-mo costs the ride by 40 s (1.3 s in the pacing run), so the Yeti still rises about on its second; a run with no kills meets it up to 1.5 s early. The other bosses keep the timer: their fights weren't measured to depend on it.
**Consequences:** Main's roster and main + the ridge ring of six skuas now give the same fight (rises at track ~0.48, 15.0 s, beaten at 55 s, track 0.65). The fight still ends ~0.01 of track short of the blind helix exit: more Yeti hp, or a slower player, runs into it.

## 2026-11-29 — A normal ride per level shard; level6 and level7 shard budgets from their own runs (Director, by Alex, #1148)

**Context:** The shard-time judgement (`e2e/shardTime.mjs`, #394) scaled every level shard's `smokeSeconds` by its ride's
ms per frame over one normal runner's 300 ms, measured on 7-9 Nov. Level 6's hall renders at 800-1800 ms a frame on
every CI runner, so the scaling sat at the 2x cap on every level6 run, fast runner or slow, and its 3.0 min budget
(never measured on level 6) was over on every run: the slowest runners tipped past 9.0 min and read as a flake (#1147).
By 27-29 Nov no level's ride came near 300 any more (lower quartiles 450-900).
Alex chose option 1 of #1148 with the budget, in his comment of 2026-11-29T17:29Z on #1148: "option 1 with the budget".

**Decision:** `budgets.json` `smokeRideMsPerFrame` holds a normal CI runner's ride per level shard, the lower quartile of
its last 24 CI runs on main (27-29 Nov), rounded to 50: level1 450, level2 550, level3 650, level4 600, level5 650,
level6 900, level7 900, level8 500. `smokeSeconds.level6` 180 → 360 and `level7` 180 → 210: the median of each shard's
last ten CI runs on main (all after #1123), rounded up to 30 s (level6 345 s, level7 191 s). The other budgets stay.
Replayed over those 24 runs per shard, nothing fails and the worst run reaches 0.69 of its fail line (level6 had two
failures and every run over budget).

**Consequences:** The scaling measures the runner again on every level shard, and tightens the other levels' slow-runner
allowance (their worst run reaches 0.54 of its fail line). The normals change like budgets: only the Director, with an
entry here. A new world copies its previous level's normal (`npm run new-world`); `e2e/shards.test.ts` fails a ride
shard without one. Cutting level 6's render cost is #1149; when it lands, `smokeRideMsPerFrame.level6` and the budget
should come down from its new runs.

## 2026-11-29 — Combat mixes: kills trimmed by key, FRENZY and boss defeat stings down (sound designer, #1152)

**Context:** The `mix-level*` renders read short-term max up to −12.2 LUFS against the sound bible's −15…−13. Diagnostic renders of `mix-level7-boss` showed the guns, hits, wind and kill reverb send change it by under 0.1 LU each: the kill stream drives it, its peaks sit on the master's −3 dB limiter (so a 0.5 dB kill cut moves loudness only 0.1 LU), and the windows over the ceiling are the boss defeat (+0.9 LU over the steady kill stream) and FRENZY. The same peak-normalised kill reads louder in a higher key (#1151: level7 in G vs C, 0.5 dB).
**Decision:** `killKeyTrimDb`: −0.3 dB per semitone of the score's tonic above C (C 0, D −0.6, E −1.2, F −1.5, G −2.1), on the kill body and its tier layers. `bossDefeat` −7 → −10 dB, `frenzy` −5 → −6.5 dB. A global 2 dB kill cut was tried first: level6's worst kill fell to 5.8 dB over the music (fails ≥ 6).
**Consequences:** All 13 mix renders pass: short-term max −14.0…−13.3, worst kill 6.3…7.3 dB over the music. Margins are tight (level4-boss 6.3): a louder score section or a lower kill bake will need the margin checked. A new score's key sets its kill level through this trim.

## 2026-11-29 — A depth prepass is not counted in the scene's objects and triangles (Builder, #1153)

**Context:** Level 6's hall solid fills the frame and its shading is the frame's cost. A depth-only copy of it drawn
first (`colorWrite: false`, polygon offset, `renderOrder -1`) lets the shaded pass run only on the nearest surface,
but counted as a mesh it adds the solid's ~27k triangles, putting `scene.level6` at ~210k against its 195k ceiling.
**Decision:** `sceneStats` (`src/testing/e2eHook.tsx`) skips any mesh whose material writes no colour. The `scene`
ceilings guard what a level adds to draw; a prepass re-draws geometry that is already counted, shares its buffers
and costs vertex work only. The draw-call ceiling still counts it (the smoke's `draws` is the renderer's own).
**Consequences:** Any later depth-only mesh is free in `scene` objects / triangles; one that is not a copy of a
counted mesh would hide real geometry from the gate, so a prepass only ever draws a mesh's own geometry.

## 2026-11-29 — The kill key trim follows the bake's pitch, not its pitch class (sound designer, #1161)

**Context:** #1152's `killKeyTrimDb` took 0.3 dB per semitone of the tonic's pitch class above C, so it wrapped at C: B got −3.3 dB and C 0, a semitone apart in pitch. The keyed kill layers (`kill.ring`, `kill.payout`) bake at `keyNote(key, …)`, the tonic's exact MIDI note, so their pitch never wraps.
**Decision:** the trim is `(tonic − 60) × −0.3 dB`, unwrapped: a tonic under C4 gets a little back (B3 = 59: +0.3 dB). `MusicKey.tonic` is the bake pitch, not fixed to octave 4: a score from F# up may write its tonic below C4 (B3 = 59) to keep its SFX, and its kill level, next to C's instead of nearly an octave up. Folding the bake itself to −6…+5 around C was rejected: it would drop levels 3, 7 and 8's (G) ring and payout an octave and lift their trim from −2.1 to +1.5 dB, undoing #1152's level7 fix.
**Consequences:** every current `SCORE_KEYS` tonic is 60–69, so no level's trim or render changes (`mix-level7-boss` re-rendered: metrics identical). A new score in A, A# or B chooses its octave: written at 69–71 its kills get −2.7…−3.3 dB, which is what that bake's pitch earns; check its kill margin then.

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

## 2026-11-29 — Level 4: the Yeti's fists go to 11 hp once its rise stays in sight (builder, #937)

**Context:** The 2026-11-27 entry said not to add hp to the Yeti until it is visible through the 53.5 s turn. #1142 keeps its rise in frame instead (`leadLook`), so the pacing step's player hits it from the first second. That beat it in 10.5 s, under `challenge.bossSecondsMin` (12 s).
**Decision:** Fists 8 → 11 hp, chest stays at 6. Pacing step (seed 1337, CI-matched Chromium) with fists 10: 11.5 s; fists 11: 12.0 s, beaten at 52 s; fists 12: 13.0 s, beaten at 53 s. The boss step's check (settle 4.75 s + 1 s + hp / 2 hits a second ≤ 20 s) failed fists 12 (30 hp, 20.8 s); fists 11 gives 28 hp, 19.8 s.
**Consequences:** Both gates sit at their limits. No more hp fits the boss step's 20 s window, and a longer fight runs into the 53.5 s turn. To lengthen the fight, make the Yeti visible through that turn first, as the 2026-11-27 entry says. Boss Rush's Yeti gets the same hp.

## 2026-11-30 — The on-ride photo is developed behind the results, not captured during the ride (builder, #701, #1215)

Date: 2026-11-30. Issue #701 (third approach, after PR #710 and PR #887 failed the ride's frame gate).

- At the photo marker the ride only writes the moment in place (`canvas/ridePhotoPose.hot.ts`): the camera's world matrix
  and fov, the level time, and the meshes of the enemies in view (found by the name `EnemyBase` gives each enemy's root
  group, `PHOTO_SUBJECT`) with their world matrices, in a fixed `Float32Array`. It flashes (a DOM overlay, CSS
  `.photo-flash`) and plays the shutter. No render, blit or readback during the ride.
- Behind the results (`RidePhoto`'s `DevelopPhoto`, 3 frames in): the camera is put back at the marker, the live enemies
  hidden and stand-ins (`clone(false)` of the kept meshes, sharing geometry and material, at their kept matrices) added;
  the **composer** draws that frame (so the photo has the ride's bloom, grade and ACES, which a plain render target
  would not), it is copied to a ≤ 1280 px 2D canvas in the same task, everything is put back and the composer draws the
  results frame again before it reaches the screen. The JPEG is encoded with `canvas.toBlob`.
- Stand-ins of enemies killed after the marker keep their meshes' geometry and material; one R3F disposed re-uploads
  for that frame only.
- The rest of the scene (boss, weather, effects) is drawn as it is at the results, not as it was at the marker.

## 2026-11-30 — Week 7: M3 closed, levels 9 and 10 designed, a world's cast in its own chunk (Director, #1170, #1171)

**Context:** M3 waited only on Alex's verdicts, and both came in: the Neo `?perf=1` re-run (#561, 25 Nov: no frame over
50 ms in play or the countdown) and his replay of the gym (28 Nov, #1119: the Tree to the end wall). Week 6 finished
level 7's content and every ride's storyboard 1–8, but left no `agent:ready` issue. M4 needs two more worlds, and the
kit's ranking (`docs/LEVEL-KIT.md`) names them. Total JS is 665 of 668 KB gz with 700 the VISION ceiling for ten
worlds, and `LevelScene` (104 KB gz) still carries every world's enemies and bosses on every run. The on-ride photo
(#701) failed CI's frame gate a second time (#887, three rounds) with a capture during the ride.

**Decision:**
- M3 closed (GitHub milestone 2); its open epics #381 and #212 move to M4.
- **Level 9 is Sky Harbour** (#1170): floating islands over a cloud sea, kite raiders and storm puffs, the Storm Roc.
  **Level 10 is the Haunted Mine** (#1171): the second interior, bats, ghost lanterns, skeleton miners on carts, the
  Mine Wyrm. One scaffold at a time: level 10's slice (#1184) waits on level 9's (#1172).
- **A world's own enemies and boss load in its world chunk** (#1188), not in `LevelScene`; a new world lands that way.
  The 700 KB gz total ceiling stands: #1189 takes 12 KB back first, and the Director raises `jsTotalGzipKB` only when a
  world's PR needs it. #1127's raise to 670 was declined (#1129 closed): `main` measures 665 under 668.
- **The on-ride photo is not captured during the ride** (#701): the ride records the photo moment's camera and enemy
  transforms; the photo is rendered and read back after the run, during the results entrance. Don't retry a capture
  in the ride.
- Levels 7 and 8 are held to the #937 targets (3 s / 10% / boss 60%) and the #1058 challenge limits like levels 1–5
  (#1185, #1183); a `knownOver` pointing at a closed issue is removed, not renewed (#1185, #1186).

**Consequences:** Builders have ~27 issues for the week, 6 of them chained (`Waits on`). The level select must hold
twelve boards before level 10 lands (#1191). Boss Rush loads each boss's world chunk in turn once #1188 lands, and
preloads the next.

## 2026-11-30 — Startup JS budget 380 → 365 KB gz (Director)

**Context:** `npm run check:bundle` on `main` @ 06dcf2e measures startup JS at 360 KB gz (368 504 B) against 380, after
the e2e hook left the startup (#1115) and terser (#1028).
**Decision:** `startupJsGzipKB` 365: ~5 KB of room, the size of one lazy-loading slip, so a regression in what
`index.html` loads is caught. Nothing a world adds belongs in startup.
**Consequences:** a PR that needs startup room asks the Director with a measured figure, as for the total.

## 2026-11-30 — Builds register only the three.js classes the JSX uses; JS budgets 676 → 637, startup 365 → 323 KB gz (Builder, #1189)

**Context:** r3f's `Canvas` runs `extend(THREE)` so any `<lowercaseTag>` resolves, and that one reference to the whole `three`
namespace kept every three.js export in the bundle: 41 KB gz of classes no code uses, all of it in the startup JS.
**Decision:** A build-only Vite plugin (`r3fCatalogue` in vite.config.ts) rewrites that call to `extend(threeCatalogue)`,
`src/canvas/threeCatalogue.ts`: the 26 classes the game's JSX builds. `threeCatalogue.test.ts` parses every `.tsx` and fails
until a new three.js tag is listed; the plugin fails the build if an r3f upgrade drops the line. Dev keeps r3f's own call, so a
missing entry shows only in a build (and the smoke). Total JS 675 → 634 KB gz, startup 361 → 320; the budgets go to measured + 3.
**Consequences:** Don't remove the plugin to "simplify" the config: it is the largest bundle cut to date. #1197 (level 9) measured
~5 KB gz over main and now needs its own measured raise of `jsTotalGzipKB`.

## 2026-11-30 — `level_abandon`: stage and progress in one property (Builder, #1208)

**Context:** #1208 asked for `level_abandon` with `level`, `progress_pct` and `stage`, but Vercel Pro keeps 2 properties per event
(`src/app/analyticsEvents.ts`, docs/marketing/README.md). Closing a tab blurs and hides it first, which pauses the run
(`usePauseOnHidden`), so the store's phase at `pagehide` is nearly always `paused`.
**Decision:** `level_abandon` carries `level` and `stage`: `loading`, `intro`, `countdown`, or `playing_<tens>` once the ride
has started (progress is 0 before it). `createRunEvents` remembers the last in-run phase before a pause and names that.
Sent only on `pagehide`, never on a hidden tab. A run abandoned and then restored from the back/forward cache sends nothing
more (not even its `level_complete` / `level_quit`), so a run never has two endings.
**Consequences:** Reading the funnel means splitting `stage` on its `playing_` prefix. A Plus plan would allow splitting it into
`stage` + `progress_pct`; changing it then is a new date line in the README's events table.

## 2026-11-30 — Total JS budget 668 → 676 KB gz for level 8's jungle and level 9's slice; level 9's challenge excused until #1176 (Director, #1213, #1193, #1172)

**Context:** Week 7's plan raises `jsTotalGzipKB` only when a world's PR needs it. Two finished drafts now do. #1214 (level 8's
jungle density, #1193) measures 669 KB gz: its lazy `world-jungle` chunk grows 6.07 → 8.93 KB gz, and trimming it saved only ~70 B.
#1197 (level 9's slice, #1172) measures 671 KB gz with a new 5.2 KB gz `world-sky` chunk. Both chunks load only when a player rides that
world, and startup JS does not change. Together on `main` (~666 KB) they come to ~674 KB.
#1197 also can't record `pacing.level9`: the pacing step fails level 9's challenge gate (base score 89% over 0.8), and
tuning that is #1176's job.

**Decision:** `jsTotalGzipKB` 668 → 676: both worlds plus ~1.7 KB of standing room. The 700 KB gz ceiling for ten worlds stands, and
#1189 (12 KB back) still goes first in the bundle work. Level 10's slice (#1184) brings its own measured raise. #1197 adds
`challenge.level9: { "knownOver": "#1176" }` (as level3 / level7 have for #1059) and records `pacing.level9` from two local
pacing runs. #1176 removes the `knownOver` when it lands, and sets the level on the #937 targets.

**Consequences:** If a draft branch builds before this merges, it carries the same one-line `budgets.json` change. An identical edit
merges cleanly. #1213 closes with this PR.

## 2026-11-30 — Theme options are lazy chunks, left out of the total JS budget (Sound designer, #1229, #1177)

**Context:** Theme options waiting on Alex's pick (`src/audio/scores/themes/`) were an eager glob, so every player downloaded
them (~3 KB gz for level 9's three), though they only ever play under `?theme=`. That put #1229 2 KB over `jsTotalGzipKB`, whose
headroom is for level 9's world (`2026-11-30-1213-js-total-676-worlds-8-9.md`).

**Decision:** Each option is its own lazy chunk, `theme-<slot>.<name>-<hash>.js` (`vite.config.ts` `chunkFileNames`), fetched only
when `?theme=` names it or a render asks for it (`scores/index.ts` `loadThemes`; the score player and arcade engine load behind
`themesReady`). `check:bundle` lists these chunks and leaves them out of the total, as it does the `?e2e=1` hook (#1114), and fails
if index.html ever loads one. The total keeps measuring what a player can download.

**Consequences:** A listening round costs players nothing however many options it has. The picked option still counts once it
replaces `<slot>.scrim`, since only `themes/` is lazy. Renaming the chunk pattern makes the options count again.

## 2026-12-01 — Level 8 runs behind the waterfall on a chord, the curtain arced round the cliff (builder, #1224)

**Context:** #1224 asked for two set-pieces on level 8, the pass behind the waterfall's curtain and the temple's dark ride. Both reroute the same stretch after the drop, and the temple and the falls stand only ~850 apart.
**Decision:** This PR ships the waterfall pass only. The temple's dark ride is filed as its own issue. The sheet is no longer a 120-wide plane. It is a curtain arced ±58° round the cliff (`jungle/curtain.ts`), thrown out from r 220 at the lip to r 310 at the foot. The east run is a straight chord 240 from the cliff's centre, heading 10° north of east so that it stands 750 off the temple instead of 610, and it crosses the sheet twice. The jungle tests check that it goes in and comes out, using `curtainCrossings`. The sheet's arc, the chord and the effects all read their positions from `curtainCrossings`, so moving the cliff or the chord moves all of them together.
**Consequences:** The ride is now ~2 s longer to the helix, and the planner speeds up the stretch after the curtain so the 40 s beat still lands. A dark-ride route through the temple has to keep this east run's chord, or pick a new one with `CURTAIN`. The run passes ~3 eye heights from the cliff's overhang, and `jungleTrack.test.ts` holds that clearance.

## 2026-12-01 — Longest-frame ceilings on the nightly `slow` part (builder, Director-released, #848)

**Context:** The nightly `slow` part (#539) rides level1 and level3 under CDP CPU throttling 4x and records each ride's
longest frame and frames of 100 ms or more (`throttle.json`), but nothing failed on them. The Director released #848 on
30 Nov once seven nights of baseline existed (24-30 Nov scheduled runs: level1 longest frame 1796-3051 ms, level3
1738-3291 ms; frames of 100 ms or more 18-36 and 18-37).

**Decision:** New `budgets.json` section `throttle` (`rate`, plus `maxFrameMs` per level) at 1.5x the worst night,
rounded up to 100 ms: level1 4600 ms, level3 5000 ms. `throttleGateProblem` in `e2e/slowPass.mjs` fails a level over it,
a level with no ceiling, or a ride at another rate, only in the `slow` part (`gateLongFrames` in `e2e/shards.mjs`); PR
shards and `--cpu-throttle` runs elsewhere only report the numbers. Like every budget, only the Director raises these.

The frames of 100 ms or more get **no** ceiling, though #848 named them: the settled stepper (#471) holds each step for a
runner-dependent number of frames, and at 4x nearly all are over 100 ms, so the count follows how many frames were drawn,
not how slow they were. A local run with much faster frames (longest 686 and 354 ms) counted 55 and 62, over any ceiling
the CI nights support; such a ceiling would fail a faster runner and pass a slower one.

**Consequences:** A level added to the `slow` part needs its own ceiling, or the part fails it. A real long-frame-count gate
would need a measure independent of the stepper (e.g. the share of frames over a threshold at a fixed frame budget): file
it if the trend ever needs one.

## 2026-12-01 — The temple guardian wakes ahead of the finale, not out of the hero temple (Builder, #1180, #1244)

Date: 2026-12-01. Issue #1180.

- The issue asked for the guardian to tear out of the hero temple's upper tier. Through level 8's finale (40–60 s, the
  straight west) the hero temple is ~2 km away and 70–100° right of the rider's heading, out of the frame, so a boss
  anchored on it could never meet `pacing.bossFramedShare` 0.6.
- It wakes instead at `GUARDIAN_SITE` (`jungle/config.ts`), dead ahead of the finale's straight (within 0.1 rad of the
  rider's heading through the fight) and 400+ from every rail (`guardianMotion.test.ts`). It wears the top tier of a buried
  temple of its own round its chest, which it heaves up as it rises.
- It is built ~830 tall and scaled 0.95× in the world (1.4× put its brow over the screen's top edge by 54 s) (`GUARDIAN_SCALE`): it is 1.4–2.1 km ahead through the fight.

## 2026-12-01 — A level's water look lives in its atmosphere (Builder, #1184)

**Context:** The Haunted Mine's underground lake needed the Ocean's water plane (`shared/OceanWater.tsx`, switched on by `environment.hasWater`) but still and nearly black, where the Ocean's is a bright, rolling sea. The water's colours and its swell were constants inside `OceanWater.tsx`.

**Decision:** `AtmosphereConfig.water?: WaterLook` (its shallow / mid / deep body, the shore's foam, and `swell` from 0, still as glass, to 1, the open sea) is read by `OceanWater.tsx`; absent keeps the Ocean exactly as it was (`WATER_COLOURS`, swell 1). The mine sets a black-green lake with swell 0.12. Not chosen: a second water component for still water (two shaders to keep warm and in step), or a per-level prop on the level config (the look belongs with the world's fog and grade, which are tuned together).

**Consequences:** Any later world with water (a harbour, a flooded temple) tunes it in its atmosphere entry, not by forking the water shader.

## 2026-12-01 — The cave is lit by what is in it, baked into the rock (Builder, #1184)

**Context:** A cave hall the size of the mine's (4600 × 4000 × 1150) lit by real point lights for its ~40 lanterns and crystals would cost a light per source in every lit material's shader. The first pass, with the bake's ambient and key in sRGB-looking hex (~0.04 linear), drew the rock nearly black.

**Decision:** The rock shell is a `MeshBasicMaterial` whose vertex colours bake a cold key, an ambient near 1 (linear multipliers on ~0.05-linear rock) and each lantern's and tall crystal's pool with a squared falloff over its reach (`caveShell.ts` `BakedLight`). Timber, carts and enemies take the scene's sun and hemisphere, set brighter than the outdoor night worlds' (hemi 1.5, sun 1.5) because the dome's env map is black. The frame's exposure stays at 1.1 (VISION "Readable in the dark").

**Consequences:** Moving a lantern or crystal re-bakes the shell at load (~60–85 ms, the smoke's `bake=`); a lantern that should flicker would need a runtime light or an emissive pulse, not the bake.

## 2026-12-01 — level3's challenge: bunching p90 3, base share and boss time stay at the default (Director, #1186)

**Context:** Four builder runs (~20 pacing rounds, #1186) couldn't bring the Ocean under `bunchingP90Max` 2 without thinning it below its pacing ceiling (no target ≤ 10%). The model player kills ~110 whatever the roster (3 hits/s), so creatures it hasn't reached yet pile up: 5–9 shootable on screen through 2–37 s, the density Alex asked to keep, and the lift's jellyfish lines and the shark run put a third creature in one 44 px circle wherever the camera sees a line end-on. Placement moves the bunches between seconds (10 ↔ 21) rather than removing them.

**Decision:** `challenge.level3.bunchingP90Max` 3, level 3 only. Base score share ≤ 0.8 and Kraken ≥ 12 s stay at `_default`: base share is the real skill measure and has a known lever (#1254: move points into what the player can't clear). `knownOver` now names the open #1186 instead of the closed #1059 until that lands. Not chosen: changing the model player's bunch counting for every level (re-baselines eight levels' gates for one level's problem).

**Consequences:** Another level asking for bunching 3 needs its own decision; level 7's street (#1185) is a placement problem and stays at 2.

## 2026-12-01 — Level 6 on the 10% nothing-to-shoot share (builder, #1187)

**Context:** The gym was the last finished world allowed 15% of its run with nothing to shoot. Main's pacing step read 12%,
with its bunching p90 already at its ceiling of 2 (6 seconds at 3, the most it can have) and its base score 76% (ceiling 80%).
The level's enemy count is also at the 4-a-second cap (`LevelRegistry.test.ts`), so every lanternfly added there meant one fewer
enemy somewhere else.
**Decision:** The cave gets a swarm perch on its roof and six lanternflies on it at 15 s. The swarm (48) arrives at 16 s, and a
second wave of nine arrives at 24 s, landing in three groups between the swarm's groups through the climb. The mats' two rat
waves go from 9 to 7. The V8 branch's rats go from 8 to 12: only the hard route meets them, so they add to `maxScore` without
adding to what the main run can shoot. That keeps the base score at 78% and the bunching p90 at 2. `pacing.level6.noTargetShare`
drops to 0.1. The pacing step reads 8% (`--match-ci`, seed 1337).
**Consequences:** All three challenge measures sit near their limits on level 6: bunching has no spare seconds, and the base
score has 2 points of room. A level 6 change that groups targets more tightly, or that adds easy kills, will fail
`challenge`. Adding a wave anywhere in the roster changes the seeded slots of every wave after it, because they share one rng
stream, so check any roster change against the whole run.

## 2026-12-01 — Total JS 637 → 648 KB gz for level 8's Temple Guardian and level 9's slice (Director, #1245, #1222)

**Context:** #1189's three.js registration cut (#1232) took 41 KB gz off and reset `jsTotalGzipKB` to what `main` measured then, 637. That wiped out the room the 676 raise (#1213) had left for level 9's slice, so both blocked worlds now fail by about 2 KB: #1244 (the Temple Guardian, 639 KB gz on today's main, all in `world-jungle`) and #1197 (Sky Harbour, ~8 KB over its old base: the `world-sky` chunk plus shared shaders). `main` itself measures 637 / 637 today. Startup JS (321 / 323) is untouched by either: both land in chunks that load only on their own level.

**Decision:** `jsTotalGzipKB` 648: 637 + 2 (guardian, measured) + ~8 (sky slice, from #1222) + ~1 slack. Nothing else changes: `startupJsGzipKB` and `jsLargestChunkGzipKB` hold. Level 10 and level 9's boss bring their own measured ask.

**Consequences:** The total is still 28 KB under where it stood before #1232. A world's cost is in its own lazy chunk, which a player downloads only when they ride it; the startup budget is the one that guards first load.

## 2026-12-01 — Total JS 648 → 666 KB gz for the Temple Guardian, the Storm Roc and level 10 (Director, #1266, #1270, #1272)

**Context:** `main` measures 648 / 648 KB gz (663 433 B) after level 9's ride and storm puffs. Three blocked PRs each need room: #1244 (level 8's Temple Guardian, ~4.7 KB gz on top of `main`, measured 666 768 B on its last merge), #1271 (level 9's Storm Roc, ~4.1 KB, 665 132 B) and #1268 (level 10's Haunted Mine slice, ~8.7 KB, 668 548 B). Each asked for its own raise against a `main` that kept moving, so each ask went stale within hours. All three land in chunks that load only on their own level; startup JS (322 / 323 KB gz) doesn't change.

**Decision:** one raise for all three: `jsTotalGzipKB` 666 (648 + 4.7 + 4.1 + 8.7 ≈ 665.5, plus slack). Whichever of the three PRs merges first carries the line; the others keep it. `startupJsGzipKB` and `jsLargestChunkGzipKB` stay. Any other world PR brings its own measured ask. The Roc should move onto #1244's shared `bossProjectiles` module once both have merged.

**Consequences:** the total is ~10 KB under where it was before #1232's three.js cut (676). A player still downloads only the worlds they ride; the startup budget guards first load.

## 2026-12-01 — Level 10's slice ships with `challenge.level10.knownOver: "#1269"` (Director, #1272, #1184)

**Context:** level 10's slice (#1184, PR #1268) reads base score 81% of max against the 0.8 `_default`, with its placeholder boss and starter roster. Adding bats made the run easier and bunchier, so the slice can't fix it alone. #1269 already holds the retune to the #937 / #1058 targets, which is how level 9's slice shipped (#1176).

**Decision:** `challenge.level10: { "knownOver": "#1269" }`, carried by #1268. It excuses the challenge gate only. `pacing.level10` gets real ceilings from two clean local pacing steps on the #1172 rule, not a `knownOver`.

**Consequences:** level 10 plays a little easy until #1269 lands. #1269 removes the entry.

## 2026-12-01 — The deterministic pacing step hits after the sample; bunching re-baselined (Director, #1285, #1273)

**Context:** #1280 makes the `pacing` step deterministic (#1273): the model player's hits fire from the settled step, not from a frame, so the run stops depending on when React's work committed. The hits can land before the step's sample (the sample sees what is left) or after it (the sample sees what the rider faced, the old order). Every level's figures move once (#1285 has CI's table for both). Hits before the sample count a step where the player cleared the screen as empty, so six levels go over their `pacing` share. Hits after the sample read the field before the shots, so levels 2, 6, 7 and 8 read bunching p90 3 against 2. Level 4 shows a 3.5 s gap at 55 s, at the end of the Yeti fight, under both orders, so the gap is in the level.

**Decision:** the hits land after the sample. `challenge` `bunchingP90Max` 3 for level2, level6, level7 and level8 (level3 already has 3, #1186), from #1280's CI figures. `_default` stays at 2, so new levels are still held to it. `pacing.level4` gets `knownOver: "#1288"` until #1288 removes the gap. #1280 carries the `budgets.json` lines.

**Consequences:** levels 2, 6, 7 and 8 can bunch one more enemy in an aim-assist circle at p90. That is the same game measured one sample earlier, not a level that got easier. A level that drops back to 2 under the new measure loses its own entry. Before #1280, level 6's Medusa could stall on CI; now CI and local runs read the same line.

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

## 2026-12-01 — Night skies get their stars from the dome, not a points layer (builder, #1296)

**Context:** Sky Harbour's Night Ride had to show stars, and the Jungle's sky opens over the canopy. No sky had stars: the dome shader has a gradient, clouds and a sun disc.
**Decision:** `SkyConfig.stars` (0 or absent = none) draws a starfield in the dome shader itself: a hashed grid on the view ray, one cell in about 170 lit, each star a dot about a pixel and a half wide from `fwidth`, so it neither aliases nor grows with the resolution; the clouds cover it and it fades into the horizon. It is one uniform on the program every level already compiles, so no new program, no draw and no geometry, and `setSkyUniforms(…, sunDisc = false)` leaves it out of the baked env map as it does the sun disc. Sky Harbour's cloud sea, unlit like the sky, takes its night colours from two module uniforms that `SkyFeatures` sets on every mount (`setCloudSeaLook`), so a day run after a night one is painted by day again.
**Consequences:** Any night preset (or a day sky) can have stars with one field; the smoke's `NIGHT_CHECK.maxSkyLuma` still bounds how bright they may be.

## 2026-12-02 — Hidden Gold is a fourth medal, its target gone at the boss's tell (Builder, #1304)

**Context:** each world hides one golden target; hitting it once should be kept and shown on level select. It could be a
fourth medal or a separate saved flag, and a target out for the whole run comes back into view on looping tracks
during the boss fight.
**Decision:** a fourth medal (`hiddenGold`, feat `goldenTarget`) in `LEVEL_MEDALS`, so saving, the results board and level
select's medals and prize ticket all carry it with no new store or save format. The target (`LevelRide.goldenTarget`) is
out on the day ride until its boss's tell (`GoldenTarget` `until`), never in Boss Rush or a Night Ride; the e2e hook treats
it as no enemy (not in `sight()`'s counts, `autoFire`, `killNearest` or the run tally), so the pacing and challenge gates
measure the run without it.
**Consequences:** every level has four medals (the smoke's level select checks 4); a new world needs a `goldenTarget`
spot (`medals.test.ts` fails without one). `npm run review` prints how long it is shootable.

## 2026-12-02 — Total JS 666 → 675 KB gz for seven verified features; a cut comes before the next raise (Director, #1290, #1297, #1301, #1305, #1310, #1314)

**Context:** #1303 (666 → 671 for four PRs) was QA-approved but never merged: auto-merge only takes `agent/*` branches and it sat on a `claude/*` one. Since then three more asks arrived. `main` measures 681 582 B gz (budget 681 984 B); startup 330 503 / 330 752 B. Measured costs: #1298 Night Rides for the Jungle and Sky Harbour +1 798 B, #1293 level 9's spray and pier +1 392 B, #1291 aim assist and large crosshair +~400 B, #1302 the Grand Tour +1 006 B, #1306 hidden golden targets +~1 250 B, #1311 the boss kill-cam +~1 630 B, #1314 level 1's teacups with #1278's benches +~600 B (~60 B of it startup). Sum ≈ 689 650 B ≈ 673.5 KB. Every PR except #1314's is built and verified, and the cuts their asks list would drop something their acceptance criteria require.

**Decision:** one raise covers all seven: `jsTotalGzipKB` 675 (691 200 B, ~1.5 KB of slack once all land). It supersedes #1303 (closed unmerged). `startupJsGzipKB` (323) and `jsLargestChunkGzipKB` (260) stay the same: first load is what the budget guards, and each of these features loads in a world chunk or a lazy screen. Director PRs go on `agent/director-*` branches so auto-merge takes them.

**Consequences:** the total has grown about 38 KB in two days (637 → 675). As #1303's entry said it should, the next raise waits on a `type:perf` cut, #1316, filed with this entry (shared world code, three.js / r3f tree-shaking). The next feature over the total finds its room there first. The 700 KB ceiling for ten worlds stands.

## 2026-12-02 — The kill-cam keeps the drawn frames, sampled only where game time moved (Builder, #1309)

**Context:** The kill-cam replays the boss's defeat on the results. The ghost recording (#844) holds only the aim, so
the replay can't be re-simulated; reading frames back costs a copy per kept frame (~0.2 s each under the CI runners'
software GL, a GPU-side blit on a player's machine).
**Decision:** Copy the drawn frame (`drawImage` of the drawing buffer in an `addAfterEffect`, `RidePhoto`'s read path)
into a ring of small 2D canvases made on `boss:spawn`, on a clock of real playing seconds (what the player saw,
slow-mo included), and keep a frame only when game time moved since the last one: a frozen or held frame (a debug
freeze, the smoke's settled steps) shows nothing new. The canvases live in the game store for the run and are zeroed
by every `startRun` and the level's unmount.
**Consequences:** A level costs nothing until its boss comes. The smoke's settled-step runs (pacing, boss) keep one
frame a step instead of one a frame, so the capture doesn't stretch them. Keeping every frame regardless of game time,
or reading back with `preserveDrawingBuffer`, would undo both.

## 2026-12-02 — The haboob's dusk is a biome `dusk` blended by one shared `DUSK` value (Builder, #1363)

Level 2's haboob leaves the rest of the run in a red dusk. Rather than the desert reaching into the lights, the sky dome
and the fog, `AtmosphereConfig` gained an optional `dusk` (the sky's colours and sun, the lights) and `shared/dusk.ts` a
module-level `DUSK.value` (0–1, the `DARKNESS` pattern), written each frame on level time (`gameTime() + runStartAt`)
by the effect that brings it (`desert/Haboob.tsx`, so a restart starts at 0 and a Boss Rush stage, which starts past the
storm, starts in the full dusk) and read by `Atmosphere`, `DarkSections` (which now dims the blended
light, not the biome's own) and `SkyDome`. A Night Ride's atmosphere has no `dusk`, so it is untouched. The haboob is an
opt-in level spec (`environment.haboob`, like `environment.whale`), mounted only when set and timed from the level's own
sandstorm wave: that wave's `weather` still starts the storm's streaks and fog (one trigger, `shared/Weather.tsx`), and
the wall reaches the Pyramid and the dusk follows on the same second. The fog's range is left alone after the storm (only its colour changes), so
the weather step's "fog back to the biome's" check still holds. Not blended: the baked env map and the colour grade.

## 2026-12-02 — The Barker's Call: five named balloon colours, a fifth of the balloons in maxScore (builder, #1367)

**Context:** Level 1's special mechanic calls a balloon colour that pays double. The balloons had ten colours, several
of them the same name to a player (two oranges, two greens, two pinks), and the issue suggested `parkSpec.ts` `PALETTE`.
**Decision:** Balloons now have five colours, each a name the showman can call (Red, Yellow, Green, Blue, Pink), kept
in `enemyPalette.ts` (the colour-blind readability test's home for enemy colours) rather than the park's flag palette.
A balloon's colour is its spawn index mod 5, so every wave runs round the wheel and the called colour is a fifth of
it. `maxScore` adds a fifth of the balloons' base (the called share paid once more: level 1 2805 → 3221), so a player
who shoots the nearest balloon keeps the same share of it and the one who follows the call earns more; the leaderboard
limit (`scoreLimits.ts`) allows every balloon called. The score reads the store's whole-second level timer, the same
one the board shows, so what the board promises is what a kill pays.
**Consequences:** Level 1's balloons look less varied (five colours, not ten). Another level can turn the call on with
`barkerCall: true` if it has balloons; its calls stop at its boss's tell.

## 2026-12-02 — The #179 trackside list is `scatter: 'trackside'` in `ENEMY_PLACEMENT` (Builder, #294)

**Context:** the #179 entry ("Ground enemies are placed beside the track") names `placedBesideTrack` in
`spawnPlacement.ts` and `pickSpawn`. Since #293 the per-enemy rule lives in one table, `ENEMY_PLACEMENT`
(`src/entities/spawning/enemyPlacement.ts`), and `placedBesideTrack` had no production caller; #294 deleted it.
**Decision:** an enemy is placed beside the ride when its `ENEMY_PLACEMENT` rule has `scatter: 'trackside'`
(every ground enemy, and the sea enemies that should float beside the ride). That field is the one source.
**Consequences:** read #179's `placedBesideTrack` as `scatter: 'trackside'`: a ground enemy that should be in the
player's face gets that rule, not a wider scatter band; taking it away brings back the "nothing to shoot" ride
(`enemyPlacement.test.ts` fails a ground enemy without it).

## 2026-12-02 — BossBase runs boss tells; a tell's bus event is spec data (builder, #358)

**Context:** six bosses (Scorpion, Yeti, Titan, Medusa, Helicopter, Guardian) each ran their tell in a `useFrame` of their own with their own game-clock reader, and the Scorpion and the Titan latched and emitted their tell's bus event from the component. The smoke's `summonBoss()` skipped the tell entirely (waiting → active in one frame).

**Decision:** a boss passes `tell(dt)` to `BossBase`, which calls it from its one `useFrame` while `incoming`, with `move`'s gating (paused / `timeScale` 0 hold it, the first tell frame always runs, e2e `bossStep`) and the same game-clock reader, so no boss has a tell `useFrame`. A tell's world event is `BossSpec.tell.event` (+ `eventArg`), emitted by `BossSpawner` next to `wave:incoming`. A summoned boss (e2e) stays `incoming` until its tell has run a frame (`e2eBoss.told`), and the boss step checks the event reached the bus. The Yeti's aurora stays in its component: its roar drives the same event.

**Consequences:** a new boss gets its tell timing for free and declares its world event in its spec; don't add a tell `useFrame` to a boss component. The smoke's boss step now plays the tell's first frame (the Titan's final eruption fog, the Scorpion's dust boost) before the arrival.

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

## 2026-12-02 — Auto-merge takes Alex's Claude sessions' branches too (Alex's session)

**Context:** Auto-merge only merged `agent/*` branches (2026-10-19: Alex merges his own). PRs from Alex's own Claude
sessions get `claude/*` branch names from the Claude app, so each one QA approved waited for Alex to merge it by hand:
#1166, #1210 and #1303 sat for up to a day and a half (#1246, #1307, #1308), and the work waiting on #1303 stalled with
them. Alex, 29 Nov and 2 Dec: nothing may depend on him; the studio moves ahead.

**Decision:** `scripts/automerge.cjs` merges approved, green, non-draft same-repo PRs into `main` from `agent/*` and
`claude/*` branches (`mergeableBranch`). A branch with any other name is a person's own and still waits for them (the
watchdog's `merge-own` alert stays for those).

**Consequences:** Alex's sessions still need QA's `agent:qa-approved` and a green `verify`, like every agent's PR. Don't
widen this to other prefixes without Alex's word.

## 2026-12-03 — Spotted!: the beam sweeps across the car, not the street (builder, #1404)

Level 7's spotter beam is aimed along the bearing to the car and swept either side of it (`entities/spawning/surveillance.ts`,
`surveillance.hot.ts`), so it crosses the car once every half period. A beam sweeping a fixed patch of street would find
a car riding high on the lift or the helix only by chance: the squads would either never flee (an easy level) or flee at
random. Aimed at the car, the call comes between `SPOTTER.grace` and half a sweep after the rider first sees the squad,
which keeps the waves' timing close to the `DRONE_FLEE` timer it replaces (the pacing gate). A crossing between two frames
counts, so the review's long steps never miss one.

The squad's sweep is seeded from the run seed and its wave index (not the restart count), so a Daily hunts the same for
everyone. `maxScore` counts `BLIND` for every drone of a spotter wave but the spotter: blinding every squad is the way to
three stars.

A blind squad never flees on its own, so blinded drones drifting in reach held the boss win (#961) to the timer's end
(10 alive at the Helicopter's defeat in the review). When the boss falls, every squad still hunting or blind climbs out
at once (`bossFell`, `DRONE_FLEE`'s climb with no linger), as #1466 does for the sea, keeping its state, so the tally
still counts it blind.

## 2026-12-03 — One record per world: the sound bible's template is gone (Sound designer, #1433)

**Context:** Alex, #1430: levels 2–10's music is "all variations of the same thing" and tiring after
a few levels. The sound bible and composer prompt had written one template into the rules (134–176
BPM, a hook-first A / B / lift loop over a kit, a Phrygian boss over orchestral stabs, a major sting),
and every score and theme round followed it.
**Decision:** `docs/audio/SOUND-BIBLE.md` now holds a world sound table, one row per world: genre,
tempo and feel (~70–190), meter (3/4, 6/8, 12/8, 7/8 allowed), groove, a lead no other world leads
with, form, boss treatment, sting, SFX colour and layers, each saying how it differs from its
neighbours. Shared rules are only arcade confidence, a mix that reads under gunfire, originality and
the mix targets. The composer prompt keeps its technical rules and takes the world's row instead of
a style. The Sound designer role is a music producer: genre groove and production first, a "how it
differs" section before composing, and an eyes-closed test. Rescores ship straight into their level
with before / after on the listening issue (#1436), no three-option rounds. The title and level 1
stay. `STEERING.md`'s "arcade rail-shooter style" line is overridden in genre by #1430 (Alex to reword).
**Consequences:** Don't put a tempo band, a form or a boss recipe back as a rule for every world; a
row may change with its reason, as long as the table stays unique. The variety gate (#1434) enforces
it on scores; the bible's "What the table needs that the synth lacks" list is the spec for #1435.

## 2026-12-03 — Level 3's sea creatures dive when the Kraken falls (builder, #1466)

**Context:** After the Kraken fell, level 3's run went on to the 60 s timer (11.3 s on the review, 29 alive at the
defeat). The leftovers were not dived creatures (a dived one escapes and leaves every count): they were creatures the
rider had not yet seen (`SEA_DIVE.near` / `seenCos`), out on the lagoon 1000–1500 units off the finale, which
`outOfReach` (#983) rightly keeps as reachable (in range and in view of the rest of the ride) but which the review
finds hidden or a speck from the seat. Tightening `outOfReach` for them (range capped at `near`) still left the
ones the finale meets late: seen at 53–56 s, each stays its 4 s before diving, so the clear came at ~59 s anyway.

**Decision:** The boss's defeat sends every sea creature still up into its dive at once (`useSeaDive`, pure
`seaDive.hot.ts` `fleeSeenAt`; one already diving keeps its dive). They escape unscored in `SEA_DIVE.diveS` and the
spawner's clear (`bossWin.ts`) fires as soon as they are under. `bossWin.ts`'s rule (nothing reachable is counted
gone) is unchanged; the level's creatures now leave the sea with the Kraken.

**Consequences:** Nothing is scorable after the Kraken on level 3: a player who has not killed the leftovers by the
defeat loses them, as a missed creature dives anyway. `maxScore` and stars are unchanged; the model player (the
review, pacing) shot nothing after the defeat before this either. Another level whose enemies slip away
(`slipAway.hot.ts`) keeps its own rule.

A shorter run has fewer calm seconds after the boss, so the same 4+ seconds weigh more in the bunching p90: CI's pacing
step read level 3 at 4, over its `bunchingP90Max` of 3. The fix spreads the flying fish's lines at 8 instead of 6, rather
than raising the budget, which brought it back to 3.

## 2026-12-03 — Token-heavy runs with subagents are judged per agent (builder, #1481)

**Context:** The watchdog filed every Builders run over 5M weighted tokens. At `builder_parallelism: 4`
a run is a dispatcher (~0.3M) plus four builders, each inside its 2.5M budget (1.1–2.1M in all six runs #1481 listed),
so a healthy run is ~5.5–7M and the issue reopened on runs with nothing to fix.
**Decision:** A run split into agents (the ledger's `agents`) counts as heavy only when it is over 5M *and* one
agent in it is over 3M (`HEAVY_AGENT`, just above a builder's 2.5M stop line). A run without a split keeps the 5M rule.
**Consequences:** A builder that blows past its OVER BUDGET stop is still filed, whatever the parallelism. Raising
`builder_parallelism` raises a run's total without filing anything; the daily total is what `builder_runs_per_day` caps.

## 2026-12-04 — Total JS 675 → 725 KB gz, startup 320 → 321, for #1347's set pieces; each world chunk gets its own budget next (Director, #1471, #1509)

**Context:** Alex's #1347 ("x100 more fun within the existing 10 levels", above anything else) turned into ten level briefs and about 50 build issues: a special mechanic, a shoot-to-trigger, a mid-run twist and a boss phase per level. Each costs ~1–3 KB gz, almost all of it in its own world chunk. By 4 Dec, 20 of them were finished, most QA-approved, and every one was stopped by `jsTotalGzipKB` (675, 691 200 B; `main` 690 959 B). Their measured costs are on #1471: #1456 +3 197, #1460 +2 190, #1467 +2 090, #1429 +2 881, #1461 +2 165, #1476 +1 900, #1462 +1 073, #1452 +3 637, #1474 +1 315, #1470 +1 750, #1457 ~+2 500, #1459 +1 510, #1487 +1 505, #1488 +1 359, #1458 +560, #1494 ~+2 000, #1495 +1 435, #1496 ~+1 550, #1499 +973, #1502 ~+1 000, #1503 ~+3 200, #1497 +402, #1472 ~+2 900. Together that is ≈ 43.1 KB, so ≈ 734 050 B once all of them land. Each also adds 20–115 B to startup, ≈ 600 B in all, against ~450 B of startup room.

**Decision:** one raise covers all of them: `jsTotalGzipKB` 725 (742 400 B, ~8 KB of room, about four more set pieces) and `startupJsGzipKB` 321 (+1 KB). `jsLargestChunkGzipKB` stays. The "700 KB ceiling for ten worlds" (2026-11-30) is retired. It was the Director's own number, set before #1347 put ~100 KB of planned set pieces on the levels, and it guards the wrong thing: a player downloads startup plus the one world they ride, not the sum of all ten. The 2 Dec entry's "a cut comes before the next raise" was met by #1316 (8 KB, merged 2 Dec).

**Consequences:** #1509 (P1) replaces the single total with a budget per world chunk plus one for shared code. A set piece that stays in its world then passes on its own, and creep in `LevelScene` / `index` still fails. Until #1509 lands, the next set piece over 725 files its measured cost on a `budget:` issue as before. The PRs above need only a merge of `main` and `agent:needs-qa` (or ready-for-review for the drafts).

**Also (#1508):** `scene.level7.triangles` 195 330 → 210 000 for #1407's rooftop finale (#1497 measures 207 882). The cost is about 20 tall support towers under the climb and the circuit, which are real structure. It stays under VISION's 250k-per-level bar. Standing the circuit on the roofs instead is a feature of its own, not a cut.

## 2026-12-04 — Build diet: tighter shaders, no console warnings, chunks folded under 2.5 KB (builder, #1507)

**Context:** `main` had 119 B of `jsTotalGzipKB` room and 17 returned PRs waiting on it (#1471). #1507 asked for at least 4 KB gz cut with nothing a player sees changing and no budget moved.
**Decision:** Three build-only changes in `vite.config.ts` / `scripts/glslMinify.mjs`, measured on c287a8f: total JS 690 959 → 685 343 B gz (−5 616), startup 327 224 → 324 819 B gz (−2 405).
- The GLSL minifier also drops the spaces a statement doesn't need (`max( a, b ) * 2.0` → `max(a,b)*2.0`; never beside `+ -` nor on a `#` line), and runs on three's, three-stdlib's and drei's `/* glsl */` literals too; three's shader chunks (plain strings) lose only their leading tabs, so the game's chunk patches that find a line by its text (`darkLightSkip.ts`, `aerialFog.ts`) still match (`scripts/glslMinify.test.ts` pins it): −2.5 KB.
- Terser drops `console.warn` / `console.log` calls (`pure_funcs`), three's ~80 warnings and their text: −1.8 KB. `console.error` stays (the smoke, prod-check and telemetry read errors only); `npm run dev` still prints every warning.
- `experimentalMinChunkSize` 1000 → 2500: −1.5 KB in all, +0.6 KB at startup (#1030 chose 1000 when startup had no room).
**Consequences:** A warning the game needs a player's build to print must be a `console.error`. Don't tighten three's chunk strings past their indentation: the game's patches match their spaced text. Terser's `pure_getters: true` (another −1 KB) was left out: it assumes no property read throws on null, which a library's try/catch could rely on.

## 2026-12-04 — A budget per world chunk and one for shared code; the total is their sum (Builder, Director's call in #1509)

**Context:** Steering #1347 adds about five set pieces per level, each ~1–3 KB gz, almost all of it in its own world's
chunk, which a player downloads only when riding that world. All of them queued on one number, `jsTotalGzipKB`: on 3 Dec
it stopped 20 finished PRs (#1471), and each one-off raise was used up within hours. #1510 raised the total to 725 as a
stopgap and pointed here.

**Decision:** `check:bundle` sorts every chunk a player can download into **world** (`world-<biome>-*.js`) and **shared**
(everything else, a new lazy screen included; the e2e hook and `?theme=` options still don't count), in pure
`scripts/bundleBudgets.mjs`. Each world has its own `worldChunkGzipKB` entry: main's measure on 4 Dec rounded up, plus
~2 KB for each open #1347 build issue of its level (`docs/levels/<id>.md` "Build issues"): themePark 16, desert 26,
ocean 25, arctic 24, volcanic 28, gym 50, city 24, jungle 27, sky 24, mine 25. `sharedJsGzipKB` is main (509.8) + ~4 =
514. `jsTotalGzipKB` stays as a backstop and is their sum, 783 (`bundleBudgets.test.ts` pins that, and that every biome
has a budget). This supersedes the 700 KB "ten worlds" ceiling (already retired by #1510) and #1510's 725. Startup (321, #1510)
and the largest chunk (260) are unchanged. `npm run new-world` gives a new world 10 KB and adds it to the total.

**Consequences:** A set piece that stays in its world passes on its world's room alone; one that adds to `LevelScene`,
`index` or the audio engine spends the shared room, which has ~4 KB and is where drift shows. A world past its budget
or shared code past 514 is still a Director raise with an entry; a world's room is spent by its own brief's issues, not
lent to another world. Raising a world's budget raises the total by the same amount.

## 2026-12-02 — Charge the Jelly: three hits a jelly, a lone hit scores nothing, maxScore at every pop (builder, #1374)

**Context:** Level 3's special mechanic: every hit swells a jellyfish and doubles its worth, the third pops it at four
times its base, and a charged jelly left alone dives.
**Decision:** A jelly's charge (`jellyCharge.ts`) runs 0 → 1 → 2 on hits and the third hit pops it at 4× (72). A hit
before the pop is absorbed in `EnemyBase` (`absorbHit`), so it still counts as a hit (accuracy, the hitmarker and
`enemy:hit`) and the kill counts once in the combo. A charged jelly dives a second after its last hit on its own clock,
in place of the sea dive's "seen" clock, so one being shot never sinks under the rider's fire; one shot and away scores
nothing, which is the price of leaving it. The glow is a material per charge × colour made at load (one shader program,
all warmed), not a per-jelly material or a uniform written per draw. `maxScore` holds every jelly popped at full charge
(level 3 3530 → 5388), so most of it is now the jellies. The waves are thinned so the model player, three shots a jelly,
doesn't leave creatures stacked in one aim circle (`challenge` bunching p90 3): lift lines of five jellies (were seven),
shark lines of three or four spread 6, flying-fish lines of eight (were twelve), the bloom's lines of four jellies spread 8.
The bloom ends on flying fish and a shark line, the last jelly line out at ~26 s: a jelly still charging when the
Kraken arrives draws three of the hits its pads need, and the pacing player then lost the eye at ~52 s unbeaten. With
Dragged Under's fight from below (#1376) the eye stays in view to the end, and the Kraken is beaten at 54 s, a 15.5 s
fight (ride review at the pacing step, `--match-ci`, seed 1337).
**Consequences:** Level 3's jellies take three times the shots; `killNearest` hits a victim until it is gone, so the
smoke's "kill" steps still kill. Another level can turn the mechanic on with `jellyCharge: true` if it has jellyfish.

## 2026-12-02 — Lava bombs: a prop target whose shot hits the enemies round it (Builder, #1377)

**Context:** Level 5's special mechanic is the game's first target that kills other targets. It needed a kind of
collision target, a score that keeps the `challenge` gate's base share honest, and an ember trail.
**Decision:** A bomb is a `kind: 'prop'` collision target (as the sun mirror, #1362): no `enemy:hit` of its own, counted
as shootable by the e2e player. Its airburst calls `processHit(t, false)` on every enemy target in `LAVA_BOMB.blastRadius`
(boss ids skipped), so each victim dies and scores exactly as a shot one would, with no accuracy hit. The bonus for each
kill past the first (`scoring.ts` `AIRBURST`, capped) is added with `addScore` and no `enemy:killed`, so it sits on the
bonus side, outside `maxScore` and the base share; `scoreLimits.ts` counts it. The ember trail is extra instances of the
bomb's own InstancedMesh, not bursts from the shared explosion pool: its 10 slots are what an airburst's kills draw with.
The whistle and the airburst's crack reuse the firework cues (`FIREWORK_BIOMES` now bakes them for `volcanic`).
Each bomb is aimed and armed late (QA round 1 on #1457). Level 5's waves are spread for the bunching gate: at a launch
no more than three enemies stood within 230 of each other, so a bomb thrown at a fixed spot beside the rails burst on
nothing, and the pacing player shot it as it rose out of the crater, a shot taken from the waves. A bomb now climbs into
the thickest knot of live enemies ahead (`lavaBomb.ts` `aimAt`, followed while it climbs), slows into it and hangs, then
drops beside the rails under it. It is a collision target only from that hang (within its blast of the aim) to its
landing. The blast and the knot's radius are 280, about four aim-assist circles at the lift's range; at 230 no knot of
three lasted to the hang.
**Consequences:** A later area weapon (#1387's drakes carrying bombs) reuses `burst`; the e2e player's kill tally now
counts every enemy a hit removes, not only the one it aimed at.

## 2026-12-02 — Flash Freeze statues are the enemy's own group in one ice material, a collision target of their own (Builder, #1381)

**Context:** on level 4 every kill should stand as an ice statue for ~1.5 s that stops a shot until shattered. A statue
could be a separate pooled mesh (copying the enemy's geometry) or the enemy itself kept mounted; the bullet pool tests
targets in list order, so ice in front of an enemy needs an order; the e2e model player hits through `processHit` with
no bullet, so it would never meet ice.
**Decision:** `EnemyBase` keeps the killed enemy mounted after its kill pop (the kill is scored and sent as before), puts
every mesh in one shared `ENEMY_ICE_MAT` (Phong + rim like the balloons, so no new shader program) and registers a
`kind: 'statue'` target with the enemy's hit sphere. `BulletPool` finds the nearest ice a bullet's step crosses
(`segmentHitAt`), hits nothing behind it and spends the bullet on it whatever its pierce. Aim assist never pulls toward
ice. The e2e player gives a hit to the nearest statue between the eye and its victim (`nearestIceOnSegment`, the bullets' own rule), and `sight()`
treats statues as neither targets nor cover. A shatter is 5 points at the combo, bonus score outside `maxScore`, bounded
in `scoreLimits.ts`.
**Consequences:** a freeze level's enemies must be plain meshes (an `EnemyFleet` draws nothing in the group to swap);
the boss's weak points stay out (`BossBase`). The bird's wings take the rest pose under ice (no wing patch on the ice
material). Statues are no enemies for the pacing gate, the radar or the run tally.

## 2026-12-03 — The Kraken's drag is plain track, timed on ride distance (Builder, #1376)

**Context:** Dragged Under could have used a `dropTrack` (the car stops and its piece falls) so the rails really move.
**Decision:** The rails stay where they are: the fight run itself dives under the lagoon (`oceanTrack.ts` `DRAG`), and the
track names that stretch (`TrackParams.dragUnder`, carried onto the arc table by `setPieces.ts` `withDragUnder`) and the
Kraken reads it there (`krakenMotion.ts` `dragSpan`), so no other deep stretch can take the fight over. The grip and the head are
placed by the rider's distance along it, not by seconds, so a slower or faster frame rate can't put the grip behind the car.
The eye shuts (`retract`) on a cycle counted from when the rider goes under.
**Consequences:** Any ride the Kraken fights over with a `dragUnder` stretch gets the drag; without one (Boss Rush on
another track, the turntable) it surfaces as before. Moving or removing the dive in `oceanTrack.ts` moves the fight with it.

## 2026-12-03 — The Storm Roc's carries start from its wings' fall, on game time; the rock pays nothing (Builder, #1402)

**Context:** the Roc's chest gem opens only while a rock is in its talons (grabbed or held). A fixed carry schedule on level seconds would never
open it in the smoke's boss step (which holds the level timer), and a late schedule fails the boss step's check that a
2-hits-a-second player clears the fight in 20 s.
**Decision:** its carries start 0.4 s after both wing gems break and repeat every 6 s (`carryAt`, game time), with no dives
or ball lightning after the wings. The falling rock is a boss projectile target (the review and pacing steps shoot it)
and pays nothing, so `maxScore` and the server's limits are unchanged.
**Consequences:** the boss step's chest surfaces ~1.4 s after the wings (fight 17.0 s of 20). Ending the run on the kill
is left to the follow-up: a `run:cleared` from the boss ends the run before the boss step sees the defeat popup.

## 2026-12-04 — Carrion: a scorpion kill draws crows down, and holds their slip away while they are down (Builder, #1366)

**Context:** Level 2's brief asks for enemies that react to each other: a scorpion shot on the open sand draws the
nearest crows down round the body. Crows fly off once seen for `CROW_FLEE.linger` (2.5 s), shorter than a spiral down,
a stand and a lift-off (6.2 s).
**Decision:** The rule is pure `src/entities/enemies/carrion.hot.ts`: the crows on the level join a module-level
`FLOCK` and post where they are each frame; a scorpion's hit (`Scorpion.tsx` `onHit`, not on the passage's dark floor)
calls `answerKill`, which sends the nearest four free crows within 1100 units (not fleeing, not already down at a
kill, flown in) to a ring 100 units round the body, slots in the order they stand round it. While a crow is down its
slip-away clock stops (`useSlipAway`'s `hold`), so it lifts off and then flies off on what was left of its linger. The
ring's spacing (141 units for four) is pinned over two aim-assist radii at 500 units, so a ring alone is not a bunch.
The ring keeps off the rails (45 units in plan, every route's) and the biome's keep-offs, from `CARRION_GROUND`, which
`EnemySpawner` sets while mounted: it turns its evenly spread spots to clear the most, and a spot it can't clear stays
empty, so fewer crows come down rather than one landing on the track. A crow counts only while it posts (within 0.5 s):
a shot crow's `FlapBird` stays mounted, so membership alone would let the dead answer.
**Consequences:** Only the crow answers (`FlapBird`'s `carrion`); the toucan and skua keep the same code without it. A
kill is a lure, never a scatter: any later reaction of other enemies to a kill should be a different shape (#1366's
brief), not another flock answering.

## 2026-12-04 — Slip the Moorings: lines in the ship's mesh, raiders bail with the cargo (Builder, #1399)

**Context:** level 9 measured exactly its `scene.objects` ceiling (22) before the set piece, so the airship's lines and
shackles as two instanced meshes failed the perf gate (24). Bailing the four raiders out on release (22 s, the busy run
into the corkscrew) lifted the ride review's bunching p90 from 2 to 3, over `challenge`.
**Decision:** `sky/Moorings.tsx` merges the lines and shackles into the airship's own geometry and rewrites their
vertices in the ship's frame each frame (one draw, the shackles lose their metal sheen for a bright brass vertex colour);
the raiders bail out with the first crate (`airshipRelease.ts` `bailOutAt`, 33 s), into the helix's thin stretch.
**Consequences:** splitting the lines back into their own meshes needs a `scene` budget raise from the Director first;
moving the bail-out earlier brings the bunching back.

## 2026-12-04 — `scene.level10.objects` 23 → 27 for the skeleton miners (Director, #1547)

**Context:** #1339 (level 10's skeleton miners, a #1347 build issue, PR #1548) draws each miner as four instanced fleets (cart, skeleton, skull, pick arm) so the parts can move apart for the race, the hit's skull spin and the pick tell. Level 10's ride sat exactly at its 23-object ceiling; with miners on screen it measures 27 objects, 42 draws (budget 46) and 192k triangles (budget 200k).

**Decision:** raise the object ceiling to 27 rather than fold the miner into one merged geometry. Four instanced objects cost four draws at most, and the draw and triangle ceilings, which are what a phone pays for, are unchanged and still hold. Folding would spend a builder session to save nothing a player feels.

**Consequences:** level 10 has no object headroom left: the next level-10 build that adds a scene object brings its measured cost to a `budget:` issue, and the draw / triangle ceilings stay the real gate.

## 2026-12-04 — Auto-merge's merge job has no concurrency group (Builder, #1568)

**Context:** The merge job ran under `concurrency: group: automerge`. GitHub keeps one pending job per
group and a newer one cancels it, and a job waiting for a runner counts as pending. On 4 Dec the runner
queue was ~80 min deep while a PR label, CI completion or sweep queued a merge job every few minutes, so
each was replaced before it reached a runner: no merge for 2 h (78 of 100 runs cancelled) and 13
approved PRs stranded (#1568–#1580).
**Decision:** No concurrency group on the merge job; every queued job runs. Overlapping runs are made
safe in `scripts/automerge.cjs` instead: the merge pins the head SHA, labels are idempotent, comments
are deduped, and a failed merge re-reads the PR and does nothing when it was merged or changed meanwhile
(another run's merge answers "not mergeable", which would otherwise hand a merged PR back to Fix).
**Consequences:** Don't put a concurrency group back on the merge job (`automerge.test.ts` fails it).
After a backed-up queue drains, many small merge jobs run at once; each is a few API calls. Two
overlapping hand-backs of the same conflicting PR can still post the conflict comment twice (harmless).

## 2026-12-04 — Shared JS 514 → 524 KB gz (total 783 → 793) for the sound revamp (Director, #1514, #1517, #1522)

**Context:** Steering #1430 (epic #1432) gives every world its own instruments, SFX and ambience. That code lives in the
lazy audio chunks (`synth`, the arcade bake and engine), which count as **shared** JS under #1509's split, not as a world's
chunk. Shared JS had ~4 KB of room (main 509.8 vs 514). The sound designer measured the revamp's pieces: the world palette
for levels 2–6 (#1435, +1.3 KB, #1514), the palette for levels 7–10 (#1513, ~+1.5 KB), per-world guns, hits and kills (#1445,
+2.5 KB, #1517) and the ambience beds (#1446, +3.8 KB, #1522): ~9 KB in all. None of it touches startup (a few dozen bytes of
pure data at most). The only cut on offer is dropping the instruments and sounds #1430 asks for.

**Decision:** `sharedJsGzipKB` 514 → 524 (the ~9 KB above plus the ~1 KB drift room left after it), and `jsTotalGzipKB`
783 → 793 to stay their sum (`bundleBudgets.test.ts`). Startup (321) and the world budgets are unchanged.

**Consequences:** #1435, #1445, #1446 and #1513 each fit on their own measure once this merges (merge `main`, re-run
`npm run check:bundle`). #1447 (each world's own cues) and the nine rescores are mostly score data and recipes; if one goes
over, it files the same kind of ask with its measure. Code in the audio engine is still shared spend: a per-world recipe
table that grows past a few KB should move into that world's chunk rather than raise this again.

## 2026-12-02 — The Rogue Wave's sharks ride the wave's shared shape, not a placement (Builder, #1375)

**Context:** Level 3's Rogue Wave must show sharks inside its face, riding it at the car. A formation line lands ~700
units ahead along the track, past where the wave is, so no ordinary placement puts sharks in its face.
**Decision:** A wave marked `surf` makes its sharks surf: `EnemySpawner` places them along the crest and `Shark` moves
them each frame from `rogueWaveNow` (`rogueWave.hot.ts`), the shape the wave's own mesh draws, so they never drift out
of the water. Surfers still alive when the crest has passed under the car get away (`onEscape`), as a diver does. The
wave stands only under the car to its measured clearance; the rails down the camelback's far side go through its back
as it rolls in (out of sight behind its crest), since a 60-unit swell can't clear rails 17 units up.
**Consequences:** A `surf` wave needs the level's `environment.rogueWave` (the spawner throws without it). Changing the
camelbacks or `crestSeconds` moves the wave: `rogueWave.test.ts` holds its clearance and timing. A surf wave takes the
same seeded draws as the line formation it replaced (three a shark): with fewer, every later wave's jitter moved and
level 3's bloom put four in one aim circle at 25–32 s, failing `pacing (level3)`.

## 2026-12-03 — The sinkhole opens outside the final lift's turn, not inside it (Builder, #1365, #1474)

The brief put the Giant Scorpion's funnel inside the final lift's climbing turn. A point inside a turn sits at right
angles to the rider's heading for the whole turn, outside a 16:9 frame's ~56° half width (and far outside a phone's),
so the stinger there would be out of sight through the climb. The funnel (`scorpionSinkhole.ts`, `SINKHOLE`) sits on
the outside of the turn, where the lift heads: ahead of the rider from 46 to 53 s and its rim passed by the rails at
~54 s. `scorpionSinkhole.test.ts` checks both against the shipped track.

The hole in the ground is a `discard` in the desert's own sand shader (`SINKHOLE_HOLE`, radius 0 until the dive), so
the funnel mesh under it shows and no terrain is re-meshed; it costs the desert terrain early-z on GPUs that drop it for
a shader with `discard`.

## 2026-12-03 — Crosswind bends the bullet in flight, judged per target (Builder, #1398, #1529)

- **Decision:** a gust drifts each bullet across the view by `bendAt(distance flown)` (the angle off the aim grows to `CROSSWIND.capAngle` 0.11 rad at 140 units and holds), rather than offsetting the ray at the trigger. The drift then depends on how far the target is without the trigger knowing it, and the hit test stays the pool's swept-sphere one.
- **Aim assist** snaps to each target's lead (the point to aim at for the bent shot to land on it), so on `strong` a shot at a near target still lands; the `challenge` gate's `normal` mouse player has no snap and leads by hand (the pacing player models that).
- **"Read the Wind!"** pays +10 when the straight line would have missed the target's hit sphere. `maxScore` holds 2 reads a gust second (240 on level 9): the review's player made 19 in 11.3 s, and its base share stayed at 78%.
- **Scope cut:** the cloud streamers, the harbour's windsocks / pennants and the kites' downwind lean ship in #1468 (builder token budget).

## 2026-12-03 — Echo: level 10's dark is a dark section, the reveal a per-instance fleet attribute (Builder, #1410, #1495)

- The drift's dark is an ordinary `darkSections` entry (#752) on `mineTrack.ts`, so the light, fog and muzzle flash
  dim the way every other dark ride does; a shot pings only while `DARKNESS` is past 0.5. The Ghost Shift (#1411)
  extends it by adding a section, nothing else.
- A bat's outline is a per-instance float (`EnemyFleet`'s optional `instanceEcho`, written from each seat's
  `userData.echo`), not a material per bat: the swarm stays one draw call. The bat shader fades all but its eyes by
  `DARKNESS` and adds the cyan fresnel by the attribute.
- The wave's `echo` flag is the one source of truth: only a bat from an `echo` wave (`EnemyProps.echo`) hides in the
  dark, is outlined and pays the bonus (`ECHO_KILL`, 10), so `maxScore` and `scoreLimits` count exactly those bats. Any
  other bat in a dark section is drawn as normal (instance value -1). `LevelRegistry.test.ts` holds the flag to the
  ride: every bat wave that has flown in (`ENTRY_SECONDS_MAX`) inside a dark section is flagged, and no other. On level
  10 that is the drift's six flocks.
- Only a level with an `echo` wave mounts the pings (`echo` on the biome's Features), so another mine level gets Echo only
  by asking for it.

## 2026-12-04 — Antarctica's shelf is a terrain ravine, broken on level time (Builder, #1384, #1593)

- The ice shelf is real terrain: two `ravines` in the arctic terrain config (`terrainNoise.ts`) cut a flat floor at y 25 in the
  helix's basin and down the Yeti's valley, which was a 120-unit slot before. The sea is one plane 4 units over that floor,
  drawn only after the break (before it, only the crack shows on it); the terrain's own walls are its shore. No runtime re-mesh.
- The break runs on level time (`gameTime() + runStartAt`, like the haboob), so a Boss Rush stage starts on broken ice.
- The blizzard stays the wave's `weather` (one trigger, as #1363 settled): only its `WEATHER_LOOKS` pulse changed shape, a 7 s
  build held through the crest. The smoke's weather step shoots a storm that builds longer than 3 s just before its height and
  wants ≥ 0.75 there (its wave's storm starts ~1 s after the wave's level time; rides stopped at 25.3–26.7 s stalled locally).
- Enemies stand on the floes through `BiomeDefinition.standOn`, a `TerrainContext` given only to the spawner's subtree, so the
  terrain, track trestles and props keep the real ground.

## 2026-12-04 — An assisted shot reads the wind only when the tap itself led (Builder, #1473)

**Context:** In a gust, aim assist (`AimSystem` `findAssistTargetNDC`) snaps a touch tap onto the target's lead, so a tap
straight on a far kite bowed onto it and paid "Read the Wind!" (+10) though the player led nothing (QA on #1469). The
online leaderboard ranks touch and mouse runs together.

**Decision:** The assist still fires at the lead (assist helps a touch player hit in a gust as much as on a still level),
but the shot's kill pays "Read the Wind!" only when the raw tap was already upwind of the target's edge on screen
(`crosswind.ts` `tapLedTheWind`, the screen-space twin of `readsTheWind`'s "the straight line misses"). Unassisted shots
(mouse, assist off, a tap that snapped to nothing) keep `readsTheWind` alone. The level 9 brief says so.

**Consequences:** A touch player earns reads by leading as a mouse player does; the assist only refines the lead. The
pacing player and the `challenge` gate are unchanged (they model an unassisted lead). A new assisted shot type that should
read the wind has to set `AssistedShot.windReadable`.

## 2026-12-04 — The freed whale's ram holds the Kraken's eye open (Builder, #1486, #1562)

- The rescue's outcome is run state in the game store (`whaleFreed`, reset by every `startRun` like `goldenTarget`),
  set by `WhaleRescue.tsx` on the fourth float; the Kraken reads it once its head is under the sea. No event bus: the
  boss mounts long after the rescue and only needs the yes/no.
- The ram is timed on the eye's own clock (`underT`, seconds under the sea with the head there): it lands at 1.6 s (early, so the pacing player still meets it),
  inside the eye's first 2.6 s open stretch, and pauses the open/shut cycle 2 s, so a freed run's eye is open 4.6 s
  before it first shuts. It never damages the Kraken and never scores: the help is time, not hp.
- The ramming whale is 130 long (the netted one is 80) so it reads against the 460-wide head in 40 units of water.

## 2026-12-04 — On the broken shelf, enemies stand in the sea's shallows, not on the floe tops (Builder, #1566, #1593)

- Snowmen walk 90-180 units a second (brutes 50-85) and a floe is ~35 across, with no floes within ~55 of the track, so a
  height that follows the floe under each point would step them up and down several times a second. Instead `shelfFloor`
  stands everything on the broken shelf 1 unit under the sea's surface (`STAND_Y`): feet in the water between the floes, in a
  floe's snow on one (a floe's top is 1.5 over the water), never hovering over black water.
- The lift and the floes rise together with the sea: each point and each floe eases up over the second after the sea
  reaches it (`seaIn`, the same reach the shader draws), the floes from just over the snow, so nothing pops at the split.
- The Yeti stands through the same `standOn` (`LevelScene`'s `bossGround`, the spawner hands it to the boss).

## 2026-12-04 — Fewer Actions runs: Studio status and the merge sweep fire less (Alex, chat)

**Context:** shooterCoaster's runs share the account's concurrent-job slots with Alex's other repos. On 4 Dec
the conflict storm (94 bounces, each a full CI run) took about 30,000 runner-minutes against 10,000–14,000 on
other days, and that evening 162 runs sat queued (113 of them the merge bot) while another repo's CI waited
hours for a slot.

**Decision:** Studio status no longer runs on issue comments, label changes or merge-bot completions; the
15-minute schedule, CI and production-smoke completions, and issues opening or closing keep it current (the
control center shows live status). The merge bot's scheduled sweep runs every 30 minutes, not 10: the control
center starts sweeps when an approved PR waits. The merge bot keeps no concurrency group (#1568); instead the
control center's queue janitor cancels queued merge-bot runs but the oldest, and queued CI for PRs that conflict
with main. Every job has a timeout.

**Consequences:** The status issue can lag a label change by up to 15 minutes. Fewer runs compete for the
account's job slots.

## 2026-12-04 — CI: level-local PRs run their own levels' smoke; pacing in at most three jobs (Alex, chat)

**Context:** A game PR started about 27 CI jobs (14 smoke shards, up to 10 pacing jobs, unit, Lighthouse), each
repeating `npm ci`, the build and the Chromium install. Each job's work is 3–6 minutes, but on 4 Dec a PR's
`verify` took a median ~2.5 h: nearly all of it waiting for a runner. While a PR waited, main moved, so most
approved PRs conflicted again before CI finished (94 bounces that day, each a Fix and a QA session).

**Decision:** `scripts/ciPlan.cjs` plans the smoke shards too. A PR whose game changes all sit in levels' biome folders
(beside docs, tests and `budgets.json`) runs `smoke (ui)` and those levels' shards; anything shared still runs every
shard, and main (after each merge) and the nightly always run all of them. Pacing plays its levels in at most three
jobs, each level in turn, instead of one job per level.

**Consequences:** A level-local PR runs 2–3 smoke jobs instead of 14; a shared-code PR runs 3 pacing jobs instead of
10. A biome change that somehow breaks another level is caught by main's post-merge run or the nightly, not the PR.

## 2026-12-04 — Studio efficiency: smaller context, union-merged docs, fewer repeat sessions (Alex, chat, #1620)

4 Dec 2026, week of 27 Nov: 559M weighted tokens for 187 merged PRs (~3M per merged PR). 70% of it
was agents re-reading their own context; every session started at ~60k tokens; 1,047 sessions, of
which 629 were QA/Fix runs under 250k (mostly merging main after a conflict, and re-runs that found
nothing to do); 45 of 57 open PRs conflicted with main, CODEMAP.md in 43 of them.

- CLAUDE.md (loaded into every session and subagent) is an index now (26 KB → 8 KB); its reference
  moved verbatim to `docs/COMMANDS.md` and `docs/PLATFORM.md`.
- Roles read only the PROTOCOL.md sections their role file names (Director, Maintainer, Reporter,
  Marketer read it whole).
- Feature PRs no longer edit `docs/CODEMAP.md` (in 43 of the 45 conflicting PRs): they add a file to
  `docs/agents/codemap-inbox/`, which the Maintainer folds in nightly, like the decisions inbox.
- Busy docs with short lines (LEVEL-KIT, RIDE-KIT, ASSETS, e2e/README) merge by keeping both sides in
  local merges (`.gitattributes` `merge=union`, `scripts/merge-main.sh`). GitHub's own conflict check
  ignores that, so this only makes agents' merges cheaper; `scripts/unionDocs.test.ts` fails a line or a table row kept twice.
- `scripts/ship-check.sh`: the builder's pre-push checks in one command and one line, under one 270 s cap.
- `pr-consistency` runs on Sonnet; `pr-correctness`, QA and builders stay on Opus.
- `builder_parallelism` 4 → 3; the control center holds new Builders while 15 agent PRs are open and
  stops re-running QA/Fix on a PR whose run already reported (studio-control #13).
- QA still reviews every line an agent writes: no approval is restored without a QA session.

## 2026-12-05 — Don't Walk (#1405) cut from level 7 (Fix, #1500)

Decision (Fix run, applying the Director's #1512 fallback): the set piece is removed, PR #1500 ships only this doc change.

Three placements were built and reviewed (`npm run review -- --level level7`, frames every 0.3 s): the avenue at the first drop's foot (the payoff behind the rider's shoulder), the street x = 600 past the corner (the highway deck hides it), and the launch avenue's first cross-street mouth (a speck at the end of the avenue for the whole 1.5 s the signal is shootable; no hand, no car in frame, 0 jaywalkers). Towers line every kerb, the bots are 57 tall (nothing under the rails), and the straights are short, so no stretch of the ride holds a crossing in view for 2 s. A future set piece for the city needs a stretch where the rider is high and looks down a street.

## 2026-12-05 — Drakes catch the lava bombs: the bomb flies the drake (Builder, #1387, #1679)

Decision (Builder): which bombs are caught is `LevelConfig.lavaBombs.caught` (a subset of `at`), not a `catchBombs` option on
the drake wave the issue suggested. A wave option would need the spawner (shared JS, over its budget on `main`) to tell a
drake it catches; this way every line lives in the volcanic world chunk.

The bomb system (`LavaBombs.tsx`) owns the whole choreography. Each drake holds a slot in `entities/enemies/drakeCarry.ts`;
a caught bomb claims one and writes its place and heading every frame (swoop, carry, leave, all pure in `lavaBomb.ts`), and
the drake takes them in place of its circle. One owner means the bomb in the claws and the drake can't drift apart, and a
shot drake (`enemy:hit`) drops the bomb from exactly where it was.

The drake sent is one out of the frame first, then the furthest: one already in view is the first the rider shoots, so with
the nearest sent the e2e player shot every sent drake on its swoop (two review runs, 0 catches). A drake from out of frame swoops
in as a surprise. A sent drake shot on its swoop frees the bomb to fly on alone, and another is sent if the climb has time.

## 2026-12-05 — Bat roosts: level 10's `startles-roost` (Builder, #1610, #1633)

- **A roost's sleepers are folded in the existing bat fleet, flagged by a mirrored matrix.** Level 10's scene objects are at
  their ceiling (#1547), so a roosting bat is drawn with a negative x scale: the bat is symmetric and its material is
  double-sided and flat-shaded, so the mirror itself shows nothing, and the wing shader reads the sign
  (`determinant(mat3(instanceMatrix)) < 0`) to hold the wings folded and still. No new mesh, material, program or attribute.
- **A shot is judged by its line, at the shot, not by where the bullet lands.** Bullets travel, so the roost judges
  `lastShot` (as level 9's storm puffs do): a line within `ROOST.startle` of a sleeper wakes the roost, unless it passes
  inside a sleeper's hit radius (aimed at it: quiet). A sleeper killed in the last 0.3 s still counts as the shot's target,
  since its kill can land before its shot is judged.
- **One bat to a set, either side in turn.** Two to a cap put four in one aim-assist circle seen down the drift.
- **The drift's two flocks lose two bats each** so the roosts keep level 10 under 4 enemies a second before the finale.

## 2026-12-05: the Medusa's stare is timed by the smoke's 20 s window, not the run's last 2 s (#1395)

#1395 asked for her kill in the run's last ~2 s for the model player (3 hits a second). The smoke's boss step (#452)
asks a 2-hits-a-second player to clear every boss inside its 20 s window. Her fight's waits (rise, uncoiling, the snakes
shut between strikes) count for both players, so a fight the 3-hit player ends at ~58 s is ~23 s for the 2-hit one
(measured: 40 hp failed the step at 23.0 s). The stare's jewels (5 hp each) and a crown of 6 hp (was 12) keep the
boss step at 19.0 s, and the model player's kill moves from 53.4 s to 55.4 s (review at 0.2 s steps, seed 1337). The
last 2 s needs either a wider window for level 6 or a stare that lasts on time rather than hp; a Director's call.

## 2026-12-05 — Shared JS budget 524 → 530 KB gz (Alex, chat)

**Context:** `sharedJsGzipKB` was 524 and main measured 524.0–524.4, so any PR adding shared code failed
`check:bundle`. #1672 (filed by the Fix run for #1469, crosswind, +1.3 KB on the bullet and aim paths every level
runs) asked for 527. By then 32 open PRs were held on the same wall.

**Decision:** Alex raised `sharedJsGzipKB` to 530 (and `jsTotalGzipKB` 793 → 799, which is the per-world sum plus
shared, `bundleBudgets.test.ts`). The extra 3 KB over the ask leaves room for the PRs already waiting.

**Consequences:** The startup and per-world budgets are unchanged. Shared JS grows by ~1% at most. Winning it back
(code that only one level uses moved into its world chunk) is filed as its own issue.

## 2026-12-06 — The Overflow rises on level time (Builder, #1386, #1703)

- **Date:** 2026-12-06
- **Context:** #1386 asked for the lava's level as a function of the seconds since `volcano:uncorked`.
- **Decision:** `volcanic/overflow.ts` drives it on level time (22-40 s) instead. The plug blows by the drop's floor
  (~20.5 s) whoever blows it, before the rise starts (`overflow.test.ts` pins it), so the enemies' footing (the biome's
  `standOn`, read per enemy per frame), the ride review and a run started part way all agree on the lava's height with no
  shared state. The full lake stands at 29, a car's height (`eyeHeight`) under the lowest rails (38.3 at the station).
  No flow from the exit hole: the track rides out through it, so lava there would be on the rails; three flows pour over
  the rim instead, clear of both holes.
- **Not in Boss Rush** (`LevelScene`'s `overflow`), like the other day-ride set pieces.

## 2026-12-06 — smoke shard `level1-steps` budget 210 → 300 s (Alex, chat)

**Context:** `level1-steps` plays level 1 three times with page reloads (quality, speed, chunk retry). It has grown with
level 1: on green CI runs on 5–6 Dec the job took 4.1–6.9 min, about 1.5 min of it setup, against a 210 s budget that
fails past 1.5× (5.3 min). It failed #1620 twice in a row at 5.3 and 5.5 min with every check inside it passing.

**Decision:** Alex raised `smokeSeconds.level1-steps` to 300 s, failing past 7.5 min.

**Consequences:** A real slowdown of up to ~40% on this shard alone would pass unnoticed. Level shards keep their
slow-runner scaling (`e2e/shardTime.mjs`); giving the non-level shards the same is a separate change.

## 2026-12-07 — A fed golem pays exactly the imps it ate (builder, #1611)

**Context:** Level 5's imps feed the lava golems: each swallowed imp makes the golem bigger, one hit tougher and worth more, and the issue holds `maxScore` to the true maximum. A feed bonus above the imp's own worth would make feeding the best play and push the true maximum above `maxScore` by an amount that depends on where imps and golems happen to walk.
**Decision:** Each feed adds `SCORE_VALUES.fireImp` to the golem's kill and one extra hit (`GOLEM_FEED.worth`). Feeding moves points into one kill, never makes them, so `maxScore` (every imp and golem shot) stays exact; the choice is a fast, small hopping target now against one more shot on a big, slow one later (the combo multiplies the bigger single kill).
**Consequences:** Raising `GOLEM_FEED.worth` above the imp's score needs `computeMaxScore` and `scoreLimits` to count feeds first.

## 2026-12-03 — The Big Screen: seen on the approach, a layer pass, the rider's car drawn only there (Builder, #1409)

**Context:** level 7's surprise puts the rider live on the hero tower's screen from a drone's camera. The brief put it
on "the face the helix wheels round from 31 to 40 s", but the helix circles the tower at 240 with the tower's faces at
130: from the seat any panel on the tower, flush or turned, is at least ~57° off the heading for the whole helix (the
edge of an 80° view), and on the approach the street towers south of the street hide the low faces. The game has no
car mesh (the rider is the camera), and a second render pass counts in the frame's draw calls and can add shader
programs after the warm-up.
**Decision:** the screen hangs on a frame off the bottom tier's north face, under its crown (centre 280 up), turned
45° to the east, its east end at the wall: down the street the ride runs west along from 22 to 30 s it faces the rider
over the street towers' roofs (a search over every face, height and turn of the tower, scored by the seconds it is in
view, unoccluded and clear of the rails; `bigScreen.test.ts` pins 23–29 s and a 60-unit clearance). Its back is dark.
The feed is a 192 × 108 target (made like the composer's scene target,
#625) drawn at 15 fps only while `screenInView` says the screen may be seen and the quality tier (high,
medium; not low, which has no bloom) allows; otherwise the screen's one shader shows a still card. The feed camera draws layer 4 only: meshes named
`track*`, `terrain`, `city-towers`, `city-neon`, `hero-tower`, `hero-neon` and the scene's lights (enabled each time the
screen comes into view, so every material keeps its program), plus a stand-in car on that layer alone, compiled at mount
into the feed's target. Hover drones list their ids in `HOVER_DRONE_IDS`; the feed reads their positions from the
collision targets, so only a shootable drone films, and an `enemy:hit` on the feed's drone cuts to static.
**Consequences:** a mesh that should appear on the screen needs one of those names. Renaming the track's or the city's
meshes takes them off the screen. The screen (one mesh) and the car (one, on layer 4) add two scene objects to level 7.

## 2026-12-04 — Level 9's run ends 2 s after the Storm Roc's kill; its rocks aim at the finale's breakable spans (Builder, #1498)

**Context:** #1402 asks for the run to end within 2 s of the Roc's fall and for its rocks to break the rails ahead. A boss
win ends a run only when nothing is left (#961), and level 9 always has enemies up at the defeat (5–7 in the review).
**Decision:** a boss spec's `endsRun` (only `STORM_ROC`) makes its defeat send `run:cleared` at the kill, whatever is
still up, with a 2 s hold (`BOSS_KILL_HOLD_SECONDS`; every other boss keeps 3 s and the nothing-left rule). The enemies
still up then are lost to the score, as they are when the timer ends a run. The finale is slower (`finale` 45 → 22) so
its straight lasts to ~60 s and holds two breakable `jumpGap`s, at 51.5 s and 56.4 s; a rock aims at the first whole
span starting at least `ROC_CARRY.spanLead` (150) ahead of the car and within `reach`, else the rails under it.
**Consequences:** the islands leaving the skyline are left to #1531. The rock still pays nothing; `maxScore` is unchanged.

## 2026-12-07 — Week 8: Alex's playtest of every level leads; themePark chunk 16 → 19 KB gz (Director)

**Context:** Alex played all ten levels on 7 Dec (#1728–#1736). His notes are about finish, not new mechanics:
the Blimp and the gym's rats clip the ground, level 4 scores 17k against ~5k elsewhere, level 7 reports "91 of 88
hit", the Kraken is fought unseen underwater, the Medusa's finale lets you shoot her face, level 9 is bare islands
with a bird for a boss, level 10's Echo rings strobe, and the level 9 and 10 scores are boring. Meanwhile #1347's
set pieces are piling up: 18 open PRs, 13 of them sent back, most for conflicts between PRs on the same level.
Moving level 10 off the Golden Blimp (#1337) moves the Blimp's code from a shared chunk into `world-themePark`,
2.3 KB over its 16 KB budget (#1717).

**Decision:**
- This week's order: production and the gates (#1203, #1692, #1739, #1543), then Alex's playtest issues
  (#1737, #1738, #1745–#1758), then landing the set-piece PRs already open, then the collision-stopping splits
  (#1621, #1622, #1726). New #1347 set pieces wait until their level has no open PR.
- The Medusa's stone gaze moves onto her snakes (#1752); its crawl and stone pests (#1627) are parked behind it.
- Level 9's boss becomes the **Kite Fortress** (#1755), the kite raiders' mothership, keeping the Roc's rock-carry fight.
- Echo's rings go (#1756): a shot in the dark lights where it lands, capped under three flashes a second.
- Every level's model-player score must sit in one band (#1746).
- `worldChunkGzipKB.themePark` 16 → 19, `jsTotalGzipKB` 799 → 802. `sharedJsGzipKB` stays at 530: the Blimp leaving
  the shared chunk and #1742 make room for the ambience beds (#1698 closed without a raise).

**Consequences:** Fewer new set pieces start this week. Alex's notes are the first thing in the report's screenshots.

## 2026-12-07 — Builders keep one open PR per level (Alex, chat)

**Context:** Approved PRs kept conflicting with main and bouncing back to Fix (21 conflict hand-backs on the night of
6 Dec, one PR four times), mostly between PRs for the same level, which edit the same config, scene and test lines.
On 6 Dec level 8 had four open PRs and level 9 three.

**Decision:** The Builders dispatcher skips an issue for a level that already has an open `agent/*` PR, unless the
issue is P1 or `steering` (runbooks/builders.md step 2). The splits that stop mechanics sharing files (#1621, #1622,
#1726) remove the cause; this keeps levels from colliding meanwhile.

**Consequences:** Work spreads across levels; a level with an open PR waits for it to merge before its next issue.

## 2026-12-10 — Thunderheads merge from level 9's second puff wave on (builder, #1401)

The issue listed the 2–4 s ring ("Storm Puffs!") among the merge waves. It doesn't merge: the first puff wave introduces the
puff on its own (its drift, its dodge, its flee) before the rider meets puffs that combine; the `merge` waves are the 9 s
line, "Into the Storm!" and the last ring, two thunderheads each (`THUNDERHEAD.perWave`), so `maxScore` grows by 6 × 25.
It also kept the 10 s scene snapshot of the level 9 smoke in the builder's runs (`budgets.json` `scene.level9`, 22 objects,
set to `main`'s count) free of the thunderhead's tower fleet, one more instanced object whenever a thunderhead is live:
a later level 9 change that brings one into that snapshot needs the Director to allow one more scene object there.
A thunderhead takes 4 hits and pays 70 (the puff's 15 + a 55 bonus) against the 45 of the three it ate; its pulling
puffs hold their flee clock while they drift together, and it rises away unscored after 9 s, so none outlives the run
into the Storm Roc's fight for long.

## 2026-12-10 — level8's challenge: bunching p90 3, base share and boss time stay at the default (Director, #1542)

**Context:** The Bloom (#1418, PR #1542) changes nothing the model player can shoot, but it draws more, which shifts the
deterministic pacing run by one kill (126 vs 125 of 193). One second of the Guardian's first phase (41 s, track 0.806)
then has its four chest parts plus a toucan in one 44 px aim-assist circle, and `pacing (level8)` reads bunching p90 3
against `_default` 2. The builder tried four fight-wave schedules (first V at 40 s, 41.5 s, left/right swapped, 42/43 s):
all read p90 3, because the 41 s bunch is the chest parts and a wave already in flight. Level 8 had this exact entry from
2026-12-01 (#1285) until #1183 spread its waves.

**Decision:** `challenge.level8.bunchingP90Max` 3, as levels 2, 3, 6 and 7 have. Base score share ≤ 0.8 and boss ≥ 12 s
stay at `_default`. Not chosen: retuning the Guardian's chest parts inside a set-piece PR (a gameplay change outside
#1418's scope), or holding the Bloom on a one-second measurement artefact of the model player.

**Consequences:** Five of ten levels now sit at bunching 3; `_default` 2 still holds levels 1, 4, 5, 9 and 10. A level
that measures 2 again loses its entry. If a sixth level asks, revisit the model player's bunch counting for every level
instead of adding entries one at a time.

## 2026-12-10 — The test hook is one module per mechanic (Builder, #1621)

**Context:** `src/testing/e2eHook.tsx` (1,936 lines) was in 27 of the 45 PRs that conflicted with main on 4 Dec: every new mechanic added members to the one `SCTestApi` interface, the one `api` literal and the frame probe.
**Decision:** each mechanic is a module in `src/testing/hooks/` that declares its members on `SCTestApi` by declaration merging (`declare module '../e2eHook'`) and builds them with `defineHook`; `hooks/index.ts` lists the modules one line each, alphabetically. `e2eHook.tsx` only assembles them and has a type (`UninstalledMembers`) that fails to compile while a declared member has no module. Rejected: one `extends` list plus one hooks list in `e2eHook.tsx` (two shared edits per mechanic), and `import.meta.glob` (no compile-time completeness check).
**Consequences:** a new mechanic adds a file and one `index.ts` line. Members are copied with property descriptors, so a getter / setter member keeps working; modules install in alphabetical order, which only orders bus listeners on different events and the `frame` calls (`combat`'s auto-fire before `perf`'s frame stats, as before).

## 2026-12-10 — Level 1's lawn is smooth-shaded (Builder, #1738)

**Context:** Alex's playtest (#1728): level 1's green field "looks like Minecraft". The shared terrain material is flat-shaded on purpose (the low-poly look of the other biomes), so every lawn triangle was its own lit facet.
**Decision:** The park lawn material turns `flatShading` off (the terrain geometry already carries smooth vertex normals) and adds two distance-faded detail samples of the same baked grass texture, no per-pixel noise (#454). Other biomes keep flat shading.
**Consequences:** Don't put `flatShading: true` back on `createLawnTerrainMaterial` to match the other biomes; `grass.test.ts` pins it. Two extra texture fetches on the lawn's fragments; draws and triangles unchanged.

## 2026-12-10 — Level 7: the Helicopter's fall ends the run, its hub shut longer, escorts in its fight (Builder, #1753, #1720)

**Context:** Alex found Neon Metropolis easier than the others (#1734). The review read nothing shootable for 27% of the
run (levels 1–6: 1–9%), 126 enemies (others 160–188), and the run ending 5.2 s after the Helicopter's kill, which fell
as the car reached the rooftop circuit (#1720). The boss step's 20 s window at 2 hits a second holds its hp at 36 (it
reads exactly 20.0 s), and at the review's 3 hits a second that falls at ~54 s whatever the arrival: no hp fits both.
**Decision:** rings of nine (from seven) down the street and a longer Street March before the boss (the lift's waves stay
as they were: at 10 s the scene's triangles are at their 210k budget); the Helicopter
`endsRun` (#1498, like the Magma Titan and the Storm Roc), so drones still up are a lost score, not 5 s of empty sky;
its hub opens 2.5 s of each 3.5 (from 3), which keeps it up onto the roofs (review: kill at 57.0 s, run end 1.9 s later)
without changing the boss step's hp; and a ring of five escorts at 43, 47 and 51 s (`withWavesAt`, as level 2's crows)
to shoot while the hub is shut. The hub's shut time lowers the share of the fight it is shootable (72–75%), so level 7's
`bossFramedShare` floor goes from 0.8 to level 6's 0.7 (the default is 0.6), with its gap and share ceilings tightened
from 3.5 s / 35% to 2.5 s / 20%.
**Consequence:** the boss step's estimate ignores shut lunges, as for every boss; a player at 2 hits a second now
rarely beats the Helicopter before the timer (the pacing step's model player at 0.5 s steps did not), like level 8's and
level 9's bosses.

## 2026-12-10 — Sky Harbour leaves folk for liquid drum & bass (Sound designer, #1757)

**Context:** Alex's 7 Dec playtest (#1735) called level 9's jig set (#1444, 6/8 at 126, fiddle lead) "just OK, boring". #1757 asked
for a redo further from the template: its own groove, colour and an arc (intro, lift, drop, a boss that is its own piece).
**Decision:** Level 9 is now "Flight Deck at Dawn": liquid drum & bass at 172 with a sky orchestra (flute lead, harp, pad,
`synbass` sub), A major, a 48-bar loop shaped like a dance record (glide, answer, lift, a 16-bar drop, breakdown); the
Storm Roc's boss is a 16-bar half-time section in A minor (brass, choir, thunder, gong). `SCORE_KEYS.level9` is A3 major.
The world table no longer has a folk dance or a fiddle lead.
**Consequences:** It is the fastest groove in the game; level 7's boss reaches the same tempo for 8 bars under jazz chords,
which the variety gate keeps apart (level9's nearest score is level1 at 0.56). `stomp` is unused until a world wants it.
A second redo should keep the arc and change the record, not bring the jig back.

## 2026-12-10 — The merge gate re-runs a cancelled `verify` on an approved PR (Builder, #1771)

**Context:** #1519 and #1488 sat `agent:qa-approved` and mergeable for 69 h. Their CI runs of 7 Dec were cancelled
whole within a minute or two of starting (no newer run in their concurrency group; most likely the control center's
queue janitor, which cancels queued CI of PRs that conflict with main, reading `mergeable` just after a merge of main).
`automerge.cjs` treated a cancelled `verify` like a red one, `skip`, and nothing re-runs CI on a head nobody pushes to.

**Decision:** `decide` gives `rerun` for a cancelled `verify`; the gate calls "Re-run failed jobs" on that CI run
(re-runs the cancelled jobs, keeps the green ones) while its `run_attempt` is at most 2, then comments a skip.
A re-run tests the merge commit the run was created with, as any re-run does; CI on main after the merge still
runs on the merged result.

**Consequences:** A cancelled run costs one extra CI run, at most two, instead of a stuck PR. A PR whose run keeps
being cancelled says so in an `Auto-merge skipped` comment and the watchdog's stuck-approved issue.

## 2026-12-10 — Sky Harbour's scene budget raised for the dressed islands (Director, #1788)

**Context:** #1754 (Alex's playtest #1735: "green plains") dresses level 9's islands with harbour buildings, docks and rigging. Its branch measures 23 scene objects and 205 042 triangles (seed 1337) against a budget of 22 / 161 672 that main already sat at; draws stay 38 of 44.
**Decision:** `scene.level9.objects` 22 → 27 and `triangles` 161 672 → 235 800, the scene rule's +15% over that measure. Draw calls are unchanged. The dressing is one merged mesh, so the cost is triangles, not draws, and 236k is in line with levels 1, 2, 4 and 8 (221k–246k).
**Consequences:** Don't lower level9 back toward 162k triangles: the islands' dressing (~41k) and skyline islands (~4k) need it. The next level9 content raise should cut triangles elsewhere first (e.g. a lower-poly skyline) before asking for more.

## 2026-12-11 — One score band for every level (builder, #1746)

**Context:** Alex scored up to 17k on level 4 against ~5k elsewhere (#1731). The ride review's model player (perfect aim,
3 hits/s, seed 1337) did not show it: its score by source (new `score …` line) read level 4 at 9,825 against a median of
~9,700 over the ten (L1 8,447, L2 ~11,190, L3 7,096, L4 9,825, L5 9,721, L6 8,420, L7 6,920, L8 9,750, L9 10,095,
L10 10,360), two thirds of it the combo's. A player who misses is what differs: the snowman family's hit spheres were
2.2× their models' reach (snowman 150 for a 68-unit model, scout 105 for 52, brute 180 for 113; a balloon's is 1.15×),
so nearly every shot near one hit, and snowmen (30) and brutes (50) were worth twice a flier, the richest pool of the ten.

**Decision:**
- Radii to ~1.15× the models' reach: snowman 78, scout 60, brute 130. Snowman 20 points (a scorpion's), brute 35 (a
  golem's). Level 4's `maxScore` 3880 → 3340.
- `src/levels/scoreBand.ts`: an aiming model player, each shot a normal miss of `AIM_MISS` 40 world units (it hits a
  55-radius enemy 3 times in 5), scores each wave member's points at its hit chance. `scoreBand.test.ts` holds every
  level within `SCORE_BAND` 0.5–1.6× the median level, and pins that level 4 as it was fails it.
- Band today: L1 0.59, L2 1.21, L3 0.54, L4 1.37 (was 1.83), L5 1.29, L6 0.89, L7 0.75, L8 1.35, L9 0.95, L10 1.05.
  The floor is 0.5, not the issue's 0.6: level 3's jellyfish (40) and flying fish (35) put it at 0.54 and level 1's
  balloons at 0.59, both small targets a player reads as fair. Level 5 (#1732, ~8k) sits at 1.29, in the band.
- The Yeti's snowball: shot down it pops "Dodged!" (`YETI_SNOWBALL.label`); let by, it splats and breaks the combo,
  as a brute's thrown snowman already did.

**Consequences:** A new enemy's hit radius or score that lifts its level past 1.6× the median fails `npm test`. The
model ignores range and the combo; a level whose targets come much nearer or farther than others' can read wrong.

## 2026-12-04 — Level 8: the Guardian's Swallowed phase retimes its fight (Builder, #1419, #1549)

- **Chest and eyes at 3 hp each (was 4), the heart (the old brow) at 10.** The fight now has a dive (1.5 s, no target) and a
  ride into the throat before its last phase; with 4 hp a glyph the eyes broke too late for the head to be down before the
  car reached it, and the boss ran past the run's end. `maxScore` is unchanged (the heart scores 0, as the brow did).
- **`SPEED.run` 45 → 38** on the finale, so the straight the head lies across lasts long enough for the dive, the throat
  and the heart (lips about 55.6 s, the brake corner about 58 s), and the run ends within 3 s of the kill.
- **The heart is open as soon as the head is down** (no closed approach): the dive is the phase's one blind stretch,
  which keeps `bossFramedShare` over 0.6. A player can break it from outside the mouth; the throat is still ridden.
- **Eyes broken with the car under 300 of the heart** (too late to dive and be down before the lips): it fights standing
  with its heart on its brow, today's fight. A car that reaches the heart unbroken sees it sink away and rear up at its site.
- The throat uses its own copy of the stone material with the rim all but out (same shader program, no new warm-up), so
  its walls stay dark round the heart.
- **The throat's dark section is gated** (`DarkSectionSpec.gated`, `DARK_GATE`): fixed on the track, it would dim the sky
  for 3–4 s at the straight's end whenever the head is not there (eyes unbroken or broken late, a miss, the heart shot from
  down the straight). The Guardian eases the gate to 1 while its head lies across the rails and drops it when the head
  shatters; it resets to 0 when the boss or the level unmounts.
- **The heart is hit as drawn** (`heartRadius`): 30 in the throat, 75 (the old brow glyph's) on its brow, set each frame
  through `BossFrame.resize`, which re-registers the weak point's target when its radius changes.

## 2026-12-11 — Ride-less smoke shards read the runner from a probe anchored to level 1's ride (Builder, #1804)

**Context:** `smoke (mobile)` failed a lint-only PR at 7.1 min (fails past 6.0) with every check green: a shard with no ride had no runner measure, so a slow runner failed it on time alone. ui, menus and level1-steps share the gap.
**Decision:** Every `--shard` run with no ride times a fixed WebGL shader in its browser after its steps (`e2e/runnerProbe.mjs`) and scales its budget like a ride does. A normal runner's probe is not a new budgets.json figure: it is level 1's `smokeRideMsPerFrame` times `PROBE_PER_LEVEL1_RIDE` (probe over level 1's ride, measured on one machine), so the Director's level 1 figure stays the one definition of a normal runner.
**Consequences:** Changing the probe's workload (`PROBE`) means re-measuring the ratio (probe and a `--steps ride --levels level1` run on the same machine). Once CI has a few weeks of `source: 'probe'` time entries, the Director may replace the ratio with a measured `smokeRideMsPerFrame`-style figure per ride-less shard.

## 2026-12-14 — world-jungle 27 → 29, world-themePark 19 → 21; shared JS stays 530 (Director, #1828, #1836, #1764)

**Context:** Three bundle asks were waiting on the Director. The Bloom (#1418, PR #1542) takes `world-jungle` to
28.5 KB gz against 27, after two trims found nothing dead. The Mine Wyrm (#1337, PR #1718) leaves the Theme Park as
the Golden Blimp's only importer, so rollup folds the Blimp's chunk into `world-themePark` (19.9 against 19). Nothing
new loads, and shared JS drops to ~524.5. The world cue sets (#1447, PR #1765) put shared JS 3.3 KB over 530.

**Decision:** `worldChunkGzipKB.jungle` 27 → 29 and `worldChunkGzipKB.themePark` 19 → 21. Each is applied in
`budgets.json` by the PR that needs it (#1542, #1718), on the Director's authority recorded here, so this docs PR
doesn't collide with #1822's adjacent `sky` line. `sharedJsGzipKB` stays 530: the cues fit in the ~5 KB the Mine Wyrm
frees, so #1447 waits on #1337 instead of a raise.

**Consequences:** Both are content the player sees or code that moves, not bloat. A world chunk's room is that
world's alone (#1509), so neither touches startup or other worlds. If #1765 still doesn't fit after #1718, its cue
sets move into the world chunks (#1764's builder option), not into a bigger shared budget.

## 2026-12-14 — Week 9 lands the finished PRs before new set pieces (Director, #1829)

**Context:** Since 11 Dec every pull-request CI run is cancelled from outside the repo (#1829), `main` is red on
`world-sky` (#1812), and nothing has merged since 12 Dec. Sixteen finished PRs wait, most QA-approved, including both
missing M4 bosses (the Kite Fortress #1795, the Mine Wyrm #1718). With one open PR per level (decision 2026-12-07),
nine of the ten levels are occupied by a waiting PR.

**Decision:** Week 9 files no new set pieces. The queue is what is already ready, plus what unblocks as the waiting
PRs merge. New issues touch no level that has an open PR, or wait on it (`agent:blocked`, `Waits on #N`). Once PR CI
works again, the first merges are #1827 (with #1822's budget) to turn `main` green, then the approved PRs.

**Consequences:** Builders may run idle until Alex stops the canceller. That is cheaper than stacking more branches
that will all need merging with `main` again. M4's due date (7 Jan) stays. If the gate is still stuck on 21 Dec, the
next Director moves it.

## 2026-12-11 — world-sky chunk budget 24 → 28 KB gz (Director, #1821)

**Context:** `check:bundle` on `main` fails: world-sky is 26.1 KB gz against 24 (#1820), and 27.0 with the QA-approved Kite Fortress (#1795). The growth is player-visible content: #1754's dressed islands (~4.1 KB, from Alex's playtest #1735) and #1400's cloud parting (~1.7 KB). #1821 found no bundled-by-mistake code, no shared module, and minifier / packing / refactor savings of at most ~0.6 KB; moving code to shared JS would only break `sharedJsGzipKB` (528.2 / 530) instead.
**Decision:** `worldChunkGzipKB.sky` 24 → 28 (main plus #1795, rounded up, ~1 KB room) and `jsTotalGzipKB` 802 → 806 (the worlds' sum plus shared, `bundleBudgets.test.ts`). 28 matches volcanic, the largest non-gym world.
**Consequences:** Don't lower sky back toward 24 while the dressed islands and cloud parting ship. The next sky content that needs room should trim first (#1821 lists ~0.5 KB of refactors: the dressing's `Dresser` class to closures, one parametrised terrace / crag / pond builder) before asking for more.

## 2026-12-04 — The Maelstrom sits left of the second lift, not under it, and fills once the Kraken is up (builder, #1378)

**Context:** The brief put the whirlpool under the second lift, with the Kraken rising out of its eye at the crest. Level 3's second lift runs east along z 150 and the fight run after it faces the Kraken ahead (`pacing.bossFramedShare`); a funnel under the lift would be beside or behind the rider at the crest, the lift's towers would stand in it, and Dragged Under's underwater run (#1376) carries on along the same line.
**Decision:** `environment.maelstrom` is a fixed eye in the lagoon at (170, −30), left of the lift and the fight run, clear of every rail by more than its radius (`maelstrom.test.ts`) and within 40° of the rider's heading from 36 to 41 s. It opens on ride distance from 31 s and is full at 38 s; the sea is cut away over it with one uniform on the water (`WATER_HOLE`) and the funnel is one mesh sunk by its vertex shader, sunk to just above the lagoon floor (40 down there; at first it went 90 deep, through the floor, which hid all of the wall below 40 so the funnel did not read from the seat, #1563), with a ring of spray standing on its rim so it reads at the low angle from the lift. The Kraken's first tentacle surfaces at the eye (`spotAt`: the slam turned until it lands clear of the track), and since a tentacle's base sits 12 units under the sea, the eye then fills over 1.5 s to a broad shallow whirlpool 14 deep, which it stays through the fight. Jellyfish within 4.5 radii once it opens spiral in and are swallowed at the eye, an escape (a miss).
**Consequences:** The funnel's place is level data, held by its test; moving level 3's track means re-checking it. The roar that grows with it is a follow-up (a new looped sound in the arcade engine).

## 2026-12-04 — The Bloom is the jungle biome's, on ride distance, paid for with far trees (Builder, #1418)

**Context:** level 8's mid-run twist grows a nave of creepers over the second half of the ride. It could be a wave event
(`EnemyWave`, like the haboob or the blizzard) on level time, or part of the biome, driven by where the car is.
**Decision:** the biome owns it (`jungle/Bloom.tsx`, pure `jungle/bloom.ts`), placed once and grown on ride distance
(`rideProgress()` past the passage's east door) by one uniform on one merged mesh. It plays the same every run and slows
with the car, needs no wave, and a run that starts past the door (Boss Rush, the e2e hook's `rideTo`) starts grown, with
no horn (it sounds only when the car crosses the door). Its ~6k triangles come out of level 8's far trees (`treeCount`
400 → 360), so `scene.level8` holds with no budget raised.
**Consequences:** the Night Ride gets the nave too (no sun shafts, more fireflies). Once Overgrowth (#1415) lands, the
Bloom may grow creepers across the helix's rails; anything grown must pass `bloom.test.ts`'s clearance checks.

## 2026-12-10 — The Kite Fortress keeps the Storm Roc's id and names (Builder, #1755)

**Context:** Steering #1735 replaced level 9's bird boss with the Kite Fortress, a box-kite mothership, keeping the
Roc's timeline, its rock carries (#1402, #1498) and `endsRun`. The `stormRoc` id is in `BossType`, the turntable, the
smoke's boss checks, Boss Rush and stored runs.
**Decision:** Only the model, its animation, its effects' colours and the display name changed. The id `stormRoc`, the
files (`StormRoc.tsx`, `stormRocAssets.ts`, `stormRocMotion.hot.ts`), the `ROC_` constants and the weak-point ids
(`wing-gem-*` are the storm lanterns, `chest-gem` the storm core, so `level9-boss-chest.png` keeps its name) stay.
The wing sails pitch about their middle spar, where the lanterns hang, and fold only on defeat, because weak points sit
in the root frame: a sail that swung would leave its lantern floating.
**Consequences:** "Roc" in code names this boss. A rename is a pure refactor for later, if it is ever worth the churn.

## 2026-12-11 — Reduced camera motion rides inversions facing the way in (builder, #1823)

**Context:** With the horizon held (world-up), a loop's look turns through vertical and comes out facing backwards over the top: a plain world-up `lookAt` flips 180° there.
**Decision:** `comfortLook` keeps a compass heading frame to frame and takes a look whose heading would reverse mirrored, so a loop tips the view up, levels it at the top and tips it down, never turning round; pitch is capped at 60° and the heading holds while the look is near vertical. The switch also zeroes everything `effectiveShakeScale` scales (rig lean, FOV kick, rumble, shake, wind streaks), like reduced motion.
**Consequences:** A track that truly reverses through a vertical (a shuttle spike) would be ridden still facing the way in. The intro tour and photo camera keep their own motion.

## 2026-12-16 — The Medusa's broken stare runs the ride's clock ahead, then lets it catch back (Builder, #1627)

**Context:** The stone gaze should slow the car to a crawl and let it lurch on when the stare breaks, but the v2 ride is a plan solved ahead by ride time, and spawning predicts the car from that plan (`rideProfile`).
**Decision:** The crawl is authored in the plan (two beats, 49.5–54 s, on a short straight in level 6's finale). Breaking the stare frees it through the ride's drag slot (`track/rideDrag.hot.ts`, level 8's snags use it to hold the ride back): the plan's clock runs 4× through what is left of the crawl, then slower in proportion until it meets the level clock at the 60 s beat. The plan itself is never re-solved at runtime.
**Consequences:** Between a break and 60 s the car is up to ~0.6 m (~30 units) ahead of where spawning predicts it, small against the hall (the crawl itself is that short). A later beat-pinned mechanic that frees the car the same way must also hand the clock back by its next beat, or the run's end finds the car off its storyboard.

## 2026-12-16 — Shared JS stays at 530 KB gz; PRs over it wait for the Mine Wyrm (Director, #1704, #1632)

**Context:** `main` measures 529.9 KB gz of shared JS (542,598 B) against `sharedJsGzipKB` 530. Two PRs are now just
over it. PR #1704 (level 6's catch, #1393) adds the `ropeBite` and `cheer` cues and is ~0.1 KB over. PR #1632 (level 1's
balloon animals, #1608) adds shared scoring and spawner code and is 86 B over. Both asked for a raise to 531.
The Mine Wyrm (#1337, PR #1718, back in QA with `ship-check` green on 16 Dec) takes the Golden Blimp out of shared JS,
because only the Theme Park imports it now. That brings shared JS down to ~524.5 KB (decision 2026-12-14, #1836, which
raised `world-themePark` 19 → 21 for it).

**Decision:** No raise. `sharedJsGzipKB` stays 530. PRs #1704 and #1632 wait for PR #1718 to merge, then merge `main`,
run `ship-check` and go back to QA. Once #1718 lands, the ~5 KB it frees covers both PRs (~0.3 KB) and #1447's world cues (3.3 KB, #1764).

**Consequences:** #1475 (waits on #1393) and #1342 (waits on #1608) stay blocked a little longer. If #1718 is sent
back, the next Director run decides again (the fallback is +1 KB to 531, `jsTotalGzipKB` +1). Winning shared JS back
in general is still #1682.

## 2026-12-16 — Level mechanics register themselves (Builder, #1726)

**Decision:** a level mechanic is a module `biomes/<biome>/mechanics/<id>.ts` (file name = id) exporting `mechanic: LevelMechanic<'<id>'>` and adding its config type to `LevelMechanicConfigs` (`src/types/level.ts`) by `declare module '@/types/level'` declaration merging. Each world's `world.ts` gathers its folder with an eager `import.meta.glob`, so the code ships in that world's chunk; `LevelScene` picks what the level's `mechanics` lists (`runMechanics`: `dayOnly`, `notInBossRush`) and `BiomeEnvironment` mounts it after the Features.

**Why:** the five shared files every mechanic edited (level types, registry, `shared/types.ts`, `LevelScene`, `BiomeEnvironment`) were where approved PRs kept conflicting. Declaration merging keeps the level config typed with no shared line per mechanic; the file name as id keeps one source of truth. The cost: a tsconfig project that typechecks code reading a mechanic's config must include the `mechanics/*.ts` files (the new-world templates' does).

**Migration:** in batches per level, behaviour-identical (rule 7: the old per-mechanic props live beside the registry until their batch moves). First batch: level 4's `mammoth` and `shelfBreak`.

## 2026-12-16 — world-themePark 21 → 22 KB gz for the Golden Blimp's distant pass (Director, #1871, #1463)

**Context:** PR #1872 (#1463, the Golden Blimp's distant pass that snags level 1's Runaway Wheel) measures
`world-themePark` at 21.4 KB gz (21,913 B) against 21 (main 20.8). The ~0.6 KB is new code only (`blimpFlyover.ts`,
`blimpFlyover.hot.ts`, `BlimpFlyover.tsx`); the hull, propeller, gondola and grapple are reused from the chunk, and
inlining its one borrowed helper saved nothing. #1463 is a #1372 follow-up, so it got no "Build issues" room when the
per-world budgets were set (4 Dec, ~2 KB a build issue). Shared JS is unchanged (526.2 of 530).

**Decision:** Raise `worldChunkGzipKB.themePark` 21 → 22, and `jsTotalGzipKB` 808 → 809 so it stays the sum of the
world budgets plus `sharedJsGzipKB` (`scripts/bundleBudgets.test.ts`). It is a player-visible set piece in the
Theme Park's own chunk, which is how the per-world budgets are meant to be spent (#1509). PR #1872 applies those two
lines in its own `budgets.json`. This docs PR leaves `budgets.json` alone so the two don't collide.

**Consequences:** About 0.6 KB of Theme Park room is left after #1463. The next Theme Park set piece that needs more
asks again, and doesn't get it by default.

## 2026-12-16 — Stone pests: a flat shatter bonus, not double score, and a wave her stare lets loose (Builder, #1892)

**Context:** Level 6's brief (d) has the Medusa's gaze turn the pests to stone, a stone pest shattering on one hit for
double score. The Director (7 Dec, on #1627) noted double score works against #1746's cross-level score band, and the
`challenge` gate's base share sat at 76% of its 80% cap. Every paced wave arrives before the boss, so no pest was alive in
the stare (~46–54 s) to turn to stone.
**Decision:** A stone pest's shatter pays a flat `STONE_GAZE.shatterBonus` (10) on top of its kill, scored like a Flash
Freeze statue's (`scoreShatter`, the `shatter` tally), outside `maxScore` and the base share; `scoreSources/stonePests.ts`
bounds it by every enemy of a Medusa level, as Flash Freeze's does. Six rats wait from 41 s for her stare (`releasedBy:
STONE_GAZE.event`, `withWavesAt`), let loose as the stone leaves her eyes so it catches them where they land, in
two `line` formations on the pit floor left of the rails, as near the car as the floor shows in her stare's view (rats
nearer run under the car before the stone reaches them, and her dais, the rails and the combo ring hide the rest), so the stare always has pests to catch; their kills are in `maxScore` (3890 → 3998).
Stone is any live pest inside `PETRIFY`'s reach and outside `PETRIFY_BREAK`: it holds still, wears
`ENEMY_STONE_MAT` (the ice's program) and ignores `absorbHit`. That stone is a darker grey than the hall's petrify grey,
with a bright chalk rim: in the hall's own grey a statue on the petrified floor didn't read at all (#1900).
**Consequences:** Doubling a pest's points would need the score band and base share re-measured.
Any boss that sets `PETRIFY` turns pests to stone (only the Medusa does).

## 2026-12-17 — Level 6's stare rats drawn 3x, not moved nearer (Builder, #1904)

**Context:** QA of #1900: the six rats her stare turns to stone were ~10 px flecks at 1x, ~850 units out on the pit floor
(the nearest floor her stare's view shows), and read as rubble.
**Decision:** A new `EnemyWave.scale` draws a formation wave larger; the stare rats are drawn at 3x (hit spheres too), spaced
1.5x wider so they don't overlap, and moved 50–100 units further ahead so the larger bodies clear the bottom of the screen.
Moving them nearer was ruled out: nearer floor is out of her stare's view, and #1900 found rats nearer run under the car
before the stone reaches them. Wall ledges would have needed a new placement for one wave.
**Consequences:** The stare rats are giant rats, readable as stone statues at 1x; their larger hit spheres make the shatter
easier, which the flat bonus (`STONE_GAZE.shatterBonus`) already keeps out of the score band.

## 2026-12-17 — world-themePark 22 → 23 and shared JS 530 → 531 KB gz for the Golden Blimp's catch (Director, #1888, #1887)

**Context:** PR #1912 (#1888, part 1 of Alex's steering #1887: the rails' end seen ahead, the hook reaching the car, the
jolt felt) measures `world-themePark` 22.1 KB gz (budget 22, main 21.9) and shared JS 530.3 KB gz (budget 530, main
529.7). The Theme Park part is the tow's catch (`blimpTow.hot`, the hook, the carrier sharing it). The shared part is the
tow gate in `mechanicsGeometry.ts` (every tow gets it) and the camera jolt in `CoasterCamera` / `towCatch.hot.ts`; the
builder already folded the two blimps' grapple code into one helper and compacted the gate. The 2026-12-16 decision
(#1704) held shared JS at 530 until the Mine Wyrm (#1718) freed ~5 KB; #1718 merged, and #1704, #1632 and the world cues
have since spent that room (main is back at 529.7). Its stated fallback was +1 KB to 531.

**Decision:** Raise `worldChunkGzipKB.themePark` 22 → 23 and `sharedJsGzipKB` 530 → 531, and `jsTotalGzipKB` 811 → 813
so it stays the sum (`scripts/bundleBudgets.test.ts`). This is a P1 steering item from Alex, player-visible in level 1's
first 50 s, and the shared code is generic tow / camera code, not one level's. Applied in PR #1912's own `budgets.json`.

**Consequences:** About 0.9 KB of Theme Park room and 0.7 KB of shared room remain for the rest of #1887 (the gondola
target, the set-down, the audio). The next ask over 531 shared does not get a raise: winning shared JS back is #1682,
which should come before more shared growth.

## 2026-12-17 — The Ocean world's chunk gets 26 KB (Alex, #1923)

**Context:** #1920 (the flying-fish shoal) put `world-ocean` 4 bytes over its 25 KB budget once it merged, and main was red
from 13:22Z with nobody assigned to fix it. Trimming found 2–3 bytes, which the next Ocean change would undo.
**Decision:** Alex raised `worldChunkGzipKB.ocean` to 26 KB, and `jsTotalGzipKB` by the same 1 KB (it is their sum).
**Consequences:** Ocean has about 1 KB of room: the level 3 work still open has to fit in it. Builders now take a red
main before anything else (`runbooks/builders.md` step 2.0).

## 2026-12-16 — Sky Harbour's turf is one mesh of per-island hills, not relief in the shared island geometry (Builder, #1839)

**Context:** Every island is an instance of one unit `islandGeometry()`, but what stands on each one (`skyDressing.ts`) is
seeded per island, so a height field in the shared geometry can't keep a flat spot under each prop.
**Decision:** The instanced islands draw only the keel and the turf band (`islandGeometry(false)`); their tops are one
merged mesh built per island from the layout and the dressing (`islandTurf.ts` `skyTurf`), in the lawn shader
(`shared/lawn.ts` `createIslandTurfMaterial`, one more draw). The turf only rises over the island's top, never dips, and
falls flat over every prop's footprint, the lighthouse, the mast and the rails' strip, so nothing on it can float or sink.
The Kite Fortress's carried islands and the Storm Roc's rocks keep the flat-topped `islandGeometry()`.
**Consequences:** Anything new standing on an island's turf must be in the dressing (with a `footprint`) or a spot in
`skyTurf`, or a hill can bury its foot. The lawn shader lives in `shared/lawn.ts`, out of the title's startup chunk.

## 2026-12-18 — A world may carry its levels' music scores (#1682)

**Context:** shared JS sat at 530.8 of 531 KB gz with PRs waiting on it. The level score texts (`audio/scores/<level>.scrim`) were all in the shared synth chunk, so every player downloaded every level's music.

**Decision:** `World.scores` holds a level's score in its world chunk; `loadWorld` adds it to `SCORES` (`audio/scores/table.ts`, a module with no imports so the level core does not pull in every score). Only levels 7 (city) and 10 (mine) moved: the other worlds have no room under their `worldChunkGzipKB` (ocean, sky, Theme Park, volcanic, jungle are within 0.1 KB). The `.scrim` files stay in `src/audio/scores/` for the sound designer. A level's music now starts once its world is loaded (it always was before the level could start).

**Consequences:** shared JS 530.8 → 526.3 KB gz with the other moves in #1682 (gym's junction sign and belay rules, the desert's wake planner). Moving another level's score into its world is a one-line `scores.ts` once that world has room. City is 23.1/24 KB and mine 26.3/28 KB afterwards.

## 2026-12-18 — The Mine world's chunk gets 28 KB (Director, #1736, PR #1817)

**Context:** Alex's level 10 playtest (#1736) asked for more going on along the ride. The Ghost Shift (#1411, PR #1817)
is one of the set pieces that answer it. Its PR was QA-approved and then blocked on `check:bundle`: `world-mine` measures
26.0 KB gz against a 25 KB budget (main alone is 24.3 KB). The 4 Dec rule for `worldChunkGzipKB` gives each world
main's measure plus about 2 KB for each open #1347 build issue of its level. The Mine Wyrm, the Coil, Echo and the
Singing Geode have since used that room. Two of level 10's build issues are still open: the Ghost Shift (#1411) and
the mine floor (#1840).
**Decision:** raise `worldChunkGzipKB.mine` from 25 to 28 KB, which is the Ghost Shift's measured 26.0 KB plus ~2 KB
for #1840. Raise `jsTotalGzipKB` by the same 3 KB (it is their sum). The world chunk is lazy, so startup JS is
unchanged and `sharedJsGzipKB` stays where it is.
**Consequences:** the Mine has about 2 KB of room left after the Ghost Shift, and #1840 has to fit in it. Any later
level 10 work comes back to the Director for a budget decision instead of trimming the Ghost Shift.

## 2026-12-18 — The smoke's time gate reads the runner from its build, and scales time past the runner (Builder, #1935)

**Context:** Two QA-approved PRs (#1933, #1934) sat red on the shard wall-time gate with every check green. Over 191 CI
shard runs (17-18 Dec) the runners split into normal (`npm run build` ~33 s) and slow (48-54 s) ones; on the slow ones
every shard took ~2x its normal time while level rides rendered only ~1.66x slower, and the ride-less shards' render
probe (#1804) never once read a slow runner (its normal, 87 ms, came from a 4-core session's ratio, not from CI).

**Decision:** ci.yml times the smoke job's build into `SC_BUILD_SECONDS`; `e2e/shardTime.mjs` takes the slower of
render (ride / probe) and build (`NORMAL_BUILD_SECONDS` 33, the lower quartile of those builds) and scales the budget by
that slowness to the power 1.5 (`WALL_PER_RUNNER`), still capped at 2x. On a normal runner nothing changes, and the
latest any run may pass is still 2 x 1.5 = 3x its budget, so no regression passes that could not pass before; a slow
runner just reaches the cap sooner. Under the new rule none of the 191 runs fails; under the old, 3 did.

**Consequences:** `NORMAL_BUILD_SECONDS` drifts up as the code grows (a slower build reads as a slower runner, so a much
heavier build loosens the gate a little): re-measure it from CI's build steps if normal-runner builds move past ~38 s.
Lowering it, or raising `WALL_PER_RUNNER`, loosens every shard. The probe stays, but on CI the build is what reads a
slow runner for ride-less shards today. level7's `smokeSeconds` (210) is below its normal-runner time (~266 s), so it
warns on every run: a budget question for the Director, not this gate.

## 2026-12-18 — No shared JS raise for the Maelstrom roar; #1682 first (Director, #1948, #1564, PR #1594)

**Context:** PR #1594 (#1564, level 3's Maelstrom roar) measures shared JS 531.2 KB gz against `sharedJsGzipKB` 531,
after its builder cut the overage from 2.2 KB to 0.2 KB. The rest is ~0.5 KB of new voice code in the audio engine
chunk; cutting further would drop part of the roar. The Ocean world chunk is full (26,589 / 26,624 B), so the code
can't move there either. The 2026-12-17 decision (#1888) raised shared JS 530 → 531 and said the next ask over 531
gets no raise: #1682 (move one-level code out of the shared chunks) comes before more shared growth.

**Decision:** No raise. `sharedJsGzipKB` stays 531. #1682 becomes P1 and `agent:ready` (M4) so it is built next.
#1564 stays `agent:blocked` with `Waits on #1682`. Once #1682 merges, PR #1594 merges `main`, runs `ship-check` and goes
back to `agent:needs-qa` unchanged.

**Consequences:** The roar (P3, sound polish) ships a day or two later. Every shared raise since 5 Dec has been a
fallback; the budget only holds if it is won back before it is spent. When #1682 lands, the next Director run lowers
`sharedJsGzipKB` toward main's new measure plus the roar's ~0.5 KB.

## 2026-12-18 — World chunk raises for six finished PRs; shared JS lowered 531 → 528 (Director, #1951)

**Context:** Six finished PRs sat in draft or `agent:blocked` on budgets (#1926, #1880, #1896, #1764, PR #1817, PR #1594).
`main` after #1682 measures shared JS 526.3 KB gz and themePark 23.0 / 23, jungle 28.9 / 29, sky 28.0 / 28, volcanic 28.0 / 28,
mine 26.3 / 28. Each PR's builder measured its own cost and found no dead code to cut; the costs are set pieces from the
level build issues (#1347 rule: ~2 KB per open build issue of a world), not drift.

**Decision:** `worldChunkGzipKB`: themePark 23 → 24 (#1922, Blimp hand-off, +0.4), jungle 29 → 32 (#1875 toucan clutches +1.9,
#1909 registry +0.25, #1765 world cues +0.7), sky 28 → 31 (#1897 island turf +1.5, #1765 +0.6), volcanic 28 → 29 (#1765 +0.5),
mine 28 → 29 (#1817 Ghost Shift +1.7 on main's 26.3). `scene.level8.objects` 90 → 95 (#1875: the clutches are two small meshes;
draws 61 of 114). `sharedJsGzipKB` **lowered** 531 → 528: main's 526.3 plus the Maelstrom roar's ~0.5 (#1594), as the #1948
decision promised once #1682 landed. `jsTotalGzipKB` 817 → 823, the sum.

**Consequences:** Total JS ceiling +6 KB for five player-facing features, paid for in part by taking back 3 KB of shared room.
Shared JS growth stays the thing to resist: per-world code goes to world chunks. A world that fills again gets a trim issue
before another raise.

## 2026-12-18 — world-gym 50 → 51, world-ocean 26 → 27 for #1765's world cues (Director, #1953)

**Context:** #1952 sized its raise for PR #1765 (#1447, P1, each world's own cues) from the three worlds over when #1764 was
filed. Since then #1950 (#1682) moved the gym's junction sign and belay rules into world-gym (main 49.5 / 50), and world-ocean
sits at 26.0 / 26. Each world's nine cues cost ~0.6 KB in its own chunk; there is no shared boilerplate left to move, and
cutting ocean's 0.6 KB would mean dropping cues from its set.

**Decision:** `worldChunkGzipKB` gym 50 → 51, ocean 26 → 27; `jsTotalGzipKB` 823 → 825, the sum (`sharedJsGzipKB` stays 528).

**Consequences:** +2 KB total ceiling for a P1 audio feature that ships in every world. Gym and ocean are now full again
(50.1 / 51, 26.6 / 27): the next set piece in either gets a trim issue before another raise.

## 2026-12-19 — Boss defeat cue 2.5 dB lower in every world (Sound designer, #1978)

**Context:** Level 1's boss mix held its short-term max at −12.9 LUFS (target −15…−13) in the 3 s after the defeat, where the
defeat cue, the score's sting and the kills all land. Each world's defeat is baked peak-normalised (`bake.ts`), so trimming a
part inside the cue (its crash, its brass) changed nothing: only the catalog level moves it.
**Decision:** `ARCADE_SOUNDS.bossDefeat` goes from −10 to −12.5 dB (`src/audio/sfxDesign.ts`), for every world. The score's
sting carries the moment a bar later; the cue is the impact under it.
**Consequences:** level 1's boss mix measures −13.2 LUFS short-term max. Other worlds' boss mixes only get quieter at the
defeat; raise it back per world only with a render that shows the sting still clear of −13.

## 2026-12-19 — world-mine 29 → 30 KB for the Ghost Shift (Director, #1982)

**Context:** PR #1817 (the Ghost Shift, #1411) measures world-mine 30058 B gz against 29 KB, 362 B over. #1951 sized mine 29
from main's 26.3 KB, but main's mine grew to 27.2 KB with the Mine Wyrm (#1718) before the shift landed. The builder already
cut 222 B (stamp lift into the shader, `/* glsl */`-tagged snippets, `tAtDistance` reuse); what remains is the feature itself
(the ore stamp alone is ~0.45 KB), and shared JS (527.8 / 528) has no room to move code into.

**Decision:** `worldChunkGzipKB.mine` 29 → 30, `jsTotalGzipKB` 825 → 826 (the sum). Keeping the whole shift, ore stamp included,
over cutting a machine from a finished P-level set piece.

**Consequences:** Mine has ~0.6 KB left after #1817. This is the mine chunk's fourth raise for the same level (25 → 28 → 29 → 30):
the next mine set piece that doesn't fit gets a trim issue first, not another raise.

## 2026-12-19 — world-mine stays at 30 KB; the mine floor fits by trimming (Director, #1988)

**Context:** PR #1989 (#1840, level 10's dressed floor) measures world-mine 31.1 KB gz against 30, ~1.1 KB over, and asked
for 30 → 32. The same day #1982 raised mine 29 → 30 for the Ghost Shift and said the next mine set piece that doesn't fit
gets a trim first, not another raise (it would be the fifth: 25 → 28 → 29 → 30). The floor is dressing, not a mechanic, and
its new pure module alone is ~1.4 KB gz.

**Decision:** Refused. `worldChunkGzipKB.mine` stays 30 and `jsTotalGzipKB` 826. #1989 fits under 30 KB itself, in this
order: tighten `mineFloor.ts` (table-driven placement, fewer distinct piece kinds, shared helpers with `mineLayout`);
trim existing mine-chunk code it touches (duplicate GLSL snippets, dead branches, the #1825 pure stamp/cart rules once
merged); only then drop parts (puddles and heaps ~0.6 KB, then the floor material ~0.3 KB). Relief and the beam-instanced
rails, timbers and rubble are the parts to keep.

**Consequences:** The mine chunk's room is now earned by trims. Any later level 10 build issue whose PR doesn't fit carries
its own trim in the same PR; the Director raises mine again only with a measured trim already on `main`.

## 2026-12-19 — world-mine 30 → 31 KB for level 10's floor, after its trims (Director, #1991)

**Context:** #1988 refused a raise and asked #1989 (#1840) to fit by trimming. The builder trimmed 227 B on the branch
(one dispose loop in `Features.tsx`, the shell cull removed, dressing sited on a grid) and measured trims that didn't pay
(shared `onBeforeCompile` helper +13 B, terser unsafe flags −51 B over the whole build). It is still 535 B over: main's mine
chunk grew ~0.6 KB with #1825 after the first estimate. Relief alone fits but doesn't show in the level 10 shot, so it
wouldn't meet #1840. Funding the floor from Mine Wyrm, `mineEnemyAssets` or the score would cut play for dressing.

**Decision:** Raised. `worldChunkGzipKB.mine` 30 → 31, `jsTotalGzipKB` 826 → 827 (the sum); shared JS stays 528. The trim
#1988 required was done and measured in the same PR, which is the condition it set for later level 10 work.

**Consequences:** This is the mine chunk's fifth raise (25 → 28 → 29 → 30 → 31) and its last for M4. #1989 leaves ~0.2 KB.
Any further mine work that doesn't fit funds itself from mine code in the same PR, or drops parts; the Director won't
raise mine again before M5.

## 2026-12-19 — The Big Screen's feed goes to a drone the rider can't see; the review counts it on air (Builder, #2008)

**Context:** the review reported the Big Screen live for 0.0 s. Two causes: the review renders at `--quality low`, which
shows the still card by design (#1409), and on medium the model player shot each feed drone within about a second of it
going on air (2.5 s live in 23–29 s, cut by kills).
**Decision:** the feed takes the nearest drone the rider can't see (outside the view's diagonal cone, widened by its
body; `bigScreen.hot.ts` `riderSees`), on any side of the car (a passed drone films the car's tail), one in view only when none is hidden, and one hiding the screen last; after `HOLD_SECONDS` a drone that comes into view
gives way to a hidden one. Shooting it, once it is in view, still cuts to static. The review's `big screen:` live
seconds count the feed on air with the screen in view (`bigScreen().onAir`), the same on every tier; its feed
pictures are still 0 on low.
**Consequences:** a filming drone behind the car is allowed (it was not before). Restoring "only drones ahead" brings
the kills back to the feed. The low tier still draws no feed.

## 2026-12-19 — New pacing budget: afterBossSecondsMax per level (Builder, #2010)

**Context:** RIDE-KIT rule 4 says the run ends on the fight, and the ride review measured the run after the boss falls
(`bossTail`), but nothing gated it: on 19 Dec level 1 ran 4.9 s past its boss's kill, level 2 4.5–5.0 s, level 6 4.4 s.
**Decision:** `budgets.json` `pacing.<level>.afterBossSecondsMax`: the smoke's `pacing` step fails a level whose run goes on
longer than that after the boss falls (`bossTailProblems` in `e2e/pacingMetric.mjs`, under the entry's `knownOver` like the
gap and share). Set at the higher of the nightly pacing step and the ride review on main, rounded up to the next 0.5 s
(a ratchet, not a raise); level 10's boss is never beaten by the model player in either, so it takes the loosest measured
value, 5 s. A boss left standing passes this gate: whether it can be beaten is the framing and challenge gates' job.
**Consequences:** ~2.5 s is the target. A level issue that shortens its ending lowers its own value in the same PR; raising one
is the Director's (hard rule 6).

## 2026-12-20 — Level 7's Big Screen grows from its mount, and its lens sees past the towers (Builder, #2019)

**Context:** The Big Screen was on air for most of 23–29 s but read as nothing: 168 × 94.5 at 900–1300 out, its lower
part behind the street's far towers and the wave banner, and the feed's picture was mostly a tower's wall, because the
drone on air (picked for range and for being out of the rider's view) seldom had a clear line to the car.
**Decision:** The screen is 1.75× (294 × 165.4), grown from its mount: its east end stays at the tower's north wall and its
foot at 233 up, so it grows outward and upward (its centre moves; the mount does not). The feed camera's near plane sits
`FEED_CLEAR` (40) short of the car instead of testing the drones' sightlines against the towers: a long lens looking past
the towers gives the same picture of the car as a clear one, and it costs one line and no tower list in the feed's rules.
The lens frames 9 units round the car (was 26), its narrowest field of view 3° (was 8°).
**Consequences:** From about 27 s the screen's top half shows above the "Grid Down!" banner with the car on its rails in the
picture. At 24–27 s it is still under the wave banner ("Spotted!") in the review: moving the screen higher, or the banner,
is the Director's call (follow-up issue). Feed cost unchanged (192 × 108, 15 fps).

## 2026-12-20 — world-jungle 32 → 33 KB for level 8's foliage; jungle's last raise for M4 (Director, #2041)

**Context:** #2014 (PR #2042) makes level 8's foliage read as leaves (sun/shade leaf shader, the ferns' leaflet cut,
wrapped normals, the creeper restyle). main's jungle chunk is 31.9 KB of 32; the PR adds ~0.9 KB gz after its own trim
(+1.2 → +0.9 by normal-wrapping the existing props instead of rebuilding geometry; level 8 triangles unchanged). The
offered cut, the leaf grain (~0.25 KB), would still leave the chunk over 32, so it doesn't avoid a raise.

**Decision:** Raised. `worldChunkGzipKB.jungle` 32 → 33, `jsTotalGzipKB` 827 → 828 (the sum); shared JS stays 528. The PR
keeps all its parts, grain included (~32.8 of 33). Same rule as mine in #1991: the trim was done and measured first.

**Consequences:** Fourth jungle raise (27 → 29 → 32 → 33) and its last for M4, ~0.2 KB left. Later jungle work that
doesn't fit funds itself from jungle code in the same PR, or drops parts; the Director won't raise jungle again before M5.

## 2026-12-20 — A flicker ceiling per level in the pacing step, counted on the scene canvas (Builder, #2035)

**Context:** RIDE-KIT rule 8 (no flicker) was only seen in the ride review, by hand. The pacing step plays every level's
whole run on CI (a PR's `pacing (<level>)` jobs) and nightly, so it holds the gate, with the review's own count
(`scripts/flicker.mjs` `flickerSpikes`).
**Decision:** each settled step draws the scene canvas (no HUD) down to 96×54 once, after the render of its second held
frame (`src/testing/hooks/sceneProbe.ts`; a draw reads the whole canvas back, ~50 ms on SwiftShader: drawn on every held
frame the step took 11% longer, once a step ~2%). `budgets.json` `pacing.<level>.flickerSpikesMax` is the measured worst
region ×1.5 rounded up: at 0.5 s steps camera swings and kill pops alone give 5–11 spikes a region, moving by ~2 run to
run (wall-clock shaders), so neither the gun's region nor kill pops are excluded; the margin carries them.
`flickerKnownOver` is its own key, so it never excuses a pacing ceiling.
**Consequences:** the gate catches a light or sprite that blinks across 0.5 s steps, not a strobe faster than that:
level 10's (#2029, 20 a region in the review's 0.1 s steps) reads 7 here. Level 6 has no ceiling until the nightly's
`pacing.json` gives one (its step runs past a local session's cap).

## 2026-12-20 — world-ocean budget 27 -> 28 KB for the Kraken pad fix (Director, #2044)

**Context:** `world-ocean` had 6 B of headroom (27,642 of 27,648 B gz). #2045 (the Kraken's arms lower, for #2031's
pads opening out of the rider's aim, P2) adds ~150 B. A builder searched the chunk for a cut (#2044): #2066 takes the
last behaviour-neutral one (untagged GLSL, -50 B); what remains is hand-tuned boss and art code, so a 0.1-1 KB cut
would mean reworking it.
**Decision:** raise `worldChunkGzipKB.ocean` to 28 KB and `jsTotalGzipKB` 828 -> 829 (their sum, `bundleBudgets.test.ts`).
A readable boss fight on level 3 is worth 1 KB of a lazy world chunk that only level 3 loads.
**Consequences:** ~0.8 KB headroom after #2045. This is the ocean chunk's last raise for M4: later ocean work funds
itself with its own cuts, and the Director refuses further ocean raises this milestone.

## 2026-12-20 — One score scale: a jelly's charging hit is a combo link (builder, #2073)

**Context:** The combo pays 55-75% of a run, and its multiplier climbs with kills. In the ride review (seed 1337) level 3 scored 5,937 (109% of `maxScore`) against a median level's ~9,800 (~240%): its jellies take three shots each (Charge the Jelly, #1374), so the same three hits a second made half the kills and the chain rarely left 1x-2x. Every other level sat within 0.78-1.26x of the median on both score and share; level 3 was the only one out (0.60x, 0.46x).
**Decision:** Fix the cause, not the scale: each charging hit on a jelly counts in the chain (`registerChainHit`), so a level of three-shot enemies feeds the combo at the player's hit rate like the others. Rejected: a per-level combo scale or tier pace (a tuned number per level that drifts as waves change, and the tiers are read by the HUD, audio, shake and frenzy from the count), a `maxScore` with an expected combo (changes every level's stars and fixes the share but not the leaderboard score), and a lower multiplier ramp (squeezes everyone toward level 3 but leaves its share out of the band). `scoreBand.ts` `chainLinks` models it and `finalBandProblems` checks the measured reviews against `FINAL_BAND` (0.7-1.4x).
**Consequences:** Level 3 reviews at 9,742 (180%), 0.99x the median score and 0.75x its share; no other level changes. Old level 3 bests (scored without the chain) are easy to beat; they are not migrated. Level 3's Tidal Chain medal ("Chain 25 hits in a row") now counts the charging hits its wording names. No CI gate on the final score yet: the pacing step reviews one level at a time, and the band needs all ten.

## 2026-12-20 — The ride review counts flicker as the pacing gate does (Builder, #2079)

**Context:** the review counted flicker on a page screenshot (HUD and its own red/green label included) every 0.1 s step;
the pacing gate on the scene canvas every 0.5 s. Level 8 read 27 in the review against a ceiling of 9 set on the gate,
so a builder couldn't tell from the review whether the gate would pass.
**Decision:** both go through `scripts/flicker.mjs` `sceneFlicker`: the review draws the scene canvas down with the same
hook (`probeScene` / `sceneLuma`, `FLICKER_PROBE`) and its 0.1 s probes are thinned to one per 0.5 s of level time before
counting. The gate stays at 0.5 s (counting at 0.1 s would mean 5× the steps on CI). The review keeps an ungated
`every 100 ms step` line, since the gate is blind to a strobe faster than 0.5 s (#2029). On the unified measure level 8
reads 9 (two runs), every level is at or under its ceiling, and level 6 gets `flickerSpikesMax` 14 (9 ×1.5, #2058).
**Consequences:** the review's verdict line is the gate's; a fast strobe shows only on the review's ungated line.

## 2026-12-20 — world-sky budget 31 -> 32 KB for level 9's island keels (Director, #2089)

**Context:** `world-sky` had 22 B of headroom (31,722 of 31,744 B gz). #2078 (P2, from Alex's playtest #1735) replaces
every island's one brown cone with a seeded rock keel (strata, crags, a leaning spire) and adds ~490 B gz after cutting
the keel from ~930 B and deleting the cone. The builder found no behaviour-neutral ~0.5 KB cut elsewhere in the chunk.
**Decision:** raise `worldChunkGzipKB.sky` to 32 KB and `jsTotalGzipKB` 829 -> 830 (their sum, `bundleBudgets.test.ts`).
Islands that read as floating rock are level 9's whole silhouette, and the cost lands in a lazy chunk only level 9 loads.
**Consequences:** ~0.5 KB headroom after #2078. This is the sky chunk's last raise for M4: later sky work funds itself,
starting with #1821's refactors (the dressing's `Dresser` class to closures, one parametrised terrace/crag/pond builder,
~0.5 KB), and the Director refuses further sky raises this milestone.

## 2026-12-20 — A boss the sun backlights gets a material key light, not a scene light (Builder, #2097)

**Context:** Level 4's sun (`atmosphere.ts` arctic `sunDirection`) stands behind the Yeti through its fight, so its front was lit only by the violet hemisphere and its pale rim; it read as a see-through ghost. A real light added for the fight changes the light counts of every material in the scene and recompiles them all mid-ride; moving the sun changes the whole level's look.
**Decision:** `withRim`'s `key` adds Lambert light from the camera (N·V, the rim's own term) to that material only. It shades by facing, not flat emissive. It lives in the rim shader every enemy already shares, rather than a separate patch, because the shared JS and `world-arctic` budgets were within bytes of their caps (a chained patch with its own direction uniform cost ~250 B gz).
**Consequences:** The boss is lit the same from any seat (on the turntable too, a little brighter there). Reuse `key` for any boss the sun backlights before reaching for emissive or a scene light.

## 2026-12-20 — world-volcanic budget 29 -> 30 KB for level 5's caldera light; no shared JS raise (Director, #2107)

**Context:** #2098 (P1, from Alex's playtest #1732: no black void round the Magma Titan's fight) adds ~373 B gz to
`world-volcanic` (29,470 of 29,696 B on main; branch 29,843 B): the Overflow's lake lighting the slopes, the caldera
glow and the cone's flood shader, already hand-minified. It also adds ~70 B to shared JS (a volcanic `dusk` entry in
`atmosphere.ts`), and main's shared JS measures 528.0 KB against `sharedJsGzipKB` 528.
**Decision:** raise `worldChunkGzipKB.volcanic` to 30 KB and `jsTotalGzipKB` 830 -> 831 (their sum, `bundleBudgets.test.ts`):
the fight is the level's finale and the cost lands in a lazy chunk only level 5 loads. **No shared JS raise**, as on
2026-12-18 (#1948): shared JS is what every player downloads, and the builder searched only the volcanic chunk for cuts.
#2098 funds its ~70 B from shared JS itself (a behaviour-neutral trim anywhere in the shared chunks, or the caldera's
look supplied from the volcanic chunk if that costs shared JS less than the table entry).
**Consequences:** ~0.85 KB volcanic headroom after #2098. Shared JS stays 528; the next shared ask is answered the same way.

## 2026-12-20 — world-city budget 24 -> 25 KB for level 7's Grid Down payoff (Director, #2112)

**Context:** `world-city` had 40 B of headroom (24,536 of 24,576 B gz). #2099 (P1, from the 20 Dec ride review) makes
Grid Down pay off: hub hits relight whole districts (relit at the kill 3% -> 89%) and the dark city stays readable by
moonlit roof lines and red aircraft lamps. Draft PR #2111 adds ~356 B gz after cutting emergency floors, a roof sheen,
a fade parameter and ~0.5 KB of rooftop searchlights; the builder found no behaviour-neutral ~0.3 KB cut in the chunk,
and moving code out of it would land in shared JS, which is held at 528 KB.
**Decision:** raise `worldChunkGzipKB.city` to 25 KB and `jsTotalGzipKB` by 1 (their sum, `bundleBudgets.test.ts`).
Level 7's set piece is invisible today, the cost lands in a lazy chunk only level 7 loads, and draws are unchanged.
**Consequences:** ~0.3 KB headroom after #2111. This is the city chunk's last raise for M4: later city work funds itself,
and the Director refuses further city raises this milestone.

## 2026-12-20 — world-themePark budget 24 -> 26 KB for level 1's Hall of Mirrors glass (Director, #2116)

**Context:** #2102 (P2, from the 20 Dec ride review: level 1's Hall of Mirrors reads as "a black box with flat white
slabs") adds ~1.5 KB gz to `world-themePark` in PR #2117 (main 23.9 KB of 24; branch 25,969 B): a fragment shader that
traces the hall repeated behind each panel (no render target), funhouse warps per panel pair, a striped canopy (+1 draw).
Trims already made: old glass geometry deleted, canopy from three's cylinder, GLSL tagged for minification. Shared JS
stays at main's 528.0. The builder found no behaviour-neutral ~1.4 KB cut elsewhere in the chunk.
**Decision:** raise `worldChunkGzipKB.themePark` to 26 KB and `jsTotalGzipKB` by 2 (their sum, `bundleBudgets.test.ts`;
834 stacked on #2113's city raise). Level 1 is every player's first ride and the funhouse sits 16 s in, inside the
first-30-seconds window the vision optimises for; the cost is in level 1's lazy chunk, not shared JS. 26 rather than 25
because the branch measures 25,969 B, over 25,600.
**Consequences:** ~0.6 KB themePark headroom after #2117. This is the themePark chunk's **last raise for M4**: later
themePark work funds itself. Because level 1 is the chunk new players download first, treat it as near-shared: prefer cuts.

## 2026-12-20 — Daily Run rotates all ten worlds from 2027-01-01, through dated rotations (builder, #2125)

**Context:** The Daily rotated levels 1–3 by `dayNumber % 3` forever (#184). Alex (#1347) wants more variety. A plain `day % registryLength` would change the level of every past day (and of today, mid-day, on the deploy that ships a new world), breaking old daily boards and ghosts and refusing scores from clients still on the old build.

**Decision:** `DAILY_ROTATIONS` in `src/levels/daily.ts` (and the same table in `api/_lib/daily.ts`) lists `{ from, worlds }` entries: from each UTC day on, the daily cycles through the registry's first `worlds` levels in campaign order. The first entry, from 1970-01-01 with 3 worlds, is exactly the old rotation; the second starts all ten on 2027-01-01, safely after this PR's deploy. The level ids come from the registry (the api from the generated `LEVEL_LIMITS` keys), never a hand list. A campaign-locked world is playable as the Daily; a daily never unlocks a world or awards medals (unchanged).

**Consequences:** Shipping an eleventh world fails `daily.test.ts` until someone adds a rotation dated after its deploy (in both files); never edit an existing entry or reorder the registry's first levels, or past days change level.

## 2026-12-20 — world-arctic budget 24 -> 25 KB for level 4's Yeti Boards seen (Director, #2134)

**Context:** `world-arctic` sat on its budget (~24,576 of 24,576 B gz). #2122 (P1, M3) makes the Yeti Boards read:
the Yeti climbs the train toward the rider (40 px at 52 s today -> >= 220 px aboard), its car lands with a jolt, and
its defeat burst is sized to it instead of slabs flying past. Draft PR #2135 adds ~0.17 KB gz (branch 24,743 B) after
dropping `boardWindowEnd` and the jolt's spring; the builder found no behaviour-neutral ~0.2 KB cut in the chunk.
Draws are unchanged and level 4's empty share falls 11% -> 7% with no gap >= 1 s.
**Decision:** raise `worldChunkGzipKB.arctic` to 25 KB and `jsTotalGzipKB` 834 -> 835 (their sum, `bundleBudgets.test.ts`).
The cost is small, lands in a lazy chunk only level 4 loads, and fixes a boss moment players can't currently see.
**Consequences:** ~0.85 KB headroom after #2135. This is the arctic chunk's last raise for M4: later arctic work funds
itself, and the Director refuses further arctic raises this milestone.

## 2026-12-21 — The combo holds through a boss's arrival, and only that lull (builder, #2128)

**Context:** In the 20 Dec ride reviews (seed 1337) chains of ×5 died just before the boss on levels 3, 6, 8 and 10: the boss's banner (its tell) clears the waves and nothing is open to shots until it arrives, longer than any tier's window (1.4-2.0 s). Losing the chain to the game's own pacing at the finale read as a punishment.
**Decision:** A second clock, `comboTime()` in `core/gameClock.ts`, times every chain (`combo.lastKillTime`, the store's `chained`, `tickCombo`'s expiry, the HUD ring). `advanceGameTime` moves it with the game clock unless `tickCombo` holds it: `BossSpawner` sets `COMBO_HOLD.boss` with its banner and `BossBase` clears it when it registers its first open weak point (a shot target, not a shut shield); every run's `resetComboRuntime` clears it too. The window then runs on from where it stood. The HUD ring, the break sound / "combo lost" and the frenzy all read the same store chain, so nothing shows a drop then a restore. Kills during the hold still chain. No per-frame work beyond one flag read (rule 8).
Rejected: releasing only once an open weak point is inside the camera's view (it measured the same on levels 3 and 10 and cost shared-JS bytes the budget has no room for); a generic "nothing shootable" pause. Collision targets register at spawn, off-screen ones included, so the target list cannot say what the rider can shoot without the e2e sight probe's per-target projection and occlusion; and ordinary gaps between waves are part of each level's pacing and of the score scale (#2073), so pausing on them would move every level's score. Other scripted lulls (a ride-changing set piece) keep the window running for the same reason; only the boss's arrival is the game clearing the field on purpose.
**Consequences:** Re-reviewed all ten levels (21 Dec, seed 1337): no chain breaks between any boss's banner and its first open window. Scores moved on levels 3 (10,119), 5 (10,105), 6 (13,322), 7 (8,425), 8 (10,860) and 10 (11,480); all inside `FINAL_BAND` (`scoreBand.test.ts` holds the new runs). Chains still break during the open fight on levels 3, 8, 9 and 10, because a weak point takes more hits than one window and only its destruction is a link: making boss hits links would reopen the score scale and is left out. `npm run review` now prints a `combo lost:` line (each 2×+ break with the boss's stage).

## 2026-12-21 — world-jungle budget held at 33 KB; #2124 pays for itself (Director, #2139)

**Context:** #2139 asked to raise `worldChunkGzipKB.jungle` from 33 to 34 KB for draft PR #2138 (#2124, P2: level 8's
"In the Dark!" passage as a lit shrine; +~457 B gz, branch 34,216 B against main's 33,759 B). On 2026-12-20 (#2041)
the jungle chunk got its last raise for M4, and that entry says later jungle work pays for itself.
**Decision:** refuse. The budget stays at 33 KB. #2124 goes back to `agent:ready` and must pay for itself inside the
jungle chunk. A cut that changes behaviour is fine if the ride review shows level 8 no worse. Options, in order: build the
shrine mask's death style from an existing one (scale or recolour it, as `STONE_SHATTER_DEATH_STYLE` does) rather than
new layers; light the passage liner more cheaply (walls only, or one falloff shared by every torch); as a last resort,
cut a jungle piece that level 8's review shows barely seen, named in the PR with before and after frames.
**Consequences:** a pledge to stop raising a chunk only means something if it holds. Arctic got its raise (#2134) because
it had no pledge yet. This is the first refusal under one. Further jungle raises this milestone are refused the same way.

## 2026-12-21 — Lanternflies draw at x10, but spot, hop and hit figures stay at x7 (builder, #2141)

**Context:** At x7 the scouts drew ~12 px on the cave's back wall at 16 s. Taking every lanternfly figure to x10
(silhouette 74, hit radius 93, `HOP` ×10/7) also widens `maxReadableDistance`, so `bestSwarmSpot` sends swarms to far
walls (nothing shootable 6% → 7%, and #1187's first-group test fails).
**Decision:** `LANTERNFLY_SCALE` is 10. `ENEMY_SILHOUETTE.lanternfly` (52), `ENEMY_RADII.lanternfly` (65), `HOP` and
`SWARM_SPACING` keep their x7 values, so the bug is drawn larger but where it lands, how it hops and how it is hit
don't change. `review.json`'s `px` for lanternflies reads ×7/10 of what's drawn.
**Consequences:** Don't "fix" the silhouette up to the x10 figure without re-checking where swarms land
(`spawnPlacement.test.ts`' level 6 tests) and the level 6 ride review's nothing shootable.

## 2026-12-21 — A swarm's spot is scored by how square-on the rider sees it, not only how often (Builder, #2141)

**Context:** `bestSwarmSpot` picked the spot in frame in the most of a group's views. On level 6 that sent the first
lanternflies to the cave's roof (#1187), in frame all along the run-in but seen at a facing of ~0.1: they drew 8–15 px.
Weighting by nearness (tried in #2141's first run) sent every group to the cave and broke #768's spread.
**Decision:** each view that passes the facing floor (`SWARM_MIN_FACING`) and the frame counts its facing cosine
instead of 1. The cave's roof perch is dropped for the cave's back and north boulder walls, which the car runs at
(facing 0.6–0.9).
**Consequences:** every level's swarms now prefer face-on walls among those seen as long; the unit tests for every
level's swarm placement pass unchanged but level 6's, which now pin the cave walls. The lanternflies at 16 s are
face-on but still ~10–12 px drawn (the back wall is ~800 units off): reading 24 px there needs a bigger lanternfly
(see the PR's follow-up).

## 2026-12-21 — world-desert budget 26 -> 27 KB for level 2's sandstone mesas (Director, #2143)

**Context:** `world-desert` had 24 B left (26,600 of 26,624 B gz). #2126 (P3, M4) makes level 2's canyon rocks read as
layered sandstone instead of flat red blocks: `biomes/desert/mesaRock.ts` replaces the shared ringed prism for the
desert with strata rows, cap-rock lips over undercuts, flutes, varnish streaks and fallen blocks. Its draft PR adds
~0.8 KB gz (branch 27,423 B). It is geometry only: no shader, no texture, no new draw call (125 draws at the level2
10 s shot). Triangles rise 6.4%, under the issue's 10% cap. The old per-band palette in `Mesas.tsx` is deleted, and the
builder found no behaviour-neutral ~0.8 KB cut elsewhere in the chunk.
**Decision:** raise `worldChunkGzipKB.desert` to 27 KB and `jsTotalGzipKB` 835 -> 836 (their sum, `bundleBudgets.test.ts`).
The desert chunk had no "last raise" pledge yet, which is the same position arctic was in (#2134). The cost lands in a
lazy chunk that only level 2 loads, and level 2 is the second ride every new player takes.
**Consequences:** ~0.2 KB headroom after #2126. This is the desert chunk's last raise for M4: later desert work funds
itself, and the Director refuses further desert raises this milestone (as with jungle, #2139). Shared JS is not raised
here. #2143 notes that main's `check:bundle` sits at shared JS 528.0 KB ("0.0 KB over"). That is the Maintainer's to
fix, not a reason to raise the budget.

## 2026-12-21 — Shared JS 528 -> 529 KB to unbreak main's bundle gate and fund #2128; #2149 takes it back (Director, #2147)

**Context:** After #2133, `main` measures shared JS at 540,681 B gz against `sharedJsGzipKB` 528 (540,672 B): 9 B over,
so `unit + build` fails on every PR, including approved budget PR #2146. #2128 (the combo holds from a boss's banner
until its first weak point opens, levels 3, 6, 8, 10; draft PR #2148) adds 54 B on top. Its builder already dropped the
separate hold/release functions, the unmount effect and an in-view check, and found no behaviour-neutral cut of that size in
the files it touches. The 2026-12-18 decisions said to resist shared JS growth and refuse asks over 531; 529 stays under that.
**Decision:** raise `sharedJsGzipKB` 528 -> 529 and `jsTotalGzipKB` by 1 (their sum, `bundleBudgets.test.ts`), in the
same PR as the desert raise (#2143), so one merge turns the gate green. File #2149 (P2, M4): take back at least 1 KB of
shared JS (shipped `throw` messages in `levels/pacing.ts` and the ride builders, single-world code moved into world chunks
that have room) and lower the budget to 528 again.
**Consequences:** This is shared JS's last raise for M4. Later shared-JS growth pays for itself or waits for #2149.
Per-world code still goes to world chunks.

## 2026-12-21 — Shipped builds throw `<file>:<line>` tags, not the error prose (builder, #2149)

**Context:** #2147 raised shared JS 528 → 529 KB. The game's ~100 `throw new Error("…")` sites (level config and track checks in `pacing.ts`, `mechanics.ts`, `setPieces.ts`, `EnemySpawner.tsx`, `worlds.ts`, …) shipped their explanations to every player, ~1.4 KB gz in shared JS, though the checks guard authored data the unit tests already run.

**Decision:** A build-only Vite transform (`scripts/errorTags.mjs`, `tagThrowsPlugin`) replaces each literal thrown message in `src/` with `<file>:<line>` (basename without extension). The checks still run in production; only the message is shorter. Dev, the unit tests (they run the source), the e2e hook (`src/testing/`) and the turntable (`src/dev/`) keep full messages. Shortening the messages by hand, or moving checks to dev-only paths, was rejected: it loses the prose where it helps (dev, tests) or drops checks from the build.

**Consequences:** shared JS 540,664 → 539,562 B gz (-1,102 B), back under 528 KB; world chunks shrink a little too. A production error (telemetry, a smoke `pageerror`) reads e.g. `Error: mechanics:21`: look the line up at the build's commit (`__APP_VERSION__`). Throwing files need unique basenames for the tag to be unambiguous (true today). A message built from a variable or call is left as it is.

## 2026-12-21 — world-jungle stays at 33 KB; #2124 is split, the lit passage moves to #2151 (Director, #2150)

**Context:** #2150 reported the jungle chunk after #2139's ruling was applied to draft PR #2138 (#2124). Steps 1 and 2
(the masks reuse `RUBBLE_DEATH_STYLE`, a cheaper liner) brought the PR from 34,216 B to 34,132 B gz, still 340 B over
33 KB. In step 3, cutting the ruins' stone heads (-149 B) and the daytime god rays (#1193, -99 B) together still leaves the
PR 92 B over. On those numbers the options were: raise to 34 KB, cut both pieces plus ~100 B more, or split.
**Decision:** split (option 3). The budget stays at 33 KB, as the pledge in #2041/#2139 says. #2124 ships only the shard
fixes: spider kills throw dust, mask kills throw rubble, the flat beige shards are gone (0 B in world-jungle). The lit passage
moves to #2151 (P3, M4). It must first free ≥ 400 B gz in the jungle chunk with no visible change (the candidate is
re-encoding the generated ride data). No visible piece is cut to pay for it.
**Consequences:** level 8's 22–28 s frames stop showing broken-looking shards now, but they stay dark until #2151 lands. That
is a smaller loss than deleting two features players see in daylight. Removing visible content to pay for other visible
content is not a trade this studio makes under a pledge. A third jungle budget ask in M4 is refused without review.

## 2026-12-21 — world-mine budget held at 31 KB; #2129 pays for itself (Director, #2154)

**Context:** #2154 asked to raise `worldChunkGzipKB.mine` from 31 to 32 KB for draft PR #2155 (#2129, P2: level 10's
tunnels and cavern roof as broken rock; +768 B gz, branch 32,343 B against main's 31,575 B, 599 B over). On 2026-12-19
(#1991) the mine chunk got its last raise for M4, and that entry says later mine work pays for itself.
**Decision:** refuse, as for jungle (#2139). The budget stays at 31 KB. #2129 goes back to `agent:ready` and must find
~0.6 KB inside the mine chunk. The roof criterion asks for depth; stalactites and recesses are examples, not both
required. Options, in order: derive the veins from the grain noise already in the rock shader (one threshold, no second
noise); build stalactites from a stock cone merged into the shell, or drop them if baked recesses alone give the roof
depth in the 24–40 s frames; as a last resort, cut a mine piece the level 10 review shows barely seen, named in the PR
with before and after frames.
**Consequences:** the mine has ~169 B of headroom on main and keeps it. Further mine raises this milestone are refused
the same way.

## 2026-12-21 — world-jungle stays at 33 KB; #2130's Swallowed maw is parked for M5 (Director, #2160)

**Context:** #2160 measured draft PR #2159 (#2130, P2: level 8's Swallowed maw as a carved stone mouth) at 34,954 B gz
in `world-jungle`, 1,162 B over 33 KB. With the glow, moss, creepers and cracks cut, the bare maw (lips, fangs, funnel,
ribs) is still 714 B over. #2150 found no behaviour-neutral jungle cut of that size, and the one candidate (re-encoding the
ride data) is #2151's. This is the third jungle ask in M4, and #2150 said a third one would be refused without review.
This entry is that review.
**Decision:** park (option 4). The budget stays at 33 KB. Option 1 breaks the pledge from #2041/#2139/#2150, which already
cost #2124 its lit passage for 340 B. Raising the budget now for 1.2 KB would make that refusal arbitrary. Option 2 is a
dodge, not a saving: a lazy chunk named `world-jungle-*` still counts against jungle (`scripts/bundleBudgets.mjs`), and
any other name lands in shared JS, which already had its last raise for M4 (#2147). Option 3 needs ~720 B that doesn't
exist. #2130 leaves M4 and is first in line for jungle room when M5's budgets are set. PR #2159 stays as a draft so its
branch and the verified look (21 Dec review, 54 and 56 s) are kept for that run. One exception: if #2151's re-encoding frees
enough jungle room for the full maw on top of the lit passage, #2130 can come back in M4 without a raise.
**Consequences:** level 8's finale keeps the flat olive face until M5 (or until #2151 frees room). That costs less than a
pledge that gives way on the third ask. M5's jungle budget should allow for the full maw as built (~1.2 KB), not the bare one.

## 2026-12-21 — A boss fight keeps the chain; its hits are not links (Builder, #2170)

**Context:** The default player lost a 2×+ chain mid-fight on every level: weak-point hits were not kills, so the window ran out between parts.
**Decision:** A hit on an open weak point restarts a live chain's window but adds no link (`keepChain`), and the chain's clock holds whenever the standing boss has no weak point open (`COMBO_HOLD.boss`, as #2128 did for its arrival). Counting each hit as a link would make a boss's hp a combo farm and move each level's score by its boss's hp. A hazard's `breakCombo` (a Yeti snowball let by, the Titan's surge) still breaks it.
**Consequences:** Review scores rose 3–27% (the band check holds); the ride review exits 1 when the default player's chain lapses with the boss active.

## 2026-12-21 — Ride shard `smokeSeconds` re-baselined from their own runs (Director, #2198)

**Context:** Most level shards' `smokeSeconds` still came from the 7 Nov PR-depth runs. On main's last ten
CI runs (20-21 Dec, `Smoke shard <name>` step time) the medians were level1 289, level3 226, level5 188,
level7 389, level8 278, level9 309, level10 198 s against budgets of 240/180/180/210/180/180/180: every run
warned and the green ones passed only on the slow-runner scaling (level8 failed run 50811393815 at 282 s).

**Decision:** Apply #1148's rule (median of the shard's last ten CI runs on main, rounded up to 30 s) to the
shards over budget: level1 300, level3 240, level5 210, level7 390, level9 330, level10 210. level8 240: its
median less the ~40 s of falls shots PR #2197 moves to the nightly. level2 (140), level4 (167) and level6
(337) are within budget and stay. `smokeRideMsPerFrame` is unchanged.

**Consequences:** A shard warns again only when it grows past its current normal time. level8 warns until
#2197 merges. level7's 390 is the largest step (it was 266 s on a normal runner on 18 Dec); a builder seeing
it climb further should look at what level 7's shard does, not ask for another raise. `e2e/shardTime.test.ts`
now pins level7's old 210 for the #1934 cases instead of reading the live budget.

## 2026-12-21 — Week 10: M4 is a release candidate waiting on Alex; M5 "Ready to show" opens (Director, #2203)

**Context:** Week 9 cleared the merge gate (#1829 stopped on 16 Dec) and landed ~200 PRs: every 7 Dec playtest note, both new bosses (the Kite Fortress, the Mine Wyrm), the Maelstrom, level 10's Echo without strobes, levels 8–10 on the pacing targets. The Director's playtest on `main` @ a874b288 passes the ride step on all ten levels. What M4 still lacks is Alex's: his replay verdict, theme picks for levels 8–10 (#1436), and the telemetry migrations for the phone criterion. Meanwhile real players (W50 metrics) finished 28 runs and 23 of them ended at 0★. And every budget sits at its ceiling: week 9 spent fifteen Director budget PRs on a few hundred bytes each.

**Decision:**
- M4 stays due 7 Jan, framed as a release candidate: Alex's sign-off is one `needs-alex` issue (#2203) listing what changed since 7 Dec. The studio keeps polishing and doesn't wait on it.
- M5 "Ready to show" (GitHub milestone 4, due 31 Jan) opens now. Its exit criteria are in VISION.md: the first public post, a new player who gets it in 30 seconds and earns a star, and phones measured from real telemetry. The phone criterion moves from M4 to M5 if the migrations haven't run by 7 Jan.
- Budgets: no raise this week. #2204 reclaims room (shared JS ≤ 520 KB gz, each world 1 KB under its budget) and lowers the ceilings to match. Until it lands, a polish PR pays for its bytes by trimming. A raise needs a player-visible reason the trim can't cover.
- Stars: 1★ is calibrated to a weak player (`--hits 1` in the ride review) and 2★ to the default player, pinned by a test (#2206).

**Consequences:** fewer budget PRs and churn, and room for M5's first-time-player work. The idea backlog in VISION.md is rewritten: its "Night Rides for levels 8 and 9" item had already shipped in #1298, so #2178 is closed.

## 2026-12-21 — The build empties three's and postprocessing's shaders the game never uses (Builder, #2204)

**Context:** Shared JS sat at 527.4 / 528 KB gz. Three's `WebGLPrograms` keeps every `ShaderLib` program and
postprocessing's `blendFunctions` map keeps all ~30 blend shaders, whatever the game draws with, so tree-shaking
can't drop them.
**Decision:** `vite.config.ts`'s `minify-glsl` plugin empties, in builds only, the GLSL of three's toon, matcap,
normal, dashed-line, sprite and shadow-catcher programs (`dropUnusedThreeChunks`) and of every postprocessing blend
function but ADD, NORMAL and SRC (`dropUnusedBlendFunctions`), both in `scripts/glslMinify.mjs`. Each throws if a
three / postprocessing upgrade moves what it cuts. `scripts/shaderCuts.test.ts` fails if `src/` starts using one of
those materials or another blend function. Also: `build.target` lost its `es2020` entry, which made esbuild lower
class fields to `__publicField` calls in every browser; and `use-sync-external-store/shim/with-selector` aliases to
the non-shim build (React 19 has `useSyncExternalStore`). Together: shared JS 527.4 -> 525.2 KB gz, startup 319 -> 317.
**Consequences:** Using `MeshToonMaterial`, `MeshMatcapMaterial`, `MeshNormalMaterial`, `LineDashedMaterial`,
`Sprite`, `ShadowMaterial` or a new `BlendFunction` means removing it from the cut list in `glslMinify.mjs` in the
same PR (the test says so). `npm run dev` is unaffected (the plugin is build-only).

## 2026-12-21 — Mine flash fade 0.8 s -> 1.2 s (Builder, #2200)

Once shot flashes age on the level step under the stepper (#2200), level10's pacing step read 12-13 flicker spikes against a ceiling of 11 (the old wall-clock aging hid them). The cave's `flashFade` goes from 0.8 to 1.2 s so a 0.5 s step no longer drops the glow back inside one step: pacing step 13 -> 9 locally, seed 1337. No budget changed.

## 2026-12-21 — Stars on one scale with the combo in it: 0.08 / 1.4 / 4 × maxScore (builder, #2206)

**Context:** W50: 23 of 28 real finishes ended at 0★. Thresholds were 20-30% / 50-60% / 80-90% of `maxScore`, clamped at 1, while a run's score carries the combo (up to 5x) and `maxScore` is the base. The ride review (seed 1337) put the weak player (`--hits 1`) at 0.56-1.15x `maxScore` and the default one (3 hits/s) at 2.7-3.5x: both already 2★-3★, so the stars said nothing about the combo and the first star sat above what real first runs score.
**Decision:** one rule for every level, `scoring.ts` `STAR_SHARES`, unclamped: 1★ at 0.08 (under a player who hits a quarter of every wave and never chains; level 3 is the floor, 0.09, its jelly charge bonuses being much of its `maxScore`), 2★ at 1.4 (between the review's weak and default players), 3★ at 4 (over the default player; ~80% of a perfect run at 5x, so it asks for more kills and a kept 5x through the bonuses). Rejected: per-level tuned thresholds (the ten levels' measured shares fit one rule with margin, and one number per level drifts as rosters change); a `maxScore` that counts an expected combo (moves the leaderboard limits and `api/_lib/levelLimits.ts`); keeping the clamp (no threshold under 1 can keep the default player off 3★).
**Consequences:** points, combo and `maxScore` are unchanged, so the leaderboards are too. Saved stars are stored, not recomputed: nobody loses a star, a Night Ride or the Boss Rush / Grand Tour ticket already earned, but new 3★ runs (which open those) are much harder than the old 0.9x. A run of exactly `maxScore` now shows 1★. `LevelRegistry.test.ts` `REVIEWED` holds the measured shares: re-measure with `npm run review -- --level <id> [--hits 1]` (it prints `stars:`) when a roster or scoring changes.

## 2026-12-21 — The UI's fades run on the Web Animations API, not framer-motion's animation features (Builder, #2213)

**Context:** #2213 asked for shared JS ≤ 520 KB gz (525.3 on main). framer-motion's `domAnimation` features (the lazy
`motionFeatures` + `MainThreadAnimation` chunks, ~18 KB gz) plus its `m` / `LazyMotion` / `MotionConfig` code at startup
drove a dozen opacity fades and short slides, and the late-loading features caused #367 / #938's stuck presences.

**Decision:** `src/ui/Animated.tsx` plays each element's enter, rest changes and exit with `element.animate()` and framer's
ease curves by name; framer-motion stays only for `AnimatePresence` (its presence bookkeeping, which `Animated` completes).
Shared JS 525.3 → 501.1 KB gz, startup 317 → 310.7; budgets lowered to 502 / 312 / 810.

**Consequences:** Don't bring back `m.*` elements or `LazyMotion`: a new animated UI element is an `Animated` (or CSS).
Under reduced motion the caller drops the translate (framer skipped positional values; opacity, scale and blur still play).
The Web Animations fades follow the document clock, so `npm run clip`'s fake clock no longer steps them frame by frame.

## 2026-12-21 — level7 flicker ceiling 17 → 20; jungle chunk stays at 33 KB (Director, #2218)

**Context:** #2211 makes the pacing run deterministic (PR #2219). Two budgets then read over: level 7's
`flickerSpikesMax` (bottom 4/8 reads 18 every run, seed 1337; main read 16 with random spark jitter) and
`worldChunkGzipKB.jungle` (33,814 B against 33,792, 22 B over, from three small time reads in the jungle chunk).
**Decision:** level7 `flickerSpikesMax` 17 → 20: most of the region's spikes are the track's crossbeams under the
camera lining up every other 0.5 s step at 37–40 s, ride geometry aliasing at the step rather than a flicker a rider
sees, and a deterministic run no longer needs the ×1.5 jitter margin, so 18 + 2 for CI's browser. The jungle raise is
**refused**: 2026-12-20 (#2041) made 33 the jungle chunk's last raise for M4, and 22 B is a trim, not a budget. #2219
funds it inside world-jungle in the same PR (a dead branch, a duplicated constant or string, a shared helper).
**Consequences:** level 7 fails again only if a real flicker adds 3 spikes to a region. If the crossbeam aliasing
should stop counting, that is a `scripts/flicker.mjs` change, not another raise. Jungle work keeps funding itself.

## 2026-12-21 — Minified chunks name their imports and exports by the shared name (builder, #2222)

**Context:** Every world chunk needs 1 KB gz of room under its budget. A chunk's import and export lists read `import{de as a,a0 as i}`: random letter pairs, 0.6-1.0 KB gz of each world.
**Decision:** After Vite's terser, `linkNamesPlugin` (`vite.config.ts`, `scripts/linkNames.mjs`) mangles each chunk once more, names only, with the shared one- or two-letter names fixed, so most entries become `de,a0`. Worlds are 96-435 B gz smaller.
**Consequences:** It must stay an *output* plugin: Vite's terser runs after every ordinary plugin and would pick its own names again. Measured and not built: mangling the game's own property names (360-650 B a world for every name found only in `src/`, 84-378 B for names found only in biome, boss and enemy code). A name read through a computed key, saved or sent would break only in builds, so that needs its own decision.

## 2026-12-21 — Builds shorten the shaders' local names (Builder, #2222)
**Context:** The world chunks need ~1 KB gz each back. Shader literals ship with their locals' names as written, which the JS minifier can't touch.
**Decision:** `scripts/glslMinify.mjs` renames parameters and locals to one lower-case letter, only inside a whole function or bare block and only when nothing outside it can mean the name. Lower case only: postprocessing's tone mapping defines `A` to `F` as macros. `f`, `glslVec3`, `glslColor` and `glslLinear` in a `${…}` are taken to return plain numbers or colours, so never give those names to a helper that returns shader code reading a local.
**Consequences:** Shared JS and every world shrink (up to ~200 B gz a world). A shader error from a build names the short locals; the dev server keeps the source's names. A code patch that searches a game shader's text for a local's name won't find it in builds.

## 2026-12-21 — Builds swap `const` for `let` inside functions, and terser keeps calls (builder, #2222)

**Context:** Every world chunk needs 1 KB gz of room under its budget, and the source cuts left are small ones.
**Decision:** `vite.config.ts` turns `const` declarations inside functions into `let` before terser (`scripts/constToLet.mjs`), so terser joins them and gzip meets one keyword; terser runs three passes instead of two and `inline: 1` (a helper with arguments stays a call). Total JS is 3.4 KB gz smaller, each world 81-273 B.
**Consequences:** Module-level `const`s stay on purpose: swapping them too saves another 0.4 KB, but V8 folds a module-level `const` into hot code and reloads a `let`, and three's matrix maths ran ~10% slower in Node 22 (30.5 against 27.8 ms, 7 runs each; the function-level swap measured the same as no swap). Don't widen the swap to them to win bytes. Also measured and not worth doing: turning function declarations into arrows (every world bigger), sorting import lines (-40..+43 B a world).

## 2026-12-21 — World chunk budgets 0.5–1 KB lower, in half-KB steps (Builder, #2222)

**Context:** #2222's six slices took every world's chunk at least 1.0 KB gz under its `worldChunkGzipKB` budget.
Left where they were, the ceilings would let the bytes creep back.
**Decision:** each world's budget is main's measure plus 0.5 KB, rounded up to the next half KB (volcanic 30 → 29, the
other nine down 0.5); `jsTotalGzipKB` follows as the sum, 810 → 804.5. Whole KB would have left most worlds where they were.
**Consequences:** a world has 0.5–0.8 KB of room, so new set pieces still trim to pay for themselves. Raising one
stays the Director's call. PR #2248 (desert) measures 26.45 KB with main merged, 56 B under the new 26.5.

## 2026-12-22 — Every hit on a boss pays, most of the reward stays on the kill (Builder, #2252)

**Context:** A weak point paid only when it broke and most bosses' last part had no points, so the score stood still for seconds in the finale.
**Decision:** Half of a part's points are paid over its hits and the rest on its break; a quarter of the boss's reward is paid over the hits on parts with no points of their own and the rest on the kill (`HIT_SHARE`). `bossMaxScore`, `maxScore` and the server limits don't move. Half the reward over the hits was tried first: the weak reviewed player, who never beats level 2's boss, scored 1.34x `maxScore` there, inside the 1.1 margin under the second star (1.4x); at a quarter it is 1.25x.
**Consequences:** A player who runs out of time on a boss keeps what they shot: the weak reviewed player gained up to 0.1x `maxScore` over the last recorded figures, and no reviewed player's stars changed. Hits are still no combo links (#2170).

## 2026-12-22 — A stalled load and a lost WebGL context recover by reloading into the ride (builder, #2254)

**Context:** The browser answers every `import()` of a URL with the request already in flight, so a hung chunk can't be asked for again from the same page. three re-creates its GPU objects after a restored context, but what was rendered once into a target (the baked sky environment) is gone.
**Decision:** Try again and Reload both reload the page; `app/rideAgain.ts` leaves the run in sessionStorage and the new page starts it. The lost-graphics board stays up even if the browser restores the context.
**Consequences:** No in-page retry or context-restore path to maintain. A run lost mid-play starts from its beginning, and the new page is silent until the first press unlocks audio.

## 2026-12-22 — A hit that works a set piece keeps the chain; it is not a link (Builder, #2255)

**Context:** Cutting level 8's rope bridge took about a second of fire and cost the default player a 70 chain.
**Decision:** A `kind: 'prop'` target's `onHit` returns whether the hit worked the set piece, and `processHit` restarts a live chain's window on true, as a boss's open weak point does (#2170), with no link added. The return value is required by the type because "still registered" isn't enough: a prop can be registered while shut, and the mammoth's ice takes several hits.
**Consequences:** Level 8's review holds its chain through the bridge (13160 to 13325); level 2 doesn't move and level 6 barely does (13762 to 13834). On level 5 the longer chain changes which enemies the model player leaves standing, which put its bunching p90 at 3 against a ceiling of 2, so its exit-hole ember columns and last two golem lines stand wider (same enemies, same times); its review goes from 10338 to 11776 with the kept chain, and to 14439 with the wider waves, which no longer lose the chain at 37.4 s. The two `kind: 'bonus'` targets that score nothing (Ring the Bell's pad, the sluice glyph) still neither link nor keep the chain.

## 2026-12-22 — The Golden Blimp's prize balloons count in level 1's maxScore; its gas cells take 8 hits (builder, #2256)

**Context:** Level 1 ended on 5.6 s with nothing to shoot, and the blimp was out of sight for 1.9 s before the tow.
**Decision:** The 16 prize balloons (15 points each) are in `maxScore` (3749 to 3989), as level 9's crates are, so three stars ask for some of them. The gas cells show about 0.8 s earlier, as the grapple comes down, and take 8 hits instead of 7, so the pacing player still beats the blimp within `afterBossSecondsMax` of the run's end.
**Consequences:** A rider who never beats the blimp can't reach those 240 points, as with its 400 reward. The park chunk paid for the balloons by turning option objects (the striker's and the hatch target's sizes, the crippled blimp's sink) into plain constants, which terser inlines.

## 2026-12-22 — The Yeti's first snowball warns; brutes stop throwing as it comes (Builder, #2261)

**Context:** Level 4's chain broke at 41.3 s of the default review, two seconds into the Yeti's fight. #2261 blamed its first snowball, but the review's new `smears` count shows it was a snowman thrown by a brute left over from the last wave, hidden behind the snow until it landed; the Yeti's first ball came at 45 s.
**Decision:** Brutes start no throw from the Yeti's tell on (`THROWING.held`), so its opening ball is the first thing thrown in the fight. That ball is slower, bigger and flown down the middle of the view, and the first ball let by (whichever it is) splats without breaking the chain. The fight's skuas come past the Yeti, not in front of it, so a player's nearest mark is still the Yeti.
**Consequences:** The default player keeps its chain to the end, so level 4 scores 11,935 (was 9,358), under the median level's 12,960; its share of `maxScore`, 3.39, is the median's. Later skua waves outlive the fight and break `afterBossSecondsMax`.

## 2026-12-22 — Level select shows each world's own frame; boarded cards and offline play keep the drawing (builder, #2249)

**Context:** A player should pick a world by how it looks, and the drawn postcards show a biome, not the ride.
**Decision:** Open boards and the Daily Run's ticket print a still of the world's day ride (`npm run stills`, `public/worlds/`) over the drawn postcard. A boarded card keeps the drawing under its planks, so opening a world is what shows its picture. The Boss Rush and Grand Tour tickets keep it too: they are no single world. A card flipped to its Night Ride dims and blues the day still rather than shipping a second set. The service worker doesn't precache the stills: ~165 KB on every install for a menu that has a drawing to fall back on.
**Consequences:** A new world needs its still (`levelSelectModel.test.ts` fails without it), and a world whose look or opening ride changes should be re-shot with `-- --only <id>`. Each is shot about 10 s in, at a moment listed in `SECONDS_OF`; level 6 is at 6.5 s because it rolls over from 10 to 12 s.

## 2026-12-22 — The level select's pictures are saved for offline play when it opens, not at install (builder, #2264)

**Context:** #2249 kept the pictures out of the service worker's precache, so offline play fell back to the drawings. #2264 wants them offline after a first visit, but loaded only when the level select opens.
**Decision:** Opening the level select online saves all ten (~175 KB), boarded worlds' too since one can open while offline, in a cache of their own that deploys don't clear. The worker answers them network-first, so a re-rendered picture shows on the next online visit. This replaces the offline part of #2249's entry; the precache still leaves them out.
**Consequences:** A player who has never opened the level select online still sees the drawings offline.

## 2026-12-22 — A narrow screen's waves are placed inside its own view (builder, #2284)

**Context:** an upright phone sees ~57° across, so much of every wave, laid out for a wide screen, flew past outside the picture (level 1: nothing to shoot 35% of the run, 8% on desktop).
**Decision:** on a screen narrower than 4:3, each formation group and trackside enemy is also tried with its sideways offsets drawn in (to no less than the share of a 16:9 view that screen sees) and across the track, and lands where the rider's looks over the wave's window see it best (`src/entities/spawning/narrowView.ts`, `pickInView`). One shared rule, no per-level numbers; a `releasedBy` wave keeps its place, since it comes when its event does, not when the ride's timetable says, so the looks would be judged from the wrong track. An interior's waves (`BiomeDefinition.bounds`: levels 6 and 10) keep theirs too: the walls already hold them near the ride, and drawn in, level 6's gave the rider nothing more before the boss and cost the default player the Medusa. The screen is read as a wave is placed, so turning the phone moves nothing already out. Scaling every wave by one share was tried first and rejected: it emptied more of level 7 (19% to 23% of the run) and cost level 4 kills (48% to 42%).
**Consequences:** a wide screen's placement is unchanged to the last digit. The seeded slots are drawn the same everywhere, so a Daily Run has the same enemies and waves on every screen; only where they stand beside the track differs. A wave tuned at 960x540 needs its upright review too (`npm run review -- --level <id> --size 390x844`; `--size 195x422` gives the same figures faster).

## 2026-12-22 — The nightly's phone pacing is a report outside the verdict (Builder, #2288)

**Context:** every gate rides at a landscape size, so level 1 reached 35% with nothing to shoot on an upright phone and no check went red.
**Decision:** three extra nightly parts (`phone`, `phone-mid`, `phone-late`) play every level's pacing at 390x844 with no ceilings, and `prod-smoke.yml` leaves them out of `nightlyParts.cjs`'s verdict.
**Consequences:** a phone regression shows only in the parts' logs and `pacing.json` until the Director sets ceilings; the parts then need gates in `pacingCheck` and their names in the verdict call.

## 2026-12-22 — A stranger's first visit has ceilings (Director's numbers, Builder, #2295)

**Context:** #2236 timed the first visit but only reported it, so a slower one went unnoticed.
**Decision:** `budgets.json` `firstVisit`, in ms from navigation: desktop title 1000, ride 52000, first kill 60000; phone 1000, 62000, 70000. A ceiling was to stay report-only if any of the last ten green `main` runs came within 15% of it; none did (slowest: desktop ride 42.7 s, kill 45.8 s; phone 50.3 s, 54.6 s; titles 0.2 s).
**Consequences:** a stage over its ceiling fails the `level1` or `level2` shard and the nightly's `main` part. PR runners have a longer tail than those ten runs: over about 70 visits each on 21-22 Dec, all under the ceilings, the slowest were desktop 49.2 s and 52.3 s, phone 55.3 s and 60.4 s. If a red comes from the runner and not the change, the Director moves that number or drops it to report-only.

## 2026-12-22 — The first wave waits at its spots instead of flying in (Builder, #2297)

**Context:** An enemy can't be shot until its fly-in ends, and the clock for that starts at GO, so every level opening on a formation had nothing to shoot for its first 1.3 s or more.
**Decision:** A wave live from GO skips the fly-in and is placed for the view from the platform. Rejected: letting enemies be shot in mid fly-in, since a line starts under the ground and a V beyond readable range; and running the fly-in over the countdown, which a tap can skip.
**Consequences:** The first wave can be seen, still, through the tour and the countdown. A level's first wave must hold something that pops in one shot and reads from the platform.

## 2026-12-22 — On a narrow screen a wave's groups also move along the ride, round the enemies still out (builder, #2303)

**Context:** #2284 moves a wave only sideways and judges it alone, so an upright phone kept gaps over 1.5 s on levels 1 and 3 and aim-circle clumps (p90 of 4) on levels 5 and 7.
**Decision:** each formation group is also tried half a group's step earlier and later along the ride, and every part of a wave is picked by playing its window as the ride review's player (3 hits a second) on what is in view, the wave and the enemies still out: an empty stretch costs its length squared, a clump what it holds over 3 (`narrowView.ts` `stretchCost`). One shared rule, no per-level numbers. A column stays put: moved, it left level 5's tunnel. So does a wave that comes with the boss out, since the pick doesn't see the boss's weak points: moved, level 2's crows left the Giant Scorpion's fight 2.6 points emptier. Interiors and `releasedBy` waves keep their exemption (#2284).
**Tried and rejected:** moving groups with the old score (level 1's p90 went to 5, level 3 kept its gap); moves of a third and two thirds (level 1 or 3 lost its chain at one weight, level 5 went back to p90 4 at the next); moving trackside enemies too (no better on any level, and three times the placement work on levels 4 and 7).
**Consequences:** on a narrow screen a wave's place now depends on what the rider has left alive, so two upright runs of one Daily Run can meet a wave in slightly different places; its enemies, count and timing stay the same. A wide screen is unchanged. Levels 3 and 8 read bunching p90 4 upright, up from 3.

## 2026-12-22 — The Yeti falls to a player at 2 hits a second (builder, #2321)

**Context:** At 2 hits a second the Yeti stood with a third of his health when the run ended. Up to six skuas flew nearer than his fists for 8 s, and the chain lapsed as he climbed out from behind his ridge, so a new frenzy's slow-mo took ~2 s of the fight.
**Decision:** One wave of four skuas in the fight, not three; fists 9 hp, not 10; his fists shut until he has risen (0.9 s), which holds the combo clock. A snowman a brute threw before his tell no longer breaks the chain as it lands. Level 4's `maxScore` drops 3520 to 3400.
**Consequences:** He falls at 57.2 s at 2 hits a second and in 12.1 s at 3, against a 12 s floor (`bossSecondsMin`): one hit point is 0.5 s to the slow player and 0.3 s to the default one, so there is no room to change his health alone either way.

## 2026-12-22 — Level 10's bats are drawn 1.5x bigger but hit, placed and dropped as before (Builder, #2324)

**Context:** the bats were 18 px dark shapes on lit purple rock. Widening their hit radius with the model lifted the median level's modelled score enough to push level 3 out of `SCORE_BAND`, and their longer readable range kept 57 bats alive at the Wyrm's defeat, not 38, bunching four to an aim circle.
**Decision:** `ENEMY_RADII.bat` stays 55, and `BAT_READS_FROM_PX` is 18 px, which is the old readable distance at the new size.
**Consequences:** difficulty is unchanged and a spread wing's tip reaches past the hit circle. Raising the radius means retuning the score band; dropping `BAT_READS_FROM_PX` brings the distant bats back into the boss fight.

## 2026-12-22 — The hall dims behind the Medusa, and she dies of her own stone (builder, #2326)

**Context:** the gym's boss was brown on brown, black and orange panels, and her defeat was a puff while she sat there. `world-gym` had 0.1 KB of its 50.5 KB budget left.
**Decision:** while she fights, the Starr's end of the hall loses its colours (`BACKDROP`) and her open snakes are the only bright thing on her; her skin stays brown (she is modelled on a real person), lit green only at the edges and from her crown. Her defeat replaces the laugh and the sink: stone in 0.4 s, breaking at 0.8 s, because the run ends 1.9 s after the kill. The bytes came from her old exit, a shared burst style, blockout fields no code reads, and level 6's `up` vectors at 2 decimals like every other ride.
**Consequences:** the default player's run is the same to the point as before. Rounding level 6's positions to 0.1 units as well would save 0.2 KB more but moved a kill enough to break that player's chain at 38 s: keep them at 0.01.

## 2026-12-22 — The Mine Wyrm's heart is broken in three, with a lunge past the car between (builder, #2331)

**Context:** the campaign's last boss held one 24 hp heart still in the middle of the view for its last 8 s. `world-mine` had 0.1 KB of its 30.5 KB budget left.
**Decision:** the Coil is five weak-point phases, not one part shut on a timer: each beat ends when the player breaks it, so every player sees all five, and a slow one is never shut out of a heart. It lunges to the side it last heard an echo on, and opens again on the other. The new parts score nothing themselves (the reward is paid over their hits), so the boss's `maxScore` stays as it was. The Coil has 19 hp, not 24, to pay for the four times it shuts: at 22 the `pacing` step's player ran out of ride with 2 hp left. The bytes came from the unused fight without a coil, the coil's ten typed arrays, a second track sampler and the score-header parser.
**Consequences:** the boss is 11 kills, not 5, so the level's kill count and server limits go up. In the review a 2 hits/s player beats it at 53.5 s (54.0 s before), and in the `pacing` step the default player at 58 s (60 s before): more hp here would cost the win. At 17 hp the run ended a second sooner and `bunching p90` went from 2 to 3 (six bunched seconds of 59, not of 60), so it has little room below 19 either.

## 2026-12-22 — One turn's `quiet.sh` runs share 270 s (Builder, #2347)

**Context:** A Builders run cost 7.0M weighted tokens, half of it 22 prompt-cache misses, all idle. The ledger shows
gaps of 5–9 minutes there, and up to 12 in that day's other runs, after commands already under `timeout 270`. The
likeliest cause (inferred from the ledger, not from a transcript) is several capped runs in one turn: a chain, a loop,
or parallel calls. The written rule against chaining didn't hold.
**Decision:** `scripts/quiet.sh` keeps a clock per working directory. A run that starts within a second of the last
one's end is the same turn and gets what is left of 270 s, or isn't started. `QUIET_CAP=0` lifts it.
**Consequences:** Exit 124 can mean "sent with other runs": send it alone. Runs that must be longer
(`npm run verify` by QA and the Maintainer) set `QUIET_CAP=0`. A long command not run through `quiet.sh` isn't counted.

## 2026-12-22 — world-city budget 24.5 -> 26 KB for level 7's wet streets (Director, #2378)

**Context:** #2357 makes level 7's streets mirror the shops and neon. Its draft PR #2376 measures 26,109 to 26,154 B gz
in `world-city` with main merged, about 1.0 KB over 24.5 KB (25,088 B); main itself is 25,019 B. #2112 called 25 KB the
city chunk's last raise for M4, and #2357 said to pay by trimming. The builder tried: sharing Big Screen code (~10 B), a
tighter GLSL minifier (~100 B, breaks 28 of its tests) and more terser passes (bigger). The feature's own small parts
(lockdown red ~80 B, crossings ~26 B) don't cover it, and the Director knows of no 1 KB of city content worth less.
**Decision:** raise `worldChunkGzipKB.city` to 26 KB and `jsTotalGzipKB` 804.5 -> 806 (their sum, `bundleBudgets.test.ts`).
This breaks #2112's pledge on purpose, under the later rule (#2203): a raise needs a player-visible reason the trim can't
cover. Wet asphalt reflecting the neon is level 7's look in VISION.md, the ground is up to half the picture when the ride
is low, and the branch also cuts the worst 100 ms strobe from 34 to 22. The bytes load only with level 7, and the total
stays 30 KB under the 836 KB it was before #2204. 25.5 KB would leave 3 B or be 42 B over, depending on the build.
**Consequences:** ~0.5 KB of city room after #2376, for fixes and not for another set piece. Other worlds' refusals stand:
this is not a general reopening of M4's budgets, and the next city feature needs a cut named before it is built.

## 2026-12-23 — The Showstopper: a second verb, loaded by the chain (Builder, #2353)

**Context:** The default player reaches ×5 in 5–6 s and stays there for about 90% of a run, so a long chain paid out nothing more and the rider had no choice to make.
**Decision:** A chain loads one Showstopper at 25 links and every 50 after (25, 75, 125…, so not at each called milestone). One is held at a time and it survives a lost chain; a new run (each Boss Rush or Grand Tour stage too) starts empty. The blast is a third of the screen's height across. It kills any enemy it touches, whatever its armour, through the ordinary hit path, so score, chain and the server's limits need no new case. It leaves alone bystanders, decoys, shut hatches, pickups, the junction and set-piece props. On an open boss weak point it is worth 4 hits: 5 had level 5's Titan down in 9.9 s (4: 10.3 s), under the 10 s a boss must last. It is no shot: accuracy and the ghost don't count it. It fires even with nothing in reach. The review's and the pacing gate's player never fires it unless asked (`--showstopper`).
Its ~1 KB of shared JS is paid for in part by cutting three's logged misuse messages to their first words in builds; no budget moved.
**Consequences:** Every new multi-hit enemy must take under `KILL_HITS` (12) hits; a boss part registered outside `BossBase` must set `weakPoint`, or a blast kills it. A boss tuned near 10 s needs a `--showstopper boss` review.

## 2026-12-23 — The Giant Scorpion fights on the rider's look at every size (builder, #2354)

**Context:** #2336 moved his arrival from 32 to 34 s, so his strikes fell in the turns from 38 s, where slots laid beside the ride swing out of the frame. Tuning slots to a time breaks again with the next change of arrival.
**Decision:** desktop drops the slots, the planted strike and the led re-perch for the upright phone's rule (#2305): he stands on the look, wherever the ride is. Claws take 7 hits (were 5), so the sand fight lasts nearer to the sinkhole. Until it opens he ploughs on ahead, stinger showing but shut (shots glance off): the sinkhole stays the only place it can be shot (#2322).
**Consequences:** his arrival can move without retuning perches. A quick player follows the shut stinger for up to ~5 s on an upright phone, with crows to shoot.

## 2026-12-23 — Boss Rush opens with a star on every ride, the Grand Tour with two (Builder, #2356; rule by the Director)

**Context:** Both modes needed 3★ on every level. On the one star scale (#2206) 3★ sits above what the review's default player scores, so almost nobody would open them.
**Decision:** The Boss Rush opens with 1★ on every level (the end of the campaign), the Grand Tour with 2★ on every level. Each has its own kept flag (`bossRushUnlocked`, `grandTourUnlocked`), so a later level locks neither (#1221). A save with no `grandTourUnlocked` is from before this change, when one flag opened both: it takes the rush's flag, never the 1★ rule. The locked tickets say "Opens with a star on 3 more rides" rather than "3 more rides to finish", because a ride ridden to its end with no star doesn't count, and the ride boards already say "Opens with a star on …".
**Consequences:** 3★ no longer opens a mode; it still wins the ride's prizes and its Night Ride. Don't drop the missing-key fallback in the store's `merge`: old saves would lose the Grand Tour.

## 2026-12-23 — The title is golden hour, with no sheet over it (builder, #2363)

**Context:** The title sat under a full-screen 35% black sheet with a grey Preetham sky (drei's `Sky`), whose colour depends on the camera facing the sun; most shots faced away.
**Decision:** The title has its own small gradient dome (coloured in every direction, cheaper to shade, and it took drei's `Sky` out of the startup JS). The levels' `SkyDome` stays in the level core: importing it would pull the biome atmosphere code into startup. Words read by their hard keyline, with a soft radial shade only behind the column.
**Consequences:** A change to the title's sky, light or `HORIZON_FOG` needs `npm run og -- --poster` in the same PR. The shade is written twice (`global.css` `.title-screen::before`, `index.html` `.poster-title`) and must stay the same, or the poster's hand-off flickers.

## 2026-12-23 — A boarded world is teased by its creature, in CSS (builder, #2364)

**Context:** A new player sees nine boarded cards. Opening a world is what shows its real picture (#2249), so the tease can't be the still.
**Decision:** Each boarded world has one small drawing of something you meet there, which peeks through the gap between the planks. The nine SVGs are inlined in the stylesheet rather than drawn in JSX or fetched: no JS, no extra requests, and they work offline. On touch screens a CSS view timeline brings each out as its board scrolls through the middle; a browser without view timelines shows it on tap. Reduced motion shows it already out, standing still. The stylesheet grows by about 1.5 KB gzipped. Theme Park is never boarded, so it has none.
**Consequences:** A new world needs its peek and a line of at most 45 characters (`levelSelectModel.test.ts`). The unused `--hud-accent` / `--hud-glow` variables and the themes' `glow` went to pay for the JS bytes.

## 2026-12-22 — level8 flicker ceiling 9 -> 13 for the jungle's daylight (Director, #2379)

**Context:** #2355 lights level 8's near-black ground (PR #2368, approved by QA). CI's `pacing (level8)` then reads 11
flicker spikes in its worst region (high-mid 2/8 and lower 6/8) against `flickerSpikesMax` 9; `main` reads 7 there on two
nightlies. Softer sun patches changed nothing and removing them won one spike, so passing would mean a darker day.
The Director rode `main` (bfe6ef1f) and the branch (b004fd4a) in the ride review with one browser (the image's Chromium, not
CI's), seed 1337: 186 spikes over all regions on `main`, 185 on the branch; spikes with a one-sample blink (0.1 s) in
them, 46 and 48; worst region 13 and 9. The daylight moves the spikes between regions and adds no flicker overall.
**Decision:** level8 `flickerSpikesMax` 9 -> 13: CI's 11 + 2, the rule #2218 set for a deterministic run. Darkening the
scene is refused: a readable jungle is VISION.md's look and the point of #2355.
**Consequences:** the worst region depends on the browser build (7 or 13 on the same `main` code), so compare a branch with
`main` in one browser before asking for a flicker raise. About 47 one-sample blinks a ride are there with or without the
daylight; this raise doesn't explain them. No bundle budget changes: `world-jungle` stays at 32.5 KB.

## 2026-12-23 — The Golden Blimp fights over the tow by moving himself, not the car (builder, #2359)

**Context:** the tow held one picture for six seconds. A bigger swing of the car would have changed the view too, but it is the player's own head: comfort limits, reduced camera motion and every sight line of the finale hang on it.
**Decision:** the beats move only the blimp (`TOW_BEATS`), and his crew lob 10 of 25 prize balloons at the car (`CREW_LOBS`). The hits those balloons take come off his gas cells and gondola (16 hits, were 22), so he still falls as the tow ends. `maxScore` 3989 → 4124.
**Consequences:** his hull's glint sweep and the beaten propeller's sputter are gone: `world-themePark` had 0.1 KB of room and no raise. It is full again, to a few bytes.

## 2026-12-23 — The Showstopper's sound folds its kills in, and our chunks' functions become arrows (Sound designer, #2367)

**Context:** A blast kills everything it touches in one instant. Ten kills at 5x are 40 voices of the same buffers in phase, over the 24-voice budget and louder than the blast itself. Every world chunk but four had under 100 B of room for its band's answer, and no budget may move.
**Decision:** Kills and boss hits within 0.35 s of a blast (a kill sounds only after its 80 ms pop, longer in slow-mo) are part of it: four crackle after it at −12 dB without their combo tiers, the rest are silent. The bytes come from terser's `unsafe_arrows` in the link-names pass, only on chunks whose modules are all from `src/` (any chunk with a `node_modules` module, so the main chunk too, is skipped) (about 40 to 100 B gz each).
**Consequences:** Never turn `unsafe_arrows` on for a chunk holding vendor code (`three`, `r3f`, the main chunk with React and zustand), or in the main `terserOptions`: three calls inlined functions with `new` (WebGLState's colour and depth buffers), which throws on an arrow. The inline-arrow guard is a backstop only; the chunk rule is what keeps vendor code safe.

## 2026-12-23 — Builds keep `shortThreeErrors`; shared JS stays at 502 KB (Director, #2401)

**Context:** `shortThreeErrors` (`scripts/errorTags.mjs`, #2353, widened in #2377) cuts three's misuse messages to the
name of the function that complains. It went in to fit the budget, and #2370's QA asked whether to keep it. Two builds of
`main` (9f7de72c), with and without it: shared JS 499.9 and 500.7 KB gz (budget 502), startup 315,266 and 316,104 B (+838 B,
budget 312 KB), total 820,566 and 821,333 B.
**Decision:** keep it, and raise nothing. Dropping it would fit today, but every player would download 838 B at startup for
advice aimed at whoever is writing the code, and it would take 0.8 of the 2.1 KB shared JS has spare for the game. What it costs us is small: the
function's name stays, shader, context and WebGL 1 messages keep their words, and dev and the unit tests run three as published.
**Consequences:** don't widen it to more of three's messages or to other libraries to fit a PR: the next shared-JS trim comes
from the game's own code. If a three upgrade rewords its messages, the ones it no longer matches ship in full and only the
saving shrinks. Drop it if a production error can't be placed from the function's name alone.

## 2026-12-23 — Each world's prize gun: three shots as data, and what they spare (Builder, #2411)

**Context:** All ten worlds handed out Spread, Rapid and Piercing. Each world now names one gun of its own (`World.gun`).
**Decision:**
- A gun is a row in its world's chunk (`biomes/<world>/gun.ts`) with a `shot`: `burst` (Theme Park's Confetti: up to 5 more targets within 0.3 half screen heights of the one hit), `chain` (Neon Metropolis's Live Wire: up to 4 jumps of at most 0.9 each) or `line` (Ocean's Harpoon: through 16 targets, enemies' hit radius × 2.2). All fire at the blaster's pace for 10 s.
- Reach is measured on screen, as the Showstopper's is, so it means the same on every track scale and phone. The next target must also be on screen and at most twice as far or as near.
- What a burst or chain spares is `blastHits`, the Showstopper's rule. Neither takes a boss's weak point as an extra, and a line takes one, so one pull is one hit on a boss. The wide lane doesn't widen weak points, bystanders or pickups.
- An extra hit is an ordinary one through `processHit`, but counts for nothing in accuracy (one bullet, one hit at most).
- The gun takes the ride's second ring (Rapid's) and the others don't move. Not the last: level 1's floats over the Hall of Mirrors' tent, where no rider sees it.
- `loadWorld` adds the row to `WEAPONS`, as it does scores, so a gun costs only its own world's players bytes. The shared table and the title's JS had 35 bytes to spare.

**Consequences:** `maxScore`, stars and the server's limits don't move (`splash.test.ts` plays every level at 5× through `checkSubmission`). A new world's gun is one `gun.ts` (its icon included) and one line in its `world.ts`.

## 2026-12-23 — The Yeti gives up unbroken fists and boards the train at 10.6 s (Builder, #2414)

**Context:** His stands now run on the fight's clock down one straight valley, which bends away at about 51 s. Past it no stand stays in an upright phone's view, and a player at 2 hits a second still had fists to break there.
**Decision:** Fists left at `YETI_BOARD_BY_S` are forfeited, unscored, as the Kraken's dive does (#1747), and he bounds onto the train with his chest open. The chest has 13 hit points, up from 10, and each fist 8, down from 9, so the default player has him aboard for at least 2.5 s. The slab's chunks are boss projectiles (20 points each, under the same cap of 16), so `maxScore` and the server's limits don't change.
**Consequences:** A slower player loses up to 60 points a fist but always gets the train and the fall. Measured at 2 hits a second: beaten at 57.3 s, the run ends at 60.0 s.

## 2026-12-23 — The Daily Run's house rules, from 1 January 2027 (Builder, #2417)

**Context:** The daily is a campaign level on a fixed seed. From 1 January it goes round all ten worlds, and #2417 asked for a twist a day.
**Decision:** Five rules, one a day from 2027-01-01: a Showstopper every 25 links (50 otherwise), the Spread, Rapid or Piercing gun from GO to the end (the ride's prize rings stay away), and the day's ride by night on the eight worlds with a Night Ride. The rule comes from the date alone, never the same two days running.
- No "no crosshair help": aim assist is touch only, so on a mouse it would be no rule at all.
- A daily is by night only under the night rule. The hidden golden target stays away then, as on any Night Ride.
- The rule isn't sent to the server: it follows from the day, and no rule raises what a kill pays or how many there are, so `levelLimits.ts` holds.

**Consequences:** `DAILY_RULES` is frozen once 1 January passes, since each day's pick depends on the day before's. A new rule, or a world gaining a Night Ride it should fall on, needs its own list from a later day. The bytes came from the game's own code: Medusa's head no longer pulls three's `mergeVertices` into the startup JS (the geometry is identical, vertex for vertex), and the gun badge's icons are path strings.

## 2026-12-23 — The Giant Scorpion's stinger can be shot in the furrow, a hit every 2 s (builder, #2424)

**Context:** #2322 kept the stinger shut until the sinkhole. A rider who breaks the claws and tail early (an upright phone, about 42 s) then had up to 6 s with no boss to shoot.
**Decision:** the stinger opens while he ploughs, but gives up one hit every 2 s and never its last five. Opened without that ration, the default player spent the hits by 44 s and the hole came back.
**Consequences:** the sinkhole is still where he falls, with 5 to 9 hits left. Sand wakes were not used: retimed crows and the stinger fill the wait with no new bytes.

## 2026-12-23 — The other seven worlds' prize guns (Builder, #2425)

**Context:** #2411 gave three worlds a gun of their own; seven still handed out Rapid in that ring.
**Decision:**
- Two new shot behaviours. A band: a `row` (Desert's Sidewinder, 5 more level with the hit, within 1.8 half screen heights) and a `column` (the gym's Chalk Line, 5 above or below, within 1.2) are a burst squeezed to 0.1 either way. `ice` (Antarctica's Snowball, a line through 4, lane × 2.8): a statue is one more target, so it shatters and the shot goes on.
- The rest are numbers. Inferno's Wildfire: a chain of 9 hops of 0.4. Jungle's Twin Fang: through 3, each passing to 1 within 0.5. Sky Harbour's Skyrocket: lane × 2.5, then a burst of 2 within 0.2. The mine's Canary: a chain of 2 with a reach of 4, so anywhere on screen.
- No world's gun hits a bystander at all, even aimed at one. Only the gym has them.
- The wind bends the Skyrocket like any shot. Its lane forgives the lead, and "Read the Wind!" is judged against that wider lane, so a straight shot that would have hit anyway pays nothing.
- A gun with a `shot` takes one boss weak point a pull, whatever its `pierce`.
- Colours only have to differ from the three shared rings, not between worlds: a ride shows one world's gun, and thirteen hues don't fit 30° apart.

**Consequences:** No budget raised: Inferno, the jungle and the mine paid by trimming (mostly `useDispose` for hand-written clean-ups).

## 2026-12-23 — Three ideas get their own variety terms (Director, #2446)

**Context:** The full check of the variety table against the code (#2419) found two collisions it never showed: levels 1 and 9 were both `shoot-to-trigger`, and level 8's Temple Guardian moves during its fight as the `relocates` bosses of levels 2 to 5 do.

**Decision:** They are different ideas, so the terms change and the gameplay doesn't.

- `shoot-to-trigger` is retired. It names a category: level 3's whale and level 4's mammoth are called that in the code too, and each has its own term.
- `test-of-strength` (level 1's High Striker): held fire on one pad against the puck's slide, for bonus shells outside `maxScore`.
- `drops-cargo` (level 9's moorings): three separate shackles to pick off, for crates and raiders that are kills counted in `maxScore`.
- `closes-in` (level 8's Guardian): the rider's damage brings it nearer, once to half the distance and then to the rails. `relocates` stays with bosses that keep changing spot through the fight, by picking a new place or on the clock.

**Consequences:** The table shows these ideas, so `scripts/levelVariety.test.ts` guards them, with no new line in the baseline. A set piece set off by a shot gets a term for what the rider does and gets, never `shoot-to-trigger`.

## 2026-12-23 — A Showstopper's figure rides with the player (Builder, #2447)

**Context:** The figure hung in the world at the nearest target hit, 90-260 units off. The canopy or the kills' own bursts covered it, the ride passed it, and a few kills in a row took its pool slots, so on levels 2, 3 and 8 it was gone within a frame or two.

**Decision:** The figure hangs 15 units in front of the rider and moves with them for its 1.4 s, moved in from the screen's edge so all of it shows. It is drawn at half as wide again as the blast's circle, so it reads round a wave card. Its pool slots are the last to be reused. Level 6's hand is solid chalk instead of dust puffs, and level 2's dust devil is paler than the tomb's walls.

**Consequences:** The figure no longer marks the blast's exact edge or depth. What it hits is unchanged (`BLAST_RADIUS`, `blastTargets`).

## 2026-12-23 — Trick shots pay on the kill, at least 4 s apart (Builder, #2459)

**Context:** With the combo full from about 6 s, every kill was worth the same.

**Decision:** Three tricks, 35 points each before the multiplier: **Two for One** (two kills off one trigger pull), **Last Chance** (the ride takes the target out of view within a second) and **Long Shot** (600 units off or more), in that order when a kill fits more than one. They pay on the kill's own points and popup, not as a second popup. Four game seconds pass between two tricks, six before the same one again: more than half of level 1's kills are far enough for a Long Shot, so the gap, not the distance, holds the share down, and with one gap of 5 s for all, Long Shots left level 9 on a phone no Last Chance. A kill with a bonus of its own, a boss part, a golden target, a Showstopper's hits and a world gun's extra hits earn none.

`maxScore` counts them on every level (Director, #2483): 560, the 16 calls a run has room for, at 35 points (#2483 was worked out at 30, 480 in all; level 3's new jelly columns, #2465, then left tricks 4.1% of its desktop score, all Last Chances, so the points went from 30 to 35 and a Long Shot from 650 units to 600). Level 8's also counts the shrine's seven masks (210) and the five creepers (125), which were outside it. `STAR_SHARES` stays 0.08 / 1.4 / 4. Without this the default player reached three stars on levels 5, 6 and 8. #2206 refused to count an expected combo in `maxScore` because that moves the leaderboard's limits. This doesn't go against it: only points before the combo are counted, and they moved out of the score sources, so the limits are the same either way.

**Consequences:** The model player pulls once a kill, so the ride review never shows a Two for One. A shorter gap or more points raises the default player's score towards the third star (4x `maxScore`), which `LevelRegistry.test.ts` keeps 10% above it; 16 in `TRICKS_PER_RUN` follows from the gap, so `maxScore` has to move with either. No points or saved stars are lost, but a new third star costs 2240 more points (3580 on level 8), and a world-board row can show one star fewer than it did.

## 2026-12-23 — A medal's id is its slot, and world feats read the set pieces' own words (builder, #2463)

**Context:** Chain medals were out of date and few medals asked for what a world alone has. Saved medals are lists of ids, and shared JS had about 0.4 KB of room.
**Decision:** A replaced feat keeps its slot's id (`tidalChain` is now freeing the whale), so old saves need no migration. A `setPiece` feat matches the banner or popup label its set piece already sends. Only the mammoth, golden balloons and golden target, which send none, call the store's `addFeat`.
**Consequences:** Never rename or reuse a medal id. Rewording a label that a medal names fails `medals.test.ts` until both change.

## 2026-12-23 — Builds may cut the parts of three the game never runs (Director, #2479)

**Context:** Shared JS is 501.7 KB gz of 502 on `main`, so every shared feature starts by hunting for bytes; #2462's pass over
the game's own code found 1.6 KB (PR #2481). Branch `agent/2462-three-cuts-proposal` cuts three's shader branches for features
the game never turns on (normal maps, clearcoat, sheen, transmission, shadow maps…) and stubs `WebXRManager` and
`WebGLShadowMap`. Built on `main` (d59ba419) without and with it: shared JS 501.7 -> 488.3 KB gz, startup 318,480 -> 304,741 B,
total 822,887 -> 809,146 B. Level 3's ride smoke passes on the cut build; no other level was ridden.
**Decision:** allow it, as #2204 did for whole unused programs. Every player downloads 13.4 KB less before the title, for code
that can't run. This narrows #2401's "the next shared-JS trim comes from the game's own code": that stands for error text and for
other libraries. A cut to three is allowed only when all three hold: the code can't run in this game, a unit test fails when the
game (its source or its model files) starts to use it, and the build throws when three's text has moved.
The PR that ships it lowers the budgets, so the room is kept and not spent unseen: `sharedJsGzipKB` 502 -> 494,
`startupJsGzipKB` 312 -> 303, `jsTotalGzipKB` 806 -> 798.
**Consequences:** the cut list follows the art, never the other way round: a material that looks better with a normal map or a
clearcoat takes its line out in the same PR and pays its bytes from the budget. Dev runs three uncut, so a missed feature shows
in builds only: look at a build, not `npm run dev`, when a material uses a three feature for the first time. A three upgrade that
moves the text fails the build; update the cut then, or drop it if it no longer pays.

## 2026-12-23 — A merge no longer cancels `main`'s running `verify` (Maintainer)

**Context:** `ci.yml` cancelled the run in progress on every new one, on `main` too. A run takes 25 to 40 minutes, so with merges closer together than that none finishes: from 00:19 to 07:20 UTC on 23 Dec `main` had no green `verify`, two red ones, 14 cancelled ones, and no daily deploy, which waits for a green `main`.
**Decision:** `cancel-in-progress` is off on `main`. The run in progress finishes; GitHub keeps only the newest run waiting behind it, so the merges in between are still tested together. PR runs are cancelled by a new push as before.
**Consequences:** `main` gets a finished `verify` at least every run's length, and a red one names a smaller set of merges. It costs the runner minutes that used to be thrown away part way. A finished run can be on a commit that is no longer the head, so a check that asks for the head's `verify` may still wait until merges pause.

## 2026-12-24 — Level 10's lake flocks hang in the middle of the view, and desktop keeps more in sight for it (Builder, #2469)

**Context:** On an upright phone 44% of the ride before the Wyrm had one target or none. The narrow-view rule (#2284) draws a wave in across the track, never up or down, and the lake's rings were 525 to 600 units in radius round a point 10 above the rails: half of each was pressed onto the floor.
**Decision:** Small rings (`batRing`) 200 or more above the rails, 1000 to 1300 ahead over the lake and outside the turn at the geode. Same 162 bats, so `maxScore` stands.
**Consequences:** A phone's view lies inside a desktop's, so what fills the one fills the other: desktop's share with one target or none fell from 12% to 8%, not the 14% the issue asked to keep. Its bunching, kills and score hardly moved. Flat wide lines, to lose some off a desktop's sides, left the phone at 30% and desktop at 8% too.

## 2026-12-24 — A Night Ride's music is a rule over the day's score, not a score (builder, #2471)

**Context:** Night Rides played the day's music. Eight more scores would cost shared JS and drift from their day versions.
**Decision:** `NIGHT_RULES` (`src/audio/scores/night.ts`) lists what changes per world: settings, voices handed to another instrument, bars rewritten. `nightScore` writes them into the day's text when the scores load, and the result plays as `<level>.night`. The arcade cues bake again in the night's tempo.
**Consequences:** A change to a day score carries into its night; a rewritten bar that no longer matches fails `night.test.ts`. `night` is taken as a theme option name. Three worlds cost about 0.9 KB of shared JS.

## 2026-12-24 — `same picture longest` keeps the rails in the picture (builder, #2474)

**Context:** Level 7's blackout held one picture for 9.4 s on a phone, and the rails in the bottom half, which never change, were the suspect.
**Decision:** The measure (`scripts/stillPicture.mjs`) stays as it is. With the rails masked the phone still read 9.0 s: the cause was the frame's own layout, black sky over lit towers at every surge. Two of the five surges now go up behind the skyline, bright sky over dark towers.
**Consequences:** Every level's figures stay comparable. A long still stretch is fixed by moving where the light is; a change of colour alone does not count, since the probe is greyscale.

## 2026-12-24 — Generated rides pack a character a number (builder, #2480)

**Context:** The ride data was the largest compressible block in a full world: 500 to 930 B gz of comma-separated numbers in each chunk.
**Decision:** `rideData.ts` writes each whole number as one character counted from `(`, column by column, and an up's y as what it is off the unit vector's. The `<name>Level.ts` files are still generated, and unpack to the same doubles as before.
**Consequences:** 160 to 370 B gz back in each of the six full worlds. The data can't be read by eye: read `unpackPoints`' result, or the track module it comes from. The character for 0 is chosen so common numbers share codes with the code around them; moving it costs up to 250 B a world.

## 2026-12-24 — What comes out only on a Night Ride is world data the core runs (builder, #2510)

**Context:** a Night Ride was the day's ride with the lights off. Each world gets one thing that comes out only then, and the world chunks have almost no bytes left.
**Decision:** a world gives data (`World.nightSight`: visits, mesh, motion, burst); `canvas/NightSights.tsx` in the core does the rest. It is a `prop` target, so shooting it keeps the chain but is no kill, and pays 20 points a visit through `emitBonus`, outside `maxScore`, so the day's stars don't move. It is out only on a campaign Night Ride: a Daily with the `night` rule is one board for everyone and stays as it was.
**Consequences:** another world gets one with a `nightSight.ts`, a line in its `world.ts` and a `nightDescription`. Visits end before the boss arrives (`nightSight.test.ts`).

## 2026-12-24 — The Kraken's eye takes 5 shots, not 10, and jellies take the rest (Builder, #2514)

**Context:** For 2.1 s as the Kraken drags the car under there was one target or none. Jellies placed in his grip fill it, but each takes three shots, and with the eye at 7 a phone's eye left the view unbeaten.
**Decision:** The eye has 5 hp. One pair of jellies moves from behind his head into the grip, and one jelly is added on the climb out (`maxScore` 6514 to 6610).
**Consequences:** The default player's fight ends at 51.0 s, as before. A player landing one hit a second now beats him (they did not at 10). Adding shots to this fight means taking them off the eye, and checking a phone.

## 2026-12-24 — After the ending, any finished ride takes a house rule (builder, #2516)

**Context:** the Daily Run's five rules (#2417) already work on every world. Someone who has seen the ending may now call one on any ride they have finished.
**Decision:** it is a campaign run with a `rule`, not a new mode, so every rule runs on the daily's own code.
- It keeps one best per level and rule, on this device. It never writes the campaign's best, stars, medals, ghost or boards, and rides without the level's ghost.
- One rule at a time: calling one turns the Night Ride switch off, and the switch drops the rule. The night rule is a Night Ride with its own best, its night sight included (#2510).
- The pick lasts one visit to the level select. Replay keeps it; Next and Levels drop it.
- `lastLevel` still moves, so the level select opens on the ride just ridden.
- The share line and card name the rule, since the score isn't a campaign score.

**Consequences:** the picker offers `DAILY_RULES`, which is frozen from 1 January. A rule for called rides alone needs its own list. Anything new that reads `mode === 'campaign'` to write progress must check `calledRule` first.

## 2026-12-24 — A firework shell shot early still takes one balloon (builder, #2532)

**Context:** #2532 asked that only a shell shot near the top of its climb burst over the balloons. The ride review's player shoots a shell as soon as it shows, 4 to 36% into its visit, so all six shots bought nothing. On the upright phone's Night Ride he reached the Golden Blimp behind, never beat it and lost his chain at 57.9 s. Moving the visits into fuller waves or farther ahead did not change that.
**Decision:** a shell hit before `blast.from` takes the nearest enemy in its reach; from there on it takes up to four. The phone's night then beats the blimp at 56.0 s with no chain lost, as it does without the shells.
**Consequences:** waiting for the top is still worth more, and an early shot costs no kill when a balloon is in reach.

## 2026-12-24 — world-themePark stays at 25.5 KB: the night shells fund themselves (Director, #2532)

**Context:** #2510's firework shells for level 1's Night Ride put `world-themePark` at 26,270 B gz against 26,112 (main
26,078), 158 B over after the builder's own trims. #2116 made that chunk's December raise its last for M4, and #2203
allows another only for something players see that a trim can't cover.
**Decision:** Refused. `worldChunkGzipKB.themePark` stays 25.5 and `jsTotalGzipKB` is unchanged. The Director built the
trims on the shells' branch: 26,090 B with all three pairs of shells kept. The cuts are in `effects/Fireworks.tsx` and
`effects/fireworks.ts` (three uniforms that never change become constants, clamps that only touched invisible points go,
and the ring burst uses the camera's right and up instead of building its own plane), plus the shells' visits written as
tuples. The patch is in #2532. Dropping the second pair of shells saves only 20 B, so it isn't worth doing.
**Consequences:** About 20 B of themePark room after the shells: the next thing in that chunk names its cut first. The
ring's sparks start at a different angle round the same circle; that angle was already random.

## 2026-12-24 — A start under a called house rule is `level_start` `from: 'rule'` (builder, #2540)

**Context:** rides under a called house rule (#2516) sent the same `level_start` as plain campaign rides.
**Decision:** they send `from: 'rule'`, whichever screen started them, as a Daily Run sends `daily`.
**Consequences:** the screen that started such a ride isn't recorded. `level_complete` and `level_quit` stay unmarked, as they are for dailies: both are at the two-property cap. Completion rates per level mix in these rides.

## 2026-12-24 — The reduced-motion view holds its heading further from the vertical (builder, #2557)

**Context:** Level 1's loop lets the car out 26 units to one side, so its look never comes nearer the vertical than a 0.09 horizontal share. `comfortLook` held the heading only under 0.05: with reduced camera motion (#1823) the heading followed the sideways lean, swung round and faced backwards for the rest of the run.
**Decision:** `HEADING_HOLD` is 0.12. A loop with a wider sideways lean needs a smaller offset, not a higher hold.
**Consequences:** The other nine rides' peak view rates are unchanged. `comfortView.test.ts` rides every shipped level and fails if the held view ever faces backwards while the car is upright.

## 2026-12-24 — A shared link's ride is `level_start` `from: 'challenge'`, and a guest ride saves nothing (builder, #2559)

**Context:** shared links now open the sender's ride with the score to beat, on worlds the visitor may not have opened.
**Decision:** every start on a link's dare sends `from: 'challenge'`, ahead of `daily`, with no new event. A world still
locked is ridden as a guest: no score, star, medal, ghost, board entry or `lastLevel`. On an open world the run counts as
any campaign run, World board included, on the sender's seed. The link's own score is only shown: it is never saved or sent.
A link from a Daily Run with a house rule shows no score once its day is over, as a called rule's link never does.
**Consequences:** `from: 'daily'` no longer counts every daily start; dailies opened from links are in `challenge`.
`level_complete` and `level_quit` stay unmarked, as for dailies and rules.

## 2026-12-24 — A rare visitor is a night sight with a rule of its own, and nothing announces it (builder, #2561)

**Context:** levels 7 and 10 are dark already, so they have no Night Ride and got no night sight.
**Decision:** `World.rareSight` is the same data as `nightSight` and `canvas/NightSights.tsx` runs both. It is out on a campaign run whose seed says so (one in four), once the level has a saved result: a first ride is for learning the level. The Daily, Boss Rush and Grand Tour never have it. It pays the night sight's 20 points a visit through `emitBonus`, outside `maxScore`, so luck barely moves a board. The level select doesn't mention it: people should hear of it from each other.
**Consequences:** a challenge link carries its seed, but a friend who has never finished the level doesn't see the visitor on it. The smoke and the ride review start from an empty save, so they never meet one; `npm run review -- --rare --seed 1` does.

## 2026-12-24 — Level 4's zero-g roll is ridden inside the helix (builder, #2564)

**Context:** 28–38 s is the bobsled helix, and the Mammoth's stampede is timed to the car's place round it.
**Decision:** The helix carries the roll (`helix`'s `roll` option) between the quarters where its turns overlap, instead of a straight `zeroGRoll` cut into the ride.
**Consequences:** The car keeps its place round the helix, so the Mammoth, the brutes and the Yeti's arrival keep their seconds. A longer or later roll would run into the overlapping turns.

## 2026-12-24 — level1 flicker ceiling 8 -> 12 for the run that repeats (Director, #2575)

**Context:** Level 1's pacing run took one of two paths by the runner's timing (#2527). PR #2574 leaves one, and it reads 10
flicker spikes in its worst region (bottom 4/8) against `flickerSpikesMax` 8, which was set as 5 x1.5 on the other path.
The Director measured it with the CI-matching browser, seed 1337: 10 on #2574, and 10 on #2574 merged with the loop
(PR #2573) but in another region (high-mid 7/8). #2573's own CI run is red on the same 10.
Ride review frames around nine of the spike times show the ride moving through the region: rails and crossbeams, the tent's
legs, balloons, the skyline, and the usual white pop of a kill. None shows a light blinking or z-fighting. The review
samples a slightly different phase from the pacing step and counts fewer spikes (5 and 8), so these are not the gate's own frames.
**Decision:** level1 `flickerSpikesMax` 8 -> 12: the reading plus 2 for CI's browser, the rule #2218 set for a run that
repeats. Holding #2574 back is refused: until it merges, the fork goes on failing PRs that never touched level 1.
**Consequences:** One ceiling serves level 1 with and without the loop. It fails again when a region gains 3 spikes. This is the
third raise on this rule (levels 7, 8, 1); if ride geometry crossing a region should stop counting, change `scripts/flicker.mjs`
instead of raising a fourth.

## 2026-12-24 — Room for the first M5 features: shared JS 498 KB, themePark 26, arctic 25 (Director)

**Context:** shared JS measures 494.0 KB gz against 494 on `main` @ 4b0522eb, so any shared feature turns CI red, and a
few stray bytes turn `main` red. December's passes already took it from 528 to 494 and the total from 836 to 798; the
last one (#2480) found only what packing ride data gave. The next queue adds things players meet in shared code: links
that carry a challenge, gun finishes won with stars, two rare visitors, more house rules.
**Decision:** `sharedJsGzipKB` 494 -> 498, `worldChunkGzipKB.themePark` 25.5 -> 26 (level 1's vertical loop) and
`arctic` 24.5 -> 25 (level 4's zero-g roll and first lift), so `jsTotalGzipKB` 798 -> 803. Startup stays 303 and the
largest chunk 260. This replaces "the chunk's last raise for M4" for those two worlds only.
**Consequences:** the room is for those features, each of which reports its bytes in its PR; polish still pays for its own.
#2532's shells were fitted without a raise and stay that way. Another shared raise needs a measured reason, as before.

## 2026-12-25 — Two dares for called rides alone: One Chain and Small Game (builder, #2566)

**Context:** the five rules a rider may call after the ending are the Daily's, and most make the ride easier. `DAILY_RULES` is frozen from 1 January.
**Decision:** a second list, `DARE_RULES`, which only the level select's Rule switch offers. The Daily never draws from it.
- One Chain ends the ride on a ×2 or longer chain the rider lost: its window ran out, or a bystander was shot. Any hazard's break (a snowball, the Titan's surge, a climber pulled off) resets the chain and the ride goes on. The results follow 2 s later and say how long it lasted.
- Small Game draws and hits every enemy at 60% and doubles its points. Far off, an enemy is held up to 14 px on a phone (12 px on the reference view), so none is a speck where a full-size one isn't. Bosses, bystanders, golden balloons and the hidden target keep their size and pay.

**Consequences:** the shared JS had 0.1 KB left, so code only levels 4 and 6 use moved to their chunks, and level 1's test counters to the e2e hook, to pay for it; no budget was raised. 0.2 KB of shared JS is left. An enemy that stands on the ground passes `EnemyBase` its `feet`.

## 2026-12-25 — A long chain turns the world up through a uniform, not new meshes (builder, #2619)

**Context:** From about 6 s the default player holds x5 to the end, and only the meter showed how long the chain was.
**Decision:** Each world may carry a `World.chainLight`: one uniform that shaders the world already draws read, and its level at each chain milestone. `BiomeEnvironment` eases it, 4 s from dark to full and 0.9 s back. What lights up must leave targets as readable as before: the sea between the glowing threads and the walls between the dancing windows get darker as the light grows, and the city's bars run blue to violet because its drones are cyan and its bots pink. Level 7's blackout keeps the lights: in the dark the bars burn at a quarter of their strength, so the outage still reads. Reduced motion holds the bars still.
**Consequences:** No draw call, program or allocation is added during a ride, and no score, spawn or timing reads it. A new world light should be checked for contrast with the same frame with and without its enemies, at 0 and 100 links.

## 2026-12-25 — The Inferno's finale sky is violet, not red (Builder, #2620)

**Context:** The ember sky of #2098 cured the black void round the Titan but made 22-60 s one red with the lava, rock, rails and enemies.
**Decision:** The volcanic dusk is a cold violet ash storm with its own lightning; red belongs to what the lava lights. The skyline stays lighter than the Titan's rock.
**Consequences:** Darker sky colours fail twice: the Titan's black body sinks into them, and the rock and bombs crossing them take level 5's flicker to 10, over its ceiling of 9.

## 2026-12-25 — The Temple Guardian's fight turns the jungle to amber (Builder, #2621)

**Context:** The Guardian was green stone on green hills under a white sky, the boss that read least at thumbnail size.
**Decision:** His waking brings an amber `dusk` in over 38-43 s of level time. It stays after his fall, so it never cuts back.
**Consequences:** The dusk's sun sits out of the finale's frame: seen beside him, its pale disc outshone his weak point. The Night Ride has no dusk and is unchanged.

## 2026-12-25 — Pass the gun is a `RunMode` of its own, `level_start` `from: 'pass'`, and a turn can't be restarted (builder, #2623)

**Context:** two to four people take turns on the same ride. A dare's guest ride already rides a given seed and saves nothing, but
`guest` and `beat` sit on the campaign mode, where a new rule could start saving a turn by mistake.
**Decision:** `RunMode` has `mode: 'pass'` carrying the whole round. Every campaign, daily and medal rule already asks for its own mode,
so a turn is left out by default. Each turn sends `level_start` with `from: 'pass'` (one per turn, so a round of three is three starts and up
to three `level_complete`). The pause menu drops Restart in a round: one go each. A page reload drops the round, except the
game's own Reload after a lost graphics context or a stalled load (`app/rideAgain.ts`), which starts the current turn again with the round.
The way in is a plate under the level wall, not a fourth ticket in the booth column, which is full at 1280x720.
**Consequences:** a new saved result or board has to name `pass` to include it. On a 1280x720 wall the plate is below the fold; if nobody finds it
(`from: 'pass'` stays at zero), move the way in, not the mode.

## 2026-12-25 — Two small modules are plain imports, not lazy chunks (Builder, #2625)

**Context:** The stamp card put shared JS over its 501 KB. That budget counts every chunk but the worlds', so lazy-loading saves nothing there. `dailyRules.ts` and `serviceWorker.ts` were written as dynamic imports to stay out of the startup JS, but the build's chunk folding (`experimentalMinChunkSize`) had already put both in it, and the wrappers were extra bytes.
**Decision:** The store imports `dailyRules.ts` and `main.tsx` imports `serviceWorker.ts` directly. `startDare` is no longer async and has no "rules didn't load" fallback, as nothing is left to load.
**Consequences:** Startup JS went down, not up. Before making a small module lazy for the startup budget, check in the build that it gets its own chunk.

## 2026-12-25 — The Daily's stamp card stamps the day a run started on (Builder, #2625)

**Context:** The week's card must stamp a finished day once, survive a run over midnight UTC, and give nothing for a replay of a past day. The streak goes by the run's day key alone, so a replay after midnight still counts for the day before.
**Decision:** A daily stamps its day only if the run was started on that day (`runDay`; the ticket passes the day of the tap, so the 0.3 s launch over midnight loses nothing). The save keeps the days of the week last ridden and the most stamps in any one week; five in that count opens the Stamp ink finish and seven the gold stamp. The card starts empty for everyone, not filled in from the saved daily bests.
**Consequences:** A run started at 23:59 stamps its day when it ends after midnight, and missed days can't be bought back with Replay. The streak's rule is unchanged. A later prize for another count needs no new save field.

## 2026-12-25 — What a long chain does in levels 4, 5, 6, 8 and 10 (builder, #2629)

**Context:** #2619 set the rule (a uniform read by materials the world already draws) and lit levels 2, 3 and 7. No two worlds may do the same thing, and no light may take an enemy's colours.
**Decision:** Level 4: rose light in the snow's drift lines and the crystals; the aurora stays the Yeti's tell. Level 5: the lava seams catch blue sulphur fire, since orange is its enemies' colour; it starts in patches on the plain and reaches the top of the cone at 100. Level 6: the holds light up like an LED training board and the strip lights go to colours. The strip lights' colours dim with the house lights in the fire alarm; the holds stay lit. Level 8: flowers open on the leaves and the ground. Level 10: slabs of the floor turn to crystal, violet and blue against the orange bats.
**Consequences:** Level 9 is not in: its light (beams turning from the lighthouse) puts the sky chunk about 0.2 KB over its 32 KB budget. It waits on branch `agent/2629-chain-light-sky` for a cut that funds it.

## 2026-12-25 — Level 9's long chain lights the lighthouse, paid for inside the sky chunk (builder, #2629)

**Context:** #2643 left level 9 out: its light put the sky chunk about 0.2 KB over its 32 KB budget, and later sky work funds itself.
**Decision:** Twelve turquoise beams turn from the lighthouse over the islands and the cloud sea, a quarter of them at each milestone. Turquoise is no enemy's colour there. The room came from cuts that change no geometry or texture: the ground under the clouds uses the lawn's noise instead of its own copy, and the props are placed through `painted` alone.
**Consequences:** The sky chunk has about 45 bytes left, so #2630's level 9 visitor needs its own cut.

## 2026-12-25 — Every world has a rare visitor, so no level says so (#2630, builder)

**Context:** Shared JS was at its budget (7 B over on `main`) and the desert's and sky's chunks nearly so. With the last five worlds, all ten have a `World.rareSight`.
**Decision:** `LevelConfig.rareSight` and `environment.hasTrees` (only ever set with a `treeCount`) are gone, the server's limits allow the visitor's bonus on every level, and the desert's unused `trees`, its layout's one-use options and the sky's copy of the lawn's noise pay for the new meshes. No budget moves.
**Consequences:** a new world needs a `rareSight.ts`; `nightSight.test.ts` fails without one.

## 2026-12-25 — A missed shot ends in a puff to the eye only (Builder, #2647)

**Context:** Bullets flew through hills and water for five seconds. #2647 wanted a miss to end on the ground with a puff, and every shot that lands today, one at an enemy half behind a crest included, to land still.
**Decision:**
- A bullet that meets the ground puffs and is no longer drawn, but flies on and hits what it would have. Ending it for real would change scores, and the spawn heights and hit radii were tuned with bullets that pass through ground.
- No puff when a target is on its line within 300 units: that shot is about to hit.
- The ground is the terrain as drawn, or the world's sea, lake or cloud over it. No raycast: towers, islands' rock, the volcano's cone, the cave's walls and the gym's climbing walls give no puff. The gym's four outer walls do, as ground with no top.
- Puffs share the kills' particle pool: at most 4 of its 10 slots, never one a kill holds, and a kill takes a puff's slot first.

**Consequences:** Hits, kills and scores can't move with a puff's rules. A new world must say what its ground kicks up (`biomes/<world>/miss.ts`).

## 2026-12-25 — The Maelstrom's edge is hidden by the sea fading over it, and it reopens once the Kraken's arm leaves (builder, #2649)

**Context:** The whirlpool read as a plate on the water: the sea was cut at a hard circle, a foam lip and a spray ring outlined that circle, and from the arm's rise to the end of the run it was only 14 deep.
**Decision:** The funnel's mesh reaches 1.5 radii out and rides the sea's own swell 1.5 lower. The sea turns opaque just past its edge, then fades out inward to the cut, so neither edge can be seen. The eye still fills round the arm's base, but falls open to full depth once that arm has sunk, before the fight run looks down into it. Twelve planks circling on `spiralAt` replace the spray ring, for the same draws and triangles. Under reduced motion the whirlpool turns at 0.3 of its pace.
**Consequences:** The Kraken clears `MAELSTROM_NOW.risen`; the roar keeps its settled level for the fight. The rails still clear the 150 radius; the skirt that passes under them is at most 2.8 units below the sea. A change to `waterWave` moves the funnel with it.

## 2026-12-25 — The Helicopter comes closer as it breaks (Builder, #2651)

**Context:** On an upright phone the face-off's street hardly moves for nine seconds, so only the boss can change the picture. A rider shoots the nearest thing: escorts nearer than the boss drew the shots off its tail rotor and held the fight in its first stage.
**Decision:** Each part it loses, and its hub at 80% and 45%, moves it to a nearer place with more smoke, list and fire. Its hub is shut 0.6 s between lunges, not 1 s. Its fifteen escorts hang further off than it does.
**Consequences:** The fight is about a second shorter for the default player. An escort placed nearer than the boss lengthens the tail rotor's window, on desktop most.

## 2026-12-25 — The Mirror Ride flips the drawn frame, never the world (Builder, #2652)

**Context:** The Mirror Ride shows a whole ride left for right on all ten levels. A mirrored projection matrix would turn every triangle's winding round; CSS on the canvas would leave the on-ride photo and the kill-cam the wrong way round, since both copy the canvas.
**Decision:** `PostEffects` adds a one-line `mainUv` effect ahead of the others, so the canvas itself holds the flipped frame. The world, its cameras and every NDC in it stay as on the plain ride. Whatever crosses between the world and the screen multiplies x by `mirrorX()` (`src/combat/mirror.ts`): the aim, popups, the windsock, the radar, side splats, sound pans, the photo-mode drag. The gun is mirrored in the scene, so it comes out unmirrored.
**Consequences:** New code that places DOM over a projected point, or turns a pointer into an aim, must use `mirrorX()`. `lastShot` is in the scene's NDC, not the screen's.

## 2026-12-25 — `quiet.sh` counts a turn from when its message was sent (Builder, #2679)

**Context:** Two Builders runs cost 6.2M and 6.5M weighted tokens, 4.5M of it 23 cache misses, all after idle gaps of
5–14 minutes. #2347's clock took a run starting over a second after the last one's end for a new turn. Several of the
commands before the misses start with `sleep 2;`, which reset it: Bash calls sent in one message run one after another,
so the second call got a fresh 270 s.
**Decision:** in an agent session the clock starts at the timestamp of the message whose Bash call is running, read from
the agent's transcript (`run-usage.cjs --turn-start`). Without a transcript, or with no Bash call waiting, the old rule
stands. `--self` also names the cache misses so far.
**Consequences:** a pause inside a message no longer buys time, and time spent before the first run of a message counts.
Runs started together with `&` share the clock without adding up. A command not run through `quiet.sh` still isn't
capped itself, but the time it took is taken off the next `quiet.sh` run in its message.

## 2026-12-25 — A long chain in the gym is a finals night, not an LED board (builder, #2687)

**Context:** #2629 lit every hold in its own colour and turned the strip lights to a rainbow. At 100 the enemies, small shapes themselves, were lost in it.
**Decision:** The strip lights go to one blue (no enemy's colour) at about the lamps' own brightness: a darker blue cost the dark dust bunnies their contrast. The blue holds are one route, lit a quarter of the hall higher with each milestone; the others fade to grey, all the way by 50. In the dark cave the blacklight comes up with the chain instead, since the strip lights are out there. This replaces level 6's line in the #2629 decision.
**Consequences:** A chain's reward has to be measured against the enemies, not only looked at. Freeze the ride, draw the frame with the enemies shown and hidden, and compare colour distance over their own pixels with no chain and at 100. Each type must come out no worse.

## 2026-12-25 — Room for the next queue: shared JS 504 KB, half a KB more in every world (Director)

**Context:** This morning's room (shared JS 501) is spent: `main` @ 58560845 measures 500.9 KB gz, and every world is within
0.1 to 0.6 KB of its budget. Level 9's answer to a long chain (#2629) is built and waits because it puts `world-sky` about
0.2 KB over. The queue filed today adds to all ten worlds (a champion each, what a missed shot kicks up) and to shared code
(those two rules, two dares, a spotter's book, the title's calendar).
**Decision:** `sharedJsGzipKB` 501 -> 504, every `worldChunkGzipKB` +0.5, so `jsTotalGzipKB` 811 -> 819, their sum. Startup
stays 303 and the largest chunk 260. A ride downloads one world, so it costs a player at most 3.5 KB more.
**Consequences:** The room is for that queue: each PR reports its bytes, and polish still pays for its own. This is the second
raise in a day, so the next queue starts from what features can replace, not from another raise.

## 2026-12-25 — Room for January's features: shared JS 501 KB, half a KB more in every world (Director)

**Context:** `main` @ 8591bc11 measures 497.4 KB gz of shared JS against 498, and all ten worlds are within 0.3 KB of their
budget, seven of them within 0.1. December's passes took shared JS from 528 to 494, and the last ones found little more. The
next queue adds something to every world (an answer to a long chain, a rare visitor, a second hue in level 5, a lit finale in
levels 8 and 9) and three things in shared code (passing the gun, the daily's stamp card, the results' next goal).
**Decision:** `sharedJsGzipKB` 498 -> 501, every `worldChunkGzipKB` +0.5, so `jsTotalGzipKB` 803 -> 811, their sum. Startup
stays 303 and the largest chunk 260. A player downloads one world at a time, so a ride costs at most 3.5 KB more. This
replaces "the chunk's last raise for M4" for the worlds that had it.
**Consequences:** the room is for that queue: each PR reports its bytes, and polish still pays for its own. Another raise
needs a measured reason, as before.

## 2026-12-25 — Eight worlds' music moves into their own chunks; shared JS 504 -> 497 KB, worlds +0.5 to +3.5 KB (Director)

**Context:** `main` @ 1c97657c measures 503.3 of 504 KB gz shared, and most worlds are within 0.5 KB of their budget. The champions'
PR (#2671) had 7 B left in `world-themePark`. #1682 moved levels 7 and 10's scores into their worlds and left the other eight in
the shared synth chunk only because those worlds had no room, so every player still downloads eight worlds' music to ride one.
Moving all eight, tried on `main`: shared JS -10.6 KB, each world +1.2 to +2.5 KB (sky the most), the total +2.7 KB.
**Decision:** the PR that moves them sets `sharedJsGzipKB` 504 -> 497 and `worldChunkGzipKB` to themePark 28.5, desert 30, ocean 31,
arctic 28.5, volcanic 32.5, gym 53.5, jungle 36, sky 36, city 28, mine 32; `jsTotalGzipKB` is their sum, 833. Startup stays 303 and
the largest chunk 260. Until that PR, the budgets are what they are.
**Consequences:** the total rises, and what any one ride may download falls by 3.5 to 6.5 KB: shared code pays for all ten rides, a
world only for its own. That is the rule from here: what belongs to one world goes in its chunk before anyone asks for shared room.
The room left (about 3 KB shared, 1 KB a world) is for the champions, the encore, scenery that answers a shot, and two guns at once.

## 2026-12-26 — The encore after a boss beaten early (Builder, #2686)

**Context:** The better you shot, the shorter your ride: beating the boss with 7-9 s left ended the run 2 s later.
**Decision:** A boss beaten with at least 4 s of level time left keeps the run on for up to 5 s (`bossWin.ts` `encoreEndsAt`): ten of his world's prizes fly into the rider's view, and the run ends 0.8 s after the last is shot, or after the last call for those left, which burst unpaid. They hang in the view, not in the world: a fixed place would leave the frame on level 10's helix. A prize shot brings the next at once (four up). `afterBossSecondsMax` leaves the encore out (the Director's call, made in #2686): the pacing step and the ride review measure from the boss's fall to the results less the encore, and print how long it lasted; the ceilings don't move. None in Boss Rush, nor on a One Chain ride once its chain is lost.
**Consequences:** The prizes pay 10 each and 30 for the last, 120 in `maxScore`, and that is nearly the most level 3 can take with the star shares as they are: its first star is 0.08 of `maxScore` (538 now), and a first-time rider who hits a quarter of every wave scores 539 there.

## 2026-12-26 — The kill-cam's clip is the story score card with a moving picture; phones tap twice (Builder, #2692)

**Context:** The results' kill-cam is worth sending. Its frames are small (280x210, 200x150 on phones), `MediaRecorder` records in real time, and shared JS had 0.7 KB of room.
**Decision:** The clip is the 1080x1920 score card drawn at 720x1280 with the frames playing where its picture is, 5 to 5.2 s, no sound. One card, one layout, and the frames grow about 2 to 3 times, never to the full picture. The button takes the place of the print's caption, so the results gain no new element. A share sheet needs a recent tap and the clip takes 5 s to make, so on a phone the first tap makes it ("Send clip") and the second sends it ("Send it now"). A desktop, or a phone whose sheet refuses the file, downloads it. MP4 with H.264 is asked for first, then any MP4, then WebM.
**Consequences:** A change to the story card changes the clip. Don't try to open the sheet straight after recording: the tap has expired by then. The room came from moving four death styles only the theme park uses into its world's chunk (+0.5 KB there).

## 2026-12-26 — Two guns at once share everything but the trigger (Builder, #2693)

**Context:** Two players on one ride, the second on a gamepad. The input, the fire clock, the gun and the kill events all assumed one shooter.
**Decision:** The second player is a number (`Player`, 0 or 1) carried by the shot, the bullet and the hit, and read by listeners from `shooter` while an event is being answered, so no event payload or enemy had to change. With one pad, that pad is the second player's and the first has the mouse; with two, the first pad stays with the first player. A pickup arms both guns. A target both hit in one frame is paid once, to the last bullet flagged. The bullet pool doubles for this mode only. Neither its score nor its hits are saved.
**Consequences:** Code that ends a kill later than its hit must restore `shooter.now` (as `finishKillPop` does), or the kill counts for nobody. Points no hit made (a set piece's delayed payout) show in the first player's gold and count for neither.

## 2026-12-26 — Shared JS 497 -> 500 KB and Theme Park 28.5 -> 29.5, for two guns and the champions (Director, #2711)

**Context:** The room left on 25 December was for the champions, the encore, scenery that answers a shot and two guns at once.
Three of the four are on `main` and used it up. Two guns (#2708) cost 2.3 KB shared against an aim of 1.5; it passed on its
own, but `main` @ 4e927593 measures 498.2 of 497 KB, so `main` fails its bundle check and every PR would too. With the
champions (#2710) merged in, shared JS is 499.4 KB and `world-themePark` 29.0 KB. #2711 asked for 498, measured before #2708.
The shared chunks checked for something only one world uses (`belayEvent`, `FlapBird`, `waterfall`, `scorpionMotion.hot`,
`trackBreaks.hot`, `useMarch`, `enemyPlacement`, `bossProjectile.hot`) each serve two worlds or more, so none can just move.
**Decision:** `sharedJsGzipKB` 497 -> 500, `themePark` 28.5 -> 29.5, `jsTotalGzipKB` 833 -> 837, their sum. The other worlds,
startup (303) and the largest chunk (260) stay. Both features stay whole: a fight halfway round and a second player are
worth 3 KB, and every ride still downloads less than before the music moved (shared was 504).
**Consequences:** About 0.6 KB shared and 0.5 KB in Theme Park are left once #2710 lands, and they are not a budget for the
next feature. The spotter's book (#2656, 1.2 KB shared) has to win its room back from shared code first.

## 2026-12-26 — Champions are props that ride ahead of the car (builder, #2648)

**Context:** Each world gets a mid-ride fight smaller than its boss. Levels 1, 5 and 10 come first.
**Decision:** A champion is a `prop` target, not an enemy or a boss: its hits keep the chain without adding links, and it pays one bonus (`CHAMPION`) in `maxScore`. It keeps ahead of the rider's smoothed look, so it can't be ridden past. It is data on its world (`World.champion`), switched on by `champion: true` and mounted by `LevelScene`, as the encore is; not in Boss Rush. "Never simultaneous" counts the whole on-screen window (`championWindow`): level 10's canary moved from 25.5 to 29.4 s and stays 3.8 s, not 5; level 5's phoenix from 31 to 32 s; level 1's second pair of night shells from 24.6 to 16.8 s.
The king takes 7 hits, as golems wade past in front of him wherever he rides, and the drakes catch one lava bomb, at 28 s, not two at 27 and 29 s: with the king to shoot, a fling broke a phone's chain.
**Consequences:** Champions count in no kill total, wave or medal. Points are the same in every world. Difficulty is `hits` against `seconds` (`champion.test.ts`), and `ahead`: the ride review's player shoots the nearest target, so a champion farther off than the crowd loses a third of its shots.

## 2026-12-26 — The mine, the jungle and the city get room for what is queued; the total stays (Director, #2648)

**Context:** The champions (#2648, branch `agent/2648-world-champions`) were trimmed to fit `world-mine`'s 32 KB, then the cavern's depth (#2756) landed first. With `main` at a52eb100 merged, the branch reads 32.2 KB. The jungle has 0.3 KB left and the city 0.4, and a champion (#2655), an encore (#2695) and shootable scenery (#2730) still want about 0.35, 0.25 and 0.3 KB a world. The champions have already cost three builder rounds.
**Decision:** `world-mine` 32 -> 33 KB, `world-jungle` 36 -> 36.5, `world-city` 28 -> 28.5. `sharedJsGzipKB` gives the 2 KB back, 500 -> 498 (492.9 on `main` since #2723), so `jsTotalGzipKB` stays 837.
**Consequences:** A player downloads at most 1 KB more for a world and no more in all. This room is for those three issues; anything else in these worlds pays for its bytes by trimming.

## 2026-12-26 — The spotter's book saves its finds beside the medals (Builder, #2656)

**Context:** The book needs one saved record of the sights and champions shot per world. Hidden Gold is already saved in
`savedMedals`, a list of ids per level with its own merge and check, and every reader of it asks for ids it knows.
**Decision:** A find is an id in that list (`rareSight`, `nightSight`, `champion`), not a new persisted field. It is
saved at the shot, not with the results, so a ride quit after a visitor that comes one ride in four keeps it.
The book's pictures are one SVG file, not JSX: they cost no JS.
**Consequences:** No store change, no migration; "Clear local data" clears the book too. No medal may take one of those
three ids, and code that counts `savedMedals` must count known ids, never the list's length.

## 2026-12-26 — Levels 4 and 8: a long chain's light follows the world's shape (builder, #2691)

**Context:** #2629's rose drift lines read as map contours on every slope, and its one flower, 9 to 16 units apart, was stamped over trunks, leaves and hills alike.
**Decision:** Level 4: a rose alpenglow comes down from the peaks, 90 units lower with each milestone and lower still on faces turned to the sun; the crystals keep their rose light. Level 8: flowers of two shapes and many sizes grow in noise-shaped drifts on the ground and the crowns, wider and bigger with each milestone. A flower belongs to a cell in 3D and lies flat on the face that passes near its middle, so neither a steep bank nor a crown's facets stretch or cut it; brown surfaces (trunks) get none.
**Consequences:** Both stay a uniform read by materials the world already draws. A light that should follow the land takes the surface's height and facing, not a repeating pattern over world XZ.

## 2026-12-26 — The Helicopter is red and its rotor is clear (Builder, #2721)

**Context:** Its cyan rim was the colour of the rails and the drones, and since #2651 brought it close, its rotor's blur disc covered up to half the screen.
**Decision:** Its hull burns red-orange with dark glass. Its rotor (radius 150, not 200, which reached almost to the camera) is four blades with thin fading streaks at the rim. Its fourth place is ahead, not 190 to the right behind the avenue's tower.
**Consequences:** Nothing else in the city should be red-orange at that size. The review's `same picture longest in the boss fight` on a phone rises from 3.8 s to about 9 s: much of what changed the picture there was the sheet itself.

## 2026-12-26 — Builds drop the library methods nothing names (Builder, #2723)

**Context:** Shared JS was at 498.9 of 500 KB with three features waiting. Tree shaking keeps every method of a class it
keeps, so three, postprocessing, React and r3f shipped over 200 methods no code in the bundle names.
**Decision:** `scripts/unreadMethods.json` lists them and the build cuts them. The list is written down, not worked out in
each build, because a chunk's hash is fixed before the whole bundle can be searched. The build then searches every chunk
for the names and fails on any it finds, in a string too, so a wrong cut can't ship unseen.
**Consequences:** Shared JS 498.9 -> 491.9 KB, startup 300 -> 293. Code that starts using a listed method works in
`npm run dev` and fails `npm run build` with the name to delete from the list. The check can't see a name put together at
run time (`obj['set' + x]`): don't call library methods that way.

## 2026-12-26 — Level 2: a long chain's lamplight comes from houses, not pools (builder, #2725)

**Context:** #2646 lit soft slivers at random in the sand and darkened the dunes by up to 56% to set them off; it read as spilled paint on black ground.
**Decision:** The light has a source: a buried house's flat roof, its arched doorway (the towers' own shape) and two windows, facing another house across a street, the spill widening and fading from the door. The dunes are no longer dimmed: only the small roofs are darker than with no chain. A fifth of the houses wake at each milestone; the last fifth stay dark, so the streets have gaps.
**Consequences:** Still one uniform read by the terrain material: no mesh, material or bytes added. A light drawn flat on the ground needs the thing it comes from drawn beside it, not darker ground round it.

## 2026-12-26 — The Guardian's heart takes five hits, his spiders the rest (Builder, #2728)

**Context:** On an upright phone his heart is the only thing in the frame once his head is down, and nothing solid can stand behind it, so every extra heart hit is a third of a second with one target. Rubble shed off his jaw flew down the line to the heart and took the hits meant for it.
**Decision:** The heart drops from 10 hits to 5 and temple spiders off his upper lip replace the jaw's rubble, on both screens, more often on a narrow one. The hp stays the same on every screen: runs share a leaderboard.
**Consequences:** Don't raise the heart's hits to lengthen the fight, or throw anything down the line to it: shed more spiders instead. They share the rubble's cap (`GUARDIAN_RUBBLE.max`), so the server limits don't move.

## 2026-12-26 — `budgets.json` comments say what a number means; the pacing history they held (builder, #2737)

**Context:** The `_comment` fields had grown into 33 KB of dated notes that every agent opening the file paid to read. Most are entries in this file already; the ones below were only in the comments. No number changed.
**Decision:** A `_comment` is one to three sentences: what the number holds, how it is measured, who may change it, where the reasons are. A new reason goes in a decision entry, never in the comment. Notes that had no entry (seed 1337; "targets" are #937's 3 s gap / 10% share / 0.6 boss):

- **level1**: pacing on the targets once lift-hill rings and the Blimp's lead through the finale helix met them.
- **level2**: pacing on the targets after three PRs held them on CI (#1076, #1078, #1080). #1111's retune met the challenge limits but read 14% on the deterministic run; re-timed waves hold 10% (#1130).
- **level3**: pacing on the targets with lines of seven jellyfish up the lift, sharks and flying fish a second sooner (#1029).
- **level4**: gap from #1078's denser waves, all targets once the Yeti arrived on the ride (#1146); it read exactly 10%, so one more empty half second failed it. Challenge limits met after #1098 (held on #1102, #1112). `scene` 80 draws / 70 objects after its fleets (#2467).
- **level5**: pacing on the targets after two PRs held them on CI (#1069, #1088; earlier rounds #1076, #1078, #1080, #1082); challenge limits met after #1254. `scene` 110 draws / 120 objects after its fleets (#2365).
- **level6**: gap from #1033, share and boss floor from #1038 and #1039, 10% share from #1187; challenge limits met after #1093. `afterBossSecondsMax` 4.5 -> 2 once the Medusa's fall ended the run (#2032); the pacing step beats her since #2046 (#2040).
- **level7**: first lowered with its drone waves in rings (#950) and the Helicopter flying high enough to clear the towers (#967, #968, #989); 2.5 s gap from #1185 (PR #1202); 20% share and 0.7 boss floor from #1753, the hub's shut lunges being the fight's challenge. The hub takes 18 hits so the step's player beats it (#2047).
- **level8**: gap from #1183, 10% share once passage spiders met the curtain (#1504).
- **level9**: slice ceilings 5 s / 30% / 0.8 (#1172), then the targets with a wave every 3 s (#1176), which also met the challenge limits.
- **level10**: slice ceilings 4 s / 25% / 0.85 (#1184), then the targets and the challenge limits with 182 bats (#1269). `afterBossSecondsMax` 5 -> 2 once the Mine Wyrm fell (#2028), for a 2-hits-a-second player too (#2038).
- **A boss left standing fails the level** (#2033), in the boss's bucket, so `knownOverOnly: "boss"` excuses it.
- The 2026-12-25 world music raises (shared JS 504 -> 497 KB) were #2683, for #2684.

**Consequences:** `grep` a level or issue here for why a ceiling is what it is.

## 2026-12-26 — The ride car hides what it covers (Builder, #2765)

**Context:** The gun hangs on the camera, so `sight()` skips it. The front of the car you ride in is as near the eye, but a target behind it can't be seen.
**Decision:** The car is a mesh of the world, placed by the seat, and `sight()` counts it as an occluder. A livery that changes a level's kills, score or chain on seed 1337 is made smaller, not marked `seeThrough`.
**Consequences:** Level 4's sled is slimmer and lower than the other two cars. A new livery needs a ride review against `main` on desktop and phone.

## 2026-12-26 — The target edge is drawn from the scene's alpha, not on the enemies (Builder, #2770)

**Context:** Stand-out targets needs a light edge with a dark line outside it on every enemy, open weak point, projectile and
bonus, at a steady width, with no change at all while it is off. The issue suggested the material enemies already use. A
fresnel edge there follows the surface's angle, so a drone's flat sides would get none, and nothing in it can draw outside
the shape. A second mesh each would have broken the 15% draw limit.
**Decision:** While it is on, targets write 0 into the alpha of the frame the composer already renders, through blend state
alone, and one more effect in the existing pass draws the edge round it. What is a target comes from the collision
registry: a new target can't be registered without saying what draws it.
**Consequences:** Same draw calls on and off, any shape, instanced or not. Targets that overlap share one outline. The edge is per draw, not per
instance: a fleet, or a pooled prop's `InstancedMesh`, is edged whole while any of its instances is a target, so an enemy
still flying in, or a spent knot, shares the edge of its shootable neighbours. A lone enemy has none until a shot can hit it. Two private calls of three's renderer are wrapped; a test fails if an
upgrade moves them.

## 2026-12-26 — The Mine's phone picture changes at the climb, the drift and the lake (Builder, #2776)

**Context:** The issue measured the longest still picture on the lake. By the time it was built, #2731 and the champion had cut that to 6 s, and the longest on a phone was 11.2 s from the station to the shaft, then 9 s in the drift. The measure compares light and dark over the frame, and all of them were a dark roof over a bright floor.
**Decision:** Change light and dark, not only add props: moonlight on the roof over the climb (wide and past the shaft: a tight pool blinked dark as the car crested, which put Daily days and seed 1337 over the flicker ceiling), a black stope under the drift, and a black lake bed so the water stops showing paving. The mirrors of crystals under 50 tall and back from the shore are dropped to pay for the new pieces' triangles.
**Consequences:** Three of the drift's bats move to the first turn, for the hole at 2.8 s, so the level keeps its 167; those three have no Echo there, so `maxScore` falls 30. The scene stays under its triangle ceiling, with about 2,000 to spare.

## 2026-12-27 — Level 4's sights move for its champion (builder, #2655)

**Context:** A champion comes at 18 s or later, never with another sight, and level 4's ride is full: the rare visitor flew at 17 s, the mammoth's block comes on screen at 22.1 s, and the golden target stood at 30 s, after the champion.
**Decision:** The walrus fights from 18 to 22 s, the shortest a champion may. The Rocket Penguin moves to 24.8 s and the golden target to 10 s. He takes 6 hits, not 7: on a phone the skuas in front of him take half the shots, and 7 left him one hit short.
**Consequences:** At 3 hits a second he falls after 2.4 s on desktop and 2.0 s on a phone, and after 2.0 to 4.0 s in January's three Daily Runs here; at 2 he gets away on both sizes. Anything new on level 4 between 17.3 and 23.6 s has to share the screen with him.

## 2026-12-27 — Level 5 has an encore; level 1 keeps its prize balloons instead (Builder, #2695)

**Context:** #2695 asks for an encore on the other seven worlds, and for level 1's golden balloons on the encore's rule or a reason to keep them apart.
**Decision:** Level 1 stays apart. Its tow sets the car down at 56.0 s, so at best 4.0 s are left on the rails: an encore from the kill would end the run on the cable, and one from the set-down would be `ENCORE.leastLeft` long at most. The prize balloons also come out for a late kill, which gets no encore, and the crew throw the same ones during the fight. They still leave from the kill, on the cable or not (#2256), so the wait for the rails is never empty. A world's prizes can now move their own way (`EncorePrizes.motion`); level 5's hop.
**Consequences:** Levels 2, 3 and 10 still share one movement (`FLOATS`); a world added after them brings its own. Moving level 1's set-down earlier would reopen the question, and `prizeBalloons.test.ts` fails then.

## 2026-12-27 — world-city budget 28.5 -> 30 KB for level 7's Sunrise Ride; the total stays (Director, #2799)

**Context:** Three stars on level 7 won nothing until the Sunrise Ride (#2769, draft PR #2801). `world-city` on `main` is 29,072 B gz of 29,184. With the ride merged it is 29,933 B, 749 over; with the city's car (#2795) merged too, 29,890 B. About 790 B of the ride is the towers' shadows. Dropping them would fit it with a few bytes to spare at best, but long shadows are what make it a sunrise, and an acceptance criterion. The 0.5 KB given on 26 Dec for the city's champion (#2655) and encore (#2695) is nearly all used, and neither is built.
**Decision:** `world-city` 28.5 -> 30 KB, shadows kept. `sharedJsGzipKB` gives the 1.5 KB back, 498 -> 496.5 (493.9 with both PRs merged), so `jsTotalGzipKB` stays 837.
**Consequences:** About 0.8 KB is left once both PRs land: 0.35 for the champion, 0.25 for the encore, the rest for fixes. Any other city feature pays by trimming. `world-mine` is not raised for #2769's second half: it has no measured size yet, and #2776 is changing the same world. Its builder measures after that, trims, and asks with a number if it still doesn't fit.

## 2026-12-27 — world-mine budget 33 -> 34.5 KB for level 10's lake crossing (Director, #2802)

**Context:** #2776 (draft PR #2803) cuts the longest still picture before the Wyrm on a phone from 11.2 to 5.6 s, part of Alex's "the level feels flat" (#1736). `world-mine` is 34,830 B gz with it, 33,624 on `main`: 1,038 B over 33 KB, and 14 B over the 34 KB asked for. A barge, a third crystal rib and the ripples were already cut. What is left (hoist, gate, mirror, wake, black water, stope) is what the acceptance criteria ask for or what breaks up the still stretches. The raise to 33 on 26 Dec was for the champion and shootable scenery, both now on `main`.
**Decision:** `world-mine` 33 -> 34.5 KB, nothing more cut. `jsTotalGzipKB` 837 -> 838.5, as it must equal the sum. The room is not taken from shared JS here because #2804 (the city's room) changes that same line and is still open: two edits would conflict.
**Consequences:** A player on level 10 downloads 1.2 KB more. About 0.5 KB is left, for fixes such as #2784's flicker. The mine's half of #2769 still has no room of its own: it measures, trims, then asks. Once #2804 is on `main`, the Director can take the 1.5 KB back: `sharedJsGzipKB` 496.5 -> 495 (493.9 measured with the city's PRs) and the total to 837.

## 2026-12-27 — Level 6's champion takes the roof's end, the golden target the Flame (builder, #2655)

**Context:** Level 6 has climbers in view from 19 to 25.7 s and again from 34.5 s, and the fire alarm's sign from 28.5 s. Shooting a climber breaks the chain, so the champion has the seconds between.
**Decision:** He is a target from 25.4 to 29.4 s of the ride, off Alaska's top to the Shield, and falls before the alarm to the default player. The golden target moved from 28 to 13 s, the hangboard from the dyno's landing to over the Flame (it hung in front of him), and seven lanternflies from 27 and 29 s to 25.5 and 32.5 s, either side of him. He hides the Shield's wall from 28 s, so any that land there meanwhile come out bunched as he goes, and those not shot before the drop hang in one aim circle behind the whole Medusa fight (bunching p90 4, ceiling 3).
**Consequences:** Anything new on level 6 between 24.7 and 31 s shares the screen with him. A climber there would be shot by mistake.

## 2026-12-27 — Level 8's champion hops in once the rope bridge is cut (builder, #2655)

**Context:** The only seconds free of level 8's sights and golden target are from about 28 s, and the rule wants a champion by 30 s. The rope bridge's second rope is shot at 30.8 s by the default player. A frog rising out of the ground in front of it left the bridge up on both sizes.
**Decision:** He fights from 30 to 34.1 s and hops in from the right, so the ropes stay in sight until he stands. `Champion.clear` (how far over the ground one keeps, 120 unless it says) is 50 for him: at 120 the valley's ground held him over the top of the screen, and the Bloom's ribs hid him. To fit `world-jungle`'s budget the Bloom's geometry, the ferns, the god rays and the fireflies are built with less code, and `rideData.ts` packs a wall as a turn and a lean instead of six numbers (levels 6 and 8).
**Consequences:** The nave's shafts and fireflies stand in other places than before, by the same rules. Anything new on level 8 between 29.3 and 35.7 s shares the screen with him.

## 2026-12-27 — Levels 4 and 6 have an encore; Medusa's stare looses a fifth dust bunny (Builder, #2695)

**Context:** The encore pays 120 points in `maxScore` and five times that to a rider at ×5, so it lifts every level's score share a little. Level 6's default player was already the nearest to three stars, and its encore took him to 3.642x, past the 10% that `LevelRegistry.test.ts` keeps between him and the 4x line.
**Decision:** One more dust bunny in the last row her stare lets loose: 3.634x, 12 more in `maxScore`. It is last in the roster, so no other wave's seeded places move. The margin, the thresholds and the encore's rule are untouched. She falls at 55.0 s instead of 54.4 for that player, still with an encore.
**Consequences:** Level 6 sits right at that margin: anything that adds points at ×5 there must add as much that he misses.

## 2026-12-27 — The mine's Day Shift lights the dark section instead of removing it (builder, #2769)

**Context:** Level 10 is one dark section from the drift to the end. Echo's pings, its "Echo!" bonus and the star thresholds hang on it.

**Decision:** With the power on the section stays, lit through `DARK_LIT` as level 2's sun mirror does. Shots still ping, outline bats and pay; the bats are simply visible without it. The Ghost Shift's cold lanterns still catch green. The work lamps are cream, not amber: under amber light the rock turned the bats' own orange and hid them.

**Consequences:** Both rides score the same. Anything new that reads `DARKNESS` in the mine should read `DARK_LIT` too.

## 2026-12-27 — A dark world's three stars turn the lights up, under the same `night` variant (builder, #2769)

**Context:** Levels 7 and 10 are dark already, so they had no Night Ride. Links (`?dare=`), the daily rules and the review tools all know a run's variant as `'night'`.

**Decision:** `RideVariant` keeps its two values: `'night'` is the level's turned-over ride, and `turnedRide(biome)` gives its name, light and direction. The daily `night` rule's `levels` are untouched, and a test holds them to real nights. The towers' shadows are baked into a map of shade heights when the ride mounts instead of a shadow map: nothing in the city moves and the sun is fixed, so it costs one texture read and no extra pass. Towers cast at 0.6 of their height, or blocks this close would leave the sun only the roofs.

**Consequences:** Enemies and the track are not shaded by the towers, which keeps enemies bright in the street.

## 2026-12-27 — Level 8's frog sits higher on his pad and his tongue unrolls aside (builder, #2831)

**Context:** At `clear` 50 (#2655) his path runs as low as 31 units over the ground, since smoothing the path cuts below `clear`, so his pad and the end of his tongue were in the hillside for much of the fight. Keeping all of him well over the ground (120) puts him over the top of the screen.
**Decision:** `clear` is 60, his pad sits 27 units higher under a squatter body, and rides up his belly over the ledge before the gorge. His tongue is half as long and swings aside as it unrolls.
**Consequences:** A longer or straighter tongue, a lower pad or a smaller `clear` puts them back in the ground: `biomes/jungle/champion.test.ts` fails.

## 2026-12-27 — A binding the chunks share has one name in the whole build (Builder, #2851)

**Context:** Rollup names each chunk's exports from `a` on. A world imports from about eleven chunks, so most of what it took came in under an alias (`e as te`): 107 to 189 B gz a world.
**Decision:** The build's last step gives every shared binding its own name, the most imported ones the shortest (`uniqueNames` and `renameLinks` in `scripts/linkNames.mjs`). three and r3f keep Rollup's names.
**Consequences:** Total JS is about 1.8 KB gz lower. A new or removed export can rename others, so more chunks can change hash in a deploy; three and r3f, 210 KB of the download, stay cached because they are left out. A link the step can't rename fails the build.

## 2026-12-27 — World code reads a constant object's fields directly (Builder, #2851)

**Context:** Terser turns the fields of a module-level `const X = { … } as const` into plain numbers, but only while every use reads `X.field`. One `const B = X` or `const { a, b } = X` keeps the whole object and all its field names in the chunk.
**Decision:** In the arctic, jungle and sky worlds and their enemies, read `X.field` and don't alias or destructure a constant object. About 40 places no longer do, spreads into a call or an object among them.
**Consequences:** About 595 B gz back in arctic, 474 in jungle, 276 in sky. The lines are longer. Passing the object whole or spreading it (`{ ...X }`) also keeps it. The other worlds still have such aliases, a cheap place to look for room.

## 2026-12-27 — After the alarm the gym is lit by its emergency lamps, not by the chain's blue (builder, #2853)

**Context:** From the alarm to the end level 6 was navy and black. The alarm's 60 % was not the cause: a chain of 50 or more turns the strip lights deep blue (#2687), and the Medusa's backdrop (#2326) painted the walls behind her almost black.
**Decision:** The alarm takes the strip lights' pools down to 15 %, so their blue is only a tint, and lights the hall with white emergency lamps and amber beacons that no chain recolours. The chain still shows after the alarm in the blue fittings, the lit route and the grey holds. The backdrop is now a neutral dark grey.
**Consequences:** Mean brightness of the middle of the frame, desktop, seven frames from 32 s: 65 of 255, against 92 before the alarm and 36 before this change. A new light in the hall after 28.5 s belongs in `ALARM_LIGHT`, not `HOUSE_LIGHTS`.

## 2026-12-27 — The Mine Wyrm lunges across the view, not past the car (builder, #2854)

**Context:** In the Coil his head swung behind the rider on each lunge, so he was out of sight for 40% of the fight.
**Decision:** His lunges swing in at the rider and end 620 ahead, one low and one high, on the side he last heard an echo. His head is the only bone-coloured thing in the cave; his coils and ridge crystals are dim. The waits between beats are half as long.
**Consequences:** The end of a lunge is deliberately far off: at 420 a phone could not hold his head, and with his back crystals always the nearest shot, the player killed 6% fewer bats. Ending both lunges at one height makes the fight one picture for 6 s again.

## 2026-12-27 — Level 7's buildings are carved out of their boxes (builder, #2855)

**Context:** The spawns, the signs, the traffic, the intro's tour and the track's clearances all read the city's plan, a box a tower.
**Decision:** The four kinds of building are made inside those boxes, never past them, all of them instances of one unit box. Only towers along the ride carry piers, balconies and fire escapes, those in the streets round it have their outline, and the rest stay a box: they are 1,078 and the triangles go quickly.
**Consequences:** The outlines changed without moving a tower, and the draw calls stay as they were. Anything that sticks out past a tower's box has to go into the plan first.

## 2026-12-27 — A boss and his encore's prizes burst into one thing, his world's (builder, #2859)

**Context:** Every encore ended in the same gold paper and most bosses fell in the same confetti, all flat unlit boxes.
**Decision:** Each world names what it is full of once, as `burst` in its `encore.ts`; the prizes and the boss's fall (`fallOf`) are made from it. The paper stays the fair's. Pieces get their shape and shade in the glow mesh's vertex shader from an instanced attribute, not from a mesh per shape, so there is no extra draw call.
**Consequences:** A glow piece is 24 triangles, not 12, and the mesh is drawn only as far as its last slot is filled, so an ordinary kill costs about what it did (at most 11,520 with all ten slots full). `mote`, `drop` and `confetti` pieces are rounded or shaded in every other effect too. A new world gives its encore a `burst`; its glow layers stay at 40 pieces or fewer (`encore.test.ts`). To fit the shared JS, `layer()` takes shape, count, size, colours and speed by position, a few small enemies' feather and confetti layers took `stuff`'s spin, drag, hold or launch where theirs was close, and small spark layers share `GLINTS`.

## 2026-12-27 — Level 1's flower beds are rows, never rings; the hedge ring is gone (Builder, #2861)

**Context:** The hillsides from 19 to 35 s were plain grass. A first pass planted round beds in rings of colour, and from the car they looked exactly like the game's bullseye targets.
**Decision:** Gardens are clumps in straight rows inside a hedge. They and the picnics replace the 40 lone boundary hedges, which stood 170 apart and read as black slabs on the hills.
**Consequences:** No round, ringed prop on level 1's ground. The title park sits 82 triangles under its 60,000 ceiling, so a tent has three posters and six ropes: more detail there needs triangles saved elsewhere in the title. The shared and park chunks are also within 0.1 KB of their budgets.

## 2026-12-27 — Levels 2, 6 and 9 hang small rows on the rider's look for a phone (builder, #2862)

**Context:** An upright phone had one target or none for 30% of level 2 and 24% of levels 6 and 9 before the boss. Its narrow view misses most of a wide V or spiral, and each level already sits at the four enemies a second `LevelRegistry.test.ts` allows.
**Decision:** Members move out of the wide waves into rows of two to four on `onLook`, a second or two before each dry spell. Level 2: 28 crows. Level 9: spiral 22 to 15, six other waves one to three fewer. Level 6: the V8's rats 12 to 6 (most were specks on a phone), four of the Flame's dust and one lanternfly.
**Consequences:** A row reaches its place 1.2 to 1.8 s after its second, one enemy at a time, about as fast as the default player shoots: it holds two targets up only if some are left from before. Level 6 is touchy. Keep 44 enemies before its first rats, or every later wave moves and 35 to 37 s runs dry; take three lanternflies off its swarm and the same happens. More than one dust bunny at 9 to 10 s keeps the desktop player off the rat that reaches a climber at 14.9 s, which breaks the chain. Its desktop bunching sits on the ceiling of 3. Level 9's view 10 s in is within 1,500 of its triangle budget (235,800), and a puff costs about 1,000.

## 2026-12-27 — Level 10's ore heaps are placed by hand, not scattered (Builder, #2863)

**Context:** `floorDressing` scattered heaps of ore over the cave's floor, but on the shipped level it placed none: `segmentDistance` is NaN for a beam that stands straight up, so every site failed its clearance check. Its test passed because it gave the function an empty list. With the check mended it lays about 700 lumps, 8,400 triangles, and the scene has about 2,000 to spare.
**Decision:** Remove it. Four spoil heaps stand at fixed places by the ride (`HEAPS`), and the rubble between slabs is drawn in the floor's shader.
**Consequences:** Nothing a player saw is lost. `world-mine` has almost no room left, so the next addition to level 10 needs a cut or a Director's raise. `segmentDistance` still returns NaN for a zero-length segment.

## 2026-12-27 — Room for level 7's four kinds of building: `scene.level7` 240k triangles, `world-city` 31.5 KB; `world-gym` 54 KB (Director, #2872)

**Context:** #2855 (P1, Alex's notes in #1734 and #1347) replaces the one blue box every tower was. Its draft PR #2871, with `main` at dfb4a816 merged in, measures 236,472 triangles against 210,000 (39 draws of 62) and `world-city` 31,930 B gz against 30,720; `main` is at 30,663 B. Side by side at 4, 8, 12 and 16 s it is plainly the better city, with the same score, hits and shootable targets. `world-gym` is 54,778 B on `main` against 54,784: hashed import names alone moved it 3 to 5 B in #2871, which touches no gym code, and once put it over, so any PR could fail on it.
**Decision:** `scene.level7.triangles` 210,000 -> 240,000, under VISION's 250k bar and not the usual +15%, which would pass it. `world-city` 30 -> 31.5 KB, `world-gym` 53.5 -> 54, `jsTotalGzipKB` 838.5 -> 840.5, their sum. Shared JS gives nothing back this time: it reads 496.2 of 496.5. The balconies, piers and fire escapes stay: they are the depth the issue asks for. The ground's 32,768 triangles stay too: every world shares that mesh, so thinning it is work of its own.
**Consequences:** A ride on level 7 downloads 1.2 KB more. It has about 3,500 triangles and 0.3 KB left, for fixes: the next city feature, its station (#2864) included, pays by trimming. Triangles can't be raised again without passing the bar, so thin the flat city ground first. The gym's 0.5 KB is slack against that jitter, not room for a feature. Frame time on a real phone is unmeasured; the watchdog's `playerFrameMs` is the check once it ships.

## 2026-12-28 — The Temple Guardian is pale in his dusk, and the dusk is deeper (builder, #2857)

**Context:** He was dark olive over dark olive ground, so desktop held one picture for 8 s of the fight. Pale stone under the old amber sky fixed the ground but matched the sky's brightness, and the picture held for 9 s.
**Decision:** His stone goes pale bone as `DUSK` comes in and the dusk's sky is darkened with it. By day before the dusk his stone is still the dark of #2076.
**Consequences:** The two go together: brightening the jungle's `dusk.sky` or darkening `STONE_DUSK` alone brings the still picture back (`npm run review -- --level level8`, "same picture longest in the boss fight").

## 2026-12-28 — The first-visit ceilings scale with a slow runner's build time, only past 50 s (builder, #2892; the Director's decision and figures)

**Context:** The `firstVisit` ceilings (#2295) are wall time, so a slow CI runner alone turned `main` red: desktop's ride started at 52.1 s against 52 s, on a runner that took 58 s to build. Across the last 40 completed CI runs (27 Dec), ride started / slowest first kill:

| Visit | Build | Visits | Ride started | Slowest kill | Ceilings |
|---|---|---|---|---|---|
| Desktop | 50 s or less | 16 | 30.2 to 34.6 s | 37.0 s | 52 / 60 s |
| Desktop | over 50 s | 17 | 34.3 to 52.1 s | 54.5 s | 52 / 60 s |
| Phone | 50 s or less | 23 | 33.4 to 41.7 s | 45.2 s | 62 / 70 s |
| Phone | over 50 s | 10 | 45.9 to 54.3 s | 59.4 s | 62 / 70 s |

**Decision:** Each ceiling is multiplied by build seconds / 50, clamped to 1x to 2x (`COVERED_BUILD_SECONDS`, `e2e/firstVisit.mjs`). The numbers in `budgets.json` stay. Refused: raising `desktop.rideMs` (looser on ordinary runners, where a slowdown of about 50% already goes unnoticed); scaling from the shard check's 33 s build (ordinary runners take 37 s or more, so nearly every run would be looser); scaling by the ride's ms per frame (not measured yet, and a slower level 1 would raise its own ceiling).
**Consequences:** At a 58 s build desktop's ride has 60.3 s, and every visit above is at least 13% under its limit. With no build timed (local runs, the nightly) the plain ceilings hold. If the build itself grows past 50 s on ordinary runners, the ceilings loosen on every run: raise the 50 then.

## 2026-12-28 — The turn clock also runs in `launchBrowser` (Builder, #2893)

**Context:** A builder cost 4.0M weighted tokens: its largest cache misses followed idle gaps of 5–8 minutes after commands that began with a scratchpad path. The ledger cut the commands off there, so which script ran, and whether it went through `quiet.sh`, is not known. Two leaks were found: a browser script run without `quiet.sh` has no cap, and `run-usage.cjs`, called from outside the worktree, read the dispatcher's transcript, so `--self` said "within budget" and `--turn-start` said nothing.
**Decision:** `launchBrowser` stops an agent's script (exit 124) when its message's 270 s are up. `run-usage.cjs` also knows the builder by the worktree the script sits in. The ledger names the command after any `cd` or variable.
**Consequences:** A foreground browser run in an agent session that must be longer needs `QUIET_CAP=0`, as with `quiet.sh`. A script that calls Playwright directly is still not capped.

## 2026-12-28 — The Helicopter's searchlight takes nine hits, his hub twelve (builder, #2900)

**Context:** From 41 to 49 s the car creeps down one straight street, and the camera's picture hardly changes. #2651 moved him closer with every loss, but the still-picture measure compares the whole composition: where he hovers barely moves it (painting him in other places over the recorded frames left it at 7-8 s). What does change it is light: his searchlight's beam over the blacked-out street, then the districts his hub's hits relight. The beam was shot out within about a second.
**Decision:** The searchlight has 9 hp (was 3) and the hub 12 (was 18), 24 hits in all as before, and the beam is broader and brighter, over the left of the street. So the fight has three pictures: his beam in the dark, the street coming back, the climb.
**Consequences:** Fewer hub hits relight fewer districts before he falls; Lights On still brings back the rest. Moving hp back to the hub, or thinning the beam, brings the 7 s picture back on a phone. He stays left of the rails: the tower beside the avenue hides the right from 44 to 48 s.

## 2026-12-28 — A long chain softens the gym's holds, it doesn't blacken them (builder, #2901)

**Context:** #2687 faded every hold but the blue route to a near-black grey by a chain of 50, so the pests stood out. Up close, from 20 to 30 s, that made the walls look like coal, and a good player saw it all ride long.
**Decision:** A hold now goes 62 % of the way to a dark grey and keeps its hue, with a trace of its own light so the blue strip lights don't black out the red and yellow ones. The chalked panel edges of the Shield, Alaska and the headwall drop from over white to a chalk grey. The chalk bag rat leans over to face the rider climbing at him, and stands lower once the ride levels off, clear of the roof beam.
**Consequences:** Frozen frames with the pests nearer than half the hall shown and hidden, 17 to 32 s, chain 46 to 85: their mean colour distance from what is behind them is 53.3 on `main` and 53.5 now on desktop, 52.4 and 52.5 on a phone. Brighter holds need that measured again. The rat's lean is timed to this climb: retime it with `from` or the track.

## 2026-12-28 — The desert's long chain raises real houses, not light painted on the sand (Builder, #2902)

**Context:** Three rounds of light drawn by the sand's shader (#2619 streets, #2646 lamps, #2725 doorways) read as circuitry, flecks, then smudges: at the ride's speed and angle, anything flat on the sand is a streak.
**Decision:** The houses are instanced boxes in the towers' stone, under the sand until the chain raises a quarter of them with each milestone. The sand's shader only gilds its shaded slopes.
**Consequences:** They keep 160 units or so off the rails and stay low: nearer and larger, they hid the trackside scorpions (32 of 51 sightings left at 30 s on a phone, against 43 now). Don't paint the city on the ground again.

## 2026-12-28 — The ground is thinned by block, in the desert and arctic only (Builder, #2904)

**Context:** Every world drew 32,768 ground triangles. A lower segment count per world would have changed the facets beside the rails, which are part of the look.
**Decision:** `src/utils/thinTerrain.ts` merges blocks of 2, 4 or 8 cells where the ground is exactly level, or where the block looks no bigger from the rails than a near cell does and its vertices move less than 0.009 of their distance (0.04 where hills hide it from the whole ride). Vertices a block drops settle onto it, so what is drawn and what props stand on are the same grid. Worlds opt in with `thin: true`.
**Consequences:** The ground is 21,822 triangles in the desert, 19,045 in the arctic; the city keeps its full grid: its asphalt lights each street per vertex (`vGridLit`, a step per 240-unit block), which blocks up to 375 units across would blend across blocks (QA, #2922); lighting per pixel would loop the districts over every ground pixel on phones. The park, ocean, volcano and jungle would save about as much as the desert, but water, lava and lawn are laid on their grids and need their own before / after look first. `budgets.json` is unchanged: lowering the scene budgets is the Director's. The new code put shared JS over budget, so builds now drop three's lookup of GPU-compressed texture formats (`cutUnusedThree`): the game ships none, and a compressed texture would need it back.

## 2026-12-28 — The Giant Scorpion's stinger stays open in the furrow, at under half harm (builder, #2910)

**Context:** #2424 let the stinger give up one hit every 2 s in the furrow. It was shut the rest of the time, so on an upright phone there was no boss to shoot for most of 43 to 47 s. More hit points would have kept it open, but a weak player already beats him only 2 s before the run ends.
**Decision:** in the furrow a shot takes 7/16 of a hit point, and the stinger shuts only on a gun faster than about three hits a second. The sinkhole still takes whole hits.
**Consequences:** the default player reaches the sinkhole with three hits left (was five), so the fight ends about a second sooner on a phone and its one long picture of the lift is shorter. A player who comes late still has nine. Keep the fraction binary (n/16): hit points must come out whole.

## 2026-12-28 — `world-desert` 30 -> 30.5 KB and `world-themePark` 29.5 -> 30, for `main` after the stations (Director, #2926)

**Context:** `main` at 60995297 fails `check:bundle`, so `unit + build` is red on every PR. `world-desert` is 30,794 B gz against 30,720 and `world-themePark` 30,221 B against 30,208. The stations (#2920) had already trimmed to 11 B of room in the desert; #2918 (the scorpion in an upright phone's frame) passed on its own too, and #2920 had measured the two together at 73 B over.
**Decision:** Raise both by 0.5 KB, and `jsTotalGzipKB` 840.5 -> 841.5, their sum. Shared JS gives nothing back: it reads 496.1 of 496.5. A trim was refused this time: both changes are finished things players see, the easy cut (the jar necks) saves 21 B, and landing within a few bytes again would let the next pair of merges turn `main` red the same way.
**Consequences:** About 440 B are left in the desert and 500 B in the park. That is slack for fixes and merges, not room for a feature: the next feature in either chunk names its cut first. When a PR's notes say it doesn't fit beside another open PR, the second to merge takes `main` in and re-measures before approval.

## 2026-12-28 — Level 10's lift goes under a dark hood and its shaft under a lit one (Builder, #2906)

**Context:** On a phone the lift and the shaft were one picture for 5.4 s, and the climb often had one bat or none.
**Decision:** An iron plank wall hides the winding wheel on the lift and a lit timber one closes over the shaft's mouth. The crystal gate stands 130 further down the lake. Six bats come at 3 s over the lift and two more over the first turn; the crest's ring comes a second sooner. They are taken from the flocks at 5 and 7 s, so the level still has 167 bats.
**Consequences:** A bat is shootable about 1.5 s after its wave comes, so a gap at 6 s is filled from 3 or 4 s. A lit wall on the lift matched the shaft's lit top and changed nothing in the same-picture figure; a wall wider than 50 either side, or nearer than arc 1800, hides the bats. The scene 10 s in is at its triangle budget: four more bats alive by then broke it by 2,000. The headframe's chain links are longer, which pays for the beams.

## 2026-12-28 — Level 10's drift breaks through a crystal vein, its castoffs lie outside the turn (Builder, #2906)

**Context:** A phone saw one picture for 5.6 s in the drift. Its narrow view looks across the outside of the turn, so what lay on the inside, 46 off the rails, never came into it.
**Decision:** Four tall crystals lean over the car at 18 s, and all but one of the drums, timber and tipped carts lie on the rider's left. No bat was added or moved.
**Consequences:** The view 10 s in is within about 100 triangles of its budget (199,992), so ore carts have 8-sided wheels and there are six castoffs, not eleven; a row at 10 s instead of 11 breaks it. Every step of the phone's ride from 2 to 10 s with one target or none (about 38 of 341) comes before the drift, so the 15% goal needs the lift's bats too. The usual seed stays at 21% on a phone; January's three Daily Runs there fall by 3 to 6 points each. Taking a bat from the flocks at 31 and 32 s empties 34 to 36 s on a phone. A crystal further in than 72 off the rails hides the bats behind it. `world-mine` is at its 34.5 KB budget.

**Flicker:** hanging the drift's bats on the rider's look (`onLook`) put 15 shot spikes in one bottom screen region of the pacing step (ceiling 11; main 10), whatever their height, spread or count, so the waves stay as on main and a phone's view of the drift is still open.

## 2026-12-28 — Level 1's ground under the Blimp is a few big shapes; its lots line the rails (Builder, #2907)

**Context:** The gardens and picnics laid in up to five rows for 19-35 s (#2861) were litter seen from the Blimp's fight, 130 up. On a phone the fight also held one picture for 5.0 s.
**Decision:** One garden or picnic a side, the nearest to the rails that fits. Inside the loop: a lake under the last straight, a square with a bandstand, and lanes to them. The lake is unlit and pale on purpose: lit like the grass, its picture stayed too close to the turn's before it (4.6 s); unlit it is 3.4 s.
**Consequences:** New scenery inside the loop should join those shapes, not sprinkle round them. No visitors on the lanes: from up there they are specks. `world-themePark` takes about 0.3 KB of the 30 KB set in #2926. The Director allowed it (#2929) as an exception to that entry's 'next feature names its cut first', because the work was already built and measured; the rule holds for the feature after this one.

## 2026-12-28 — Sky Harbour's bay is cut from the drawing, not the floor (builder, #2908)

**Context:** The bay by the station takes a third of Harbour Island's south shore. Cutting it from `skyFloor` too made four towers reach down to the cloud sea; the lattice's triangle budget then respaced every tower of the ride and left the jump's islands with none.
**Decision:** `skyFloor` keeps the island whole. The three towers over the bay stand on loose rocks (`BAY_ROCKS`) at that height.
**Consequences:** A change of ride or tower spacing can move a tower off its rock: `skyDressing.test.ts` fails and says where to move it.

## 2026-12-28 — The Magma Titan's company stands where an upright phone looks (builder, #2909)

**Context:** On a phone a third of the Titan's fight had one target or none. Most of the enemies were there, but out of the narrow view: the last heave's left ring stayed off its edge, and his own body or the hills hid the drakes behind him.
**Decision:** The drakes circle over his crown (`up: 850`, was 450). The tell's embers split into a smaller ring behind the car, three the turntable sweeps past, and two rings nearer the line the car ends up facing. The first pound's embers lost one, the second pound's went from five to four, and small rings now come at 41 s and 47 s. At the start, four of the tube column's nine embers hang over the skull outside.
**Consequences:** Three more embers a run (`maxScore` 5296). The tube column and the skull's ring must keep nine between them and both start at 0 s: two tries with ten and eleven between them (and two fewer embers by the turntable) moved every later wave's seeded places, and the share of the ride with one target or none rose from about 13% to 20-25%. A wave added at 0 s through `withWavesAt` brings every wave before it in the list at once, so the ring is in the paced list with the column at weight 0.001. More than two embers at 41 s or 47 s draw shots off his vents, and he falls about a second later.

## 2026-12-28 — Level 8's chain flowers grow in drifts and thin out with distance (builder, #2911)

**Context:** #2691's flowers opened one to every 5-unit cell over nearly all the ground at a long chain, so near and far slopes wore the same evenly spaced white star. The champion's tongue was a box with a roller on its end.
**Decision:** Two sizes of round-petalled flower, violet or pink by the drift they are in. A drift opens from its middle and `chainLight.lit` sets how much ground it covers, so each milestone widens it and leaves bare green between. A flower too small on screen to show its petals isn't drawn. The frog's tongue is a tapered strip with a round tip that hits pull out of his mouth; it is no longer rolled up.
**Consequences:** `chainLight.at` goes as the ground covered (its square root is the drifts' reach), not a brightness: much over 0.4 covers the hills again. `biomes/jungle/champion.test.ts` measures the tongue's tip. `world-jungle` has almost no room left in its budget, so the next addition there has to cut something first.

## 2026-12-28 — The jungle's night reads by its sky, not by its lamps (builder, #2942)

**Context:** level 8's Night Ride was close to black from 2 to 20 s, black toucans on a black sky, and held one picture
for up to 7 s. By day the same stretch never holds one for 3 s: the bright sky cuts the passing trees out as shapes.
**Decision:** the night sky is a moonlit teal, much brighter than the other nights', behind dark trees. The moon's glow,
the reflections on the rails and the vignette are turned down, because each stays put while the ride moves. More fill light on
everything (the first try) made the birds readable and left the picture as still as before.
For the Guardian's fight the preset's `dusk` brings the old near-black sky back: against the teal one his pale stone
no longer led the picture and the fight held one picture for 6.6 s instead of 3.2 s.
**Consequences:** darkening the sky, or bringing back the moon's glow, brings the still picture back; check
`same picture longest` in `npm run review -- --level level8 --night`, desktop and `--phone`, after touching the preset.

## 2026-12-28 — World chunk ceilings get 1.5 KB of room, startup comes down 7 KB (Director, #2943)

**Context:** Since 21 Dec the ceilings have sat within bytes of what is built. Two PRs that each fit then don't fit together, and `main` goes red after the merge: ten repair PRs in the week were only that (#2386, #2445, #2454, #2496, #2538, #2586, #2600, #2822, #2891, #2928), on top of ten budget PRs and eighteen `perf(bundle)` ones. The savings left are minifier tricks with teeth: #2959 found one that silently stopped level 9's dusk. A player downloads one world at a time, so all this guards about 1 KB in a ride of over 520.
**Decision:** Each `worldChunkGzipKB` is what `main` @ 3e1ad857 measures plus at least 1.5 KB, rounded up to half a KB: themePark 31.5, desert 32, ocean 32.5, arctic 30, volcanic 34, gym 55, city 33, jungle 38, sky 37.5, mine 36. `sharedJsGzipKB` stays 496.5 (#2959 leaves 1.8 KB there). `jsTotalGzipKB` is their sum, 856. `startupJsGzipKB` comes down from 303 to 296 (290 measured): that is the one a stranger waits for.
**Consequences:** The room is for merges and fixes, not a feature fund. A PR that leaves its world under 0.5 KB says what it cuts, in the same PR. No more issues whose only goal is bytes, unless startup or a real player's load needs them. Replaces the 21 Dec rule that no ceiling goes up until #2204 and the 28 Dec one that the next feature in the park or the desert names its cut first. #2943 closes with #2959.

## 2026-12-28 — Terser may drop an unused property read, and never runs with `unsafe` (Builder, #2943)

**Context:** Shared JS had 0.4 KB free. Terser's `pure_getters` and `unsafe` options together won about 1.6 KB of it.
**Decision:** `pure_getters` is on (about 0.9 KB). `unsafe` stays off. It takes the fields of an exported constant object as fixed when only
other chunks write them: `DUSK.value` became 0 in the level core, so level 9's sky never turned to dusk, with every unit test green.
**Consequences:** A bare `void el.offsetWidth` is dropped from builds. The ghost crosshair and the boss bar restarted their hit animation that
way; both call `getBoundingClientRect()` now, and lint fails a new `void x.y`. After a change to the minifier's options, compare late
frames of a ride (`npm run review`, 40 s on), not just the tests.

## 2026-12-28 — Shipped scores leave out what a bar ends on (Builder, #2943)

**Context:** Every world carries its score as text, 1.3 to 2.2 KB gz of its chunk, and most bars end in a run of holds or rests.
**Decision:** The build trims those ends and writes `short` as the score's first line; under it the parser runs the last note or rest on to
the bar line. Score sources are written in full, and a short bar there is still an error.
**Consequences:** 40 to 140 B gz back in each world. A night rule (`audio/scores/night.ts`) names a day's bar without its spaces and without that end.

## 2026-12-28 — Shipped scores spell notes and voices short (Builder, #2943)

**Context:** After #2959 a world's score text was still 1.3 to 2.1 KB gz of its chunk, much of it octave digits, sharps and voice names.
**Decision:** The build writes a black key as one letter (`C#5` → `H5`), drops the octave of a note that is the nearest one to the note before it in its bar,
and names voices `a`, `b`, … Under the score's first line `short`, the parser reads that. A score's source can't use it: `H4` there is still an error.
Voices a night rule names (`nightVoices`) keep their names. The score ships as a template literal, where a line break is one byte, not two.
**Consequences:** Roughly 100 to 160 B gz back in each of the arctic, the jungle, the sky and the park. Code that looks a voice up by name must add that name to `nightVoices`.
Carrying the octave over the bar line was tried too: it won bytes in the sky and the park and none in arctic or jungle.

## 2026-12-28 — The jungle, the park and the sky read constant objects field by field too (Builder, #2943)

**Context:** #2851 left aliases such as `const T = GUARDIAN_THROAT` and `const { lead } = BLIMP_FLOOR` in the jungle and the park.
**Decision:** They are gone: `GUARDIAN_THROAT.mouthZ`, or `const lead = BLIMP_FLOOR.lead`.
**Consequences:** About 250 B gz back in the jungle and in the park, 120 in the sky. The sky's `ISLAND_COLORS` is a constant a colour (`ISLAND_TURF`, …): terser kept the object whole though every use read a field.
`BLIMP_LAYOUT` is still destructured: it is in a shared chunk, so its fields can't become numbers.

## 2026-12-28 — One timeline a level, on the ride's clock (builder, #2944)

**Context:** the HUD races a run against the level's best, second by second. Day and Night Rides share one board and one best, and game time slows in a slow-mo while the ride's timer doesn't.
**Decision:** a level keeps one timeline, its best run's, whichever light that was ridden in, keyed on level time (the timer the player reads). It counts only while its last entry equals the saved best, so a stale or damaged one falls back to "Best 3,099".
**Consequences:** no version field: a changed format has to fail that check. A Night Ride with a best of its own would need its own board first.

## 2026-12-28 — Level 7's blackout is moonlit, not black (builder, #2945)

**Context:** From 42 to 50 s 63 to 88% of the desktop picture was near black (brightness under 24 of 255). Most of that was the sky and the unlit street, so no silhouette showed, and up the last climb the Helicopter hung in front of nothing.
**Decision:** The dusk's sky is a moonlit slate blue. The city stays unlit and stands dark against it, with the moon on the wet streets and dimmed headlights on the stopped cars. The moon stands high over the last climb (`dusk.sunDirection`, `sunGlow`): under a plain slate sky the fight held one picture for 6.2 s on a phone, with its halo 4.0 s. For a phone's first half, the lift's tower lights up floor by floor at 10 s: lit from the start, it left the same picture on for 6.6 s. The last two escort rings come 2 s later, so the default player finishes him about a second sooner on desktop and the run no longer ends on an empty second.
**Consequences:** The near-black share falls off a cliff around the sky's zenith: at `0x1c2648` half the picture at 50 s is still under 24, at `0x232e4c` it is 18%. Don't darken it without measuring. Moving the moon off the climb, or a fainter halo (0.35), brings the long still picture back. Red and orange stand out more against the blue than they did against black. The Sunrise Ride has its own dusk and keeps its headlights off.

## 2026-12-28 — The desert's last lift climbs through an old town that keeps to the right (Builder, #2946)

**Context:** The last eight seconds were one pale slope. A gatehouse with a pier either side, and towers leaning out from the left, broke the picture up but stood between the rider and the Giant Scorpion: he was out of sight for 2 to 3 s and a 99- and a 113-link chain were lost.
**Decision:** Two towers stand on the right, the inside of the lift's turn, and only their upper storeys cross the rails, over every sightline to the sinkhole. Past the first the rails cross flat roofs 45 under the car: on an upright phone the towers alone left one picture for 6.4 s. The scarab champion's wings are dark lapis and carnelian for the same reason: pale wings on a pale sky read as no change. By night neither the chain's gold nor the full glare of the pale sand is drawn.
**Consequences:** Don't put anything tall on the left of the final lift (43 to 52 s). `city.test.ts` holds the sightline.

## 2026-12-28 — Struck down, the Kite Fortress lets go of all he hauled, his gold sky too (builder, #2947)

**Context:** From 48 s to the end level 9 held one picture for over 7 s. Opening the clouds and dropping the islands as he
falls still left 6 s, because the deep blue and gold sky (#2622) stayed over both.
**Decision:** his fall undoes the fight: the cloud sea springs open under him, the pass comes down round the car and the
dawn sky comes back. The gold sky belongs to the fight. By night, clouds cross the sky and the moon has no glow, as in
the jungle (#2942), and the raiders' red cloth is lit from the car, since a blue moon turns any red black.
**Consequences:** the pinwheels fly over the pale dawn sky. After touching `HAULED_ISLES`, `PATHS` or the sky's night
preset, check `same picture longest` in `npm run review -- --level level9`, desktop, `--phone` and `--night`. The canyon of
islands and the emptied sky after it are only just different pictures, so smaller islands there bring a 6 s hold back.

## 2026-12-28 — A boss after dark: which part is open changes, not his hit points or his clock (builder, #2948)

**Context:** A Night Ride's boss was the day's fight with the lights off. Night and day share one board, and the ocean and gym chunks had under 1 KB to spare.
**Decision:** By night a boss swaps one of his day's moves, and only which of his weak points is open, and when, may differ: same hit points, phases, points and arrival. Each asks for something the day doesn't. The Kraken's arm is a target only while it lights up to strike (by day it is shut while it strikes), one every 1.3 s so that three hits a second beat each slam. The Medusa's side snakes are stone but for two, and a hit wakes one across from it (by day the rider holds on one). Bosses read `BossFrame.night`, never `runVariant`, which is also set on level 7's Sunrise Ride and level 10's Day Shift. The day's code paths are kept as they were.
**Consequences:** On seed 1337 the day fights score as before; the night's are +2.0% (level 3) and +0.4% (level 6) of the day's. The other worlds' night moves should keep to the same rule and re-measure both rides with `npm run review`. `world-ocean` has about 30 bytes left.

## 2026-12-28 — The drop tower's guide posts are gone; the cone's rock is one list (Builder, #2949)

**Context:** in level 5's volcano the rider saw a red wall and the drop track's two black guide posts, edged with light in
#2325. Rock grown over the posts was tried: they are 8 units from the car, so any sheath was still a slab across a quarter of the view.
**Decision:** drop tracks have no guide posts (only level 5 has a drop track). The fall is read from rock 200–300 units away
that the car passes, in `volcanic/throat.ts`, drawn in the two rock and lava meshes that existed (no new draw call).
The plug's flood leaves the wall's foot dark: lit to the floor, the exit wall read as the same picture as the plain after it on a phone.
**Consequences:** a new drop track elsewhere needs scenery near its shaft, or the fall reads as standing still. `world-volcanic`
has about 10 bytes left under its 32.5 KB: the next thing added there has to pay for itself.

## 2026-12-28 — On a phone the Medusa comes to the view, and her dust hangs behind her snakes (builder, #2950)

**Context:** The finale's serpentine swings an upright phone's view off her: at 44 s half her face was cut off. One picture held for 4.6 s, and 18% of the fight had one target or none.
**Decision:** She moves, not the track or the camera, so the desktop's view of her stays as it was. She cranes across to stay in the view and lunges out from 2.8 to 5.8 s of her fight. The fight's six dust bunnies (were three at 43 and three at 50 s) come at 42 s (left of her), 44 s (right of her) and 47 s, most of them further off than her snakes.
**Consequences:** The default player shoots the nearest target, so dust nearer than the snakes takes their shots: tried at 600 units, it left her up 1.6 s longer and thin spells rose to 26%. Dust straight over her is hidden by her curls as she lunges. The lunge has to last until the view has swung back: ended at 4.7 or 5 s, 45 s looks like 41 s again and one picture holds for up to 4.8 s. It needs its 130 units too: at 80, the most that keeps her curls clear of every rail, the picture holds for 4.2 s. At 130 they reach over the rails of the ride's last second, 13 s before the car gets there.

## 2026-12-28 — Three more bosses after dark: chase, keep firing, break its cover (builder, #2952)

**Context:** #2948 gave the Kraken (hit the arm before it slams) and the Medusa (jump to the snake across) a move for the night, and its rule: only which weak point is open, and when, may change. No two may ask for the same thing.
**Decision:** The Golden Blimp's balloons are lit by a lamp that runs down the line at a steady 0.9 s a balloon: lead it. An upright phone, too narrow for the whole line, keeps the lit balloon in its middle. The Magma Titan's crown, open all through the surge by day, crusts over for 0.6 s if 0.9 s pass without a hit: don't let up. The Kite Fortress holds its rock in front of its core instead of in its claws, and three shots break it: clear the cover first. The Blimp and the Fortress call theirs on the small line, as a card hung over the target; the Titan's takes the place of his day's "He's Coming!" card.
**Consequences:** A rider who never stops hitting the Titan has the day's fight. The Giant Scorpion, the Yeti and the Temple Guardian are left on #2952 and each needs an ask not yet used.

## 2026-12-28 — A first ride is told less, and scores the same (builder, #2966)

**Context:** a stranger's first ride showed up to four calls at once. Leaving out the Barker's calls before 20 s cost a weak rider (0.4 hits a second) a tenth of their score, 0.10x to 0.09x `maxScore`, with one star at 0.08x.
**Decision:** on a first ride every call and trick still pays; only the board, the bell and the trick's words wait. Two calls at most are up at once, and the Showstopper's how-to line is alone. A timed call with no room is dropped, not queued. "First" is level 1 missing from `savedScores`, so a rider who first earns a Showstopper on a later ride meets its line among the usual calls.
**Consequences:** for its first 20 s a first ride can pay double for a colour nothing on screen has named. Leaderboards, stars and "beat me" links need no new-rider case.

## 2026-12-28 — `ride_smoothness`: a finished ride's p95, through Web Analytics (builder, #2967)

**Context:** M5 needs real phones' frame times, and the telemetry table waits on migrations only Alex can run (#2203). Web Analytics already works and splits every event by device.
**Decision:** a finished campaign ride sends `ride_smoothness` with `level` and `p95` (`le17`, `le25`, `le34`, `le50`, `gt50` ms), once per level per page load. The recorder is telemetry's, but the figure is that run's alone: the beacon's per-level histogram adds up every run, quits included, and stops at 8 levels. The p95 is the middle of a 0.5 ms bin, as in the beacon, so a frame of exactly 17.0 ms counts as 17.25 (`le25`). Called house rules and shared dares are campaign rides; every other mode is out.
**Consequences:** it only sees rides that finish, so it flatters devices too slow to play on. Player telemetry stays the fuller record (median, long frames, quality, dpr, GPU, unfinished rides) once the migrations run. `le34` is a bucket edge, not the budget: `playerFrameMs.touchP95` is 33.4. Changing a bucket breaks comparison with earlier weeks.

## 2026-12-28 — A save's first results hold back everything but the star and one line of advice (Builder, #2969)

**Context:** A new player's first score card showed a distance thirteen times their score, a pennant, medals, a book line, five stats, a photo and an initials entry that takes Enter and scrolls a phone away from Replay.
**Decision:** On the first finished campaign ride of a save (a dare excepted), the results show the star, the score, one line of advice, its two stats and the plates. Medals, prize card, book line, gun finish, leaderboard and initials entry wait for the second finish; the photo and kill-cam prints stay, still.
**Consequences:** Everything won is saved as before and hangs on the level select. The run still goes on the device's and the world's board, under the last initials used (AAA on a new save), as when a player leaves without signing.

## 2026-12-28 — The Giant Scorpion keeps out from behind the old town only on the last lift (Builder, #2973)

**Context:** The scorpion picks its spot by the dunes alone, so on a desktop the old town's first tower (#2946) hid it from 45.2 to 46.2 s, and its sinkhole opened behind that tower. It also judged a spot as if its claws stood 80 over the sand under them, but they keep the level of its body, 440 behind: up a dune it took spots where a crest hid them (39.0-39.6 and 43.9-44.3 s).
**Decision:** It judges a spot by the height its open parts will have there (`openPartY`), the whole fight, in every view. From share 0.868 of the ride a spot the towers hide doesn't count, in a wide view only. The first sinkhole opens at 0.878 there (was 0.872), once the throat is about to come clear, and the stinger takes hits for the first 0.2 s of the dive.
**Consequences:** Applied to the whole fight the same rule put him in the picture for 88%, but he hopped between near and far on the slalom, which #2371 fixed. An upright phone lost 5 points with it. With both, a desktop has him in the picture for 85% of the fight, an upright phone for 83%. Before the height fix the figures were sensitive to where the tower rule starts (0.872 gave 72%, 0.868 78%). Ride the review again after any change to it.

## 2026-12-28 — The HUD says a thing once (builder, #2985)

**Context:** Calls, cards and popups were added one issue at a time. The table of all of them (`docs/art/HUD.md`) shows ×5 on every kill's points while the combo meter reads ×5 (about 90% of a default run), two lines saying "don't shoot climbers" at one hit, and a milestone called on top of the Frenzy card.

**Decision:** A popup shows the points it paid, multiplier included, and never the multiplier: that is the meter's. A bystander hit's popup is the only reminder of the rule after the first start. The Frenzy card outranks a milestone's call on every ride, not only the first.

**Consequences:** Scores, stars and leaderboard limits are unchanged. A saved climber's popup used to show its base points beside the multiplier; it now shows what was added to the score. New HUD elements get a row in the table.

## 2026-12-28 — The loading screen waits for a ride's opening sounds, not all of them (Builder, #2996)

**Context:** A first ride waited about 7 s for its SFX after the world was ready: the title's bank (42 s of audio) and the level's (79 s) baked side by side.
**Decision:** A level is baked in two renders: about 19 s of audio a ride can play in its first seconds, which the loading screen waits for, then the rest while the shaders warm up and the tour runs. The menus bake only their UI sounds, and PLAY bakes none of them. Rejected: baking level 1 on the idle title, since the audio chunks load only after a gesture and the context's sample rate is unknown until then.
**Consequences:** It narrows #674's "nothing heavy runs in the intro": the later render may end inside the tour, off the main thread, its graph and cutting in 8 ms tasks (#625). A cue that can sound within seconds of GO belongs in `OPENING_SOUNDS`; a run that starts part-way through a level waits for everything.

## 2026-12-28 — Week 11: stop adding systems, make the first ride land (Director)

**Context:** In a week about 390 commits landed: Showstoppers, prize guns, trick shots, champions, encores, rare visitors, house rules, two guns, pass the gun, a spotter's book, race your best. The game has had 5 visitors in its last measured week and Alex hasn't replayed it since 16 Dec. In the review of level 1 a brand-new save meets six kinds of call in twelve seconds. Nobody has measured a real phone.
**Decision:** Until Alex has signed off M4 (#2203), no new system, mode, collectible or HUD element is filed or pulled from the backlog. The queue is what a stranger meets first (#2966), what real devices do (#2967), and finishing what is started. Polish of a level needs something a person would see at thumbnail size, not only a review figure over its goal.
**Consequences:** The on-demand Director runs follow this too: an empty queue is allowed. Lift it with a decision when #2203 closes or real players show what is missing.

## 2026-12-29 — The last three bosses after dark: tip first, the empty hand, the true flame (builder, #2952)

**Context:** The Giant Scorpion, the Yeti and the Temple Guardian were left, by #2948's rule (only which weak point is open, and when, may change; no two ask for the same thing). Taken: before it strikes, the one across, a moving light, don't let up, clear the cover.
**Decision:** The Scorpion's strike lights only the tip of its tail: take it apart in order, from the end that whips the furthest. The Yeti packs snow round the fist he throws with next, and that one is shut: hit the hand that just threw. Of each pair of the Guardian's glyphs one burns gold and the other gutters blue and is shut, dealt anew every 1.1 s and at times the same again: look before you shoot. His glyphs no longer shut together through a slam while a pair is whole. All three call their move on the small line.
**Rejected:** A Scorpion that strikes as soon as its claws have taken a few hits. It moved the strikes off the day's clock, its claws then opened behind the town's buildings, and the rider's chain lapsed on desktop or on a phone at 2, 3 or 4 hits.
**Consequences:** One part of a group is open whenever the day has one open, so the fights keep the day's length. The Yeti throws with his right hand first by night, because his left is hidden for part of the second throw.

## 2026-12-29 — After dark the balloons glow in their own colour, with the day's rim (builder, #3014)

**Context:** on level 1's Night Ride the showman pays double for a called colour, but the white rim, lifted 2.5 times,
and too little light on the body made every balloon a dark ball with a white edge.
**Decision:** a balloon gives off its own colour at night (`LANTERN_GLOW`), as a paper lantern would, and its rim opts
out of the night's lift (`withRim`'s `lifted: false`). The body now does what the lifted rim was for: it stands out from
the sky. The lift stays as it was for every other enemy and world.
**Consequences:** an enemy whose colour the player must name should glow in it at night, not take the lifted rim.

## 2026-12-29 — On a phone the level select is rides first, and opens at the next one (Builder, #3016)

**Context:** Prizes, gun finishes, the medal ticket and The Ending sat above the rides, so each star won pushed the rides further down.
**Decision:** On a phone the guns fold behind the desktop's plate and the rest goes under the rides. The wall opens scrolled to the next ride only when its board is off the first screen; the Daily Run stays on top upright, where the first ride still fits under it.
**Consequences:** Opened further down, Back is a scroll up. A header that stays put was rejected: it would take 110 of a small phone's 640 px.

## 2026-12-29 — The title fetches the next ride's files without running them (Builder, #3018)

**Context:** The idle title fetched nothing before PLAY: `whenIdle` never found an idle moment on a slow device and always ran out its 3 s, and only the menus and the run's screens were behind it. The world, the audio engines and a font came one after another after the press.
**Decision:** The first module the level core runs `fetch`es them all into the browser's cache at low priority. The build writes their names in, since only it knows the hashes. Rejected: `import()` (it runs the audio engines before a gesture and evaluates a world on the title) and `<link rel="modulepreload">` (a failed one can stay failed for the page's life, as a failed import does, #888, so PLAY couldn't ask again).
**Consequences:** It can't start while the main thread is held by the title's first drawn frames, so on a very slow device it starts when the live title does. With the data saver on, the menus and the run's screens wait for the press too. A chunk every ride imports from a new place belongs in `EVERY_RIDE` (`scripts/rideFiles.mjs`).

## 2026-12-29 — The code map is one fact a line, read through a lookup that answers in under 15 KB (Maintainer, #3022)

**Context:** `docs/CODEMAP.md` was a table of 38 rows, one of them 123 KB. The documented `grep` printed whole rows, up to 233 KB, into nearly every run's context.
**Decision:** One fact a line, at most 600 characters, opening with its file's path. Agents read it with `node scripts/codemap.mjs <path or word>`: the facts when they fit, else how many each file has, to ask again. Short lines alone weren't enough: a folder like `src/levels/environments` still has 140 KB of facts, so a plain grep for it would print them all. It stays one file, since only the nightly fold writes it, and the fold is the same script (`--fold`).
**Consequences:** The script that split the old rows gave a sentence naming no file the path of the one before it, so an old fact can sit under a neighbour's path; fix the path when you meet one. A new fact always names its own.

## 2026-12-29 — The merge gate adds up the bundle growth of what merged since a PR's CI run (Builder, #3023)

**Context:** 9 of 17 red mains came from PRs that each fitted the bundle budget and not together. A merge queue needs repository settings agents can't change.
**Decision:** CI records each build's sizes, ceilings and main commit as an annotation (a `::notice`) on its `unit + build` check run: readable with the gate's existing `checks: read`, no artifact, service or permission. The gate estimates main as its last measured commit plus each later PR's own growth, and hands a PR that would go over back to Fix. It doesn't re-run CI: GitHub re-runs on the same merge commit, so the same old main. The margin is 100 bytes, never more than either side added: in the 75 merges of 23-29 December where both the PR and main had grown, the measured total was at most 95 bytes over the estimate.
**Consequences:** The check only ever adds a hold, never a merge, and gives way when it can't tell: no record, an API error, or two earlier hand-backs of the same PR, and the PR merges on its own `verify`. So main can still go red this way, rarely: two merge jobs in the same seconds, or a PR past its two hand-backs.

## 2026-12-29 — CI retries a stalled checkout, and nothing else (Builder, #3045)

**Context:** `git fetch` inside `actions/checkout` sometimes stalls without an error: 10 of 2,404 checkouts on 28-29 Dec took 10 to 29 minutes, against 35 s at most for the rest. Eight of the ten ended cancelled, six of them at their job's limit.
**Decision:** In `ci.yml`, git gives up on a stalled fetch (`GIT_HTTP_LOW_SPEED_*`), each checkout step has a 2-minute limit, and a failed one is followed by one second checkout. "No known flakes" still holds: a checkout runs before any of our code and checks nothing about the game, so retrying it can't hide a fault. No other step may be retried or carry on after failing (`scripts/ciCheckout.test.ts`).
**Consequences:** A job whose two checkouts both fail still goes red, within about 4 minutes. The other workflows keep a plain checkout.

## 2026-12-29 — Every hit an enemy or a boss's projectile takes keeps the chain; it is not a link (Builder, #3050)

**Context:** A hit on a boss, a set piece or scenery kept a chain going, but one that a storm cloud, a fed golem or the Kite Fortress's boulder took and survived didn't. At a hit a second, level 9 lost a 19 chain at 21 s and another at 55 s while every shot landed.
**Decision:** `processHit` calls `keepChain` after the handler of every target with no `kind` (enemies, open weak points, a boss's projectiles), in place of `BossBase`'s own call. It needs no answer from the handler, as a prop's does (#2255): these are registered only while a hit counts, and a kill or a charging jelly (#2073) has already restarted the window with its link. The shot that breaks the boulder counts too: it pays nothing, but it landed. Bonuses, pickups, switches and statues still don't.
**Consequences:** A new enemy that takes several hits keeps the chain with nothing to add. One that could soak up hits without end would hold a chain for free, so each needs a limit: a cloud takes four, a golem one more than it was fed, the rock its few.

## 2026-12-29 — The flicker gate stops counting the gun; no fourth raise (Director, #3068)

**Context:** Level 10's `pacing` flicker reads 11 on `main` against a ceiling of 11, and 13 on PR #3061, which moves six bats. With the gun hidden (`hideGun()`, seed 1337, one machine) they read 10 and 11: the barrel crosses a region of the grid or not, depending on which bat was shot last. The 24 Dec entry (#2575) said to change what is counted before raising a fourth ceiling.
**Decision:** A raise to 13 for #3061 is refused. The gun leaves the frames the count reads, in the pacing step and the review alike. Every level is measured again, and its ceiling becomes that reading + 2 (#2218's rule), which this entry approves in advance; level 10's is read with #3061 in. A ceiling on any other level that would go up stays where it is. `flickerKnownOver` was refused too: it would switch the gate off on the level Alex called strobey (#1736).
**Consequences:** #3052 / #3061 wait on #3068. Figures from before the change can't be compared with those after it.

## 2026-12-29 — A charged jelly left alone bursts for a little, it doesn't dive (Builder, #3070)

**Context:** At one shot a second a beginner charged a jelly, moved on, and watched it dive unscored: one kill in the Ocean's first fourteen seconds.
**Decision:** Left 0.9 s after its last hit, a charged jelly bursts for half its base; the third hit still pops it for four times. The window stays under a second, so one shot a second pops one jelly each. The rule holds all ride, with no special jellies on the lift, and `maxScore` doesn't move.
**Consequences:** The left pay is half and not the full base because the base (doubled at the second charge) put the default player's desktop score 11% up; half keeps it within 5%.

## 2026-12-29 — A shot that shatters a frozen statue keeps the chain (Director, #3071)

**Context:** #3050 made every hit an enemy takes keep the chain, and left out bonuses, pickups, switches and statues. On level 4 at one hit a second, both chains the ride loses (16 at 26.2 s, 13 at 36.4 s, seed 1337) end on a shot that shattered a statue: it landed and paid +25, and the 1.4 s window ran out before the next.
**Decision:** A statue's shatter keeps a live chain going. It isn't a link and doesn't revive a lapsed chain. Bonuses, pickups and switches stay as #3050 left them.
**Consequences:** A statue breaks in one hit, so it can't hold a chain for free. #3071 builds it.

## 2026-12-29 — The Kite Fortress's core is open at night once he presses the car (Builder, #3073)

**Context:** By night his lightning holds each rock 190 before his shut core (#2952). Pressing the car (#3054) he flies ~290 away, so the rock hung ~100 from the camera: a glowing white slab over half the frame, with nothing else to shoot.
**Decision:** From `PRESS_AT_S` the rock hangs over the core instead, at under half its size up close, the core open under it as by day. It can still be broken in three hits, for no points. Its glow falls off near the car. Before then the night move is as it was.
**Consequences:** Only a player who hasn't beaten him by 11.5 s of the fight sees it. Under the core, the hull tipped at the rider hides all but the rock's turf, so keep it above.

## 2026-12-30 — The Yeti's last stand cycles: flurry, climb, roar, whiteout (Builder, #3071)

**Context:** A chest hit held his last roar open, and at one hit a second it never closed: from 54 s to the stop he stood on the near car, one target in one picture.
**Decision:** The hold is gone, as his chest is open all the way aboard anyway. Between roars he throws four snowballs from the front car, then climbs to the near car to roar. His second roar aboard blows up a short whiteout. The flurry neither splats nor breaks the chain, unlike his earlier throws: with the chest to shoot too, a slow player can't catch them all. It counts in the 16 throws the server already allows, so `maxScore` stands. His chest has 11 hp, not 13, for the shots the snowballs take from a quick player, and he leaves the slab's stand a second sooner.
**Consequences:** A quick player beats him during the first flurry and never sees the whiteout. An upright phone's bottom half is the train and its rails, which stay put, so the review's `same picture` figure there still runs over 4 s although he changes size and place.

## 2026-12-30 — By night the crows and skuas are pale, moonlit birds (builder, #3074)

**Context:** black and dark brown birds on a black sky showed only their lifted rim: an outline, not a shape.
**Decision:** their feathers take a moonlight of their own on those two nights, lifted most where they are darkest and
falling off beside the car. The night's `enemySheen` (#2942) wasn't used: it lights every enemy in the world, and not the
faces turned to the rider.
**Consequences:** a crow is slate blue by night, not black. Now that a passing flock is visible the flicker measure counts it:
on level 2's phone review one region has 9 spikes against 8, the same at two dimmer settings (1.2 and 1.3).

## 2026-12-30 — On a desktop the Medusa comes at a slow rider while the car crawls (builder, #3075)

**Context:** The car crawls from 49.5 to 54 s for her stare (#1627). A rider at one hit a second is still on her side snakes then, so nothing moved and one picture held for about 7 s.
**Decision:** She comes 85 units out of the star from 11.2 to 13.8 s of her fight, then draws back 45 units past where she stood until 16.8 s. Only if her stare hasn't begun: a rider at the usual rate has met it by then (50.4 s, seed 1337) and has the same fight as before. The crawl stays, and a phone keeps its own earlier lunge (#2950).
**Consequences:** 85 is about as far as she can come: at 100 a night ride (seed 7) ended with no open snake in view, and at 130 or 140 her face fills the picture. She has to draw back too: without it that ride held one picture for 4.6 s, with it 4.2 s. Staying out longer (to 14.6 s) makes the hold longer, since the car has closed in by the time she is back. While she is out, an upper snake's head can go past the top edge for a moment.

## 2026-12-30 — Nothing breaks the chain while the Yeti's slab is up; his whiteout takes the sky (Builder, #3084)

**Context:** At one hit a second every ride of level 4 lost a 35-42 chain to the Yeti. On a phone he hurled three slab chunks at once, off the frame within about a second and a half, so nobody at that pace could answer them all. On desktop it was a snowball already in the air as he tore the slab up. His whiteout fogged the valley but left the sky dark, so on an upright phone the picture stayed dark over light for the last 6 s.
**Decision:** No, a slow player who keeps hitting shouldn't lose it there: while any chunk of the slab is up, in his hands or in the air, what the rider lets by only splats. A snowball at any other time still breaks the chain from the second let by (#2261), so the hazard keeps its teeth. The whiteout now covers the sky dome in the fog's colour too (`WeatherGust.veil`); a wave's own weather leaves the sky alone, as before. It starts 0.6 s into his second roar, because the default player beats him 0.3 s into it and the whiteout then blew over his fall and the mittens.
**Consequences:** The phone's last 8 s now hold no picture over 3.6 s (seed 1337). What is left there is 4.2 s (44.3-48.5 s, the same on seeds 1337, 1 and 7), and it stands. It is the rails crossing the pale floes, begun and ended by the ground, while the Yeti leaps over the rails, tears up his slab and hurls it. The measure compares the whole frame in grey, and the train, rails and ice fill an upright phone's lower half, so a boss there can't move it; 0.2 s is one of its steps. By night the fog is dark, so the whiteout hardly shows and an upright phone still holds one picture 7.4 s (52.5-59.9 s, was 7.8 s).

## 2026-12-30 — A hazard's first hit warns; from the second on it breaks the chain (Director, Builder, #3091)

**Context:** The drake on level 5 flings a lava bomb once a ride, and that one hit took the whole chain (97 on the Night Ride for the default player, 29-44 at one hit a second), so nobody could learn the rule first. The Yeti's snowballs already warned once (#2261).
**Decision:** Every thrown or surging hazard follows the snowball rule: the first to reach the rider in a ride splats, shakes and sounds as ever and leaves the chain; each later one breaks it. Kinds count apart (`HazardKind`: the drake's fling, a brute's snowman, the Yeti's snowballs, the Titan's surge), in one place, `hazardHit`. A hit that could not break the chain anyway (a snowball or chunk while the Yeti's slab is up, #3084; a snowman landing after his tell, #2321) doesn't use the warning up. The gym's climbers keep their own rules.
**Consequences:** On level 5 a drake catches one bomb a ride at most today, so its fling never costs a chain there; a second one would. A new hazard adds its kind and calls `hazardHit`, never `breakCombo`.

## 2026-12-30 — The Golden Blimp's night lamp lights two balloons, not one (builder, #3094)

**Context:** By night a phone had one thing to shoot, or nothing, for 37 to 42% of his fight and for up to 5.2 s in a row as he arrives. The park's own balloons are out of an upright frame then, and his lamp mostly lit one of his five.
**Decision:** The lamp lights the two balloons nearest it of those left, and the last one alone. It still runs down the line and back at the same pace. The waves are as they were: moving balloons into his fight would have changed the day ride too.
**Consequences:** 15 to 17% of the fight on a phone by night has one target or none, and no such stretch from 34 s on is over 1.6 s. He falls 0.4 to 1.4 s sooner. By day nothing changes. Desktops by night get the second balloon too. A slow player can pop the middle of the line and leave its two ends, too far apart for an upright view: centred between them, neither showed and his chain lapsed. The view now stays within a place of the nearest and leans towards the other (`litX`).

## 2026-12-30 — The Temple Guardian looms over a slow rider instead of leaving (builder, #3096)

**Context:** With an eye unbroken as the car came near, he sank away for 1.5 s and rose far off behind the trees, his heart on his brow. A beginner got one picture for up to 7 s, then no boss, then a small one.
**Decision:** He lunges off his last bank's slam to where he already pulls his head back to on a miss (#3072), first held 140 units up and, on a wide view, 160 to the right, his eyes over his open jaws. He crashes down on the rails as his eyes break, or 2.4 s later. The far stance and the heart on his brow are gone, for every rider.
**Consequences:** The swallow needs both eyes broken before 52.8 s (it was 54.6 s); a rider who breaks them later shoots the heart from in front of his jaws. Lying low there from the start held one picture for 4.8 to 5.0 s; raised only, 5.0 s on a desktop; raised to the left, 6.2 s, since that is where his last bank is.

## 2026-12-30 — The Mine Wyrm swings his first heart from side to side (Builder, #3097)

**Context:** At one hit a second the fight held one picture for 7.0-7.6 s on a phone and 5.6-6.0 s on a desktop. The issue put the Coil out of scope, but from about 43.5 s to 47 s the still picture is the Coil's opening beat: his first heart takes five hits and was held square on until it broke. Nothing done to the hunt before it could bring the hold under 4.5 s on a phone.
**Decision:** Only that beat moves. From 1.1 s in, his head swings the heart to one side and then the other, as far off centre as the third beat already holds it, first away from the side his next lunge takes (towards it, a quick player saw one picture for 6.0 s, not 4.8). The Coil's shape, beats, hits, timings and `wyrmCoil.hot.ts` are unchanged.
**Consequences:** A quick player breaks the heart about as the first swing ends; a slow one sees two or three. Later hearts still hold their place.

## 2026-12-30 — One scale for the menus and HUD on big windows (Builder, #3101)

**Context:** the menus and HUD were a fixed size, half the width of a 2560x1440 monitor. `global.css` has about as many px lengths as rem ones, so growing the root's font size alone would leave boards, stars and buttons behind.
**Decision:** the root's font size and a `--u` variable grow together, `min(width / 1600, height / 900)` held between 1 and 2, and a small PostCSS plugin (`scripts/uiPx.mjs`) turns every px length into a multiple of `--u`. px was not turned into rem: that would tie board widths to a visitor's own browser font size, which today moves only the text.
**Consequences:** write px and rem as before. A px length inside an SVG with a viewBox is written `PX`; px set from JS goes through `uiScale()`. A 16:9 window over 1600x900 has the 1600x900 layout, only bigger. Within the growing range browser zoom changes nothing, because the window's CSS size shrinks as the zoom grows; past it zoom enlarges as before.

## 2026-12-30 — The Yeti's whiteout has a colour of its own, day and night (Builder, #3089)

**Context:** The whiteout turned the sky and the fog to the horizon's colour, which by night is dark navy, so the storm hardly showed and an upright phone held one picture 7.4 s.
**Decision:** The whiteout has one colour (`SKY_VEIL_COLOR`, a neutral pale grey: the shared-JS budget left no bytes for a blue-white one), and fog and dome mix to it by the same amount, so the terrain's edge never shows. One pale colour serves day and night. A wave's own weather still takes the horizon's colour.
**Consequences:** By night the last 8 s on a phone hold no picture over 3.2 s (seeds 1337, 1 and 7). A gust in a world whose fog colour moves on its own (a dusk or a dark section) would mix from the biome's fixed horizon, so `BiomeEnvironment` needs that base first.

## 2026-12-30 — A stylesheet per screen, and a ceiling on the startup CSS (Builder, #3102)

**Context:** `global.css` was one 5,735-line sheet, 19.8 KB gz linked from `index.html`, so the first paint waited for the styles of results, settings and the HUD.
**Decision:** `global.css` keeps what the title, the loading board and the shared pieces (`fair-*`, the results board's frame, the prizes) need. Each lazy screen's rules sit in a sheet beside it, imported by `src/app/playScreens.ts` or `menuScreens.ts` in a fixed order, so Vite builds one sheet per chunk and waits for it before the chunk's screens show.
- A rule both chunks use stays in `global.css`. Vite asks for a sheet once and doesn't make a second chunk wait for it, so a sheet shared by two chunks could show a screen unstyled. For the same reason `lazyChunk` keeps a failed stylesheet failed.
- A lazy sheet comes after `global.css`, so at equal weight it now wins. The few declarations this would have brought to life were dropped or set to the value that showed (level select's Back, Ending and Sound plates, the key binding plates, the share plates on a phone's side).
- `check:bundle` holds the linked CSS to `startupCssGzipKB` in `budgets.json`: 6.4 KB, the new 5.4 KB + 1. The issue approves the new key; raising it is the Director's, as with the others.
**Consequences:** 19.8 → 5.4 KB gz of CSS before the first paint. A new screen's rules go in its own sheet; one that must beat a `fair-*` rule at equal weight can rely on coming later.

## 2026-12-30 — Shared JS gets the 1.5 KB of room the worlds got (Director, #3126)

**Context:** The 28 Dec decision (#2943) gave every world chunk 1.5 KB over its measure and left `sharedJsGzipKB` at 496.5, with 1.8 KB free. Two days of merges used that: `main` @ 24ccfe0d measures 496.3 KB, under 200 bytes left. #3082, #3109 and #3115 each went over for a few bytes, whatever they were about, and #3109 gave up the whiteout's blue-white tint to fit. #3126 looked for code only one world uses in the shared chunks and found none to move out.
**Decision:** The same rule for the shared part: the measure plus at least 1.5 KB, rounded up to half a KB. `sharedJsGzipKB` 496.5 -> 498, `jsTotalGzipKB` 856 -> 857.5, their sum. `startupJsGzipKB` stays 296 (290.7 measured): that is the one a stranger waits for, and it still stops shared code from landing in the first load.
**Consequences:** A player downloads at most 1.5 KB more, in a ride of over 520. The room is for merges and fixes, not a feature fund: a PR that leaves shared JS under 0.5 KB says what it cuts, in the same PR. If this room is gone again within days, the answer is to name what leaves the shared chunks, not a third raise by the same rule.

## 2026-12-30 — The Mine Wyrm's bare heart lights the cavern (Builder, #3148)

**Context:** On a phone his hunt, first heart and first lunge read as one picture for 5.4-6.4 s: dark rock over a lit floor in all three, with him small between them. #3097 had used up what moving him could do.
**Decision:** The rock lights up violet while one of the Coil's hearts is bare and goes dark as it breaks, so the picture turns over on each beat. His motion is untouched. It eases over 0.25 s and stays up as long as the heart does; it doesn't follow hits or pulses, which would strobe (#1736).
**Consequences:** With half the added violet in `rockMaterial`'s `heart` (and a 0.35 s ease) the hold came back at 5.6 s on seed 1337; with over twice it, the roof was a flat pink that drowned the HUD. Judge a change by the ride review's `same picture longest in the boss fight`.

## 2026-12-30 — A long chain's beams don't fall on Sky Harbour's undersides (Builder, #3173)

**Context:** From 25 links the lighthouse's beams (#2619) add a flat teal to whatever they cross. On the loose islands, painted storm-dark (#3143, a quarter of their colour), that teal was all the light there was, so the rock overhead read as a smooth green lump.
**Decision:** On the islands and their props the beams fall only on faces turned up; faces turned down get a glow off the cloud sea in proportion to their own colour. The loose islands are two thirds as bright as painted: near full brightness, an upright phone holds one picture for 5.2 s at 10-15 s (the limit is 4.5).
**Consequences:** The turf, roofs and cloud sea still show the chain. A light added to rock must be multiplied by the rock's colour, or it paints over the strata.

## 2026-12-31 — A run's first whipper is a warning (Builder, #3199)

**Context:** On seed 2027 a rat reached its climber at 15.3 s and a 41 chain died (40 on the Night Ride) while the default player was hitting everything: nine rats alike on screen, nothing saying which one mattered. Every other hazard has warned first since #3091; belay duty still broke the chain at once.
**Decision:** A whipper is a hazard like the others (`hazardHit('whipper')`): the run's first keeps the chain, each later one breaks it. The climber's fall and "Whipper!" are the warning, with no new sign. Shooting a climber still costs the chain every time.
**Consequences:** A save is still worth its bonus from the first pest on. The hunting pest itself still looks like the rest of its wave: a separate issue.
