import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { levelSeconds } from '@/core/gameClock'
import { useGameStore } from '@/store/useGameStore'
import { placeSound, sfx } from '@/audio/sfx'
import { getCollisionTargets, isEnemyTarget, processHit, registerCollisionTarget, unregisterCollisionTarget } from '@/combat/CollisionManager'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import { SNOW_BURST_DEATH_STYLE } from '@/effects/deathStyles'
import { feedbackSeconds, isE2E, type E2EMammothState } from '@/testing/e2eState'
import { createRng } from '@/utils/rng'
import type { HeightFunction } from '@/utils/terrainNoise'
import { mergePainted, painted, paintedAt } from '../../shared/paintedParts'
import {
  BLOCK,
  BLOCK_CENTRE_Y,
  BLOCK_SIZE,
  FROZEN_HEADING,
  ICE_BLOCK_ID,
  crack,
  crackFraction,
  createMammoth,
  flings,
  iceOpen,
  mammothPose,
  resetMammoth,
  type MammothPose,
} from './mammoth'

declare global {
  interface Window {
    __scMammoth?: E2EMammothState
  }
}

/** What the e2e hook's `mammoth()` reads (`window.__scMammoth`, set while mounted under `?e2e=1`). */
const e2eMammoth: E2EMammothState = { hits: 0, freedAt: null, running: false, flung: 0, at: [0, 0, 0] }

const FUR = ['#6b4426', '#7a4f2c', '#5b3820']
const FUR_SHADE = ['#3f2714', '#4a2e18', '#35200f']
const SKIN = '#3a2617'
const IVORY = '#efe4c8'

/** The legs' hips (model space: facing +z, feet at y 0), the leg's length and the lope's beat. */
const HIPS: readonly [number, number][] = [
  [-10, 22],
  [10, 22],
  [-10, -18],
  [10, -18],
]
const LEG = { length: 26, radius: 6 } as const
/** The middle of its body over the ground: the point the e2e hook checks is on screen. */
const MAMMOTH_MID_Y = 34
const LOPE_HZ = 2.2
const CRACK_LINES = 14
const CRACK_STEPS = 4

/** A four-sided fur shard rooted on the body at `at`, hanging along `normal` bent down by `droop`. */
function tuft(at: THREE.Vector3, normal: THREE.Vector3, length: number, droop: number, colors: string[], rng: () => number) {
  const dir = normal.clone().multiplyScalar(1 - droop).add(new THREE.Vector3(0, -droop, 0)).normalize()
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)
  const cone = new THREE.ConeGeometry(length * 0.45, length, 4, 1, true).translate(0, length / 2, 0).rotateY(rng() * Math.PI)
  const tone = colors[Math.floor(rng() * colors.length)]
  return paintedAt(cone, tone, new THREE.Matrix4().compose(at.clone().addScaledVector(normal, -length * 0.3), q, new THREE.Vector3(1, 1, 1)))
}

/** Tufts over an ellipsoid (centre, radii), from the top down to `to` (a fraction of pi), shade below the middle. */
function coat(seed: number, centre: THREE.Vector3, radii: THREE.Vector3, length: number, count: number, to: number): THREE.BufferGeometry[] {
  const rng = createRng(seed)
  const out: THREE.BufferGeometry[] = []
  for (let k = 0; k < count; k++) {
    const phi = Math.acos(1 - (1 - Math.cos(Math.PI * to)) * ((k + 0.5) / count))
    const theta = k * 2.39996
    const u = new THREE.Vector3(Math.sin(phi) * Math.sin(theta), Math.cos(phi), Math.sin(phi) * Math.cos(theta))
    const at = new THREE.Vector3(u.x * radii.x, u.y * radii.y, u.z * radii.z).add(centre)
    const n = new THREE.Vector3(u.x / radii.x, u.y / radii.y, u.z / radii.z).normalize()
    out.push(tuft(at, n, length * (0.8 + rng() * 0.4), u.y < 0 ? 0.85 : 0.5, u.y < -0.1 ? FUR_SHADE : FUR, rng))
  }
  return out
}

