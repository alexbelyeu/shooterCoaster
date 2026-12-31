import * as THREE from 'three'
import { createRng, hashString } from '@/utils/rng'
import { mergePainted, paintedAt as paint, type Paint } from '../../shared/paintedParts'
import { HALL, PIECES, PIT, blockRings, floorAt, footprint, piece, pieceAxes, type Panel, type PieceOf } from './blockout'
import { GYM_SCALE } from './scale'
import { BANNER_ART, BUILDING, COLUMN_HALF, EDGE_CHALK, FLOOR, GRIME, HEADWALL_FACE, HEADWALL_PAINT, HOLD_COLORS, MURALS, STRIP_LIGHTS, TREE_PAINT, VOLUME_COLORS, WALL_PAINT, WALL_STYLE, stripLightXs, stripLightY, wallColumns } from './config'
import { graffitiPiece, tag, type MuralShape } from './murals'
import { scatterOn, type ClimbSurface } from './holds'
import { buildTreeWood, treePanelSpecs } from './treeTrunk'
import { padLayout } from './floorPaths'
import { FACE, SEAM, SHELL, buildWallPanels, pushPanel, pushTri, wallSpec, type PanelInfo, type V3, type WallPanels } from './wallPanels'

/**
 * The Climbing Gym's hall, built from Alex's blockout (`blockout.ts`) in its metres and scaled once to the
 * world: every piece where he put it, in its own colours, plus the building round it (walls, roof trusses,
 * ducts, strip lights, maroon steel). Three merged meshes (painted solid, lights, glass) and the holds.
 */

const DEG = Math.PI / 180
const SLAB = 0.3

interface Parts {
  solid: THREE.BufferGeometry[]
  light: THREE.BufferGeometry[]
  glass: THREE.BufferGeometry[]
  climb: ClimbSurface[]
  /** Each climbing wall's own surface in `climb`, by its piece. */
  climbed: Map<string, ClimbSurface>
}

export interface HoldInstances {
  matrices: THREE.Matrix4[]
  colors: THREE.Color[]
}

/** The triangles of `positions` with a vertex whose `axis` is over `min`. */
function trianglesOver(positions: ArrayLike<number>, axis: number, min: number): number[] {
  const out: number[] = []
  for (let i = 0; i < positions.length; i += 9) {
    if (Math.max(positions[i + axis], positions[i + axis + 3], positions[i + axis + 6]) > min) for (let k = 0; k < 9; k++) out.push(positions[i + k])
  }
  return out
}

/** One hold, drawn at each of `HoldInstances.matrices`: an icosahedron without the eight faces sunk in its wall. */
export function holdGeometry(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(trianglesOver(new THREE.IcosahedronGeometry(1, 0).attributes.position.array, 2, 0.01), 3))
  g.computeVertexNormals()
  return g
}

export interface Hall {
  solid: THREE.BufferGeometry
  light: THREE.BufferGeometry
  glass: THREE.BufferGeometry
  holds: HoldInstances
}

/** A piece's frame: local x along it, z the way it faces, y up from its foot. */
function frame(p: { x: number; z: number; rot: number; base: number }, lift = 0): THREE.Matrix4 {
  return new THREE.Matrix4().makeRotationY(p.rot * DEG).setPosition(p.x, p.base + lift, p.z)
}

const IDENTITY = new THREE.Matrix4()

/** An axis-aligned box in a frame: along (x), up (y), facing (z). */
function box(minA: number, maxA: number, minY: number, maxY: number, minF: number, maxF: number): THREE.BufferGeometry {
  return new THREE.BoxGeometry(maxA - minA, maxY - minY, maxF - minF).translate((minA + maxA) / 2, (minY + maxY) / 2, (minF + maxF) / 2)
}

/** Panel tops, bottom to top, of a profile. */
function panelTops(profile: readonly Panel[]): number[] {
  let y = 0
  return profile.map((p) => (y += p.len * Math.cos(p.angle * DEG)))
}

function panelAt(tops: readonly number[], y: number): number {
  const i = tops.findIndex((top) => y < top)
  return i === -1 ? tops.length - 1 : i
}

/** Faces that look the way the piece faces (the climbing side) and aren't its top. */
function facingSide(facing: { x: number; z: number }) {
  return (nx: number, ny: number, nz: number) => nx * facing.x + nz * facing.z > 0.2 && ny < 0.6
}
const anySide = (_nx: number, ny: number) => ny < 0.6

const _g = new THREE.Color()
const _a = new THREE.Vector3()
const _b = new THREE.Vector3()
const GRIME_COLOURS = { chalk: new THREE.Color(GRIME.chalk), plywood: new THREE.Color(GRIME.plywood), primer: new THREE.Color(GRIME.primer) }

/** A panel's paint, grimed (#558): off its paint a little, maybe chalk-caked or patched, scuffed along the foot. */
function grime(base: THREE.ColorRepresentation, y: number, rng: () => number): THREE.Color {
  const c = new THREE.Color(base)
  const r = rng()
  if (r < 0.05) c.copy(GRIME_COLOURS.plywood)
  else if (r < 0.09) c.lerp(GRIME_COLOURS.primer, 0.7)
  c.multiplyScalar(0.84 + 0.16 * rng())
  if (rng() < 0.3) c.lerp(GRIME_COLOURS.chalk, 0.12 + 0.3 * rng())
  if (y < GRIME.scuffHeight) c.multiplyScalar(GRIME.scuff)
  return c
}

