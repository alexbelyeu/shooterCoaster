import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useDispose } from '@/levels/environments/shared/useDispose'
import { sfx } from '@/audio/sfx'
import { registerCollisionTarget, unregisterCollisionTarget } from '@/combat/CollisionManager'
import { eventBus } from '@/core/EventBus'
import { levelSeconds } from '@/core/gameClock'
import { DEATH_STYLES } from '@/effects/deathStyles'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import { emitKill, scoreKill } from '@/entities/enemies/killPop'
import { joinEnemy } from '@/entities/spawning/joinEnemy'
import { SLIP_THE_MOORINGS } from '@/levels/scoring'
import { useGameStore } from '@/store/useGameStore'
import { e2eMoorings, isE2E } from '@/testing/e2eState'
import { mergePainted, painted, paintedAt, pose } from '../../shared/paintedParts'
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
const _v = new THREE.Vector3()

/** Writes `part`'s positions, placed by `m`, into `out` from vertex `at`; returns the vertex after them. */
function writePart(out: THREE.BufferAttribute, at: number, part: Float32Array, m: THREE.Matrix4): number {
  for (let k = 0; k < part.length; k += 3) {
    _v.fromArray(part, k).applyMatrix4(m)
    out.setXYZ(at++, _v.x, _v.y, _v.z)
  }
  return at
}

