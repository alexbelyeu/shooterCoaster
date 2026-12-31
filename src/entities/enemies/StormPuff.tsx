import { useCallback, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { lastShot } from '@/combat/hitFeedback'
import { windNow } from '@/combat/crosswind.hot'
import { CAMERA_TRAUMA_EVENT } from '@/combat/screenShake.hot'
import { eventBus } from '@/core/EventBus'
import { gameTime } from '@/core/gameClock'
import { STORM_FLASH_EVENT } from '@/ui/hud/SnowSplat'
import { STORM_PUFF_DEATH_STYLE } from '@/effects/worldDeathStyles/sky'
import EnemyBase, { type EnemyProps } from './EnemyBase'
import { useEnemyRandom } from './enemyRandom'
import { BOLT, STORM, THUNDERHEAD, boltSide, joinFlock, loseMember, roleOf, swellAt, threeOf } from './puffMerge'
import { boltPass, boltsBy, pulledTo, stepFlock, stormRise } from './puffMerge.hot'
import {
  PUFF_BOLT_FLEET, PUFF_BOLT_GEO, PUFF_BOLT_MAT, PUFF_FLEET, PUFF_GEO, PUFF_MAT, THUNDER_BOLT_GEO, THUNDERHEAD_DEATH_STYLE, THUNDER_FLEET, THUNDER_GEO, THUNDER_INNER_BOLTS,
} from './skyEnemyAssets'
import { PUFF_FLEE } from './slipAway.hot'
import { DODGE, DRIFT, FLASH, boltScale, dodgeEase, flashAt, nearMiss } from './stormPuffMotion.hot'
import { useFleetSeat } from './useFleetSeat'
import { useSlipAway } from './useSlipAway'

const SCALE = 8
/** How long (s) and how far (world units) a thunderhead shudders when a hit doesn't bring it down. */
const SHUDDER = { s: 0.3, amount: 9 } as const
const _shot = new THREE.Vector3()
const _to = new THREE.Vector3()
const _off = new THREE.Vector3()
const _anchor = new THREE.Vector3()
const _right = new THREE.Vector3()
const _up = new THREE.Vector3()

/**
 * A storm puff (brief: docs/art/ENEMIES.md, #1173): a small, scowling thundercloud drifting between Sky Harbour's
 * islands, its face to the rider. Its lightning bolt hangs small under it and cracks out yellow every few seconds, the
 * cloud swelling with it (`FLASH`). A shot that only just misses it sends it shying sideways off the shot's line
 * (`DODGE`); one left too long once the rider has seen it billows up out of the frame, unscored (`PUFF_FLEE`).
 *
 * In a `merge` wave (#1401, `puffMerge.ts`) it drifts towards two neighbours, faster on a gust, and stays while it does;
 * when the three touch, the one nearest their centre swells into a thunderhead and the other two are eaten. The
 * thunderhead stops fleeing, throws a bolt past the car every few seconds, takes `THUNDERHEAD.hits` hits, rains out when
 * shot down, and rises away unscored after `STORM.lifeS` s.
 */
export default function StormPuff(props: EnemyProps) {
  const { id, flock } = props
  const { phase, hand } = useEnemyRandom(id, (rng) => ({
    phase: rng() * Math.PI * 2,
    hand: rng() < 0.5 ? -1 : 1,
  }))
  const modelRef = useRef<THREE.Group>(null)
  const boltRef = useRef<THREE.Group>(null)
  const stormRef = useRef<THREE.Group>(null)
  const longBoltRef = useRef<THREE.Mesh>(null)
  const camera = useThree((s) => s.camera)
  const flee = useSlipAway(PUFF_FLEE)
  // Its dodge: from one offset to the next, starting at game second `at`; `serial` is the last shot it judged.
  const dodge = useRef({ from: new THREE.Vector3(), to: new THREE.Vector3(), at: -Infinity, serial: lastShot.serial })
  // Its place in its wave's flock (-1 until it arrives), and the thunderhead it may become.
  const member = useRef(-1)
  const [storm, setStorm] = useState(false)
  const stormed = useRef(false)
  const thunder = useRef({ hits: 0, shudderAt: -Infinity, bolts: 0, boltAt: -Infinity, end: new THREE.Vector3() })

  const updatePosition = useCallback(
    (mesh: THREE.Object3D, spawnPos: THREE.Vector3, time: number) => {
      let pull = 0
      let hold = false
      _anchor.copy(spawnPos)
      if (flock) {
        if (member.current < 0) member.current = joinFlock(flock, id, spawnPos, time)
        const m = member.current
        stepFlock(flock, time, windNow())
        const role = roleOf(flock, m)
        if (role !== 'free') {
          const three = threeOf(flock, m)!
          pulledTo(flock, m, time, _anchor)
          pull = three.pull
          hold = true
          if (role === 'eaten') {
            // Swallowed: no longer a target while it shrinks into the swelling cloud
            return swellAt(three, time) >= 1 ? 'escaped' : 'doomed'
          }
          if (role === 'host') {
            if (!stormed.current) {
              stormed.current = true
              setStorm(true)
            }
            const rise = stormRise(time - three.mergedAt - STORM.swellS)
            if (rise < 0) return 'escaped'
            mesh.position.set(_anchor.x, _anchor.y + Math.sin((time + phase) * DRIFT.rateY) * DRIFT.y + rise, _anchor.z)
            return
          }
        }
      }
      const fled = flee(mesh.position, time, hold)
      if (fled < 0) {
        if (flock && member.current >= 0) loseMember(flock, member.current)
        return 'escaped'
      }
      const d = dodge.current
      _off.lerpVectors(d.from, d.to, dodgeEase(time - d.at))
      if (d.serial !== lastShot.serial) {
        d.serial = lastShot.serial
        _shot.set(lastShot.x, lastShot.y, 0.5).unproject(camera).sub(camera.position).normalize()
        const toPuff = _to.copy(mesh.position).sub(camera.position)
        const along = toPuff.dot(_shot)
        toPuff.addScaledVector(_shot, -along)
        const miss = toPuff.length()
        if (along > 0 && nearMiss(miss) && time - d.at >= DODGE.cooldown) {
          // Away from the shot's line, mostly sideways
          toPuff.y *= 0.5
          d.from.copy(_off)
          d.to.copy(_off).addScaledVector(toPuff.normalize(), DODGE.distance)
          d.at = time
        }
      }
      // Drawn together, it stops wandering: its drift and dodge fade as the three close.
      const loose = 1 - pull
      const t = time + phase
      mesh.position.set(
        _anchor.x + (Math.sin(t * DRIFT.rateX) * DRIFT.x * hand + _off.x) * loose,
        _anchor.y + (Math.sin(t * DRIFT.rateY) * DRIFT.y + _off.y) * loose + fled,
        _anchor.z + (Math.sin(t * DRIFT.rateZ) * DRIFT.z + _off.z) * loose,
      )
    },
    [id, flock, phase, hand, flee, camera],
  )

  // A thunderhead takes `THUNDERHEAD.hits` hits, shuddering at each that doesn't bring it down.
  const absorbHit = useCallback(() => {
    if (!storm) return false
    const th = thunder.current
    th.hits++
    if (th.hits >= THUNDERHEAD.hits) return false
    th.shudderAt = gameTime()
    return true
  }, [storm])
  // Shot before its three touched: they never merge.
  const onHit = useCallback(() => {
    if (flock && member.current >= 0) loseMember(flock, member.current)
  }, [flock])
  const killBonus = useCallback(() => (storm ? { points: THUNDERHEAD.bonus, label: THUNDERHEAD.label } : null), [storm])

  useFrame(() => {
    const model = modelRef.current
    const bolt = boltRef.current
    if (!model?.parent || !bolt) return
    const yaw = Math.atan2(camera.position.x - model.parent.position.x, camera.position.z - model.parent.position.z)
    const now = gameTime()
    const flash = flashAt(now, phase)
    const three = flock && member.current >= 0 ? threeOf(flock, member.current) : null
    const swell = three && !three.broken ? swellAt(three, now) : 0
    const eaten = three !== null && three.members[0] !== member.current
    // An eaten puff shrinks into the thunderhead; the host's own puff gives way to it.
    model.visible = !storm
    model.rotation.y = yaw
    model.scale.setScalar(SCALE * (1 + FLASH.swell * flash) * (eaten ? 1 - swell : 1))
    bolt.scale.setScalar(boltScale(flash))
    const tower = stormRef.current
    if (!storm || !tower || !three) return
    const th = thunder.current
    const grow = swell * swell * (3 - 2 * swell)
    tower.rotation.y = yaw
    tower.scale.setScalar(SCALE * (1 + (STORM.scale - 1) * grow) * (1 + FLASH.swell * flash))
    const shook = now - th.shudderAt
    tower.position.x = shook < SHUDDER.s ? Math.sin(shook * 70) * SHUDDER.amount * (1 - shook / SHUDDER.s) : 0
    // The lightning inside flickers with its tell and with every bolt it throws.
    const since = now - three.mergedAt - STORM.swellS
    const thrown = boltsBy(since)
    const lit = flash > 0 || now - th.boltAt < BOLT.showS
    for (let i = 1; i < tower.children.length; i++) tower.children[i].visible = lit
    const long = longBoltRef.current
    if (!long) return
    if (thrown > th.bolts) {
      th.bolts = thrown
      th.boltAt = now
      _right.setFromMatrixColumn(camera.matrixWorld, 0)
      _up.setFromMatrixColumn(camera.matrixWorld, 1)
      boltPass(model.parent.position, camera.position, _right, _up, boltSide(thrown - 1), th.end)
      eventBus.emit(STORM_FLASH_EVENT, boltSide(thrown - 1))
      eventBus.emit(CAMERA_TRAUMA_EVENT, BOLT.trauma[0], BOLT.trauma[1])
    }
    long.visible = now - th.boltAt < BOLT.showS
    if (long.visible) {
      long.lookAt(th.end)
      long.scale.set(1, 1, model.parent.position.distanceTo(th.end) / model.parent.scale.x)
    }
  })
  const cloudRef = useFleetSeat(PUFF_FLEET)
  const boltMeshRef = useFleetSeat(PUFF_BOLT_FLEET)
  const towerRef = useFleetSeat(storm ? THUNDER_FLEET : null)
  const inner0 = useFleetSeat(storm ? PUFF_BOLT_FLEET : null)
  const inner1 = useFleetSeat(storm ? PUFF_BOLT_FLEET : null)
  const inner2 = useFleetSeat(storm ? PUFF_BOLT_FLEET : null)
  const inner = [inner0, inner1, inner2]

  return (
    <EnemyBase
      {...props}
      updatePosition={updatePosition}
      onHit={onHit}
      absorbHit={absorbHit}
      killBonus={killBonus}
      radiusScale={storm ? STORM.radius : 1}
      deathStyle={storm ? THUNDERHEAD_DEATH_STYLE : STORM_PUFF_DEATH_STYLE}
    >
      <group ref={modelRef} scale={[SCALE, SCALE, SCALE]}>
        <mesh ref={cloudRef} geometry={PUFF_GEO} material={PUFF_MAT} />
        <group ref={boltRef} position={[0.3, -1.4, 0.8]}>
          <mesh ref={boltMeshRef} geometry={PUFF_BOLT_GEO} material={PUFF_BOLT_MAT} />
        </group>
      </group>
      {storm && (
        <>
          <group ref={stormRef} scale={[SCALE, SCALE, SCALE]}>
            <mesh ref={towerRef} geometry={THUNDER_GEO} material={PUFF_MAT} />
            {THUNDER_INNER_BOLTS.map(([x, y, z, roll], i) => (
              <group key={i} position={[x, y, z]} rotation={[0, 0, roll]} scale={[0.9, 0.9, 0.9]} visible={false}>
                <mesh ref={inner[i]} geometry={PUFF_BOLT_GEO} material={PUFF_BOLT_MAT} />
              </group>
            ))}
          </group>
          <mesh ref={longBoltRef} geometry={THUNDER_BOLT_GEO} material={PUFF_BOLT_MAT} visible={false} />
        </>
      )}
    </EnemyBase>
  )
}