/**
 * A `buildWallPanels` face as painted geometry placed by `m`: each panel its `colour` grimed, its facets
 * shaded a touch apart, its seam `seam` (or its own colour darkened), the shell its foot panel's colour dimmed.
 */
function panelGeometry(wall: WallPanels, colour: (info: PanelInfo) => THREE.ColorRepresentation, seed: number, m: THREE.Matrix4, seam?: THREE.ColorRepresentation): THREE.BufferGeometry {
  const rng = createRng(seed)
  const panels = wall.panels.map((info) => grime(colour(info), info.y, rng))
  const seamColour = seam === undefined ? null : new THREE.Color(seam)
  const shell = (panels[0] ?? new THREE.Color(BUILDING.wall)).clone().multiplyScalar(GRIME.shell)
  const colors = new Float32Array(wall.positions.length)
  wall.part.forEach((part, t) => {
    const c = part === SHELL ? shell : panels[wall.panel[t]]
    if (part === FACE) _g.copy(c).multiplyScalar(0.94 + 0.06 * rng())
    else if (part === SEAM) {
      if (seamColour) _g.copy(seamColour)
      else _g.copy(c).multiplyScalar(GRIME.seam)
    }
    else _g.copy(c)
    for (let k = 0; k < 3; k++) _g.toArray(colors, t * 9 + k * 3)
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(wall.positions, 3))
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  g.computeVertexNormals()
  return g.applyMatrix4(m)
}

/** A sport or boulder wall: its profile broken into rugged panels in its bands (or its note's pattern). */
function climbingWall(p: PieceOf<'sport' | 'boulder'>, out: Parts): void {
  const style = WALL_STYLE[p.id] ?? {}
  const spec = wallSpec(p, style)
  const wall = buildWallPanels(spec)
  const tops = panelTops(p.profile)
  const bands = WALL_PAINT[p.id] ?? [p.color ?? BUILDING.wall]
  const band = (i: number) => bands[Math.min(bands.length - 1, i)]
  const colour = (info: PanelInfo): THREE.ColorRepresentation => {
    if (style.pattern === 'wave') return band(panelAt(tops, info.y + 2 * Math.sin(info.along * 0.45)))
    // The Shield: its middle bands in yellow and black triangles.
    if (style.pattern === 'triangles' && info.row > 0 && info.row < bands.length - 1) return (info.col + Math.max(0, info.half)) % 2 ? bands[1] : bands[2]
    return band(info.row)
  }
  const g = panelGeometry(wall, colour, spec.seed, frame(p), style.seam)
  out.solid.push(g)
  const boulder = p.kind === 'boulder'
  const surface: ClimbSurface = { positions: g.attributes.position.array, accept: facingSide(pieceAxes(p.rot).facing), density: boulder ? 0.9 : 0.6, volumes: boulder ? 0.05 : 0.012 }
  out.climb.push(surface)
  out.climbed.set(p.id, surface)
}

/** Triangle soup → geometry, each triangle wound so its normal agrees with its `hint`. */
class Soup {
  readonly pos: number[] = []
  tri(a: V3, b: V3, c: V3, hint: V3): void {
    pushTri(this.pos, a, b, c, hint)
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.computeVertexNormals()
    return g
  }
}

/** A block's sheets, about this wide and high (blockout metres). */
const PLY = 1.2

/** Cuts from 0 to 1 into sheets over `length` m, the inner ones moved a little so no two rows line up. */
function sheetCuts(length: number, rng: () => number): number[] {
  const n = Math.max(1, Math.round(length / PLY))
  return Array.from({ length: n + 1 }, (_, i) => (i === 0 || i === n ? i / n : (i + (rng() - 0.5) * 0.5) / n))
}

const mix = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

/** The Flame and the Wave: the footprint lofted up the profile's bands, flaring out and pulling in, its sides and top in sheets (#3178). */
function block(p: PieceOf<'block'>, out: Parts): void {
  const seed = hashString(p.id)
  const rng = createRng(seed)
  const rings = blockRings(p.profile)
  const pts = rings.map((r) => footprint(p.w / 2 + r.f, p.d / 2 + r.f, p.chamfer).map(([x, z]): V3 => [x, r.y, z]))
  const wall: WallPanels = { positions: [], part: [], panel: [], panels: [] }
  /** A row of sheets between the edges `lo` and `hi`. */
  const sheets = (lo: [V3, V3], hi: [V3, V3], row: number) => {
    const normal = _n.set(...lo[1]).sub(_a.set(...lo[0])).cross(_a.set(...hi[0]).sub(_b.set(...lo[0]))).normalize()
    // The outline's middle is inside the block, so a side's normal points away from it, and the top's up.
    if (row === rings.length - 1 ? normal.y < 0 : normal.x * (lo[0][0] + lo[1][0]) + normal.z * (lo[0][2] + lo[1][2]) < 0) normal.negate()
    const hint = normal.toArray()
    const cuts = sheetCuts(Math.hypot(hi[1][0] - hi[0][0], hi[1][2] - hi[0][2]), rng)
    for (let i = 0; i + 1 < cuts.length; i++) {
      const corners = [mix(lo[0], lo[1], cuts[i]), mix(lo[0], lo[1], cuts[i + 1]), mix(hi[0], hi[1], cuts[i + 1]), mix(hi[0], hi[1], cuts[i])]
      pushPanel(wall, corners, hint, { along: (corners[0][0] + corners[2][0]) / 2, y: (corners[0][1] + corners[2][1]) / 2, row, col: i, half: -1 })
    }
  }
  for (let k = 0; k + 1 < pts.length; k++) {
    const rows = Math.max(1, Math.round(p.profile[k].len / PLY))
    for (let i = 0; i < pts[k].length; i++) {
      const j = (i + 1) % pts[k].length
      for (let r = 0; r < rows; r++) {
        const edge = (t: number): [V3, V3] => [mix(pts[k][i], pts[k + 1][i], t), mix(pts[k][j], pts[k + 1][j], t)]
        sheets(edge(r / rows), edge((r + 1) / rows), k)
      }
    }
  }
  // The top: strips across it, each from one long side's outline to the other's.
  const top = pts[pts.length - 1]
  const strips = Math.round((2 * top[2][2]) / PLY)
  const across = (x: V3, t: number): V3 => [x[0], x[1], x[2] * (1 - 2 * t)]
  for (let i = 1; i < 5; i++) {
    for (let r = 0; r < strips; r++) {
      sheets([across(top[i], r / strips), across(top[i + 1], r / strips)], [across(top[i], (r + 1) / strips), across(top[i + 1], (r + 1) / strips)], rings.length - 1)
    }
  }
  // Its halves along it (`color`, `color2`), each over its own base band (`colorB`, `colorB2`).
  const upper = [p.color, p.color2 ?? p.color]
  const lower = [p.colorB, p.colorB2 ?? p.colorB]
  const g = panelGeometry(wall, ({ along, row }) => (row === 0 ? lower : upper)[along < 0 ? 0 : 1] ?? BUILDING.wall, seed, frame(p))
  out.solid.push(g)
  out.climb.push({ positions: g.attributes.position.array, accept: anySide, density: 0.9, volumes: 0.04 })
}

/** The Arch: its front elevation (round-topped opening) extruded through its passage, flares included. */
function arch(p: PieceOf<'arch'>, out: Parts): void {
  const o = p.opening / 2
  const spring = p.openingHeight - o
  const shape = new THREE.Shape()
  shape.moveTo(-p.length / 2, 0)
  shape.lineTo(-o, 0)
  shape.lineTo(-o, spring)
  shape.absarc(0, spring, o, Math.PI, 0, true)
  shape.lineTo(o, 0)
  shape.lineTo(p.length / 2, 0)
  shape.lineTo(p.length / 2, p.height)
  shape.lineTo(-p.length / 2, p.height)
  const depth = p.d + 2 * p.flare
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 16 }).translate(0, 0, -depth / 2)
  // The opening's soffit and jambs in the white of its top band (#2077): in its blue they caught so little of the strip
  // lights that riding through it, the frame was black with holds floating in it.
  const g = paint(geo, (x, y, z) => ((Math.abs(z) < depth / 2 && Math.abs(x) <= o) || y > p.height - 1.2 ? '#f4f4f6' : y < 0.8 ? '#1d1d1f' : (p.color ?? BUILDING.wall)), frame(p))
  out.solid.push(g)
  out.climb.push({ positions: g.attributes.position.array, accept: anySide, density: 0.7, volumes: 0.05 })
}

