import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useDispose } from '@/levels/environments/shared/useDispose'
import { sfx } from '@/audio/sfx'
import { registerCollisionTarget, unregisterCollisionTarget } from '@/combat/CollisionManager'
import { eventBus } from '@/core/EventBus'
import { levelSeconds } from '@/core/gameClock'
import { KITE_RAIDER_DEATH_STYLE, STORM_PUFF_DEATH_STYLE } from '@/effects/worldDeathStyles/sky'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import { joinEnemy } from '@/entities/spawning/joinEnemy'
import { SLIP_THE_MOORINGS } from '@/levels/scoring'
import { useGameStore } from '@/store/useGameStore'
import { e2eMoorings, isE2E } from '@/testing/e2eState'
import { mergePainted, painted, vec } from '../../shared/paintedParts'
import { prizeTarget, propTarget } from '../../shared/prizeTarget'
import {
  BAIL_OUT,
  CRATE_COUNT,
  CRATE_HIT_RADIUS,
  LINE_COUNT,
  MAST_HEAD,
  SHACKLE_HIT_RADIUS,
  type ShipPose,
  bailOutAt,
  crateDropAt,
  cratePosition,
  createMoorings,
  cutLine,
  gondolaPoint,
  noseEye,
  resetMoorings,
  shacklePoint,
  shacklesOpen,
  shipPose,
} from './airshipRelease'
import { crateId, shackleId } from './airshipIds'
import { airshipGeometry, islandMaterial } from './skyGeometry'

/** The fair's sign as the crates start falling. */
const CARGO_LABEL = 'Cargo Away!'
/** A cut line falls slack from the mast head over `seconds`, hanging `hang` of its length straight down. */
const SLACK = { seconds: 0.6, hang: 0.7 } as const
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0)
const UP = new THREE.Vector3(0, 1, 0)
const ONE = new THREE.Vector3(1, 1, 1)
const MAST = vec(MAST_HEAD)

/** A toy wooden crate under a striped canopy, its middle at the origin (docs/levels/level9.md "Slip the moorings"). */
function buildCrate(): THREE.BufferGeometry {
  const stripes = (x: number, _y: number, z: number) => (Math.floor((Math.atan2(z, x) + Math.PI) / (Math.PI / 4)) % 2 ? '#c8352e' : '#f6eedd')
  const canopy = new THREE.SphereGeometry(20, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.55, 1)
  return mergePainted([
    painted(new THREE.BoxGeometry(14, 14, 14), '#a8743c', [0, -10, 0]),
    painted(new THREE.BoxGeometry(14.6, 2.4, 14.6), '#6b4a2e', [0, -10, 0]),
    painted(new THREE.BoxGeometry(2.4, 14.6, 14.6), '#6b4a2e', [0, -10, 0]),
    painted(canopy, stripes, [0, 12, 0]),
    ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([sx, sz]) => painted(new THREE.CylinderGeometry(0.5, 0.5, 22, 3), '#3b3640', [sx * 9, 2, sz * 9], [sz * 0.35, 0, -sx * 0.35])),
  ])
}

/** The rope and shackle vertices, and the ship's geometry they are written into, from its vertex `from` on. */
interface Rig {
  geometry: THREE.BufferGeometry
  line: Float32Array
  shackle: Float32Array
  from: number
}

