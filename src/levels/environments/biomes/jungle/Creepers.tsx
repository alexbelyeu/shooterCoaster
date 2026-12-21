import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergePainted, painted, vec } from '../../shared/paintedParts'
import { patchShader } from '../../shared/patchShader'
import { registerCollisionTarget, unregisterCollisionTarget } from '@/combat/CollisionManager'
import { CAMERA_TRAUMA_EVENT } from '@/combat/screenShake.hot'
import { sfx } from '@/audio/sfx'
import { eventBus } from '@/core/EventBus'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import { CREEPER_CUT_DEATH_STYLE, CREEPER_SNAG_DEATH_STYLE } from './creeperStyles'
import { emitBonus } from '@/combat/bonusScore'
import { feedbackSeconds, recordE2EOvergrowth } from '@/testing/e2eState'
import type { HeightFunction } from '@/utils/terrainNoise'
import { useGameStore } from '@/store/useGameStore'
import type { ArcTable } from '@/track/arcLength'
import type { RideSpeeds } from '@/track/ridePhysics'
import { installRideDrag } from '@/track/rideDrag.hot'
import { resetRideDrag, snagDrag, snagRide } from './snags.hot'
import { rideProgress } from '@/track/rideProgress.hot'
import { RIDE_EYE } from './config'
import {
  CREEPER_SECONDS,
  OVERGROWTH,
  SNAG_DRAG,
  creeperCrossing,
  creeperGap,
  creeperGrowth,
  creeperPoint,
  knotScale,
  knotTakesHits,
  placeCreepers,
  type Creeper,
  CREEPER_CUT,
} from './overgrowth'

const SEGMENTS = 28
const VINE_RADIUS = 0.7 * RIDE_EYE
const LEAF = { length: 2.6 * RIDE_EYE, width: 1.1 * RIDE_EYE } as const
const VINE_BROWN = new THREE.Color('#6b4a22')
const LEAF_GREEN = new THREE.Color('#5c9a2e')
/** The car tearing through: a kick, and the leaves burst this far ahead of the seat. */
const SNAG_TRAUMA = 0.5
const SNAG_TRAUMA_MS = 350
const SNAG_AHEAD = 3 * RIDE_EYE
const CUT_BONUS = { points: CREEPER_CUT.score, label: CREEPER_CUT.label }
const _at = new THREE.Vector3()
const _ahead = new THREE.Vector3()
const _matrix = new THREE.Matrix4()
const targetId = (i: number) => `creeper-${i}`

/** A creeper's phase: not yet grown, growing across the rails (its knot shootable once it shows), cut, or torn through. */
const WAITING = 0
const GROWING = 1
const CUT = 2
const TORN = 3

/** One vine segment (+y, length 1 centred on its origin) with a leaf off its side, painted by vertex colour. */
function segmentGeometry(): THREE.BufferGeometry {
  // A pointed leaf, not a card (#2014)
  const leaf = new THREE.CircleGeometry(0.5, 4).scale(LEAF.width, LEAF.length, 1).rotateZ(-0.9).translate(LEAF.length * 0.4, 0.2, 0)
  return mergePainted([
    painted(new THREE.CylinderGeometry(VINE_RADIUS, VINE_RADIUS, 1, 5, 1, true), VINE_BROWN),
    painted(leaf, LEAF_GREEN),
  ])
}

const VINE_PARS = /* glsl */ `
attribute vec2 aVine;
uniform vec2 uCreeper[${CREEPER_SECONDS.length}];
`
/** `aVine`: a segment's creeper and place along it; past `uCreeper[i]`'s growth or inside its gap the segment collapses. */
const VINE_GROW = /* glsl */ `
  vec2 creeper = uCreeper[int(aVine.x + 0.5)];
  float shown = smoothstep(aVine.y, aVine.y + 0.06, creeper.x * 1.06);
  float fromKnot = abs(aVine.y - 0.5);
  float kept = smoothstep(0.5 * creeper.y - 0.04, 0.5 * creeper.y, fromKnot);
  float fat = 1.0 + 1.6 * exp(-pow(fromKnot / 0.07, 2.0));
  transformed.xz *= fat;
  transformed *= shown * kept;
`