const BARK = { groove: new THREE.Color(TREE_PAINT.groove), ridge: new THREE.Color(TREE_PAINT.ridge) }

/** The Tree's wood as painted geometry: bark from groove to ridge, chalked where it's climbed, muddy at its roots. */
function woodGeometry(p: PieceOf<'tree'>, m: THREE.Matrix4): THREE.BufferGeometry {
  const wood = buildTreeWood(p)
  const rng = createRng(5193)
  const pos = wood.positions
  const colors = new Float32Array(pos.length)
  wood.tone.forEach((tone, t) => {
    const y = (pos[t * 9 + 1] + pos[t * 9 + 4] + pos[t * 9 + 7]) / 3
    _g.copy(BARK.groove).lerp(BARK.ridge, tone).multiplyScalar(0.85 + 0.15 * rng())
    if (y > 0.8 && y < p.caveHeight && rng() < 0.25) _g.lerp(GRIME_COLOURS.chalk, 0.2 + 0.3 * rng())
    if (y < 0.4) _g.multiplyScalar(GRIME.scuff)
    for (let k = 0; k < 3; k++) _g.toArray(colors, t * 9 + k * 3)
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  g.computeVertexNormals()
  return g.applyMatrix4(m)
}

/**
 * The Tree (#519): a solid barked trunk standing proud of the back wall (the gap between them, `TREE_GAP`), limbs roofing the
 * two caves, branches framing the headwall; the caves' back wall and the headwall in white panels with green
 * outlines.
 */
function tree(p: PieceOf<'tree'>, out: Parts): void {
  const m = frame(p)
  const specs = treePanelSpecs(p)
  const headFrame = m.clone().multiply(new THREE.Matrix4().makeTranslation(...specs.headAt))
  const topBand = p.height - p.caveHeight - 2
  const panel = p.color ?? TREE_PAINT.panel
  const parts = [
    panelGeometry(buildWallPanels(specs.caves), () => panel, specs.caves.seed, m, TREE_PAINT.outline),
    panelGeometry(buildWallPanels(specs.head), (info) => (info.y > topBand ? TREE_PAINT.top : panel), specs.head.seed, headFrame, TREE_PAINT.outline),
    woodGeometry(p, m),
  ]
  const accept = facingSide(pieceAxes(p.rot).facing)
  for (const g of parts) {
    out.solid.push(g)
    // The limbs' undersides are climbed too.
    out.climb.push({ positions: g.attributes.position.array, accept: (nx, ny, nz) => accept(nx, ny, nz) || ny < -0.7, density: 0.6, volumes: 0.02 })
  }
}

/** The Starr: an 8-point faceted star, yellow and black halves per point, raised to its hub; it leans with the wall's panel. */
function star(p: PieceOf<'star'>, out: Parts): void {
  const yellow = new Soup()
  const black = new Soup()
  const step = Math.PI / p.points
  const at = (r: number, a: number, z = 0): V3 => [r * Math.cos(a), r * Math.sin(a), z]
  const centre: V3 = [0, 0, p.depth]
  const front: V3 = [0, 0, 1]
  for (let k = 0; k < p.points; k++) {
    const a = Math.PI / 2 + 2 * k * step
    yellow.tri(centre, at(p.inner, a - step), at(p.radius, a), front)
    black.tri(centre, at(p.radius, a), at(p.inner, a + step), front)
  }
  const wall = piece<'sport' | 'boulder'>('sport', 'w-starr')
  const lean = wall.profile[1].angle * DEG
  // A hand's width proud of the wall, so its tips never sink into the panel.
  const m = frame(p).multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.15)).multiply(new THREE.Matrix4().makeRotationX(lean))
  out.solid.push(
    paint(yellow.geometry(), p.colorA, m),
    paint(black.geometry(), p.colorB, m),
    paint(new THREE.CylinderGeometry(0.9, 0.9, 0.3, 16).rotateX(Math.PI / 2).translate(0, 0, p.depth), '#2a2d30', m),
  )
}