/** A curled tusk: a chain of tapering segments sweeping forward, out and up. */
function tusk(side: number): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = []
  const at = new THREE.Vector3(side * 5, 34, 36)
  for (let i = 0; i < 5; i++) {
    const a = 0.5 + i * 0.42
    const dir = new THREE.Vector3(side * 0.35 * Math.cos(a * 0.6), -Math.cos(a), Math.sin(a) * 0.9 + 0.25).normalize()
    const len = 7 - i * 0.6
    const seg = new THREE.CylinderGeometry(1.3 - i * 0.22, 1.9 - i * 0.22, len, 5).translate(0, len / 2, 0)
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)
    parts.push(paintedAt(seg, IVORY, new THREE.Matrix4().compose(at.clone(), q, new THREE.Vector3(1, 1, 1))))
    at.addScaledVector(dir, len * 0.92)
  }
  return parts
}

/** The mammoth facing +z, feet at y 0 (its legs drawn apart, `legGeometry`): body, hump, head, trunk, ears, tusks and its coat. */
function bodyGeometry(): THREE.BufferGeometry {
  const ball = (r: number) => new THREE.IcosahedronGeometry(r, 1)
  const parts = [
    painted(ball(1).scale(19, 17, 27), SKIN, [0, 34, 0]),
    painted(ball(1).scale(13, 12, 14), SKIN, [0, 46, 12]),
    painted(ball(11), SKIN, [0, 40, 30]),
    painted(new THREE.CylinderGeometry(3, 5, 14, 6), SKIN, [0, 30, 40], [0.25, 0, 0]),
    painted(new THREE.CylinderGeometry(2, 3, 12, 6), SKIN, [0, 18, 43], [-0.15, 0, 0]),
    painted(new THREE.CylinderGeometry(1.5, 2, 6, 6), SKIN, [0, 10, 41], [-0.9, 0, 0]),
    painted(new THREE.CylinderGeometry(6, 6, 2, 6), SKIN, [-11, 42, 26], [0, 0, 1.3]),
    painted(new THREE.CylinderGeometry(6, 6, 2, 6), SKIN, [11, 42, 26], [0, 0, -1.3]),
    painted(new THREE.OctahedronGeometry(1.4), '#0d0806', [-6, 44, 38]),
    painted(new THREE.OctahedronGeometry(1.4), '#0d0806', [6, 44, 38]),
    ...tusk(-1),
    ...tusk(1),
    ...coat(1383, new THREE.Vector3(0, 35, 0), new THREE.Vector3(20, 18, 28), 11, 90, 0.78),
    ...coat(1384, new THREE.Vector3(0, 46, 12), new THREE.Vector3(14, 13, 15), 8, 22, 0.4),
    ...coat(1385, new THREE.Vector3(0, 42, 29), new THREE.Vector3(11, 11, 10), 6, 16, 0.35),
  ]
  return mergePainted(parts)
}

/** One leg, its hip at the origin, hanging down: shaggy above, a broad foot. */
function legGeometry(): THREE.BufferGeometry {
  const rng = createRng(7)
  const parts = [
    painted(new THREE.CylinderGeometry(LEG.radius, LEG.radius * 0.9, LEG.length, 6), SKIN, [0, -LEG.length / 2, 0]),
    painted(new THREE.CylinderGeometry(LEG.radius * 1.15, LEG.radius * 1.2, 3, 8), '#2a1b10', [0, -LEG.length + 1.5, 0]),
  ]
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2
    const n = new THREE.Vector3(Math.sin(a), 0, Math.cos(a))
    parts.push(tuft(n.clone().multiplyScalar(LEG.radius).setY(-6 - (k % 2) * 7), n, 9, 0.8, FUR_SHADE, rng))
  }
  return mergePainted(parts)
}