/** A toy wooden crate under a striped canopy, its middle at the origin (docs/levels/level9.md "Slip the moorings"). */
function buildCrate(): THREE.BufferGeometry {
  const stripes = (x: number, _y: number, z: number) => (Math.floor((Math.atan2(z, x) + Math.PI) / (Math.PI / 4)) % 2 ? '#c8352e' : '#f6eedd')
  const canopy = new THREE.SphereGeometry(20, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.55, 1)
  return mergePainted([
    painted(new THREE.BoxGeometry(14, 14, 14), '#a8743c', [0, -10, 0]),
    painted(new THREE.BoxGeometry(14.6, 2.4, 14.6), '#6b4a2e', [0, -10, 0]),
    painted(new THREE.BoxGeometry(2.4, 14.6, 14.6), '#6b4a2e', [0, -10, 0]),
    paintedAt(canopy, stripes, pose([0, 12, 0])),
    ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([sx, sz]) => painted(new THREE.CylinderGeometry(0.5, 0.5, 22, 3), '#3b3640', [sx * 9, 2, sz * 9], [sz * 0.35, 0, -sx * 0.35])),
  ])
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
  const assets = useMemo(
    () => ({
      crate: buildCrate(),
      crateMat: islandMaterial(),
    }),
    [],
  )
  useEffect(() => () => Object.values(assets).forEach((a) => a.dispose()), [assets])
  // The ship with its three lines (a unit rope up +y) and brass shackles after it; `from` is the first line vertex.
  const rig = useMemo(() => {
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
  useDispose(rig?.geometry ?? null)

  const shipRef = useRef<THREE.Mesh>(null)
  const cratesRef = useRef<THREE.InstancedMesh>(null)
  const run = useMemo(
    () => ({
      state: createMoorings(),
      runId: -1,
      shacklesUp: false,
      announced: false,
      /** Whether the raiders have bailed out of the gondola this run (`bailOutAt`). */
      bailed: false,
      /** The level second each line was cut, for its fall slack. */
      cutAt: Array.from({ length: LINE_COUNT }, () => 0),
      shackles: Array.from({ length: LINE_COUNT }, (_, i) => shacklePoint(i, new THREE.Vector3())),
      crates: Array.from({ length: CRATE_COUNT }, () => ({ live: false, shot: false, at: new THREE.Vector3() })),
      pose: { x: 0, y: 0, z: 0, yaw: 0 } as ShipPose,
      mast: new THREE.Vector3(MAST_HEAD.x, MAST_HEAD.y, MAST_HEAD.z),
      eye: new THREE.Vector3(),
      end: new THREE.Vector3(),
      dir: new THREE.Vector3(),
      q: new THREE.Quaternion(),
      s: new THREE.Vector3(),
      m: new THREE.Matrix4(),
      /** World to the ship's frame, where its lines and shackles are written. */
      inv: new THREE.Matrix4(),
    }),
    [],
  )

  const targets = useMemo(() => {
    const release = () => {
      sfx().trackSwitch()
      sfx().starChime(1)
    }
    const shackles = run.shackles.map((at, i) => ({
      id: shackleId(i),
      kind: 'prop' as const,
      getPosition: () => at,
      radiusSq: SHACKLE_HIT_RADIUS ** 2,
      onHit: () => {
        const t = levelSeconds()
        if (run.state.cut[i] || !shacklesOpen(run.state, t)) return false
        const released = cutLine(run.state, i, t)
        run.cutAt[i] = t
        unregisterCollisionTarget(shackleId(i))
        getExplosionPool()?.explode(at, DEATH_STYLES.stormPuff)
        if (released) release()
        return true
      },
    }))
    const crates = run.crates.map((crate, i) => ({
      id: crateId(i),
      kind: 'bonus' as const,
      getPosition: () => crate.at,
      radiusSq: CRATE_HIT_RADIUS ** 2,
      onHit: () => {
        if (!crate.live || crate.shot) return
        crate.shot = true
        crate.live = false
        unregisterCollisionTarget(crateId(i))
        scoreKill(SLIP_THE_MOORINGS.crateScore)
        emitKill(crate.at, SLIP_THE_MOORINGS.crateScore, DEATH_STYLES.kiteRaider)
        if (isE2E) e2eMoorings.shot += 1
      },
    }))
    return { shackles, crates }
  }, [run])

  useEffect(() => {
    if (isE2E) e2eMoorings.mounted = active
    return () => {
      targets.shackles.forEach((s) => unregisterCollisionTarget(s.id))
      targets.crates.forEach((c) => unregisterCollisionTarget(c.id))
      if (isE2E) e2eMoorings.mounted = false
    }
  }, [targets, active])

  useFrame(() => {
    const ship = shipRef.current
    const { state } = run
    const t = levelSeconds()
    const pose = shipPose(state.releasedAt, t, run.pose)
    if (ship) {
      ship.position.set(pose.x, pose.y, pose.z)
      ship.rotation.y = pose.yaw
    }
    const crates = cratesRef.current
    if (!rig || !ship || !crates) return
    const { phase, runId } = useGameStore.getState()
    if (runId !== run.runId) {
      run.runId = runId
      resetMoorings(state)
      run.announced = false
      run.bailed = false
      for (let i = 0; i < CRATE_COUNT; i++) {
        run.crates[i].live = run.crates[i].shot = false
        unregisterCollisionTarget(targets.crates[i].id)
      }
      // eslint-disable-next-line sc/no-hot-path-alloc -- once a run, on its restart
      if (isE2E) Object.assign(e2eMoorings, { cut: 0, releasedAt: null, falling: 0, shot: 0 })
    }
    const playing = phase === 'playing'
    if (playing && !run.bailed && state.releasedAt !== null && t >= bailOutAt(state.releasedAt)) {
      run.bailed = true
      // eslint-disable-next-line sc/no-hot-path-alloc -- once a run, as the raiders bail out
      const from = gondolaPoint(pose, { x: 0, y: 0, z: 0 })
      // eslint-disable-next-line sc/no-hot-path-alloc -- the same once-a-run join, each kite its own entry
      for (const to of BAIL_OUT.spots) joinEnemy({ type: 'kiteRaider', from, to, seconds: BAIL_OUT.seconds })
    }

    const open = playing && shacklesOpen(state, t)
    if (open !== run.shacklesUp) {
      run.shacklesUp = open
      for (let i = 0; i < LINE_COUNT; i++) {
        if (open && !state.cut[i]) registerCollisionTarget(targets.shackles[i])
        else unregisterCollisionTarget(targets.shackles[i].id)
      }
    }

    run.inv.compose(ship.position, ship.quaternion, ONE).invert()
    const rope = ship.geometry.attributes.position as THREE.BufferAttribute
    let at = rig.from
    for (let i = 0; i < LINE_COUNT; i++) {
      const slack = state.cut[i] ? Math.min(1, (t - run.cutAt[i]) / SLACK.seconds) : 0
      noseEye(i, pose, run.eye)
      if (slack > 0) {
        const length = run.eye.distanceTo(run.mast)
        run.end.set(run.mast.x, run.mast.y - length * SLACK.hang, run.mast.z)
        run.eye.lerp(run.end, slack)
      }
      run.dir.subVectors(run.eye, run.mast)
      const length = run.dir.length()
      run.q.setFromUnitVectors(UP, run.dir.divideScalar(length))
      at = writePart(rope, at, rig.line, run.m.compose(run.mast, run.q, run.s.set(1, length, 1)).premultiply(run.inv))
    }
    for (let i = 0; i < LINE_COUNT; i++) {
      at = writePart(rope, at, rig.shackle, state.cut[i] ? HIDDEN : run.m.makeTranslation(run.shackles[i]).premultiply(run.inv))
    }
    rope.clearUpdateRanges()
    rope.addUpdateRange(rig.from * 3, (at - rig.from) * 3)
    rope.needsUpdate = true

    let falling = 0
    for (let i = 0; i < CRATE_COUNT; i++) {
      const crate = run.crates[i]
      const out = !crate.shot && cratePosition(i, state.releasedAt, t, crate.at)
      if (out !== crate.live) {
        crate.live = out
        if (out && playing) registerCollisionTarget(targets.crates[i])
        else unregisterCollisionTarget(targets.crates[i].id)
      }
      if (out && !run.announced && t >= crateDropAt(i)) {
        run.announced = true
        eventBus.emit('wave:announce', CARGO_LABEL)
      }
      if (out) {
        crates.setMatrixAt(i, run.m.makeRotationY(t * 0.8 + i).setPosition(crate.at))
        falling += 1
      } else crates.setMatrixAt(i, HIDDEN)
    }
    crates.instanceMatrix.needsUpdate = true
    crates.visible = falling > 0
    if (isE2E) {
      e2eMoorings.cut = 0
      for (const c of state.cut) if (c) e2eMoorings.cut += 1
      e2eMoorings.releasedAt = state.releasedAt
      e2eMoorings.falling = falling
    }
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
  useEffect(() => () => Object.values(parts).forEach((a) => a.dispose()), [parts])
  return <Moorings active airship={parts.airship} material={parts.material} />
}