/** The Training Area's cave roof (`blockout.json`). */
const TRAINING_ROOF = 'ewsmmqw'

function slab(p: PieceOf<'floor'>, out: Parts): void {
  // A floor at the main floor's level is the terrain itself.
  if (p.base <= 0) return
  // The Training Area's roof is its cave's (#2077): bouldering on its underside, white like its walls, so in the cave's
  // dark it glows with holds instead of hanging over the car as a black void.
  const cave = p.id === TRAINING_ROOF
  const color = cave ? '#e3e6ee' : p.id === 'floor-glassgym' ? '#2d2f33' : p.id.startsWith('roof') ? BUILDING.ceiling : BUILDING.concrete
  const g = paint(box(-p.w / 2, p.w / 2, -SLAB, 0, -p.d / 2, p.d / 2), color, frame(p))
  out.solid.push(g)
  if (cave) out.climb.push({ positions: g.attributes.position.array, accept: (_x, ny) => ny < -0.7, density: 0.6, volumes: 0.03 })
}

/** Mats in ~2.5 m tiles over a black underlay that shows as the seams; rope zones black with a red edge stripe. */
function pad(p: { id: string; x: number; z: number; rot: number; base: number; w: number; d: number; thick: number; color?: string }, out: Parts): void {
  const m = frame(p)
  if (p.id.startsWith('rz-')) {
    const s = 0.25
    out.solid.push(paint(box(-p.w / 2, p.w / 2, 0, 0.1, -p.d / 2, p.d / 2), BUILDING.rail, m))
    out.solid.push(paint(box(-p.w / 2 + s, p.w / 2 - s, 0, 0.15, -p.d / 2 + s, p.d / 2 - s), BUILDING.ropeZone, m))
    return
  }
  if (p.thick < 0.1) {
    out.solid.push(paint(box(-p.w / 2, p.w / 2, 0, 0.08, -p.d / 2, p.d / 2), p.color ?? BUILDING.concrete, m))
    return
  }
  // The walkways (#668) cut the mats back to floor level, so a path runs between mat edges, never over them.
  const { base, tiles } = padLayout(p)
  for (const r of base) out.solid.push(paint(box(r.minX, r.maxX, 0, p.thick - 0.06, r.minZ, r.maxZ), FLOOR.seam, m))
  const rng = createRng(hashString(p.id))
  for (const tile of tiles) {
    // Each mat a shade off its neighbours: some newer, some scuffed and dulled.
    _g.set(p.color ?? FLOOR.mat).multiplyScalar(1 - FLOOR.shade * rng())
    for (const r of tile) out.solid.push(paint(box(r.minX, r.maxX, 0, p.thick, r.minZ, r.maxZ), _g, m))
  }
}

/** A climbing crash pad folded in half, used as a bench (#668): two layers in its colour, the black foam showing in the crease, the fold rounded at one end, two carry straps over the top. */
function crashPad(p: PieceOf<'prop'>, out: Parts): void {
  const m = frame(p)
  const r = p.h / 2
  const end = p.w / 2 - r
  const colour = p.color ?? FLOOR.mat
  out.solid.push(paint(box(-p.w / 2, end, 0, r - 0.025, -p.d / 2, p.d / 2), colour, m))
  out.solid.push(paint(box(-p.w / 2, end, r + 0.025, p.h, -p.d / 2, p.d / 2), colour, m))
  out.solid.push(paint(box(-p.w / 2 + 0.03, end, r - 0.03, r + 0.03, -p.d / 2 + 0.03, p.d / 2 - 0.03), FLOOR.seam, m))
  out.solid.push(paint(new THREE.CylinderGeometry(r, r, p.d, 12, 1, false, 0, Math.PI).rotateX(Math.PI / 2).translate(end, r, 0), colour, m))
  for (const a of [-p.w / 4, p.w / 8]) out.solid.push(paint(box(a - 0.05, a + 0.05, p.h, p.h + 0.015, -p.d / 2 - 0.015, p.d / 2 + 0.015), FLOOR.seam, m))
}

