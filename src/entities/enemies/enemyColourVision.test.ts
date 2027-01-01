import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { BiomeType, EnemyType } from '@/types/level'
import { ENEMY_PLACEMENT } from '@/entities/spawning/enemyPlacement'
import { ATMOSPHERES } from '@/levels/environments/atmosphere'
import { NIGHT_ATMOSPHERES } from '@/levels/environments/nightPreset'
import { LAWN_NIGHT } from '@/levels/environments/shared/lawn'
import type { ColorRamp } from '@/levels/environments/shared/types'
import { COLOR_RAMP as THEME_PARK_RAMP } from '@/levels/environments/biomes/themePark/config'
import { COLOR_RAMP as DESERT_RAMP } from '@/levels/environments/biomes/desert/config'
import { COLOR_RAMP as OCEAN_RAMP } from '@/levels/environments/biomes/ocean/config'
import { COLOR_RAMP as ARCTIC_RAMP } from '@/levels/environments/biomes/arctic/config'
import { COLOR_RAMP as VOLCANIC_RAMP } from '@/levels/environments/biomes/volcanic/config'
import { COLOR_RAMP as GYM_RAMP, WALL_PAINT } from '@/levels/environments/biomes/gym/config'
import { COLOR_RAMP as CITY_RAMP } from '@/levels/environments/biomes/city/config'
import { COLOR_RAMP as JUNGLE_RAMP } from '@/levels/environments/biomes/jungle/config'
import { COLOR_RAMP as SKY_RAMP } from '@/levels/environments/biomes/sky/config'
import { HALL_COLORS, COLOR_RAMP as MINE_RAMP } from '@/levels/environments/biomes/mine/config'
import { WATER_COLOURS } from '@/levels/environments/shared/waterSurface'
import * as shared from './SharedEnemyAssets'
import * as balloon from './balloonAssets'
import * as birds from './birdEnemyAssets'
import * as desert from './desertEnemyAssets'
import * as ocean from './oceanEnemyAssets'
import * as arctic from './arcticEnemyAssets'
import * as inferno from './infernoEnemyAssets'
import * as gym from './gymEnemyAssets'
import * as city from './cityEnemyAssets'
import * as jungle from './jungleEnemyAssets'
import * as sky from './skyEnemyAssets'
import * as mine from './mineEnemyAssets'
import * as palette from './enemyPalette'
import * as gymPalette from './gymPalette'
import { RIM_LIFT, type RimUniforms } from './enemyRim'
import { HUNT_GLOW } from './huntTint.hot'

const P = { ...palette, ...gymPalette }
const A = { ...shared, ...balloon, ...birds, ...desert, ...ocean, ...arctic, ...inferno, ...gym, ...city, ...jungle, ...sky, ...mine }
import {
  MIN_DELTA_E, MIN_DELTA_E_PROTAN, bestContrast, deltaE, glowColour, hexToLinear, linearToHex, linearToOklab, type Vision,
} from './colourVision'

// Colour-blind safety of the enemies' palettes (#838): each enemy against what it is seen against, each gym target
// against the climbers beside it and the golden balloon against the plain ones, under deuteranopia (held to
// `MIN_DELTA_E`) and protanopia (`MIN_DELTA_E_PROTAN`). Material colours, read from the shared assets themselves, so a
// repaint is checked the moment it lands; the allowance for lighting is in the threshold (colourVision.ts).

type Paint = string | number | THREE.Color | THREE.Material
const hex = (c: Paint): number => {
  if (typeof c === 'number') return c
  if (typeof c === 'string') return new THREE.Color(c).getHex()
  if (c instanceof THREE.Color) return c.getHex()
  const m = c as THREE.MeshPhongMaterial
  return m.emissive && m.emissiveIntensity > 0 ? glowColour(m.color.getHex(), m.emissive.getHex(), m.emissiveIntensity) : m.color.getHex()
}

/**
 * The rim's silhouette band: the colour where the surface turns half away from the eye (N·V = 0.5, the outer
 * quarter of a sphere's disc), `colour + rim × intensity × 0.5^power` (enemyRim.ts). It is what picks an enemy out
 * of a backdrop as dark as itself.
 */
