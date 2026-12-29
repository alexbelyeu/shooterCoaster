import type { World } from '@/levels/environments/worlds'
import { worldMechanics } from '@/levels/levelMechanics'
import { themePark } from '.'
import BarkerBoard from '@/ui/hud/BarkerBoard'
import Balloon from '@/entities/enemies/Balloon'
import BalloonAnimal from '@/entities/enemies/BalloonAnimal'
import { BALLOON_WARMUP } from '@/entities/enemies/balloonAssets'
import GoldenBlimp from '@/entities/bosses/GoldenBlimp'
import TowCarrier from '@/entities/bosses/TowCarrier'
import { BLIMP_WARMUP } from '@/entities/bosses/blimpAssets'
import Fireworks from '@/effects/Fireworks'
import MirrorMaze from '@/track/MirrorMaze'
import TitleFireworks from './TitleFireworks'
import { ambience } from './ambience'
import { gun } from './gun'
import { car } from './car'
import { station } from './station'
import { miss } from './miss'
import { trick } from './trick'
import { scenery } from './scenery'
import { nightSight } from './nightSight'
import { champion } from './champion'
import { rareSight } from './rareSight'
import { scores } from './scores'
import { showstopper } from '@/effects/worldDeathStyles/themePark'

/** The themePark world's chunk (#862): its biome, the enemies its levels spawn, its boss, the blimp that carries the car over level 1's tow without it and the Hall of Mirrors' maze. */
export const world: World = {
  showstopper,
  gun,
  car,
  station,
  miss,
  trick,
  barkerBoard: BarkerBoard,
  scenery,
  nightSight,
  rareSight,
  champion,
  biome: themePark,
  enemies: { balloon: Balloon, balloonAnimal: BalloonAnimal },
  bosses: { goldenBlimp: GoldenBlimp },
  towCarrier: TowCarrier,
  warmup: [...BALLOON_WARMUP, ...BLIMP_WARMUP],
  ambience,
  scores,
  MirrorMaze,
  Fireworks,
  TitleFireworks,
  // Its levels' mechanics (#1726): every `mechanics/<id>.ts`, so a new one needs no line here.
  mechanics: worldMechanics(import.meta.glob(['./mechanics/*.ts', '!./mechanics/*.test.ts'], { import: 'mechanic', eager: true })),
}