function prop(p: PieceOf<'prop'>, out: Parts): void {
  const m = frame(p)
  if (p.id.startsWith('p-pitblock')) {
    crashPad(p, out)
    return
  }
  out.solid.push(paint(box(-p.w / 2, p.w / 2, 0, p.h, -p.d / 2, p.d / 2), p.color ?? BUILDING.wall, m))
}

/** Window rows: high ones are daylight (lights), the glass gym room is real glass, low ones are the doors. */
function windows(p: PieceOf<'windows'>, out: Parts): void {
  const m = frame(p)
  const spacing = p.length / p.count
  if (p.id === 'win-glassgym') {
    out.glass.push(paint(box(-p.length / 2, p.length / 2, 0, p.h, -0.03, 0.03), BUILDING.glass, m))
    for (let i = 0; i <= p.count; i++) {
      const a = -p.length / 2 + i * spacing
      out.solid.push(paint(box(a - 0.08, a + 0.08, 0, p.h, -0.1, 0.1), BUILDING.steel, m))
    }
    out.solid.push(paint(box(-p.length / 2, p.length / 2, -0.1, 0.1, -0.1, 0.12), BUILDING.steel, m))
    return
  }
  const daylight = p.base >= 10
  for (let i = 0; i < p.count; i++) {
    const c = -p.length / 2 + spacing * (i + 0.5)
    const pane = box(c - p.winW / 2, c + p.winW / 2, 0, p.h, 0.06, 0.12)
    if (daylight) out.light.push(paint(pane, BUILDING.daylight, m))
    else out.solid.push(paint(pane, BUILDING.doorGlass, m))
    out.solid.push(paint(box(c - p.winW / 2 - 0.1, c + p.winW / 2 + 0.1, -0.1, p.h + 0.1, 0.03, 0.09), daylight ? BUILDING.steel : '#1d1d1f', m))
  }
}

/** Auto belay: the device at the top, its webbing down the wall, the black CLIP IN flag on the floor. */
function autobelay(p: PieceOf<'autobelay'>, out: Parts): void {
  const m = frame(p)
  const floor = floorAt(p.x, p.z) - p.base
  out.solid.push(paint(box(-0.25, 0.25, -0.25, 0.25, 0, 0.4), '#2b2d31', m))
  out.solid.push(paint(box(-0.04, 0.04, floor + 1.4, -0.2, 0.18, 0.22), '#3a7bd5', m))
  const flag = new THREE.Shape([new THREE.Vector2(-0.6, 0), new THREE.Vector2(0.6, 0), new THREE.Vector2(0, 1.3)])
  out.solid.push(paint(new THREE.ExtrudeGeometry(flag, { depth: 0.06, bevelEnabled: false }).translate(0, floor, 0.3), '#141416', m))
}

/** The stairs down into the pit, red railings both sides. */
function stairs(p: PieceOf<'stairs'>, out: Parts): void {
  const m = frame(p)
  const bottom = PIT.floorY - p.base
  for (let i = 0; i < p.steps; i++) {
    out.solid.push(paint(box(-p.w / 2, p.w / 2, bottom, -(i + 1) * p.rise, i * p.run, (i + 1) * p.run), '#6d7178', m))
  }
  const run = p.steps * p.run
  const drop = p.steps * p.rise
  const slope = Math.atan2(drop, run)
  const length = Math.hypot(run, drop)
  for (const side of [-1, 1]) {
    const a = side * (p.w / 2 + 0.05)
    const rail = new THREE.BoxGeometry(0.08, 0.08, length).rotateX(slope).translate(a, 1 - drop / 2, run / 2)
    out.solid.push(paint(rail, BUILDING.rail, m))
    for (const f of [0.1, run / 2, run - 0.1]) {
      const y = -(f / run) * drop
      out.solid.push(paint(box(a - 0.04, a + 0.04, y - 0.2, y + 1, f - 0.04, f + 0.04), BUILDING.rail, m))
    }
  }
}

/** The pit's edge on the main floor: a concrete face and a red railing, open at the stairs. */
function pitEdge(out: Parts): void {
  const stairsPiece = piece('stairs', 'stairs-starr')
  const x = PIT.maxX
  out.solid.push(paint(box(x, x + HALL.w / 128, PIT.floorY, 0, PIT.minZ, PIT.maxZ), BUILDING.concrete, IDENTITY))
  const gap = [stairsPiece.z - stairsPiece.w / 2 - 0.1, stairsPiece.z + stairsPiece.w / 2 + 0.1]
  for (const [z0, z1] of [[PIT.minZ + 0.5, gap[0]], [gap[1], PIT.maxZ - 0.5]]) {
    out.solid.push(paint(box(x + 0.1, x + 0.18, 0.98, 1.06, z0, z1), BUILDING.rail, IDENTITY))
    for (let z = z0; z <= z1 + 1e-6; z += (z1 - z0) / Math.ceil((z1 - z0) / 2)) {
      out.solid.push(paint(box(x + 0.1, x + 0.18, 0, 1, z - 0.04, z + 0.04), BUILDING.rail, IDENTITY))
    }
  }
  // The pit's grey mats, wall to wall ("Grey mats", the pit's note).
  pad({ id: 'pad-pit', x: (PIT.minX + PIT.maxX) / 2, z: (PIT.minZ + PIT.maxZ) / 2, rot: 0, base: PIT.floorY, w: PIT.maxX - PIT.minX, d: PIT.maxZ - PIT.minZ, thick: PIT.mats }, out)
}