/** The run's state, held in locals so a build can shorten their names: its targets, and `frame`, which moves everything. */
function createRun(drawnBy: () => THREE.Object3D | null) {
  const state = createMoorings()
  let run = -1
  let open = false
  let announced = false
  let bailed = false
  /** The level second each line was cut, for its fall slack. */
  const cutAt = state.cut.map(() => 0)
  const pose: ShipPose = { x: 0, y: 0, z: 0, yaw: 0 }
  const v = new THREE.Vector3()
  const eye = new THREE.Vector3()
  const q = new THREE.Quaternion()
  const m = new THREE.Matrix4()
  /** World to the ship's frame, where its lines and shackles are written. */
  const inv = new THREE.Matrix4()

  const shackles = state.cut.map((_, i) => {
    const at = shacklePoint(i, new THREE.Vector3())
    const id = shackleId(i)
    return propTarget(id, SHACKLE_HIT_RADIUS, at, null, () => {
      const t = levelSeconds()
      if (state.cut[i] || !shacklesOpen(state, t)) return false
      const released = cutLine(state, i, t)
      cutAt[i] = t
      unregisterCollisionTarget(id)
      getExplosionPool()?.explode(at, STORM_PUFF_DEATH_STYLE)
      if (released) {
        sfx().trackSwitch()
        sfx().starChime(1)
      }
      return true
    })
  })
  const crates = Array.from({ length: CRATE_COUNT }, (_, i) => prizeTarget(crateId(i), CRATE_HIT_RADIUS, SLIP_THE_MOORINGS.crateScore, KITE_RAIDER_DEATH_STYLE, drawnBy))
  const live = crates.map(() => false)

  let rope: THREE.BufferAttribute
  let at = 0
  /** Writes `part`'s positions, placed by `m` in the world, into the ship's geometry from vertex `at` on. */
  const write = (part: Float32Array) => {
    m.premultiply(inv)
    for (let k = 0; k < part.length; k += 3) {
      v.fromArray(part, k).applyMatrix4(m)
      rope.setXYZ(at++, v.x, v.y, v.z)
    }
  }

  const frame = (ship: THREE.Mesh, mesh: THREE.InstancedMesh | null, rig: Rig | null) => {
    const t = levelSeconds()
    shipPose(state.releasedAt, t, pose)
    ship.position.copy(pose)
    ship.rotation.y = pose.yaw
    if (!rig || !mesh) return
    const { phase, runId } = useGameStore.getState()
    if (runId !== run) {
      run = runId
      resetMoorings(state)
      announced = bailed = false
      live.fill(false)
      for (const crate of crates) {
        crate.leftAt = 0
        unregisterCollisionTarget(crate.id)
      }
    }
    const playing = phase === 'playing'
    if (playing && !bailed && state.releasedAt !== null && t >= bailOutAt(state.releasedAt)) {
      bailed = true
      // eslint-disable-next-line sc/no-hot-path-alloc -- once a run, as the raiders bail out
      const from = gondolaPoint(pose, { x: 0, y: 0, z: 0 })
      // eslint-disable-next-line sc/no-hot-path-alloc -- the same once-a-run join, each kite its own entry
      for (const to of BAIL_OUT.spots) joinEnemy({ type: 'kiteRaider', from, to, seconds: BAIL_OUT.seconds })
    }

    const opens = playing && shacklesOpen(state, t)
    if (opens !== open) {
      open = opens
      // eslint-disable-next-line sc/no-hot-path-alloc -- as the shackles open or close, not every frame
      shackles.forEach((s, i) => {
        if (open && !state.cut[i]) registerCollisionTarget(s)
        else unregisterCollisionTarget(s.id)
      })
    }

    inv.compose(ship.position, ship.quaternion, ONE).invert()
    rope = rig.geometry.attributes.position as THREE.BufferAttribute
    at = rig.from
    for (let i = 0; i < LINE_COUNT; i++) {
      noseEye(i, pose, eye)
      if (state.cut[i]) eye.lerp(v.copy(MAST).setY(MAST.y - eye.distanceTo(MAST) * SLACK.hang), Math.min(1, (t - cutAt[i]) / SLACK.seconds))
      eye.sub(MAST)
      const length = eye.length()
      m.compose(MAST, q.setFromUnitVectors(UP, eye.divideScalar(length)), v.set(1, length, 1))
      write(rig.line)
    }
    for (let i = 0; i < LINE_COUNT; i++) {
      if (state.cut[i]) m.copy(HIDDEN)
      else m.makeTranslation(shackles[i].getPosition())
      write(rig.shackle)
    }
    rope.clearUpdateRanges()
    rope.addUpdateRange(rig.from * 3, (at - rig.from) * 3)
    rope.needsUpdate = true

    let falling = 0
    for (let i = 0; i < CRATE_COUNT; i++) {
      const crate = crates[i]
      const out = crate.leftAt >= 0 && cratePosition(i, state.releasedAt, t, crate.at)
      if (out !== live[i]) {
        live[i] = out
        if (out && playing) registerCollisionTarget(crate)
        else unregisterCollisionTarget(crate.id)
      }
      if (out && !announced && t >= crateDropAt(i)) {
        announced = true
        eventBus.emit('wave:announce', CARGO_LABEL)
      }
      if (out) falling += 1
      mesh.setMatrixAt(i, out ? m.makeRotationY(t * 0.8 + i).setPosition(crate.at) : HIDDEN)
    }
    mesh.instanceMatrix.needsUpdate = true
    mesh.visible = falling > 0
    if (isE2E) {
      /* eslint-disable sc/no-hot-path-alloc -- only under `?e2e=1` */
      Object.assign(e2eMoorings, {
        cut: state.cut.filter(Boolean).length,
        releasedAt: state.releasedAt,
        falling,
        shot: crates.filter((c) => c.leftAt < 0).length,
      })
      /* eslint-enable sc/no-hot-path-alloc */
    }
  }
  return { targets: [...shackles, ...crates], frame }
}