/** Overgrowth (#1415, rules in `overgrowth.ts`): the creepers in one instanced draw, their knots `prop` targets while they show. */
export default function Creepers({ track, speeds, groundFn }: { track: ArcTable; speeds: RideSpeeds; groundFn: HeightFunction }) {
  const runId = useGameStore((s) => s.runId)
  const creepers = useMemo(() => placeCreepers(track, speeds, RIDE_EYE), [track, speeds])
  const count = creepers.length
  const vines = useRef<THREE.InstancedMesh>(null)
  const knots = useRef<THREE.InstancedMesh>(null)
  const lastT = useRef(0)
  const [phase, age, gone, hittable] = useMemo(
    () => [new Uint8Array(count), new Float32Array(count), new Float32Array(count), new Uint8Array(count)],
    [count],
  )

  const assets = useMemo(() => {
    const uCreeper = { value: creepers.map(() => new THREE.Vector2()) }
    const vineMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide })
    patchShader(vineMaterial, 'sc-creeper-vine', { uCreeper }, {
      common: VINE_PARS,
      begin_vertex: VINE_GROW,
    })
    const segment = segmentGeometry()
    const vine = new Float32Array(count * SEGMENTS * 2)
    const matrices: THREE.Matrix4[] = []
    const a = new THREE.Vector3()
    const b = new THREE.Vector3()
    const up = new THREE.Vector3(0, 1, 0)
    const q = new THREE.Quaternion()
    const reach = OVERGROWTH.reach * RIDE_EYE
    creepers.forEach((c, k) => {
      const groundL = groundFn(c.x - c.rightX * reach, c.z - c.rightZ * reach) - 2
      const groundR = groundFn(c.x + c.rightX * reach, c.z + c.rightZ * reach) - 2
      for (let s = 0; s < SEGMENTS; s++) {
        creeperPoint(c, s / SEGMENTS, reach, groundL, groundR, a)
        creeperPoint(c, (s + 1) / SEGMENTS, reach, groundL, groundR, b)
        const length = a.distanceTo(b)
        q.setFromUnitVectors(up, b.clone().sub(a).normalize())
        matrices.push(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, length * 1.15, 1)))
        vine[(k * SEGMENTS + s) * 2] = k
        vine[(k * SEGMENTS + s) * 2 + 1] = (s + 0.5) / SEGMENTS
      }
    })
    segment.setAttribute('aVine', new THREE.InstancedBufferAttribute(vine, 2))
    return {
      uCreeper,
      segment,
      matrices,
      vineMaterial,
      knot: new THREE.IcosahedronGeometry(OVERGROWTH.knotRadius * RIDE_EYE, 1),
      knotMaterial: new THREE.MeshStandardMaterial({ color: '#e8662a', emissive: '#ff7a2a', emissiveIntensity: 0.35, roughness: 0.6, flatShading: true }),
      positions: creepers.map((c) => vec(c)),
    }
  }, [creepers, count, groundFn])

  useEffect(() => {
    installRideDrag(snagDrag)
    return () => {
      installRideDrag(null)
      resetRideDrag()
    }
  }, [])

  useEffect(
    () => () => {
      assets.segment.dispose()
      assets.vineMaterial.dispose()
      assets.knot.dispose()
      assets.knotMaterial.dispose()
    },
    [assets],
  )

  useEffect(() => {
    const mesh = vines.current
    if (!mesh) return
    assets.matrices.forEach((m, i) => mesh.setMatrixAt(i, m))
    mesh.instanceMatrix.needsUpdate = true
  }, [assets])

  const knotTargets = useMemo(() => {
    const cut = (i: number) => {
      if (phase[i] !== GROWING) return
      phase[i] = CUT
      gone[i] = 0
      unregisterCollisionTarget(targetId(i))
      emitBonus(assets.positions[i], CUT_BONUS, { sound: CREEPER_CUT_DEATH_STYLE.sound })
      getExplosionPool()?.explode(assets.positions[i], CREEPER_CUT_DEATH_STYLE)
      recordE2EOvergrowth('cut')
    }
    return creepers.map((_, i) => ({
      id: targetId(i),
      kind: 'prop' as const,
      getPosition: () => assets.positions[i],
      radiusSq: (OVERGROWTH.hitRadius * RIDE_EYE) ** 2,
      onHit: () => cut(i),
    }))
  }, [assets, creepers, gone, phase])

  useEffect(() => {
    phase.fill(WAITING)
    hittable.fill(0)
    lastT.current = 0
    resetRideDrag()
    return () => {
      for (const target of knotTargets) unregisterCollisionTarget(target.id)
    }
  }, [hittable, knotTargets, phase, runId])

  useFrame(({ camera }, delta) => {
    const { phase: gamePhase, timeScale } = useGameStore.getState()
    const dt = gamePhase === 'playing' ? feedbackSeconds(delta) * timeScale : 0
    const t = rideProgress()
    const was = lastT.current
    lastT.current = t
    let any = false
    for (let i = 0; i < count; i++) {
      const c: Creeper = creepers[i]
      const crossing = creeperCrossing(c, was, t)
      if (crossing === 'grow' && phase[i] === WAITING) {
        phase[i] = GROWING
        age[i] = 0
        recordE2EOvergrowth('grown')
      } else if (crossing === 'reach' && phase[i] === GROWING) {
        phase[i] = TORN
        gone[i] = 0
        unregisterCollisionTarget(targetId(i))
        snagRide(SNAG_DRAG)
        camera.getWorldDirection(_ahead)
        _at.copy(camera.position).addScaledVector(_ahead, SNAG_AHEAD)
        getExplosionPool()?.explode(_at, CREEPER_SNAG_DEATH_STYLE)
        eventBus.emit(CAMERA_TRAUMA_EVENT, SNAG_TRAUMA, SNAG_TRAUMA_MS)
        sfx().kill(1, 'flutter', null)
        recordE2EOvergrowth('snagged')
      }

      const p = phase[i]
      let growth = 0
      let gap = 0
      if (p !== WAITING) {
        const shown = knotScale(creeperGrowth(age[i])) > 0
        age[i] += dt
        growth = creeperGrowth(age[i])
        if (p === GROWING && !shown && knotScale(growth) > 0) {
          registerCollisionTarget(knotTargets[i])
          hittable[i] = 1
        }
        const k = assets.positions[i]
        if (p === GROWING && hittable[i] && !knotTakesHits(k.x - camera.position.x, k.y - camera.position.y, k.z - camera.position.z, RIDE_EYE)) {
          unregisterCollisionTarget(targetId(i))
          hittable[i] = 0
        }
        if (p === CUT || p === TORN) {
          gone[i] += dt
          gap = creeperGap(gone[i], p === TORN)
        }
        if (gap < 1) any = true
      }
      assets.uCreeper.value[i].set(growth, gap * 1.1)
      const knot = knots.current
      if (knot) {
        const pulse = 1 + 0.08 * Math.sin(age[i] * 7)
        const size = Math.max(knotScale(growth) * (1 - gap) * pulse, 1e-4)
        knot.setMatrixAt(i, _matrix.makeScale(size, size, size).setPosition(assets.positions[i]))
      }
    }
    if (knots.current) {
      knots.current.instanceMatrix.needsUpdate = true
      knots.current.visible = any
    }
    if (vines.current) vines.current.visible = any
  })

  return (
    <>
      <instancedMesh
        ref={vines}
        args={[assets.segment, assets.vineMaterial, count * SEGMENTS]}
        visible={false}
        frustumCulled={false}
        userData={{ seeThrough: true }}
      />
      <instancedMesh
        ref={knots}
        args={[assets.knot, assets.knotMaterial, count]}
        visible={false}
        frustumCulled={false}
        userData={{ seeThrough: true }}
      />
    </>
  )
}