const STEEL = new THREE.Color(BUILDING.steel)
const RUST = new THREE.Color(GRIME.rust)
const _c = new THREE.Color()

/** Steel, rusting in patches: a seed hashed from each face's centre picks how much. */
const rustySteel: Paint = (x, y, z) => {
  const h = createRng(hashString(`${x.toFixed(2)},${y.toFixed(2)},${z.toFixed(2)}`))()
  return _c.copy(STEEL).lerp(RUST, h < 0.4 ? 0.25 + h : 0.1 * h)
}

/** A wall's mural shapes as flat geometry stacked off it, placed by `m` (the wall's frame, at the rect's foot centre). */
function mural(shapes: readonly MuralShape[], m: THREE.Matrix4, out: THREE.BufferGeometry[]): void {
  for (const s of shapes) {
    const shape = new THREE.Shape(s.points.map(([x, y]) => new THREE.Vector2(x, y)))
    out.push(paint(new THREE.ShapeGeometry(shape).translate(0, 0, 0.12 + 0.1 * s.layer), s.colour, m))
  }
}

/** An axis-aligned box in blockout x / y / z. */
function hallBox(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: THREE.ColorRepresentation, out: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = paint(box(x0, x1, y0, y1, z0, z1), color, IDENTITY)
  out.push(g)
  return g
}

/** The building: white walls (open to the Training Area and the glass gym room), roof, trusses, ducts, strip lights, maroon steel, murals. */
function building(out: Parts): void {
  const { w: W, d: D, h: H } = HALL
  const t = 0.5
  const low = PIT.floorY
  const training = piece('floor', TRAINING_ROOF)
  const tx0 = training.x - training.w / 2
  const tx1 = training.x + training.w / 2
  const tz0 = training.z - training.d / 2
  const cubbies = piece('prop', 'p-cubbies')
  const glass = piece('windows', 'win-glassgym')
  const gx0 = glass.x - glass.length / 2
  const gx1 = glass.x + glass.length / 2
  const gy0 = glass.base
  const gy1 = glass.base + glass.h
  const wall = BUILDING.wall
  // East wall, open under the Training Area's roof.
  hallBox(-t, tx0, low, H, -t, 0, wall, out.solid)
  // Over the cave's mouth, holds on its face into the hall up to the windows (#2141): the car runs at it into the cave,
  // and it filled a third of the frame bare.
  const sill = piece('windows', 'win-training').base
  const head = hallBox(tx0, tx1, training.base, sill, -t, 0, wall, out.solid)
  hallBox(tx0, tx1, sill, H, -t, 0, wall, out.solid)
  out.climb.push({ positions: head.attributes.position.array, accept: (_x, _y, nz) => nz > 0.7, density: 0.6, volumes: 0.012 })
  hallBox(tx1, W + t, low, H, -t, 0, wall, out.solid)
  // The Training Area annex's own walls round its cave.
  hallBox(tx0 - t, tx0, 0, training.base, tz0 - t, 0, wall, out.solid)
  hallBox(tx1, tx1 + t, 0, training.base, tz0 - t, 0, wall, out.solid)
  hallBox(tx0, tx1, 0, training.base, tz0 - t, tz0, wall, out.solid)
  // West wall, open to the glass gym room.
  hallBox(-t, gx0, low, H, D, D + t, wall, out.solid)
  hallBox(gx0, gx1, low, gy0, D, D + t, wall, out.solid)
  hallBox(gx0, gx1, gy1, H, D, D + t, wall, out.solid)
  hallBox(gx1, W + t, low, H, D, D + t, wall, out.solid)
  // The glass gym room behind it: walls, a few machines, its light.
  const room = piece('floor', 'floor-glassgym')
  const rz1 = room.z + room.d / 2
  hallBox(gx0 - t, gx0, gy0, gy1, D, rz1, '#c9ccd0', out.solid)
  hallBox(gx1, gx1 + t, gy0, gy1, D, rz1, '#c9ccd0', out.solid)
  hallBox(gx0, gx1, gy0, gy1, rz1, rz1 + t, '#c9ccd0', out.solid)
  for (const [x, z, w, d, h] of [[59, 46, 2, 0.9, 1.5], [63, 46.5, 2.4, 1, 1.2], [67.5, 44, 1.2, 2.2, 2.2]]) {
    hallBox(x - w / 2, x + w / 2, gy0, gy0 + h, z - d / 2, z + d / 2, '#3a3d42', out.solid)
  }
  hallBox(gx0 + 1, gx1 - 1, room.base + 4 - 0.4, room.base + 4 - 0.3, room.z - 0.2, room.z + 0.2, BUILDING.strip, out.light)
  // North and south end walls, and the roof.
  hallBox(-t, 0, low, H, 0, D, wall, out.solid)
  hallBox(W, W + t, low, H, 0, D, wall, out.solid)
  hallBox(-t, W + t, H, H + t, -t, D + t, BUILDING.ceiling, out.solid)
  // Roof trusses across the hall every 8 m: chords, posts and diagonals.
  const bottom = H - 4.5
  const top = H - 0.6
  for (let x = 4; x < W; x += 8) {
    out.solid.push(paint(box(x - 0.15, x + 0.15, bottom, bottom + 0.3, 0, D), rustySteel, IDENTITY))
    out.solid.push(paint(box(x - 0.15, x + 0.15, top - 0.3, top, 0, D), rustySteel, IDENTITY))
    for (let z = 0; z <= D; z += 5) out.solid.push(paint(box(x - 0.08, x + 0.08, bottom, top, z - 0.08, z + 0.08), rustySteel, IDENTITY))
    for (let z = 0; z < D; z += 5) {
      const rise = top - bottom
      const len = Math.hypot(5, rise)
      const tilt = Math.atan2(rise, 5) * ((z / 5) % 2 === 0 ? 1 : -1)
      out.solid.push(paint(new THREE.BoxGeometry(0.12, 0.12, len).rotateX(-tilt).translate(x, (bottom + top) / 2, z + 2.5), rustySteel, IDENTITY))
    }
  }
  // Maroon steel: columns up the long walls and a ring beam under the roof.
  const columns = wallColumns()
  for (const x of columns.east) hallBox(x - COLUMN_HALF, x + COLUMN_HALF, 0, H, 0, 0.5, BUILDING.beam, out.solid)
  for (const x of columns.west) hallBox(x - COLUMN_HALF, x + COLUMN_HALF, 0, H, D - 0.5, D, BUILDING.beam, out.solid)
  const ring = H - 5.2
  hallBox(0, W, ring, ring + 0.6, 0, 0.4, BUILDING.beam, out.solid)
  hallBox(0, W, ring, ring + 0.6, D - 0.4, D, BUILDING.beam, out.solid)
  hallBox(0, 0.4, ring, ring + 0.6, 0, D, BUILDING.beam, out.solid)
  hallBox(W - 0.4, W, ring, ring + 0.6, 0, D, BUILDING.beam, out.solid)
  // Silver ducts along the hall, and the strip-light fixtures under the trusses, between them (#593: pools, not a flat fill).
  for (const z of [12, 28]) {
    out.solid.push(paint(new THREE.CylinderGeometry(0.6, 0.6, W - 2, 16).rotateZ(Math.PI / 2).translate(W / 2, H - 3, z), BUILDING.duct, IDENTITY))
  }
  const half = STRIP_LIGHTS.length / 2
  for (const z of STRIP_LIGHTS.rows) {
    for (const x of stripLightXs) {
      hallBox(x - half, x + half, stripLightY - 0.1, stripLightY + 0.1, z - 0.15, z + 0.15, BUILDING.strip, out.light)
      hallBox(x - half - 0.1, x + half + 0.1, stripLightY + 0.1, stripLightY + 0.2, z - 0.25, z + 0.25, BUILDING.steel, out.solid)
    }
  }
  // Banners: flat colour panels low on the walls (the cubbies' climbing photos, the comp banners, the eagle by the Arch wall).
  const banners: [number, number, number, number, number, number, string][] = [
    [cubbies.x - cubbies.w / 2, cubbies.x - 0.1, 2.8, 7.5, 0.02, 0.1, '#2f6db5'],
    [cubbies.x + 0.1, cubbies.x + cubbies.w / 2, 2.8, 7.5, 0.02, 0.1, '#d9822b'],
    [tx0 + 0.5, training.x - 0.2, training.base + 0.6, training.base + 3, 0.02, 0.1, '#b3262d'],
    [training.x + 0.2, tx1 - 0.5, training.base + 0.6, training.base + 3, 0.02, 0.1, '#2448a8'],
    [W - 0.1, W - 0.02, 3.5, 8, 33.6, 35.6, '#6b4a2e'],
  ]
  for (const [x0, x1, y0, y1, z0, z1, c] of banners) hallBox(x0, x1, y0, y1, z0, z1, c, out.solid)
  // Street pieces and tags high on the walls (#593).
  for (const p of MURALS.pieces) mural(graffitiPiece(p.seed, p.w, p.h, p.style), frame(p), out.solid)
  for (const g of MURALS.tags) mural(tag(g.seed, g.w, g.h, g.colour), frame(g), out.solid)
}