function rimBand(colour: number, mat: THREE.Material): number[] {
  const rim = mat.userData.rim as RimUniforms | undefined
  if (!rim) return []
  return [glowColour(colour, rim.uRimColor.value.getHex(), rim.uRimIntensity.value * 0.5 ** rim.uRimPower.value)]
}

/** An enemy as the player reads it: the colours that cover a real part of its silhouette, and their rim bands. */
interface Read { id: string; type: EnemyType; biome: BiomeType; reads: number[] }
function enemy(id: string, type: EnemyType, biome: BiomeType, rim: THREE.Material | null, ...paints: Paint[]): Read {
  const reads: number[] = []
  for (const p of paints) {
    const c = hex(p)
    reads.push(c)
    const from = rim ?? (p instanceof THREE.Material ? p : null)
    if (from) reads.push(...rimBand(c, from))
  }
  return { id, type, biome, reads }
}

/**
 * The Ember Wisp has no paint, only glow: its core's emissive ramp at the cool flank (heat 0: ember × 0.8) and the
 * body (heat 0.5: flame × 1.2), with its rim, and the additive ribbons' root (× 1.15) and tip (infernoEnemyAssets.ts).
 */
const emberWisp = (): Read => {
  const core = enemy('emberWisp', 'emberWisp', 'volcanic', A.EMBER_WISP_CORE_MAT,
    glowColour(0, hex(P.WISP_EMBER), 0.8), glowColour(0, hex(P.WISP_FLAME), 1.2))
  core.reads.push(glowColour(0, hex(P.WISP_RIBBON_ROOT), 1.15), hex(P.WISP_RIBBON_TIP))
  return core
}

