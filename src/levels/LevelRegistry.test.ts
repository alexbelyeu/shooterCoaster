import { TITAN_THROWS } from '@/entities/bosses/titanMotion.hot'
import { describe, expect, it } from 'vitest'
import { getAllLevels, getLevelConfig, previousLevel } from './LevelRegistry'
import { shippedLevel } from './shippedLevels'
import { BLIMP_PRIZE, CHAMPION, BLIND, addedBy, ECHO_KILL, ENCORE_POINTS, FLIPPED, GEODE_SINGS, OVERGROWTH_BONUS, REPAIR, SCORE_VALUES, SHRINE_MASK, THE_CATCH, UNCORKED, UNEARTHED, computeMaxScore, crosswindBonus, mooringsMaxScore, computeStars, nextStar, runNextStar, runStars, shownScore } from './scoring'
import type { EnemyType, EnemyWave, LevelConfig } from '@/types/level'
import { BOSS_SPECS } from '@/entities/bosses/bossSpecs'
import { ROC_LAUNCH } from '@/entities/bosses/rocLaunch'
import { ROC } from '@/entities/bosses/stormRocMotion.hot'
import { COLONY_FLEES, ROOST_POURS } from '@/entities/bosses/wyrmMotion.hot'
import { WYRM_COIL } from '@/entities/bosses/wyrmCoil'
import { bossMaxScore } from '@/entities/bosses/bossModel'
import { RUN_SECONDS, pacingTimes } from './pacing'
import { openingWave } from '@/entities/spawning/waveSchedule'
import { ENTRY_SECONDS_MAX, spreadsAlongRide } from '@/entities/spawning/rideAhead'
import { BARKER_CALL, CALL_COLOURS, barkerCallBonus } from './barkerCall'
import { BALLOON_SPLIT } from './balloonSplit'
import { belayMaxBonus } from '@/combat/belay'
import { STONE_GAZE } from '@/combat/stoneGaze'
import { jellyChargeBonus } from './jellyCharge'
import { ENEMY_PLACEMENT, wakesAllowed } from '@/entities/spawning/enemyPlacement'
import { shippedLevels } from './shippedLevels'
import { thunderheadBonus } from '@/entities/enemies/puffMerge'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { buildArcTable } from '@/track/arcLength'
import { COMBO_TIERS } from '@/combat/comboTiers'
import { TRICKS_PER_RUN, TRICK_POINTS } from '@/combat/trickShots'
import { tAtLoopDistance } from '@/track/arcLength.hot'
import { rideModel } from '@/track/ridePhysics'
import { planDistance } from '@/track/rideV2.hot'
import { partingTimes } from './environments/shared/partingTimes'

const levels = getAllLevels()


/** Σ(count × SCORE_VALUES) plus the boss, the Barker's Call's bonus on a level that calls (#1367), every jelly charged on one that charges (#1374), the crosswind's bonus (#1398), Slip the Moorings' cargo (#1399), Sky Harbour's thunderheads (#1401), level 5's Uncorked! (#1379), level 6's catch (#1393), every climber saved (#1391), level 10's Singing Geode (#1413), level 8's masks (#1416) and creepers (#1415), and a run's worth of trick shots (#2459). */
const expectedMaxScore = (l: LevelConfig) =>
  computeMaxScore(l.enemies, l.boss && BOSS_SPECS[l.boss.type]) +
  (l.barkerCall ? barkerCallBonus(l) : 0) +
  (l.jellyCharge ? jellyChargeBonus(l.enemies) : 0) +
  crosswindBonus(l.crosswind) +
  mooringsMaxScore(l) +
  // Level 1's prize balloons (#2256, `mechanics.blimpPrizes`).
  (l.mechanics?.blimpPrizes ? BLIMP_PRIZE.count * BLIMP_PRIZE.score : 0) +
  // The encore's prizes (#2686, `mechanics.encore`).
  (l.mechanics?.encore ? ENCORE_POINTS : 0) +
  thunderheadBonus(l.enemies) +
  belayMaxBonus(l.enemies) +
  // Level 5's plug (#1379, `mechanics.volcanoPlug`).
  (l.mechanics?.volcanoPlug ? UNCORKED.score : 0) +
  // The gym's catch (#1393, `biomes/gym/TheCatch.tsx`, on every gym ride).
  (l.biome === 'gym' ? THE_CATCH.score : 0) +
  // Level 8's masks (#1416) and creepers (#1415).
  (l.mechanics?.sluice ? SHRINE_MASK.count * SHRINE_MASK.score : 0) +
  (l.mechanics?.overgrowth ? OVERGROWTH_BONUS : 0) +
  (l.champion ? CHAMPION.score : 0) +
  TRICKS_PER_RUN * TRICK_POINTS +
  // Level 10's Singing Geode (#1413, `mechanics.singingGeode`).
  (l.mechanics?.singingGeode ? GEODE_SINGS.score : 0)