/** The cracks: lines spreading over the block's face from a few starts, drawn in order as the hits come. */
function crackGeometry(): THREE.BufferGeometry {
  const rng = createRng(1383)
  const points: number[] = []
  const r = new THREE.Vector3(BLOCK_SIZE.halfWidth, BLOCK_CENTRE_Y, BLOCK_SIZE.halfWidth).multiplyScalar(1.02)
  const onShell = (theta: number, phi: number) =>
    new THREE.Vector3(Math.sin(phi) * Math.sin(theta) * r.x, Math.cos(phi) * r.y + BLOCK_CENTRE_Y, Math.sin(phi) * Math.cos(theta) * r.z)
  for (let line = 0; line < CRACK_LINES; line++) {
    // Over the half that faces the approach (+z turned to `FROZEN_HEADING` by the group), wandering as ice splits.
    let theta = (rng() - 0.5) * 2.2
    let phi = 0.6 + rng() * 1.4
    let from = onShell(theta, phi)
    for (let s = 0; s < CRACK_STEPS; s++) {
      theta += (rng() - 0.5) * 0.7
      phi += (rng() - 0.5) * 0.7
      const to = onShell(theta, phi)
      points.push(from.x, from.y, from.z, to.x, to.y, to.z)
      from = to
    }
  }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
}

const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _axis = new THREE.Vector3(1, 0, 0)

/**
 * The Mammoth in the Glacier (#1383): frozen in its block inside the helix until the block's hits burst it, then loping
 * round the helix's floor ahead of the car and flinging the snowmen in its way (`mammoth.ts`). Four draw calls frozen
 * (body, legs, ice, cracks), two once free.
 */