const ENEMIES: Read[] = [
  ...P.BALLOON_COLORS.map((c, i) => enemy(`balloon ${c}`, 'balloon', 'themePark', A.BALLOON_BODY_MATS[i], c)),
  ...P.BALLOON_COLORS.map((c, i) => enemy(`balloonAnimal ${c}`, 'balloonAnimal', 'themePark', A.BALLOON_BODY_MATS[i], c)),
  enemy('goldenBalloon', 'balloon', 'themePark', null, A.GOLDEN_BODY_MAT),
  enemy('crow', 'crow', 'desert', A.BIRD_FEATHER_MAT, P.CROW_BODY, P.CROW_SHEEN),
  enemy('toucan', 'toucan', 'jungle', A.BIRD_FEATHER_MAT, P.TOUCAN_BODY, P.TOUCAN_BIB, P.TOUCAN_BILL),
  enemy('snapjaw', 'snapjaw', 'jungle', A.SNAPJAW_MAT, P.SNAPJAW_MOUTH, P.SNAPJAW_LIP, P.SNAPJAW_TOOTH),
  enemy('templeSpider', 'templeSpider', 'jungle', A.TEMPLE_SPIDER_MAT, P.TEMPLE_SPIDER_BODY, P.TEMPLE_SPIDER_BAND),
  enemy('skua', 'skua', 'arctic', A.BIRD_FEATHER_MAT, P.SKUA_BODY, P.SKUA_FLASH),
  enemy('scorpion', 'scorpion', 'desert', A.SCORPION_SHELL_MAT, P.SCORPION_BODY_COLOR, P.SCORPION_PINCER_COLOR, P.SCORPION_LEG_COLOR),
  ...P.JELLY_COLORS.map((c, i) => enemy(`jellyfish ${c}`, 'jellyfish', 'ocean', null, A.JELLY_CHARGE_MATS[0][i], glowColour(hex(c), hex(c), 1.5))),
  enemy('shark', 'shark', 'ocean', A.SHARK_MAT, P.SHARK_TOP, P.SHARK_BELLY),
  enemy('flyingFish', 'flyingFish', 'ocean', A.FFISH_MAT, P.FFISH_BACK, P.FFISH_BODY, P.FFISH_BELLY, P.FFISH_FIN_EDGE),
  enemy('snowman', 'snowman', 'arctic', A.SNOWMAN_MAT, glowColour(hex(P.SNOW_WHITE), hex(P.SNOW_LIFT), P.SNOW_LIFT_INTENSITY), P.SNOW_SCARF, P.SNOW_HAT, P.SNOW_CARROT),
  enemy('snowmanBrute', 'snowmanBrute', 'arctic', A.SNOWMAN_MAT, glowColour(hex(P.SNOW_WHITE), hex(P.SNOW_LIFT), P.SNOW_LIFT_INTENSITY), P.SNOW_SCARF, P.SNOW_HAT, P.SNOW_HAT_BAND),
  enemy('snowmanScout', 'snowmanScout', 'arctic', A.SNOWMAN_MAT, glowColour(hex(P.SNOW_WHITE), hex(P.SNOW_LIFT), P.SNOW_LIFT_INTENSITY), P.SNOW_SCARF, P.SNOW_BEANIE, P.SNOW_CARROT),
  emberWisp(),
  enemy('fireImp', 'fireImp', 'volcanic', A.FIRE_IMP_MAT, P.IMP_ORANGE, P.IMP_DARK),
  enemy('lavaGolem', 'lavaGolem', 'volcanic', A.LAVA_GOLEM_MAT, ...P.OBSIDIAN, P.LAVA, P.LAVA_HOT),
  enemy('infernalDrake', 'infernalDrake', 'volcanic', A.DRAKE_MAT, P.DRAKE_CHARCOAL, P.DRAKE_MEMBRANE, P.DRAKE_GLOW),
  enemy('rat', 'rat', 'gym', A.RAT_PAINTS[0], P.RAT_FUR, P.RAT_BELLY),
  enemy('dustBunny', 'dustBunny', 'gym', A.DUST_BUNNY_PAINTS[0], P.DUST_GREY, P.DUST_CHALK),
  enemy('lanternfly', 'lanternfly', 'gym', A.LANTERNFLY_MAT, P.LANTERNFLY_FOREWING, P.LANTERNFLY_RED, P.LANTERNFLY_BODY),
  enemy('kiteRaider', 'kiteRaider', 'sky', A.KITE_MAT, P.KITE_SAIL, P.KITE_COAT),
  enemy('bat', 'bat', 'mine', A.BAT_MAT, P.BAT_FUR, P.BAT_WING, glowColour(0, hex(P.BAT_EYE), 2)),
  enemy('ghostLantern', 'ghostLantern', 'mine', A.GHOST_MAT, P.GHOST_IRON, glowColour(0, hex(P.GHOST_GLOW), 1.5), P.GHOST_GLOW),
  enemy('skeletonMiner', 'skeletonMiner', 'mine', A.MINER_MAT, P.MINER_BONE, P.MINER_HELMET, glowColour(0, hex(P.MINER_LAMP), 2)),
  enemy('stormPuff', 'stormPuff', 'sky', A.PUFF_MAT, P.PUFF_BODY, P.PUFF_BELLY, A.PUFF_BOLT_MAT),
  enemy('skyManta', 'skyManta', 'sky', A.MANTA_MAT, P.MANTA_BACK, P.MANTA_BELLY, P.MANTA_EDGE),
  enemy('hoverDrone', 'hoverDrone', 'city', A.DRONE_MAT, P.DRONE_BODY, P.DRONE_DOME, glowColour(0, hex(P.DRONE_GLOW), 1.8)),
  enemy('billboardBot', 'billboardBot', 'city', A.BOT_MAT, P.DRONE_BODY, glowColour(0, hex(P.BOT_FACE), 1.8)),
  enemy('repairDrone', 'repairDrone', 'city', A.REPAIR_MAT, P.REPAIR_BODY, glowColour(0, hex(P.REPAIR_GLOW), 1.8)),
]