/**
 * Slip the Moorings (#1399, `airshipRelease.ts`): the airship at the mooring mast on its three lines, each a brass shackle
 * the rider can shoot (`kind: 'prop'`) on the run into the corkscrew. With all three cut the ship swings free over the helix;
 * as its hold opens four raiders bail out on their kites (`joinEnemy`, `bailOutAt`) and eight crates fall on striped chutes
 * past the car, each a bonus target (`kind: 'bonus'`, hit like an enemy) in `maxScore` (`SLIP_THE_MOORINGS`). Without `active` it is the moored ship alone: Sky's
 * Features moors it so on a run without the mechanic (Boss Rush). Two draws: the ship, whose geometry also carries the lines and shackles (rewritten in the ship's frame each frame,
 * so level 9's `scene` budget pays no extra object for them), and the crates (instanced).
 */
export default function Moorings({ active, airship, material }: { active: boolean; airship: THREE.BufferGeometry; material: THREE.Material }) {
  const assets = useMemo(() => ({ crate: buildCrate(), crateMat: islandMaterial() }), [])
  // The ship with its three lines (a unit rope up +y) and brass shackles after it; `from` is the first line vertex.
  const rig = useMemo((): Rig | null => {
    if (!active) return null
    const line = painted(new THREE.CylinderGeometry(1.4, 1.4, 1, 5, 1, true).translate(0, 0.5, 0), '#4a3a2c')
    const shackle = painted(new THREE.TorusGeometry(7, 2.2, 6, 14), '#f2c040')
    const parts = { line: Float32Array.from(line.attributes.position.array), shackle: Float32Array.from(shackle.attributes.position.array) }
    const copies = (g: THREE.BufferGeometry) => Array.from({ length: LINE_COUNT }, () => g.clone())
    const geometry = mergePainted([airship.clone(), ...copies(line), ...copies(shackle)])
    line.dispose()
    shackle.dispose()
    const positions = geometry.attributes.position as THREE.BufferAttribute
    positions.setUsage(THREE.DynamicDrawUsage)
    return { geometry, ...parts, from: airship.attributes.position.count }
  }, [active, airship])
  useDispose(assets, rig?.geometry ?? null)

  const shipRef = useRef<THREE.Mesh>(null)
  const cratesRef = useRef<THREE.InstancedMesh>(null)
  const { targets, frame } = useMemo(() => createRun(() => cratesRef.current), [])

  useEffect(() => {
    if (isE2E) e2eMoorings.mounted = active
    return () => {
      targets.forEach((t) => unregisterCollisionTarget(t.id))
      if (isE2E) e2eMoorings.mounted = false
    }
  }, [targets, active])

  useFrame(() => {
    if (shipRef.current) frame(shipRef.current, cratesRef.current, rig)
  })

  return (
    <>
      <mesh ref={shipRef} geometry={rig?.geometry ?? airship} material={material} frustumCulled={!rig} />
      {active && <instancedMesh ref={cratesRef} args={[assets.crate, assets.crateMat, CRATE_COUNT]} frustumCulled={false} visible={false} />}
    </>
  )
}

/** Slip the Moorings as level 9's mechanic (`mechanics/moorings.ts`): the rigged ship, with its own hull and paint. */
export function SlipTheMoorings() {
  const parts = useMemo(() => ({ airship: airshipGeometry(), material: islandMaterial() }), [])
  useDispose(parts)
  return <Moorings active airship={parts.airship} material={parts.material} />
}
