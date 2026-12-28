import { createRng } from '@/utils/rng'
import type { Tower } from './cityLayout'

/**
 * What each tower is built of (#2855), pure and seeded: boxes, every one inside the tower's own footprint and height, so
 * what the ride, the drones and the intro's tour clear by the plan (`cityLayout.ts`) they clear on screen.
 */

/** A wall's material and window pattern: the index of the facade's tables (`cityShaders.ts`). */
export const FACADE = { stone: 0, concrete: 1, brick: 2, glass: 3 } as const
/** What a box is, added to its facade: a wall has windows, trim (ledges, piers, roof huts) none, a lantern is all light. */
export const PART = { wall: 0, trim: 4, lantern: 8 } as const
/** A window's cell on each facade, as `FACADE`, and half its pane in cells: strips two storeys tall, bands, pairs, a curtain wall. */
export const BAYS = [[6.5, 26, 0.3, 0.43], [4.2, 13, 0.43, 0.27], [7, 13, 0.27, 0.29], [3.9, 13, 0.44, 0.42]] as const
export const STOREY = 13
/** How far below its lowest ground a tower's base sits: its storeys count from there. */
export const SINK = 4

/** A box of a tower, centred on (x, z): `y` its foot and `top` its roof over the street, turned by `yaw`. */
export interface Mass {
  x: number
  z: number
  w: number
  d: number
  y: number
  top: number
  /** `FACADE` + `PART`. */
  look: number
  yaw: number
}

/** How far a wall stands back behind its piers and ledges, and a brick one behind its fire escapes. */
const REVEAL = 3
const BRICK_REVEAL = 5
const BALCONY = 5

/** The boxes of `t`, as many as its `detail` asks for; the hero tower's tiers are plain stone shafts. */
export function massesOf(t: Tower): Mass[] {
  const masses: Mass[] = []
  const rng = createRng(Math.abs(Math.round(t.x * 31 + t.z * 17)))
  const { w, d, h, detail, signTop = 0 } = t
  const near = detail === 'full'
  const box = (look: number, bw: number, bd: number, y: number, top: number, x = 0, z = 0, yaw = 0) => {
    masses.push({ x: t.x + x, z: t.z + z, w: bw, d: bd, y, top, look, yaw })
  }
  const [stone, concrete, brick, glass] = [0, 1, 2, 3].map((facade) => facade + PART.trim)
  /** Lines up the wall every `pitch`, on the window grid (which counts from the city's middle), each a box right through the tower. */
  const piers = (s: number, y: number, top: number, pitch: number) => {
    for (const [at, size, across] of [[t.x, w * s, 0], [t.z, d * s, 1]]) {
      for (let p = Math.ceil((at - size / 2 + 3) / pitch) * pitch - at; p < size / 2 - 3; p += pitch) {
        box(stone, across ? size * (w / d) : 2.5, across ? 2.5 : d * s, y, top, across ? 0 : p, across ? p : 0)
      }
    }
  }
  /** A wall from `y` to `top` with a cornice just under its roof line, at `s` of the tower's width. */
  const shaft = (facade: number, y: number, top: number, s = 1, inset = REVEAL) => {
    box(facade, w * s - 2 * inset, d * s - 2 * inset, y, top)
    if (near) box(facade + PART.trim, w * s, d * s, top - 7, top - 2)
  }

  if (detail === 'hero') {
    shaft(FACADE.stone, 0, h)
    box(stone, w, d, h - 7, h - 2)
    piers(1, 0, h - 7, 26)
    return masses
  }

  const r = rng()
  if (!detail) {
    box(Math.floor(r * 4), w, d, 0, h)
    return masses
  }

  // The roof leaves room under the tower's height for what stands on it, and is never far under a sign's top
  const top = Math.min(h - 12, Math.max(signTop, h - 28))
  const up = h - top
  const step = Math.max(0.55 * h, signTop + 4)
  if (h > 180 && step < 0.75 * h && r < 0.7) {
    // Stone, stepping back twice to a mast
    const steps = [0, step, step + 0.55 * (h - step), h - 12]
    for (let i = 0; i < 3; i++) {
      const s = 1 - 0.25 * i
      shaft(FACADE.stone, steps[i], steps[i + 1], s)
      if (near) piers(s, steps[i], steps[i + 1] - 6, 13)
    }
    box(stone, 5, 5, h - 12, h)
    return masses
  }
  if (h > 170 && r > 0.6) {
    // Glass with notched corners, a lit lantern for a crown
    box(FACADE.glass, w, d - 8, 0, top)
    box(FACADE.glass, w - 8, d, 0, top - 0.5)
    box(PART.lantern, w * 0.7, d * 0.7, top, h - 4)
    box(glass, w * 0.76, d * 0.76, h - 4, h)
    return masses
  }
  const isBrick = h < 170 ? r < 0.65 : r < 0.25
  const trim = isBrick ? brick : concrete
  // A stair hut on the roof, and by the ride two air handlers and a skylight
  box(trim, 0.24 * w, 0.2 * d, top, isBrick ? top + 0.6 * up : h, -0.24 * w, 0.2 * d)
  if (near) {
    for (const x of [0.1, 0.3]) box(concrete, 0.13 * w, 0.2 * d, top, top + 0.4 * up, x * w, 0.2 * d)
    box(PART.lantern, 0.2 * w, 0.16 * d, top, top + 2, -0.2 * w, -0.2 * d)
  }
  if (isBrick) {
    // Brick: a water tank on legs, eight-sided by the ride, and fire escapes down two faces
    shaft(FACADE.brick, 0, top, 1, BRICK_REVEAL)
    const size = Math.min(26, 0.3 * w)
    const tank = (bw: number, bd: number, y: number, to: number, turn = 0) => box(trim, bw, bd, top + y * up, top + to * up, 0.24 * w, -0.2 * d, (turn * Math.PI) / 4)
    for (let i = 0; i < (near ? 4 : 1); i++) tank(size, near ? size * 0.414 : size, 0.3, 0.85, i)
    tank(size * 0.6, size * 0.6, 0.85, 1)
    tank(size, 1.5, 0, 0.3, 1)
    tank(size, 1.5, 0, 0.3, 3)
  } else {
    // A concrete slab: balconies between its end walls
    box(FACADE.concrete, w - 1, d - 2 * BALCONY, 0, top)
    for (const s of [-1, 1]) box(FACADE.concrete, 8, d, 0, top + 2, s * (w / 2 - 4))
  }
  if (near) {
    // Balconies in two stacks, or a fire escape with its ladders, their fronts just behind the end walls' and the cornice's
    const wide = isBrick ? 19 : 0.36 * w
    const at = rng.range(-0.2, 0.2) * w
    for (let y = 2 * STOREY - SINK, i = 1; y < top - 12; y += STOREY, i = -i) {
      for (const x of isBrick ? [at] : [-0.23 * w, 0.23 * w]) {
        box(trim, wide, d - 1, y - 1, y + 0.5, x)
        box(trim, wide, d - 1, y + 4.5, y + 5.2, x)
      }
      if (isBrick) box(trim, 2, d - 2, y - STOREY, y, at + 6 * i)
    }
  }
  return masses
}

/** The boxes of `t` that cast its shade at sunrise (`sunShade.ts`): in its coarse map a ledge would shade the wall it juts from. */
export const wallsOf = (t: Tower): Mass[] => massesOf(t).filter((m) => m.look < PART.trim)
