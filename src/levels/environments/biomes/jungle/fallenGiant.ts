/** The fallen giant (#3004), pure: the greatest of the trees lies along the cut to the temple, and the rails run under its belly between its roots. */
import type { ArcTable } from '@/track/arcLength'
import type { HeightFunction } from '@/utils/terrainNoise'
import { createRng } from '@/utils/rng'
import { FALLEN_GIANT } from './config'
import { besideRails, type Prop, type Vec3, type VineGate } from './jungleLayout'
import type { StranglerFig } from './stranglerFig'

const JOINTS = 6
/** The feet of its roots, then of its boughs: how far along the trunk (0 its roots), how far off the rails, and how thick. */
const LEGS = [[0, -88, 14], [0.06, 86, 14], [0.92, -58, 11], [0.97, 62, 11]] as const
/** Broken roots standing up: across and up from the trunk's middle. */
const STUBS = [[-90, 6], [-70, 48], [-32, 74], [12, 88], [48, 66], [84, 28]] as const
const LEAVES = 26

export interface FallenGiant extends Pick<StranglerFig, 'leaves'>, Pick<VineGate, 'strands'> {
  /** The trunk's joints, root to break, and its radius at each. */
  trunk: [Vec3, number][]
  /** Each from the trunk out to its end, and its radius at the trunk. */
  roots: [Vec3, Vec3, number][]
}

export function fallenGiant(track: ArcTable, groundFn: HeightFunction): FallenGiant {
  const rng = createRng(3004)
  const from = FALLEN_GIANT.from
  const to = FALLEN_GIANT.to
  const belly = FALLEN_GIANT.belly
  const radius = FALLEN_GIANT.radius
  const askew = FALLEN_GIANT.askew
  const thick = (u: number) => radius[0] + (radius[1] - radius[0]) * u
  const middle = (u: number) => ({ side: askew * (2 * u - 1), up: belly + thick(u) })
  /** A point `across` and `up` from the trunk's middle, `u` of the way along it. */
  const at = (u: number, across: number, up: number): Vec3 => besideRails(track, from + (to - from) * u, middle(u).side + across, middle(u).up + up)

  const trunk = Array.from({ length: JOINTS }, (_, k): [Vec3, number] => [at(k / (JOINTS - 1), 0, 0), thick(k / (JOINTS - 1))])
  const roots: FallenGiant['roots'] = []
  for (const [u, side, thickness] of LEGS) {
    const hip = at(u, Math.sign(side) * thick(u) * 0.7, -4)
    const foot = besideRails(track, from + (to - from) * u, side)
    roots.push([hip, { ...foot, y: groundFn(foot.x, foot.z) - 12 }, thickness])
  }
  for (const [across, up] of STUBS) roots.push([at(0.03, across * 0.3, up * 0.3), at(-0.08, across, up), 17])

  const strands: FallenGiant['strands'] = []
  const leaves: Prop[] = []
  for (let k = 0; k < LEAVES; k++) {
    const u = 0.06 + (0.92 * k) / LEAVES
    const side = k % 2 ? 1 : -1
    const scale = 16 + rng() * 14
    leaves.push({ ...at(u, side * thick(u) * (0.75 + rng() * 0.3), 8 + rng() * 26), yaw: rng() * Math.PI * 2, scale })
    const top = at(u, side * thick(u) * 0.85, -thick(u) * 0.5)
    strands.push([top, { ...top, y: top.y - 10 - rng() * 16 }])
  }
  return { trunk, roots, strands, leaves }
}