const TOP_MULTIPLIER = COMBO_TIERS[COMBO_TIERS.length - 1].multiplier
describe('LevelRegistry', () => {
  it('has unique ids and unique, ascending order values', () => {
    const ids = levels.map((l) => l.id)
    expect(new Set(ids).size).toBe(ids.length)
    const orders = levels.map((l) => l.order)
    expect(new Set(orders).size).toBe(orders.length)
    expect([...orders].sort((a, b) => a - b)).toEqual(orders)
  })

  it('getLevelConfig finds every level and rejects unknown ids', () => {
    for (const l of levels) expect(getLevelConfig(l.id)).toBe(l)
    expect(getLevelConfig('nope')).toBeUndefined()
  })

  it('previousLevel inverts the nextLevel chain; only the first level has none', () => {
    expect(previousLevel(levels[0].id)).toBeNull()
    for (const l of levels) if (l.nextLevel) expect(previousLevel(l.nextLevel), l.nextLevel).toBe(l.id)
    expect(levels.filter((l) => previousLevel(l.id) === null).map((l) => l.id)).toEqual(['level1'])
    expect(previousLevel('nope')).toBeNull()
    expect(previousLevel('y', [{ id: 'x', nextLevel: 'y' }, { id: 'y', nextLevel: null }])).toBe('x')
  })

  it('a surf wave is sharks on a level with a Rogue Wave (EnemySpawner throws on one without)', () => {
    for (const l of levels) {
      for (const w of l.enemies.filter((e) => e.surf)) {
        expect(w.type, l.id).toBe('shark')
        expect(l.mechanics?.rogueWave, l.id).toBeDefined()
      }
    }
  })

  it("each world's set piece is opted into by its own level, in its own biome (#1383: the Mammoth mounted on every arctic run)", () => {
    const optedIn = (has: (l: LevelConfig) => boolean) => levels.filter(has).map((l) => `${l.id}:${l.biome}`)
    expect(optedIn((l) => !!l.mechanics?.highStriker)).toEqual(['level1:themePark'])
    expect(optedIn((l) => !!l.mechanics?.sluice)).toEqual(['level8:jungle'])
    expect(optedIn((l) => !!l.mechanics?.mammoth)).toEqual(['level4:arctic'])
    expect(optedIn((l) => !!l.mechanics?.seaArch)).toEqual(['level3:ocean'])
  })

  it('combat overrides are hex colours and positive sizes', () => {
    for (const { combat } of levels) {
      if (combat?.bulletColor !== undefined) expect(combat.bulletColor).toMatch(/^#[0-9a-f]{6}$/i)
      if (combat?.bulletSize !== undefined) expect(combat.bulletSize).toBeGreaterThan(0)
    }
    expect(getLevelConfig('level4')?.combat).toEqual({ bulletColor: '#000000', bulletSize: 40, freeze: true })
    // Flash Freeze (#1381) is level 4's alone.
    expect(getAllLevels().filter((l) => l.combat?.freeze).map((l) => l.id)).toEqual(['level4'])
  })

  it.each(levels.map((l) => [l.id, l] as const))(
    "%s: maxScore equals Σ(count × SCORE_VALUES) plus the boss, the Barker's Call, Charge the Jelly, the crosswind, Uncorked!, tricks and every other bonus it counts",
    (_id, level) => {
      expect(level.maxScore).toBe(expectedMaxScore(level))
    },
  )

  it('the finales and maxScores: Blimp 5155, Giant Scorpion 4700, Kraken 7224, Yeti 4205, Magma Titan 5142, Medusa 4612, Helicopter 4790, Temple Guardian 5145, Sky Harbour 4545, Mine Wyrm 5620', () => {
    const finales = levels.map((l) => [l.id, l.boss?.type ?? l.enemies[l.enemies.length - 1].type, l.maxScore])
    expect(finales).toEqual([
      ['level1', 'goldenBlimp', 5155],
      ['level2', 'giantScorpion', 4700],
      ['level3', 'kraken', 7224],
      ['level4', 'yeti', 4290],
      ['level5', 'magmaTitan', 5142],
      ['level6', 'medusa', 4612],
      ['level7', 'helicopter', 4790],
      ['level8', 'templeGuardian', 5145],
      ['level9', 'stormRoc', 4545],
      ['level10', 'mineWyrm', 5675],
    ])
    // 145 balloons, and 10 balloon animals' 30 loose ones, a fifth of them called; nine more in the Blimp's fight, after the calls (#3120, #3240, #3303, #3406); the animals and their bunches (#1608).
    expect(getLevelConfig('level1')!.maxScore).toBe(180 * 13 * 1.2 + 9 * 13 + 10 * (20 + 25) + bossMaxScore(BOSS_SPECS.goldenBlimp) + BLIMP_PRIZE.count * BLIMP_PRIZE.score + TRICKS_PER_RUN * TRICK_POINTS + CHAMPION.score)
    expect(levels.filter((l) => l.barkerCall).map((l) => l.id)).toEqual(['level1'])
    expect(levels.filter((l) => l.mechanics?.moorings).map((l) => l.id)).toEqual(['level9'])
  })

  it("counts the hard route's wave in maxScore (#720): every wave and the boss, the gym's V8 rats included", () => {
    for (const l of levels) expect(l.maxScore, l.id).toBe(expectedMaxScore(l))
    expect(getLevelConfig('level6')!.enemies.filter((w) => w.route).map((w) => [w.type, w.count, w.route])).toEqual([['rat', 6, 'hard']])
  })

  it.each(levels.map((l) => [l.id, l] as const))(
    '%s: waves from 0 s, the last one shootable by 35 s, then a 18–28 s boss fight (or a finale wave) ending the run',
    (_id, level) => {
      expect(RUN_SECONDS).toBe(60)
      // A hard-route wave is timed by its junction, outside the waves every run meets, and a fight wave (#1059) or a straggler
      // of the lull before it (#2259) by the boss.
      const delays = level.enemies.filter((w) => spreadsAlongRide(w) && !inFight(level, w) && !inLull(level, w)).map((w) => w.spawnDelay ?? 0)
      expect(level.enemies[0].spawnDelay).toBe(0)
      // Level 1's rings over the rails (#2466), level 2's crows to the boss (#2509), level 4's cave skuas (#2727, #3149) and the one in the ridge's dip (#3201), level 5's embers on an upright phone's look (#3175), level 7's lead of Street Sweep (#2736) and its four rings before the lull (#3095), level 8's temple extras (#2690), the five over the rails in the temple cut and the two before the bridge (#3266) and the four ahead of The Flock (#3019) and level 10's five over the first turn (#2776) and six over the lift (#2906), and levels 2, 8 and 10's lone ones over the rails (#3369), come after the paced waves in the list, between them in time.
      const paced = delays.slice(0, delays.length - ({ level1: 5, level2: 5, level3: 3, level4: 5, level5: 12, level7: 6, level8: 30, level10: 21 }[level.id] ?? 0))
      expect([...paced].sort((a, b) => a - b)).toEqual(paced)
      const finaleAt = level.boss ? level.boss.at : delays[delays.length - 1]
      const waves = level.boss ? delays : delays.slice(0, -1)
      expect(Math.max(...waves) + ENTRY_SECONDS_MAX).toBeLessThanOrEqual(35)
      // The template's second, or sooner where a level's ride leaves the boss too little in view (level3, #1059).
      expect(finaleAt).toBeLessThanOrEqual(pacingTimes().bossAt)
      expect(RUN_SECONDS - finaleAt).toBeGreaterThanOrEqual(18)
      // Up to 28 s where the boss comes sooner (level2, #1059: the Giant Scorpion before the final lift turns the view away).
      expect(RUN_SECONDS - finaleAt).toBeLessThanOrEqual(28)
      if (level.boss) expect(level.boss.at - BOSS_SPECS[level.boss.type].tell.seconds).toBeGreaterThan(Math.max(...waves))
      // A fight wave (`withWavesAt`) at a whole second of the fight, before the run ends.
      for (const fight of level.enemies.filter((w) => inFight(level, w))) expect(Number.isInteger(fight.spawnDelay) && fight.spawnDelay! < RUN_SECONDS).toBe(true)
    },
  )

  it('a wall enemy (a climber, a swarm) has no formation: `EnemySpawner` scatters it on the walls whatever the wave says', () => {
    for (const level of levels) {
      for (const w of level.enemies) {
        if (ENEMY_PLACEMENT[w.type].surface === 'wall') expect(w.formation ?? 'scatter', `${level.id} ${w.type}`).toBe('scatter')
      }
    }
  })

  it('the Magma Titan throws his own company: embers and drakes on the pound, more of both from the dive on (#2423, #2511)', () => {
    const level5 = getLevelConfig('level5')!
    const thrown = level5.enemies.filter((w) => inFight(level5, w)).map((w) => [w.type, w.releasedBy])
    const { heave, pound, dive } = TITAN_THROWS
    expect(thrown).toEqual([
      ['emberWisp', heave], ['emberWisp', pound], ['emberWisp', pound], ['emberWisp', pound], ['emberWisp', dive], ['infernalDrake', pound], ['infernalDrake', dive], ['infernalDrake', dive],
      // For a rider still fighting him in the last five seconds (#3273).
      ['emberWisp', dive], ['emberWisp', dive], ['emberWisp', dive],
    ])
    // The lake heaving through his tell (#2470).
    const heaved = level5.enemies.filter((w) => w.releasedBy === TITAN_THROWS.heave)
    expect(heaved.map((w) => w.type)).toEqual(Array(5).fill('emberWisp'))
    for (const w of heaved) expect(w.spawnDelay).toBeGreaterThanOrEqual(level5.boss!.at - BOSS_SPECS.magmaTitan.tell.seconds)
  })

  it('only formation waves are drawn at a scale, and only the Medusa stare pests (#1904) and the dust hung on the look (#2416)', () => {
    const scaled = levels.flatMap((l) => l.enemies.filter((w) => w.scale !== undefined).map((w) => ({ level: l.id, w })))
    expect(scaled.length).toBeGreaterThan(0)
    for (const { level, w } of scaled) {
      expect(level).toBe('level6')
      expect(w.releasedBy === STONE_GAZE.event || w.formationOrigin?.onLook).toBe(true)
      // `EnemySpawner` passes `scale` from a formation's placement only.
      expect(w.formation && w.formation !== 'scatter').toBe(true)
      expect(w.scale!).toBeGreaterThan(1)
    }
  })

  it("one eruption wave in the Inferno, released by its plug, before the Magma Titan, whose tell is the final eruption", () => {
    const level5 = getLevelConfig('level5')!
    const eruptions = level5.enemies.filter((w) => w.releasedBy === UNCORKED.event)
    expect(eruptions).toHaveLength(1)
    for (const l of levels) expect(l.enemies.some((w) => w.releasedBy === UNCORKED.event)).toBe(!!l.mechanics?.volcanoPlug)
    expect(eruptions[0].spawnDelay!).toBeLessThan(pacingTimes().bossAt)
    expect(level5.boss?.type).toBe('magmaTitan')
    expect(level5.enemies.some((w) => w.type === 'infernalDrake')).toBe(true)
  })

  it('the Kite Fortress launches pairs of kite raiders once it is up: from its hangar, and off each sail as its lantern breaks (#2460)', () => {
    const { event, crew } = ROC_LAUNCH
    const lanterns = BOSS_SPECS.stormRoc.weakPoints.filter((p) => p.phase === 0).map((p) => crew + p.id)
    const events: string[] = [event, ...lanterns]
    const launched = levels.flatMap((l) => l.enemies.filter((w) => events.includes(w.releasedBy ?? '')).map((w) => ({ l, w })))
    expect(launched.map(({ w }) => w.releasedBy)).toEqual([event, event, ...lanterns])
    for (const { l, w } of launched) {
      expect(l.boss?.type).toBe('stormRoc')
      expect([w.type, w.count]).toEqual(['kiteRaider', 2])
      expect(w.spawnDelay!).toBeGreaterThan(l.boss!.at)
      // Let go behind it, so a weak point stays the nearer shot.
      expect(w.formationOrigin!.ahead).toBeGreaterThan(ROC.ahead)
    }
  })

  it('the lake crossing always has a flock coming, each in the middle of the view, and the colony is its biggest (#2469)', () => {
    const lake = getLevelConfig('level10')!.enemies.filter((w) => w.type === 'bat' && !w.releasedBy && w.count > 1 && w.spawnDelay! >= 20 && w.spawnDelay! < 37)
    const at = lake.map((w) => w.spawnDelay!)
    expect(Math.max(...at.slice(1).map((s, i) => s - at[i]))).toBeLessThanOrEqual(3)
    // A narrow screen draws a wave in across the track only (`narrowView.ts`), so what is above or below its view stays there.
    for (const w of lake) expect(w.formationOrigin, `${w.spawnDelay} s`).toMatchObject({ up: expect.toSatisfy((up: number) => up >= 200) })
    expect(lake.reduce((most, w) => (w.count > most.count ? w : most)).waveLabel).toBe('The Whole Colony!')
  })

  it("the Mine Wyrm's tell drives one flock of bats out of the roof, released on it and not before (#2290)", () => {
    const fleeing = levels.flatMap((l) => l.enemies.filter((w) => w.releasedBy === COLONY_FLEES).map((w) => ({ l, w })))
    expect(fleeing).toHaveLength(1)
    const [{ l, w }] = fleeing
    expect([l.boss?.type, w.type]).toEqual(['mineWyrm', 'bat'])
    // Due before the tell of a Wyrm no geode called, so the event times it.
    expect(w.spawnDelay!).toBeLessThanOrEqual(l.boss!.at - BOSS_SPECS.mineWyrm.tell.seconds)
  })

  it("the Mine Wyrm's roost pours off him as his back breaks, then as he plunges, landing past his heart in the Coil (#2563)", () => {
    const events: string[] = Object.values(ROOST_POURS)
    const poured = levels.flatMap((l) => l.enemies.filter((w) => events.includes(w.releasedBy ?? '')).map((w) => ({ l, w })))
      .sort((a, b) => a.w.spawnDelay! - b.w.spawnDelay!)
    expect(poured.map(({ w }) => w.releasedBy)).toEqual(events)
    for (const { l, w } of poured) {
      expect([l.boss?.type, w.type]).toEqual(['mineWyrm', 'bat'])
      expect(w.spawnDelay!).toBeLessThanOrEqual(l.boss!.at)
      expect(w.formationOrigin!.ahead).toBeGreaterThan(WYRM_COIL.heartAhead)
    }
  })

  it("bats over the Mine Wyrm come in where the helix turns, higher than his head hides (#3248)", () => {
    const l = getLevelConfig('level10')!
    const over = l.enemies.filter((w) => inFight(l, w) && w.spawnDelay! < 47)
    expect(over.map((w) => w.spawnDelay)).toEqual([39, 42, 44, 38])
    for (const { formationOrigin: at } of over) {
      expect(at!.onLook).toBe(true)
      expect(at!.side).toBeGreaterThan(0)
      expect(at!.up / at!.ahead).toBeGreaterThan(0.3)
    }
  })

  it('every level comes at 2–4 enemies a second of the waves before the finale', () => {
    for (const l of levels) {
      // Level 8's run-up waves count with the fight they came out of, level 5's embers with the Titan's tell that throws them (`inLull`).
      const waves = l.boss ? l.enemies.filter((w) => !inFight(l, w) && !(['level5', 'level8'].includes(l.id) && inLull(l, w))) : l.enemies.slice(0, -1)
      const perSecond = waves.reduce((n, w) => n + w.count, 0) / pacingTimes().bossAt
      expect(perSecond, l.id).toBeGreaterThanOrEqual(2)
      expect(perSecond, l.id).toBeLessThanOrEqual(4)
    }
  })

  it('every enemy type used by a level has a positive score value', () => {
    for (const l of levels) {
      for (const w of l.enemies) {
        expect(SCORE_VALUES[w.type], `${l.id}/${w.type}`).toBeGreaterThan(0)
        expect(w.count).toBeGreaterThan(0)
      }
    }
  })

  it('nextLevel chain starts at the first level, visits every level once, ends in null', () => {
    const visited: string[] = []
    let id: string | null = levels[0].id
    while (id !== null) {
      expect(visited, `cycle at ${id}`).not.toContain(id)
      visited.push(id)
      const cfg = getLevelConfig(id)
      expect(cfg, `nextLevel points at missing level ${id}`).toBeDefined()
      id = cfg!.nextLevel
    }
    expect(visited).toEqual(levels.map((l) => l.id))
  })

  it.each(levels.map((l) => [l.id, l] as const))(
    '%s: star thresholds are strictly ascending shares, the third under the top combo multiplier',
    (_id, level) => {
      const [one, two, three] = level.starThresholds
      expect(one).toBeGreaterThan(0)
      expect(two).toBeGreaterThan(one)
      expect(three).toBeGreaterThan(two)
      expect(three).toBeLessThan(TOP_MULTIPLIER)
    },
  )

  it('waves live from GO are listed before any that comes later: the spawner places every wave up to the last of them at once (#3369)', () => {
    for (const l of levels) {
      const delays = l.enemies.map((w) => w.spawnDelay ?? 0)
      expect(delays.slice(0, openingWave(l.enemies) + 1).filter((s) => s > 0), l.id).toEqual([])
    }
  })

  it('every level has at least one wave', () => {
    for (const l of levels) {
      expect(l.enemies.length).toBeGreaterThan(0)
    }
  })

  it('a dune slip (#1364) is a desert level\'s with one `slip` wave, and every such level has one', () => {
    const withSlip = levels.filter((l) => l.mechanics?.duneSlip)
    expect(withSlip.map((l) => l.id)).toEqual(levels.filter((l) => l.enemies.some((w) => w.slip)).map((l) => l.id))
    for (const l of withSlip) {
      expect(l.biome).toBe('desert')
      expect(l.enemies.filter((w) => w.slip)).toHaveLength(1)
    }
  })

  it('a haboob (#1363) is a desert level\'s, timed from its sandstorm wave', () => {
    const withHaboob = levels.filter((l) => l.mechanics?.haboob)
    expect(withHaboob.map((l) => l.id)).toEqual(['level2'])
    for (const l of withHaboob) {
      expect(l.biome).toBe('desert')
      expect(l.enemies.find((w) => w.weather)?.weather).toBe('sandstorm')
    }
  })
  it("the clouds part (#1400) on a sky level's ride with a jump gap and a beat after its landing", () => {
    const parting = levels.filter((l) => l.mechanics?.cloudParting)
    expect(parting.map((l) => l.id)).toEqual(['level9'])
    for (const l of parting) {
      expect(l.biome).toBe('sky')
      const track = shippedLevel(l.id).track
      const times = partingTimes(track, buildArcTable(createTrackCurve(track)))
      expect(times && times.full > times.tear).toBe(true)
    }
  })
})

describe('computeMaxScore', () => {
  it('sums count × value over waves', () => {
    expect(computeMaxScore([])).toBe(0)
    expect(
      computeMaxScore([
        { type: 'balloon', count: 2 },
        { type: 'infernalDrake', count: 1 },
      ]),
    ).toBe(2 * SCORE_VALUES.balloon + SCORE_VALUES.infernalDrake)
    expect(computeMaxScore([{ type: 'balloon', count: 1 }], BOSS_SPECS.goldenBlimp)).toBe(
      SCORE_VALUES.balloon + bossMaxScore(BOSS_SPECS.goldenBlimp),
    )
  })

  it('counts an Echo! (#1410) on each bat of a wave in the dark, and only bats come in it', () => {
    expect(computeMaxScore([{ type: 'bat', count: 8, echo: true }])).toBe(8 * (SCORE_VALUES.bat + ECHO_KILL.score))
    const dark = levels.flatMap((l) => l.enemies.filter((w) => w.echo).map((w) => `${l.id} ${w.type} ${w.count}`))
    expect(dark).toEqual([
      ...[4, 4, 4, 3, 4, 4, 4, 3, 2, 4, 6, 5, 5, 4, 4, 4, 4, 4, 4, 3, 3, 3, 5].map((n) => `level10 bat ${n}`),
      ...new Array(12).fill('level10 bat 1'), // the lone ones for a fast shot (#3369)
    ])
    // Its pings come from the `echo` mechanic (biomes/mine/mechanics/echo.ts): every level with a wave in the dark mounts it.
    expect(levels.filter((l) => l.mechanics?.echo).map((l) => l.id)).toEqual(levels.filter((l) => l.enemies.some((w) => w.echo)).map((l) => l.id))
  })

  it('flags exactly the flocks that have flown in inside a dark section, so maxScore counts every Echo! the ride can pay; a lone bat may hang lit there (#3369)', () => {
    for (const level of shippedLevels().filter((l) => l.enemies.some((w) => w.echo))) {
      const table = buildArcTable(createTrackCurve(level.track))
      const plan = rideModel(level.track, table).plan!
      const dark = level.track.darkSections ?? []
      for (const wave of level.enemies.filter((w) => w.type === 'bat' && !w.route && !w.roost)) {
        const t = tAtLoopDistance(table, planDistance(plan, (wave.spawnDelay ?? 0) + ENTRY_SECONDS_MAX))
        const inDark = dark.some((d) => t >= d.from && t <= d.to)
        if (inDark && wave.count === 1) continue
        expect(!!wave.echo, `${level.id} ${wave.waveLabel ?? ''} bat wave at ${wave.spawnDelay} s (track ${t.toFixed(3)})`).toBe(inDark)
      }
    }
  })

  it('counts each sand wake unearthed (#1361), never more wakes than the wave has members', () => {
    expect(computeMaxScore([{ type: 'scorpion', count: 5, wakes: 3 }])).toBe(5 * SCORE_VALUES.scorpion + 3 * UNEARTHED.score)
    expect(computeMaxScore([{ type: 'scorpion', count: 2, wakes: 9 }])).toBe(2 * (SCORE_VALUES.scorpion + UNEARTHED.score))
  })

  it('counts each crash pad rat flipped (#1394), never more than the wave has members', () => {
    expect(computeMaxScore([{ type: 'rat', count: 12, pads: 8 }])).toBe(12 * SCORE_VALUES.rat + 8 * FLIPPED.score)
    expect(computeMaxScore([{ type: 'rat', count: 2, pads: 9 }])).toBe(2 * (SCORE_VALUES.rat + FLIPPED.score))
  })

  it('counts each drone shot blind (#1404): every member of a spotter wave but the spotter, only hover drones hunt so', () => {
    expect(computeMaxScore([{ type: 'hoverDrone', count: 7, spotter: true }])).toBe(7 * SCORE_VALUES.hoverDrone + 6 * BLIND.score)
    expect(computeMaxScore([{ type: 'hoverDrone', count: 7 }])).toBe(7 * SCORE_VALUES.hoverDrone)
    // Its first member is the spotter, so a formation's (a scatter wave would hunt with none and never flee).
    for (const level of levels) {
      for (const w of level.enemies.filter((e) => e.spotter)) expect([w.type, w.formation !== 'scatter' && !!w.formation], level.id).toEqual(['hoverDrone', true])
    }
    expect(getLevelConfig('level7')!.enemies.filter((w) => w.spotter).reduce((n, w) => n + w.count - 1, 0)).toBe(48)
  })

  it('spider clutches come only with a formation toucan wave (#1612): its first `carriers` toucans', () => {
    for (const level of levels) {
      for (const w of level.enemies.filter((e) => e.carriers)) expect([w.type, !!w.formation && w.formation !== 'scatter'], level.id).toEqual(['toucan', true])
    }
  })

  it('repair drones come only as a billboard bot wave\'s repairCrew, never a wave of their own (#1613)', () => {
    for (const level of levels) {
      for (const w of level.enemies) {
        expect(w.type, level.id).not.toBe(REPAIR.crew)
        if (w.repairCrew) expect(w.type, level.id).toBe(REPAIR.rebuilds)
      }
    }
    expect(getLevelConfig('level7')!.enemies.reduce((n, w) => n + (w.repairCrew ?? 0), 0)).toBe(2)
  })

  it('a flying-fish shoal (6-7 fish in one line) brings its hunting shark as its own, never a wave of its own; maxScore counts it and the fish it sets off (#1614, #1921)', () => {
    for (const level of levels) {
      for (const w of level.enemies.filter((e) => e.shoal)) {
        expect([w.type, w.formation], level.id).toEqual(['flyingFish', 'line'])
        expect(w.count, level.id).toBeGreaterThanOrEqual(6)
        expect(w.count, level.id).toBeLessThanOrEqual(7)
        expect(addedBy(w), level.id).toEqual([{ type: 'shark', count: 1 }])
      }
    }
    const level3 = getLevelConfig('level3')!.enemies
    expect(level3.filter((w) => w.shoal).length).toBe(1)
    expect(level3.filter((w) => w.type === 'flyingFish').reduce((n, w) => n + w.count, 0)).toBe(26)
  })

  it("puts only level 8's temple spiders on its rope bridge (#1417), one pack before the jump, counted as ordinary enemies", () => {
    for (const level of levels) {
      const on = level.enemies.filter((w) => w.bridge)
      expect(on.map((w) => w.type), level.id).toEqual(level.id === 'level8' ? ['templeSpider'] : [])
      // The bridge itself is the `ropeBridge` mechanic (biomes/jungle/mechanics/ropeBridge.ts): a level with a bridge wave lists it.
      expect(!!level.mechanics?.ropeBridge, level.id).toBe(on.length > 0)
    }
    expect(computeMaxScore([{ type: 'templeSpider', count: 6, bridge: true }])).toBe(6 * SCORE_VALUES.templeSpider)
  })

  it('asks for sand wakes only from a trackside wave of a type that draws one, so maxScore counts no bonus nobody can earn', () => {
    for (const level of levels) for (const wave of level.enemies) expect(wakesAllowed(wave), `${level.id} ${wave.type}`).toBe(true)
    expect(wakesAllowed({ type: 'scorpion', count: 5, wakes: 3 })).toBe(true)
    expect(wakesAllowed({ type: 'snowman', count: 5, wakes: 3 })).toBe(false)
    expect(wakesAllowed({ type: 'scorpion', count: 2, wakes: 1, darkFloor: true })).toBe(false)
    expect(wakesAllowed({ type: 'scorpion', count: 5, wakes: 1, formation: 'line' })).toBe(false)
  })

  it('has a score value for every enemy type', () => {
    const types: EnemyType[] = [
      'balloon', 'crow', 'scorpion', 'shark', 'jellyfish', 'flyingFish', 'snowman',
      'snowmanScout', 'snowmanBrute', 'emberWisp', 'lavaGolem', 'fireImp', 'infernalDrake', 'climber',
      'rat', 'dustBunny', 'lanternfly',
    ]
    for (const t of types) expect(Number.isInteger(SCORE_VALUES[t])).toBe(true)
  })

  it("scores the gym's pests (#515): a darting rat above a slow dust bunny, both small fry", () => {
    expect(SCORE_VALUES.rat).toBe(18)
    expect(SCORE_VALUES.dustBunny).toBe(12)
    expect(SCORE_VALUES.rat).toBeGreaterThan(SCORE_VALUES.dustBunny)
  })
})

describe('computeStars', () => {
  const thresholds: [number, number, number] = [0.25, 0.55, 0.85]

  it('awards 0-3 stars at the threshold boundaries', () => {
    expect(computeStars(0, 1000, thresholds)).toBe(0)
    expect(computeStars(249, 1000, thresholds)).toBe(0)
    expect(computeStars(250, 1000, thresholds)).toBe(1)
    expect(computeStars(549, 1000, thresholds)).toBe(1)
    expect(computeStars(550, 1000, thresholds)).toBe(2)
    expect(computeStars(849, 1000, thresholds)).toBe(2)
    expect(computeStars(850, 1000, thresholds)).toBe(3)
  })

  it('caps at 3 when combos push the score past maxScore', () => {
    expect(computeStars(4000, 1000, thresholds)).toBe(3)
  })

  it('returns 0 for a non-positive maxScore instead of dividing by zero', () => {
    expect(computeStars(100, 0, thresholds)).toBe(0)
  })

  it('a perfect run at the top multiplier earns 3 stars on every level', () => {
    for (const l of levels) {
      expect(computeStars(l.maxScore * TOP_MULTIPLIER, l.maxScore, l.starThresholds), l.id).toBe(3)
    }
  })

  // #1761, #2206: a stranger's first run, modelled from the level's waves: a share of every wave hit, the combo never past
  // x1, no boss part and no bonus. A fifth of the balloons hit pay the Barker's Call's double (any five balloons of a wave
  // are five colours, `balloonColour`), and a popped animal's loose balloons are hit as often (its bunch bonus only when
  // all of them are). A change to a roster or its points that leaves this player short of the first star fails here.
  const firstRunScore = (level: LevelConfig, hit: number) => level.enemies.reduce((n, w) => {
    const popped = w.count * hit
    if (w.type === 'balloon') return n + popped * SCORE_VALUES.balloon * (1 + (BARKER_CALL.multiplier - 1) / CALL_COLOURS)
    if (w.type !== 'balloonAnimal') return n + popped * SCORE_VALUES[w.type]
    const loose = popped * BALLOON_SPLIT.loose * hit * SCORE_VALUES.balloon * (1 + (BARKER_CALL.multiplier - 1) / CALL_COLOURS)
    return n + popped * SCORE_VALUES.balloonAnimal + loose + popped * hit ** BALLOON_SPLIT.loose * BALLOON_SPLIT.bunch
  }, 0)

  it.each(levels.map((l) => [l.id, l] as const))('%s: a first run that hits a quarter of every wave and never chains earns 1 star and points at 2', (_id, level) => {
    const score = shownScore(firstRunScore(level, 1 / 4))
    expect(runStars(score, level)).toBe(1)
    expect(runNextStar(score, level)?.stars).toBe(2)
    expect(runStars(0, level)).toBe(0)
  })

  // #2206: the ride review's final score over maxScore (`npm run review -- --level <id>`, seed 1337) for a weak player
  // (`--hits 1`) and the default one (3 hits a second). The weak one earns the first star with room to spare, the default one
  // the second and not the third. Re-measure and update the row when a level's roster or scoring moves.
  // Measured 24 Dec 2026 on main at 54d39c30, trick shots in (#2498); level 2 with #2509's crows; level 5 at #2511 on top of 1d9e38e3's
  // moved embers, whose Titan throws two more drakes and an ember and has a hit less on each vent; level 8 at #2562, its toucans out of the trees after #2507's Guardian
  // throwing more blocks; level 6 at #3209, its dust moved to where an upright phone looks; level 4 at #2512, snowmen off the Yeti's cliffs, again at #3149, two skuas fewer in two of its ridge's rings and four more in its cave, and at #3201, its skuas moved for the walrus and the cave; level 3 at
  // #2514, its Kraken's eye down to 5 shots with jellies in his grip; levels 2, 3 and 10 with the encore (#2686); levels 4, 5 and 6 likewise, and the champions of 4 and 5 (#2695); level 9 at #2694, its sky kept busy into the Fortress; level 7 at #2736 and, a bot for a drone and its champion nearer, at #3277, its phone sky likewise; level 3 again at #2655, its anglerfish, level 6, its chalk bag rat, and level 7, its street sweeper; level 9 again with its champion and encore (#2695); levels 7 and 8 with their encores (#2695), level 8 with its champion too; levels 2, 6 and 9 at #2862, waves moved into a phone's view; level 8 at #3019, snapjaws by its rails under the Guardian; level 3 at #3142, its last seconds before the Kraken kept busy on a phone; no other level's config moved.
  const REVIEWED: Record<string, { weak: number; default: number }> = {
    level1: { weak: 0.97, default: 3.1 },
    level2: { weak: 1.1, default: 3.25 },
    level3: { weak: 0.71, default: 2.85 },
    level4: { weak: 1.04, default: 3.24 },
    level5: { weak: 0.7, default: 3.48 },
    level6: { weak: 1.06, default: 3.5 },
    level7: { weak: 0.69, default: 3.04 },
    level8: { weak: 1.01, default: 3.18 },
    level9: { weak: 0.87, default: 3.39 },
    level10: { weak: 1.02, default: 3.1 },
  }
  const MARGIN = 1.1

  it.each(levels.map((l) => [l.id, l] as const))('%s: the reviewed weak player earns 1 star and the default player 2, each with margin', (id, level) => {
    const run = REVIEWED[id]
    expect(run, `${id} has no reviewed run`).toBeDefined()
    const [one, two, three] = level.starThresholds
    expect(one * MARGIN).toBeLessThanOrEqual(run.weak)
    expect(run.weak * MARGIN).toBeLessThanOrEqual(two)
    expect(two * MARGIN).toBeLessThanOrEqual(run.default)
    expect(run.default * MARGIN).toBeLessThanOrEqual(three)
  })
})

describe('runStars', () => {
  const level = { maxScore: 1000, starThresholds: [0.15, 0.55, 0.85] as [number, number, number] }

  it('scores the shown, rounded score: a fraction under a threshold that rounds onto it earns the star', () => {
    expect(shownScore(549.6)).toBe(550)
    expect(runStars(549.6, level)).toBe(2)
    expect(computeStars(549.6, level.maxScore, level.starThresholds)).toBe(1)
    expect(runStars(549.4, level)).toBe(1)
  })

  it('never shows a negative score', () => {
    expect(shownScore(-12.7)).toBe(0)
    expect(runStars(-12.7, level)).toBe(0)
  })
})

describe('runNextStar', () => {
  const level = { maxScore: 1000, starThresholds: [0.15, 0.55, 0.85] as [number, number, number] }

  it('asks for the star above the shown stars: 549.6 shows 2 stars, so the line asks for the third', () => {
    expect(runNextStar(549.6, level)).toEqual({ stars: 3, points: 300 })
    expect(runNextStar(549.4, level)).toEqual({ stars: 2, points: 1 })
    expect(runNextStar(849.6, level)).toBeNull()
  })

  it('agrees with runStars just under every threshold on every level', () => {
    for (const l of levels) {
      for (const t of l.starThresholds) {
        const score = Math.ceil(t * l.maxScore) - 0.4
        const stars = runStars(score, l)
        expect(runNextStar(score, l)?.stars ?? 4, `${l.id} @ ${score}`).toBe(stars + 1)
      }
    }
  })
})

describe('nextStar', () => {
  const t = [0.3, 0.6, 0.9] as const
  it('names the next star and the points to it', () => {
    expect(nextStar(0, 1000, t)).toEqual({ stars: 1, points: 300 })
    expect(nextStar(299.5, 1000, t)).toEqual({ stars: 1, points: 1 })
    expect(nextStar(300, 1000, t)).toEqual({ stars: 2, points: 300 })
    expect(nextStar(899, 1000, t)).toEqual({ stars: 3, points: 1 })
  })

  it('does not round a float threshold product like 0.55 × 100 up a point', () => {
    expect(nextStar(54, 100, [0.25, 0.55, 0.85])).toEqual({ stars: 2, points: 1 })
  })

  it('is null with all stars or no max score', () => {
    expect(nextStar(900, 1000, t)).toBeNull()
    expect(nextStar(10, 0, t)).toBeNull()
  })

  it('agrees with computeStars at every whole score on every level', () => {
    for (const l of levels) {
      // One assertion per level after the loop (scripts/vitestAssertionBudget.ts): the first score that disagrees.
      let wrong: number | null = null
      for (let score = 0; score <= l.maxScore && wrong === null; score++) {
        const earned = computeStars(score, l.maxScore, l.starThresholds)
        const next = nextStar(score, l.maxScore, l.starThresholds)
        const agrees = earned === 3
          ? next === null
          : next?.stars === earned + 1 &&
            computeStars(score + next.points, l.maxScore, l.starThresholds) === earned + 1 &&
            computeStars(score + next.points - 1, l.maxScore, l.starThresholds) === earned
        if (!agrees) wrong = score
      }
      expect(wrong, `${l.id}: nextStar disagrees with computeStars at this score`).toBeNull()
    }
  })
})

/**
 * Few enemies at the end of the last wave's window, up to the boss's arrival: level 2's crows over the city (#2509), level 3's fish out of the corkscrew (#2465), level 4's skuas round the helix and up the valley (#2564, #3201), level 5's
 * embers from the heaving lake (#2470), level 7's stragglers (#2259, #2736), level 8's small Vs
 * and snapjaws round the helix (#2289, from 34 s since #2328, #3019), level 10's rings onto the geode straight (#2469) and its fleeing bats (#2290).
 */
const LULL: Record<string, { from: number; count: number }> = {
  level3: { from: 35, count: 3 },
  level5: { from: 37, count: 8 },
  level4: { from: 34, count: 4 },
  level7: { from: 34, count: 4 },
  level1: { from: 34, count: 5 },
  level2: { from: 32, count: 3 },
  level8: { from: 34, count: 4 },
  level10: { from: 34, count: 5 },
}
function inLull(level: LevelConfig, wave: EnemyWave): boolean {
  const at = wave.spawnDelay ?? 0
  const lull = LULL[level.id]
  return !!lull && wave.count <= lull.count && at >= lull.from && at <= level.boss!.at
}

/** A wave that arrives during the boss's fight (`withWavesAt` in `configs/shared.ts`, #1059), or that only the Mine Wyrm's fight lets go, due before it for a Wyrm the geode calls early (#2563). */
function inFight(level: LevelConfig, wave: EnemyWave): boolean {
  return !!level.boss && ((wave.spawnDelay ?? 0) > level.boss.at || Object.values<string | undefined>(ROOST_POURS).includes(wave.releasedBy))
}