export default function Mammoth({ groundFn }: { groundFn: HeightFunction }) {
  const blockY = groundFn(BLOCK.x, BLOCK.z)
  const assets = useMemo(
    () => ({
      body: bodyGeometry(),
      leg: legGeometry(),
      ice: new THREE.IcosahedronGeometry(1, 1).scale(BLOCK_SIZE.halfWidth, BLOCK_CENTRE_Y, BLOCK_SIZE.halfWidth).translate(0, BLOCK_CENTRE_Y, 0),
      cracks: crackGeometry(),
      material: new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true }),
      iceMaterial: new THREE.MeshPhongMaterial({
        color: '#c0e8ff',
        emissive: '#9fd8ff',
        emissiveIntensity: 0,
        specular: '#ffffff',
        shininess: 90,
        flatShading: true,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      }),
      crackMaterial: new THREE.LineBasicMaterial({ color: '#f4fcff' }),
    }),
    [],
  )
  useEffect(() => () => Object.values(assets).forEach((a) => a.dispose()), [assets])

  const rootRef = useRef<THREE.Group>(null)
  const bodyRef = useRef<THREE.Group>(null)
  const legsRef = useRef<THREE.InstancedMesh>(null)
  const blockRef = useRef<THREE.Group>(null)
  const run = useMemo(
    () => ({
      state: createMammoth(),
      runId: -1,
      iceUp: false,
      shake: 0,
      centre: new THREE.Vector3(BLOCK.x, blockY + BLOCK_CENTRE_Y, BLOCK.z),
      pose: { x: 0, z: 0, heading: 0, running: false } as MammothPose,
    }),
    [blockY],
  )

  const target = useMemo(
    () => ({
      id: ICE_BLOCK_ID,
      kind: 'prop' as const,
      getPosition: () => run.centre,
      radiusSq: BLOCK_SIZE.hitRadius ** 2,
      onHit: () => {
        const at = placeSound(run.centre)
        run.shake = 1
        if (!crack(run.state, levelSeconds())) {
          sfx().hit(1, at)
          return
        }
        unregisterCollisionTarget(ICE_BLOCK_ID)
        run.iceUp = false
        getExplosionPool()?.explode(run.centre, SNOW_BURST_DEATH_STYLE)
        sfx().kill(1, 'shatter', at)
        sfx().bossArrival(at)
      },
    }),
    [run],
  )

  useEffect(() => {
    if (isE2E) window.__scMammoth = e2eMammoth
    return () => {
      unregisterCollisionTarget(ICE_BLOCK_ID)
      if (isE2E) delete window.__scMammoth
    }
  }, [target])

  useFrame((_, delta) => {
    const root = rootRef.current
    const body = bodyRef.current
    const legs = legsRef.current
    const block = blockRef.current
    if (!root || !body || !legs || !block) return
    const { phase, runId } = useGameStore.getState()
    const { state } = run
    if (runId !== run.runId) {
      run.runId = runId
      resetMammoth(state)
      if (isE2E) e2eMammoth.flung = 0
    }
    const t = levelSeconds()
    const playing = phase === 'playing'
    const open = playing && iceOpen(state, t)
    if (open !== run.iceUp) {
      run.iceUp = open
      if (open) registerCollisionTarget(target)
      else unregisterCollisionTarget(ICE_BLOCK_ID)
    }

    const frozen = state.freedAt === null
    block.visible = frozen
    if (frozen) {
      const cracked = crackFraction(state)
      assets.cracks.setDrawRange(0, 2 * Math.round(cracked * CRACK_LINES * CRACK_STEPS))
      assets.iceMaterial.emissiveIntensity = 0.35 * cracked
      run.shake = Math.max(0, run.shake - feedbackSeconds(delta) * 8)
      block.position.set(BLOCK.x + Math.sin(t * 90) * run.shake * 1.5, blockY, BLOCK.z)
    }

    const p = mammothPose(t, state.freedAt, run.pose)
    root.position.set(p.x, groundFn(p.x, p.z), p.z)
    root.rotation.y = p.heading
    // The lope: the body rocks and bobs, the legs swing in diagonal pairs.
    const beat = p.running ? t * LOPE_HZ * Math.PI * 2 : 0
    body.position.y = p.running ? Math.abs(Math.sin(beat)) * 3 : 0
    body.rotation.x = p.running ? Math.sin(beat) * 0.06 : 0
    for (let i = 0; i < HIPS.length; i++) {
      const swing = p.running ? Math.sin(beat + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.5 : 0
      _m.makeRotationFromQuaternion(_q.setFromAxisAngle(_axis, swing)).setPosition(HIPS[i][0], LEG.length, HIPS[i][1])
      legs.setMatrixAt(i, _m)
    }
    legs.instanceMatrix.needsUpdate = true

    if (playing && p.running) {
      // The snowmen in its way, each through the normal kill path (no accuracy counted): the rider's kills.
      const targets = getCollisionTargets()
      for (let i = targets.length - 1; i >= 0; i--) {
        const enemy = targets[i]
        // The wave spawner's snowmen only (`enemy-` ids): never the boss's parts or projectiles.
        if (enemy === undefined || !isEnemyTarget(enemy) || !enemy.id.startsWith('enemy-')) continue
        const at = enemy.getPosition()
        if (!flings(p, at.x, at.y, at.z, groundFn(at.x, at.z))) continue
        processHit(enemy, false)
        if (isE2E) e2eMammoth.flung += 1
      }
    }
    if (isE2E) {
      e2eMammoth.hits = state.hits
      e2eMammoth.freedAt = state.freedAt
      e2eMammoth.running = p.running
      e2eMammoth.at[0] = p.x
      e2eMammoth.at[1] = root.position.y + MAMMOTH_MID_Y
      e2eMammoth.at[2] = p.z
    }
  })

  return (
    <>
      <group ref={rootRef}>
        <group ref={bodyRef}>
          <mesh geometry={assets.body} material={assets.material} />
          <instancedMesh ref={legsRef} args={[assets.leg, assets.material, HIPS.length]} frustumCulled={false} />
        </group>
      </group>
      <group ref={blockRef} rotation={[0, FROZEN_HEADING, 0]}>
        <mesh geometry={assets.ice} material={assets.iceMaterial} renderOrder={1} />
        <lineSegments geometry={assets.cracks} material={assets.crackMaterial} renderOrder={2} />
      </group>
    </>
  )
}