const RAMPS: Record<BiomeType, ColorRamp> = {
  themePark: THEME_PARK_RAMP, desert: DESERT_RAMP, ocean: OCEAN_RAMP,
  arctic: ARCTIC_RAMP, volcanic: VOLCANIC_RAMP, gym: GYM_RAMP, city: CITY_RAMP, jungle: JUNGLE_RAMP, sky: SKY_RAMP, mine: MINE_RAMP,
}

/**
 * What an enemy is seen against, by where it lives (`ENEMY_PLACEMENT`): the sky (zenith, and the horizon, which is
 * the fog) always; the terrain ramp and cliffs for air and ground enemies; the sea for sea enemies (they float in a
 * band of open water, not over the islands); the hall's floor and painted walls for everything in the gym.
 */
function backdrop(e: Read): { name: string; colour: number }[] {
  const { sky, dusk } = ATMOSPHERES[e.biome]
  const out = [{ name: 'zenith', colour: sky.zenith }, { name: 'horizon', colour: sky.horizon }]
  // A run that ends in a dusk (level 2's haboob, #1363) is half fought against its sky.
  if (dusk) out.push({ name: 'dusk zenith', colour: dusk.sky.zenith }, { name: 'dusk horizon', colour: dusk.sky.horizon })
  if (ENEMY_PLACEMENT[e.type].surface === 'water') {
    for (const [name, c] of Object.entries(WATER_COLOURS)) out.push({ name: `water ${name}`, colour: c })
    return out
  }
  RAMPS[e.biome].stops.forEach((s, i) => out.push({ name: `ground ${i}`, colour: s.color.getHex() }))
  out.push({ name: 'cliff', colour: RAMPS[e.biome].cliffColor.getHex() })
  if (e.biome === 'gym') for (const [wall, paints] of Object.entries(WALL_PAINT)) paints.forEach((p) => out.push({ name: wall, colour: hex(p) }))
  return out
}

/** The worst pair of an enemy against its backdrop under `vision`. */
function worstAgainstBackdrop(e: Read, vision: Vision) {
  let worst = { against: '', d: Infinity }
  for (const b of backdrop(e)) {
    const d = bestContrast(e.reads, b.colour, vision)
    if (d < worst.d) worst = { against: b.name, d }
  }
  return worst
}

const fmt = (c: number) => `#${c.toString(16).padStart(6, '0')}`

function failures(vision: Vision, min: number): string[] {
  const out: string[] = []
  for (const e of ENEMIES) {
    const w = worstAgainstBackdrop(e, vision)
    if (w.d < min) out.push(`${e.id} vs ${e.biome} ${w.against}: ${w.d.toFixed(3)}`)
  }
  // Golden balloon vs every plain balloon: the bonus target has to stand out from the crowd it hides in.
  const golden = hex(A.GOLDEN_BODY_MAT)
  for (const c of P.BALLOON_COLORS) {
    const d = deltaE(golden, hex(c), vision)
    if (d < min) out.push(`goldenBalloon vs balloon ${c}: ${d.toFixed(3)}`)
  }
  // Each gym target's body vs the climbers' main colours (shirt and trousers: most of a climber), pairwise.
  const climber = { shirt: hex(P.CLIMBER_SHIRT), trousers: hex(P.CLIMBER_TROUSERS) }
  const targets = { rat: hex(P.RAT_FUR), dustBunny: hex(P.DUST_GREY), lanternfly: hex(P.LANTERNFLY_FOREWING) }
  for (const [t, tc] of Object.entries(targets)) {
    for (const [part, bc] of Object.entries(climber)) {
      const d = deltaE(tc, bc, vision)
      if (d < min) out.push(`${t} ${fmt(tc)} vs climber ${part} ${fmt(bc)}: ${d.toFixed(3)}`)
    }
  }
  // The ghost lantern's green glow vs what shares the mine's dark with it (#1338): the bats' embers and the crystals' cyan.
  const ghost = glowColour(0, hex(P.GHOST_GLOW), 1.5)
  const beside = { 'bat wing': hex(P.BAT_WING), 'bat eye': glowColour(0, hex(P.BAT_EYE), 2), 'crystal cyan': HALL_COLORS.crystalCyan }
  for (const [name, c] of Object.entries(beside)) {
    const d = deltaE(ghost, c, vision)
    if (d < min) out.push(`ghostLantern ${fmt(ghost)} vs ${name} ${fmt(c)}: ${d.toFixed(3)}`)
  }
  return out
}

