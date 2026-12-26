import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { placeSound, sfx, type Placement, type SfxEngine } from '@/audio/sfx'
import type { KillSound } from '@/audio/sfxDesign'
import { MOVE_SECONDS, movePose, scenery, type Move, type MovePose } from '@/combat/scenery.hot'
import { levelSeconds } from '@/core/gameClock'
import type { DeathStyle } from '@/effects/deathStyles'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import { useGameStore } from '@/store/useGameStore'
import { prefersReducedMotion } from '@/ui/reducedMotion'
import { mergePainted, painted } from './paintedParts'
import { useDispose } from './useDispose'

/** Which of a piece's parts a box or cone is: fixed, moved by its hit, or standing in the moved one's place after it. */
type Part = 0 | 1 | 2
/** One block of a piece from its spot's middle: size, colour, middle, part, then a round one's sides and its top's share of its foot (0 sides: a box), and its turn. */
export type Block = readonly [w: number, h: number, d: number, color: string, x: number, y: number, z: number, part?: Part, sides?: number, top?: number, turn?: [x: number, y: number, z: number]]

/** One thing beside the rails that answers a shot. */
export interface SceneryPiece {
  at: readonly [x: number, y: number, z: number]
  yaw: number
  /** How near a bullet passes to hit it. */
  r: number
  move: Move
  /** The point its moving part turns about, from `at`: its middle by default; for a `drop` its +x end, or it swings up. */
  pivot?: readonly [x: number, y: number]
  /** One of the kill sounds, or its own. */
  sound: KillSound | ((s: SfxEngine, at: Placement | null) => void)
  puff?: DeathStyle
  blocks: readonly Block[]
}

export interface WorldScenery {
  pieces: readonly SceneryPiece[]
  /** Unlit, as a neon world's are. */
  glow?: boolean
  /** The colours that give their own light; every other block is then shaded (`carve`). */
  burning?: readonly string[]
  /** The light the world throws up at a shaded block's underside, linear rgb: none by default. */
  bounce?: readonly [r: number, g: number, b: number]
}

/** A shot goes on through to what is behind a piece, so `sight()` looks through it too. */
const SEE_THROUGH = { seeThrough: true }
const _v = new THREE.Vector3()
const _m = new THREE.Matrix4()
const _e = new THREE.Euler()
const _pose = {} as MovePose
const NO_BOUNCE = [0, 0, 0] as const

/** Paints light into an unlit block: from its piece's +x side and above, so front and back catch it alike, with the world's `bounce` on what looks down. */
function carve(g: THREE.BufferGeometry, [r, gr, b]: readonly [number, number, number]): void {
  g.computeVertexNormals()
  g.computeBoundingSphere()
  const { position: p, normal: n, color: c } = g.attributes
  const { center, radius } = g.boundingSphere!
  for (let i = 0; i < c.count; i++) {
    const across = ((p.getX(i) - center.x) * 0.5 + p.getY(i) - center.y) / radius
    const k = Math.max(0.2, 0.62 + 0.5 * n.getX(i) + 0.35 * n.getY(i) + 0.3 * across)
    const under = Math.max(0, -n.getY(i))
    c.setXYZ(i, c.getX(i) * k + under * r, c.getY(i) * k + under * gr, c.getZ(i) * k + under * b)
  }
}

/** A world's scenery that answers a shot (#2688), all in one mesh: a hit piece's vertices are rewritten where they lie, so a reaction adds no draw and no shader. */
export default function Scenery({ pieces, glow, burning, bounce = NO_BOUNCE }: WorldScenery) {
  const runId = useGameStore((s) => s.runId)
  const { geometry, material, moving, spots } = useMemo(() => {
    const parts: THREE.BufferGeometry[] = []
    const moving: { from: number; rest: Float32Array; piece: number; part: Part; frame: THREE.Matrix4 }[] = []
    let from = 0
    pieces.forEach(({ at, yaw, blocks, pivot: [px, py] = [0, 0] }, piece) => {
      const frame = new THREE.Matrix4().makeRotationY(yaw).setPosition(...at).multiply(_m.makeTranslation(px, py, 0))
      for (const [w, h, d, color, x, y, z, part = 0, sides, top, turn] of blocks) {
        const g = painted(sides ? new THREE.CylinderGeometry(top, 1, 1, sides) : new THREE.BoxGeometry(), color, [x - px, y - py, z], turn, [w, h, d])
        if (burning && !burning.includes(color)) carve(g, bounce)
        const position = g.attributes.position
        if (part) moving.push({ from, rest: Float32Array.from(position.array), piece, part, frame })
        g.applyMatrix4(frame)
        from += position.count
        parts.push(g)
      }
    })
    const geometry = mergePainted(parts)
    const position = geometry.attributes.position as THREE.BufferAttribute
    position.setUsage(THREE.DynamicDrawUsage)
    const spots = pieces.map(({ at: [x, y, z], r, sound, puff }) => {
      const at = new THREE.Vector3(x, y, z)
      const spot = {
        at, r, hitAt: -1, posed: NaN,
        onHit: () => {
          if (spot.hitAt >= 0) return
          spot.hitAt = levelSeconds()
          if (typeof sound === 'string') sfx().kill(0, sound, placeSound(at))
          else sound(sfx(), placeSound(at))
          if (puff) getExplosionPool()?.puff(at, puff, 1)
        },
      }
      return spot
    })
    const material = glow ? new THREE.MeshBasicMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true })
    return { geometry, material, moving, spots }
  }, [pieces, glow, burning, bounce])
  useDispose(geometry, material)

  useEffect(() => {
    for (const s of spots) s.hitAt = -1
    scenery.spots = spots
    return () => {
      scenery.spots = []
    }
  }, [spots, runId])

  useFrame(() => {
    const position = geometry.attributes.position as THREE.BufferAttribute
    const now = levelSeconds()
    const calm = prefersReducedMotion()
    for (let i = 0; i < moving.length; i++) {
      const { from, rest, piece, part, frame } = moving[i]
      const spot = spots[piece]
      const age = spot.hitAt < 0 ? -1 : Math.min(MOVE_SECONDS, now - spot.hitAt)
      if (spot.posed === age) continue
      if (i === moving.length - 1 || moving[i + 1].piece !== piece) spot.posed = age
      const pose = movePose(pieces[piece].move, age, _pose, calm)
      _m.makeRotationFromEuler(_e.set(pose.rx, pose.ry, pose.rz)).setPosition(pose.out, pose.up, 0).premultiply(frame)
      const shown = part === 1 ? pose.shown : age >= 0 && !pose.shown
      for (let k = 0; k < rest.length; k += 3) {
        _v.fromArray(rest, k).multiplyScalar(+shown).applyMatrix4(_m)
        position.setXYZ(from + k / 3, _v.x, _v.y, _v.z)
      }
      position.needsUpdate = true
    }
  })

  return <mesh geometry={geometry} material={material} frustumCulled={false} userData={SEE_THROUGH} />
}