/** A flat run of triangle panels painted in diagonal bands, its face at `m`'s z 0. */
function paintedPanels(id: string, length: number, height: number, m: THREE.Matrix4, accept: ClimbSurface['accept'], seam: THREE.ColorRepresentation, out: Parts): void {
  const seed = hashString(id)
  const wall = buildWallPanels({ length, profile: [{ len: height, angle: 0 }], back: 0.25, seed, bottom: true, triangles: 0.8 })
  const g = panelGeometry(wall, (i) => HEADWALL_PAINT[Math.floor((i.along + length + i.y) / 3 + Math.max(0, i.half)) % HEADWALL_PAINT.length], seed, m, seam)
  out.solid.push(g)
  out.climb.push({ positions: g.attributes.position.array, accept, density: 0.5, volumes: 0 })
}

/** What the car passes over the top of Alaska and the Shield, 25–31 s (#2296). */
function wallTop(out: Parts): void {
  const { d: D, h: H } = HALL
  const face = D - HEADWALL_FACE
  paintedPanels('headwall', 40, H - 18, frame({ x: 20.5, z: face, rot: 180, base: 17.6 }), facingSide({ x: 0, z: -1 }), EDGE_CHALK, out)
  paintedPanels('roof-climb', 43.5, 13.2, new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(22.25, H - 0.25, 26), (_x, y) => y < -0.6, GRIME.primer, out)
  for (const x of [3.5, 9.5, 14, 19.5, 27, 31]) hallBox(x - 0.015, x + 0.015, 17.6, H - 0.4, face - 0.12, face - 0.09, HOLD_COLORS[Math.floor(x) % 5], out.solid)
  // Painted piers between the north windows.
  const win = piece('windows', 'win-starr')
  const pitch = win.length / win.count
  for (let i = 1; i < win.count; i++) {
    const z = win.z - win.length / 2 + i * pitch
    const pier = hallBox(0, 0.1, 12.6, 20.6, z - 1, z + 1, HEADWALL_PAINT[2 + (i % 4)], out.solid)
    out.climb.push({ positions: pier.attributes.position.array, accept: (nx) => nx > 0.7, density: 0.8, volumes: 0 })
  }
  // The sign stands clear of the ring beam, its letters running along −z as the hall reads them.
  const px = 0.34
  const top = 22.94
  hallBox(0.45, 0.5, top - 7 * px, top, 34 - 27 * px, 34, '#1d1d1f', out.solid)
  BANNER_ART.forEach((row, j) => {
    for (const run of row.matchAll(/#+/g)) {
      const z = 34 - (run.index + 1) * px
      hallBox(0.5, 0.56, top - (j + 2) * px, top - (j + 1) * px, z - run[0].length * px, z, '#f2c230', out.light)
    }
  })
  // These pass an arm's length off the car, where a wall's own density leaves a panel bare (#2732).
  const north = out.climbed.get('w-alaska-n')!
  out.climb.push({ ...north, positions: trianglesOver(north.positions, 1, 14), density: 5, volumes: 0 })
  const south = out.climbed.get('w-alaska-s')!
  out.climb.push({ ...south, accept: (nx) => nx < -0.9, density: 2.5, volumes: 0 })
  for (let y = 6; y < 17; y += 1.8) hallBox(32.95, 32.99, y, y + 0.12, 39.6 - Math.min(2.7, (y - 4) * Math.tan(20 * DEG)), 39.4, HOLD_COLORS[Math.floor(y) % 6], out.solid)
  const shield = out.climbed.get('w-shield')!
  out.climb.push({ ...shield, positions: trianglesOver(shield.positions, 0, 12), density: 1.5, volumes: 0 })
}

const toWorld = new THREE.Matrix4().makeTranslation((-HALL.w / 2) * GYM_SCALE, 0, (-HALL.d / 2) * GYM_SCALE).multiply(new THREE.Matrix4().makeScale(GYM_SCALE, GYM_SCALE, GYM_SCALE))

const merge = (list: THREE.BufferGeometry[]) => mergePainted(list).applyMatrix4(toWorld)

const _q = new THREE.Quaternion()
const _r = new THREE.Quaternion()
const _n = new THREE.Vector3()
const _z = new THREE.Vector3(0, 0, 1)
const _p = new THREE.Vector3()
const _s = new THREE.Vector3()

function instances(surfaces: readonly ClimbSurface[], key: 'density' | 'volumes', seed: number, size: [number, number], colors: readonly string[]): HoldInstances {
  const out: HoldInstances = { matrices: [], colors: [] }
  surfaces.forEach((s, i) => {
    for (const h of scatterOn(s.positions, s.accept, s[key], seed + i * 101)) {
      const r = size[0] + h.pick * (size[1] - size[0])
      _q.setFromUnitVectors(_z, _n.set(h.nx, h.ny, h.nz)).multiply(_r.setFromAxisAngle(_z, h.roll))
      _p.set(h.x, h.y, h.z).applyMatrix4(toWorld)
      out.matrices.push(new THREE.Matrix4().compose(_p, _q, _s.set(r, r * 0.8, r * 0.5).multiplyScalar(GYM_SCALE)))
      out.colors.push(new THREE.Color(colors[Math.floor(((h.pick * 7919) % 1) * colors.length)]))
    }
  })
  return out
}

/** Build the whole hall in world units (call once per level mount; the caller disposes the geometries). */
export function buildHall(): Hall {
  const out: Parts = { solid: [], light: [], glass: [], climb: [], climbed: new Map() }
  for (const p of PIECES) {
    switch (p.kind) {
      case 'sport':
      case 'boulder':
        climbingWall(p, out)
        break
      case 'block':
        block(p, out)
        break
      case 'arch':
        arch(p, out)
        break
      case 'tree':
        tree(p, out)
        break
      case 'star':
        star(p, out)
        break
      case 'floor':
        slab(p, out)
        break
      case 'pad':
        pad(p, out)
        break
      case 'prop':
        prop(p, out)
        break
      case 'windows':
        windows(p, out)
        break
      case 'autobelay':
        autobelay(p, out)
        break
      case 'stairs':
        stairs(p, out)
        break
      case 'pit':
        pitEdge(out)
        break
    }
  }
  building(out)
  wallTop(out)
  const holds = instances(out.climb, 'density', 5170, [0.12, 0.3], HOLD_COLORS)
  // The volumes go into the walls' mesh (one draw call less than their own instances, #544).
  const volumes = instances(out.climb, 'volumes', 5171, [0.5, 1.1], VOLUME_COLORS)
  const fromWorld = toWorld.clone().invert()
  const volume = new THREE.ConeGeometry(1, 1, 4).rotateX(Math.PI / 2).translate(0, 0, 0.5)
  volumes.matrices.forEach((m, i) => out.solid.push(paint(volume.clone(), volumes.colors[i], fromWorld.clone().multiply(m))))
  volume.dispose()
  const solid = merge(out.solid)
  // Face normals: the solid is flat-shaded and reads its sky light per vertex (`grimeShader` `hallEnvVertex`).
  solid.computeVertexNormals()
  return { solid, light: merge(out.light), glass: merge(out.glass), holds }
}