/** A balloon after dark by its own light alone (#3014): the moon and the lamps only add to it. */
const LANTERNS = P.BALLOON_COLORS.map((c, i) => {
  const body = glowColour(0, hex(c), balloon.LANTERN_GLOW)
  return { name: P.BALLOON_COLOR_NAMES[i], body, reads: [body, ...rimBand(body, balloon.BALLOON_BODY_MATS[i])] }
})

describe('a pest hunting a climber (#3210)', () => {
  const { color, emissive } = gym.RAT_PAINTS[1]
  const pack = { rat: P.RAT_FUR, dustBunny: P.DUST_GREY, lanternfly: P.LANTERNFLY_FOREWING }
  it.each(Object.entries(pack))('%s: stands apart from its pack and from the climbers, on the beat and off it', (_, paint) => {
    for (const glow of Object.values(HUNT_GLOW)) {
      const hunter = glowColour(new THREE.Color(paint).multiply(color).getHex(), emissive.getHex(), glow)
      for (const other of [paint, P.CLIMBER_SHIRT, P.CLIMBER_TROUSERS]) {
        expect(deltaE(hunter, hex(other), 'deuteranopia')).toBeGreaterThan(MIN_DELTA_E)
        expect(deltaE(hunter, hex(other), 'protanopia')).toBeGreaterThan(MIN_DELTA_E_PROTAN)
      }
    }
  })
})

describe('the balloons by night (#3014)', () => {
  const { sky } = NIGHT_ATMOSPHERES.themePark!
  const lawn = THEME_PARK_RAMP.stops.map((s) => s.color.clone().multiplyScalar(LAWN_NIGHT).getHex())

  it.each([
    ['normal', MIN_DELTA_E], ['deuteranopia', MIN_DELTA_E], ['protanopia', MIN_DELTA_E_PROTAN],
  ] as const)('stand out from the night sky and the dark lawn (%s)', (vision, min) => {
    const failed = LANTERNS.flatMap(({ name, reads }) => [sky.zenith, sky.horizon, ...lawn]
      .map((c) => ({ c, d: bestContrast(reads, c, vision) }))
      .filter(({ d }) => d < min)
      .map(({ c, d }) => `${name} vs ${fmt(c)}: ${d.toFixed(3)}`))
    expect(failed).toEqual([])
  })

  it('keep the colours the showman calls apart', () => {
    LANTERNS.forEach((a, i) => LANTERNS.slice(i + 1).forEach((b) => {
      expect(deltaE(a.body, b.body), `${a.name} vs ${b.name}`).toBeGreaterThan(MIN_DELTA_E)
    }))
  })

  it("keep their rim as thin as by day: the night's lift would whiten them", () => {
    for (const m of balloon.BALLOON_BODY_MATS) expect((m.userData.rim as RimUniforms).uRimLift).not.toBe(RIM_LIFT)
  })
})

/** A feather after dark by the moon alone, as `FEATHER_LIGHT_APPLY` draws it; `share` is what its side and its distance leave of the light. */
function moonlitFeather(paint: string, birdMoon: number, share: number): number {
  const { colour, wash, own } = birds.FEATHER_MOON
  const lit = (moon: number, feather: number) => (moon * wash + own * Math.sqrt(feather) * (1 - 0.5 * feather)) * birdMoon * share
  const [r, g, b] = hexToLinear(hex(paint))
  return linearToHex([lit(colour.r, r), lit(colour.g, g), lit(colour.b, b)])
}

/** A feather beside the car by day with no sun on it, as `FEATHER_LIGHT_APPLY` draws it; `share` is what its plane takes of the light. */
function shadedFeather(paint: string, shade: birds.FeatherShade, share: number): number {
  const lit = (w: number, feather: number) => (w + shade.w * feather * (1 - 0.8 * feather)) * share
  const [r, g, b] = hexToLinear(hex(paint))
  return linearToHex([lit(shade.x, r), lit(shade.y, g), lit(shade.z, b)])
}

const lightness = (c: number) => linearToOklab(hexToLinear(c))[0]

describe.each([
  ['crow', 'desert', [P.CROW_BODY, P.CROW_SHEEN]],
  ['skua', 'arctic', [P.SKUA_BODY, P.SKUA_FLASH]],
] as const)('the %s by night (#3074)', (_id, biome, paints) => {
  const night = NIGHT_ATMOSPHERES[biome]!
  const { under, near } = birds.FEATHER_MOON
  const at = (share: number) => paints.map((p) => moonlitFeather(p, night.birdMoon!, share))

  it.each([
    ['normal', MIN_DELTA_E], ['deuteranopia', MIN_DELTA_E], ['protanopia', MIN_DELTA_E_PROTAN],
  ] as const)('stands out from the night sky by its body, not its rim, and beside the car by the softer bar (%s)', (vision, min) => {
    const held = [[at(1), min], [at(under), min], [at(under * near), MIN_DELTA_E_PROTAN]] as const
    for (const [feathers, bar] of held) {
      for (const feather of feathers) {
        for (const c of [night.sky.zenith, night.sky.horizon]) {
          expect(deltaE(feather, c, vision), `${fmt(feather)} vs ${fmt(c)}`).toBeGreaterThan(bar)
        }
      }
    }
  })

  it('is no lamp: dimmer than the golden target', () => {
    for (const feather of at(1)) expect(lightness(feather)).toBeLessThan(lightness(hex(A.GOLDEN_BODY_MAT)))
  })
})

describe.each([
  ['crow', 'desert', P.CROW_BODY, desert.CROW_SHADE],
  ['skua', 'arctic', P.SKUA_BODY, arctic.SKUA_SHADE],
] as const)('the %s in its own shade by day (#3271)', (id, biome, paint, shade) => {
  const shaded = [1, birds.FEATHER_SHADE_UNDER].map((share) => shadedFeather(paint, shade, share))

  it('is no black cut-out: lighter than black, its lit planes apart from those turned away', () => {
    const [lit, away] = shaded.map(lightness)
    expect(away).toBeGreaterThan(0.15)
    expect(lit - away).toBeGreaterThan(0.04)
  })

  it.each([
    ['normal', MIN_DELTA_E], ['deuteranopia', MIN_DELTA_E], ['protanopia', MIN_DELTA_E_PROTAN],
  ] as const)('still stands out from its sky and ground (%s)', (vision, min) => {
    for (const feather of shaded) {
      const worst = worstAgainstBackdrop(enemy(id, id, biome, birds.BIRD_FEATHER_MAT, feather), vision)
      expect(worst.d, `${fmt(feather)} vs ${worst.against}`).toBeGreaterThan(min)
    }
  })
})

describe('enemy palettes under colour-vision deficiency (#838)', () => {
  it('checks every enemy type (a new one adds its read colours to enemyPalette.ts and to ENEMIES here)', () => {
    const checked = new Set(ENEMIES.map((e) => e.type))
    // The climber is a bystander: it is checked against the gym targets beside it, not against the backdrop.
    const missing = (Object.keys(ENEMY_PLACEMENT) as EnemyType[]).filter((t) => t !== 'climber' && !checked.has(t))
    expect(missing).toEqual([])
  })

  it(`every pair keeps ΔE_OK ≥ ${MIN_DELTA_E} under deuteranopia`, () => {
    expect(failures('deuteranopia', MIN_DELTA_E)).toEqual([])
  })

  it(`every pair keeps ΔE_OK ≥ ${MIN_DELTA_E_PROTAN} under protanopia`, () => {
    expect(failures('protanopia', MIN_DELTA_E_PROTAN)).toEqual([])
  })

  it('and in normal vision', () => {
    expect(failures('normal', MIN_DELTA_E)).toEqual([])
  })
})
