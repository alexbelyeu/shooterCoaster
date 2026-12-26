import { useRef, useMemo, useCallback, useEffect } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useGameStore } from '@/store/useGameStore'
import { countsForAccuracy, getCollisionTargets, processFlaggedHits, statueCount, type CollisionTarget } from '@/combat/CollisionManager'
import { MAX_PIERCE, WEAPONS, type WeaponType } from '@/combat/weapons/weaponTypes'
import { watchTrickView } from '@/combat/trickView.hot'
import { splashHits, spreads } from '@/combat/splash.hot'
import { addShotLink } from './shotLinks.hot'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import { placeSound, sfx } from '@/audio/sfx'
import { missScale, type WorldMiss } from '@/effects/missPuff'
import type { HeightFunction } from '@/utils/terrainNoise'
import { MISS_REACH, meetsGround, targetAhead } from './groundHit.hot'
import { sceneryMet } from '@/combat/scenery.hot'
import { levelSeconds } from '@/core/gameClock'
import { lastShot, muzzleTips, type Player } from '@/combat/hitFeedback'
import { e2eBullets, isE2E } from '@/testing/e2eState'
import type { Bullet } from './bulletPoolHandle'
import { setBulletPool } from './bulletPoolHandle'
import { BULLETS_PER_GUN, BULLET_LIFETIME_MS, BULLET_SPEED_PER_SEC, collideSegment, hitWidthOn, noCountedHit, resetPierce, segmentDistanceSq, stepBullet } from './bulletMotion.hot'
import { driftAt, readsTheWind } from '@/combat/crosswind'
import { BULLET_RADIUS_PER_SIZE, drawnBulletRadius, muzzleOffsetWeight, screenRadiusFraction } from './bulletVisual'


const _forward = new THREE.Vector3()
const _drawn = new THREE.Vector3()
const _toBullet = new THREE.Vector3()
const _landed = new THREE.Vector3()
const noLevel: HeightFunction = () => -Infinity

/** How near the line the bullet was aimed along, without the gust's drift, passes `centre` this frame (#1398). */
function straightMiss(bullet: Bullet, centre: THREE.Vector3): number {
  const back = driftAt(bullet.travelledPrev, bullet.wind)
  const front = driftAt(bullet.travelled, bullet.wind)
  const w = bullet.windDir
  const a = bullet.prev
  const b = bullet.position
  return Math.sqrt(segmentDistanceSq(
    a.x - w.x * back, a.y - w.y * back, a.z - w.z * back,
    b.x - w.x * front, b.y - w.y * front, b.z - w.z * front,
    centre.x, centre.y, centre.z,
  ))
}

interface BulletPoolProps {
  miss: WorldMiss
  /** What a miss lands on, under the world's `miss.over`. */
  groundFn: HeightFunction
  /** Guns that fire from it. */
  guns?: 1 | 2
  bulletSize?: number
  bulletColor?: string
}

/** Flags a hit for `processFlaggedHits`: pure math in the loop, side effects after it. */
function flagHit(target: CollisionTarget, bullet: Bullet): void {
  target.hitThisFrame = true
  target.firstHitThisFrame = !bullet.answered && noCountedHit(bullet, countsForAccuracy)
  target.hitInFrenzy = bullet.firedInFrenzy
  target.pull = bullet.pull
  target.hitBy = bullet.player
  target.splash = spreads(target, bullet.weapon) ? bullet.weapon : null
  if (bullet.weapon.shot?.kind === 'line') {
    const at = target.getPosition()
    addShotLink(bullet.lastHit, at, bullet.weapon)
    bullet.lastHit.copy(at)
  }
  if (target.kind !== 'statue') {
    target.windReadThisFrame = bullet.windReadable && readsTheWind(bullet.wind, straightMiss(bullet, target.getPosition()), bullet.hitScale * hitWidthOn(target, bullet.weapon) * Math.sqrt(target.radiusSq))
  }
}

export default function BulletPool({
  miss,
  groundFn,
  guns = 1,
  bulletSize = 10,
  bulletColor = '#ff0000',
}: BulletPoolProps) {
  const poolSize = BULLETS_PER_GUN * guns
  const meshRef = useRef<THREE.InstancedMesh>(null)

  const bullets = useMemo<Bullet[]>(() => {
    const arr: Bullet[] = []
    for (let i = 0; i < poolSize; i++) {
      arr.push({
        alive: false,
        bornAt: 0,
        position: new THREE.Vector3(0, -9999, 0),
        prev: new THREE.Vector3(0, -9999, 0),
        direction: new THREE.Vector3(0, 0, -1),
        weapon: WEAPONS.blaster,
        hitScale: 1,
        lastHit: new THREE.Vector3(),
        muzzleOffset: new THREE.Vector3(),
        muzzlePending: false,
        travelled: 0,
        landed: false,
        answered: false,
        firedInFrenzy: false,
        pull: 0,
        player: 0,
        windDir: new THREE.Vector3(),
        wind: 0,
        windReadable: true,
        travelledPrev: 0,
        pierce: 1,
        hitCount: 0,
        hitTargets: new Array(MAX_PIERCE).fill(null),
      })
    }
    return arr
  }, [poolSize])

  const liveBulletBuffer = useRef<Bullet[]>(new Array(poolSize))
  const nextFreeIndex = useRef(0)
  const tempMatrix = useMemo(() => new THREE.Matrix4(), [])
  const scaleVec = useRef(new THREE.Vector3()).current

  const fire = useCallback(
    (origin: THREE.Vector3, direction: THREE.Vector3, hitScale: number, weapon: WeaponType, windDir: THREE.Vector3, wind: number, windReadable: boolean, player: Player): boolean => {
      // Scan from last known free index, wrapping around once
      let bullet: Bullet | null = null
      for (let i = 0; i < poolSize; i++) {
        const idx = (nextFreeIndex.current + i) % poolSize
        if (!bullets[idx].alive) {
          bullet = bullets[idx]
          nextFreeIndex.current = (idx + 1) % poolSize
          break
        }
      }
      if (!bullet) return false

      bullet.alive = true
      bullet.bornAt = performance.now()
      bullet.position.copy(origin)
      bullet.prev.copy(origin)
      bullet.direction.copy(direction).normalize()
      bullet.weapon = weapon
      bullet.hitScale = hitScale
      bullet.muzzlePending = true
      bullet.travelled = 0
      bullet.landed = false
      bullet.answered = false
      bullet.firedInFrenzy = useGameStore.getState().frenzy !== 'off'
      bullet.pull = lastShot.serial
      bullet.player = player
      bullet.wind = wind
      bullet.windDir.copy(windDir)
      bullet.windReadable = windReadable
      bullet.travelledPrev = 0
      resetPierce(bullet, weapon.pierce)
      return true
    },
    [bullets, poolSize],
  )


  useEffect(() => {
    if (meshRef.current) meshRef.current.count = 0
  }, [])

  useEffect(() => {
    setBulletPool({ fire })
    return () => setBulletPool(null)
  }, [fire])

  useFrame(({ camera }, delta) => {
    if (!meshRef.current || useGameStore.getState().phase !== 'playing') return

    watchTrickView(camera)
    const now = performance.now()
    const mesh = meshRef.current
    const fullRadius = bulletSize * BULLET_RADIUS_PER_SIZE
    const fov = (camera as THREE.PerspectiveCamera).fov ?? 75
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(fov / 2))
    // From the pose, not matrixWorld: the coaster camera moved this frame and has not rendered yet.
    _forward.set(0, 0, -1).applyQuaternion(camera.quaternion)
    const testStep = isE2E ? (window.__SC_TEST__?.bulletStep ?? null) : null
    const testHitOnly = isE2E ? (window.__SC_TEST__?.bulletsHitOnly ?? null) : null
    let maxFrac = 0
    let newestBorn = -Infinity
    // Only live bullets are drawn, packed first: the idle pool used to cost ~39k triangles.
    let drawn = 0
    let live = 0
    const over = miss.over
    const level = over ? over.y : noLevel
    const targets = getCollisionTargets()

    for (let i = 0; i < poolSize; i++) {
      const bullet = bullets[i]
      if (!bullet.alive) continue

      if (bullet.muzzlePending) {
        bullet.muzzlePending = false
        // WeaponViewModel (priority -1) has already turned the gun to the shot: the tracer starts from this same tip.
        const tip = muzzleTips[bullet.player]
        if (tip.ready) bullet.muzzleOffset.set(tip.x, tip.y, tip.z).applyQuaternion(camera.quaternion).add(camera.position).sub(bullet.position)
        else bullet.muzzleOffset.set(0, 0, 0)
        bullet.lastHit.addVectors(bullet.position, bullet.muzzleOffset)
      }
      if (testStep === null && now - bullet.bornAt > BULLET_LIFETIME_MS) {
        bullet.alive = false
        bullet.position.set(0, -9999, 0)
        continue
      }
      // Time-based (not per-frame) travel; the hit test below sweeps prev → position.
      bullet.prev.copy(bullet.position)
      stepBullet(bullet.position, bullet.direction, BULLET_SPEED_PER_SEC, testStep ?? delta)
      const step = bullet.prev.distanceTo(bullet.position)
      bullet.travelledPrev = bullet.travelled
      bullet.travelled += step
      // A gust drifts it across the view by the bend's growth this step (#1398).
      if (bullet.wind !== 0) bullet.position.addScaledVector(bullet.windDir, driftAt(bullet.travelled, bullet.wind) - driftAt(bullet.travelledPrev, bullet.wind))

      liveBulletBuffer.current[live++] = bullet

      // A shot that scenery answers is no miss (#2688), and flies on undrawn unless a target is close behind.
      const spot = bullet.landed ? undefined : sceneryMet(bullet.prev, bullet.position, levelSeconds())
      if (spot) {
        spot.onHit()
        if (!bullet.answered && noCountedHit(bullet, countsForAccuracy)) useGameStore.getState().registerHit(bullet.firedInFrenzy)
        useGameStore.getState().keepChain()
        bullet.answered = true
        bullet.landed = !targetAhead(bullet.prev, bullet.direction, targets, bullet.hitScale, bullet.weapon)
      }

      // A miss ends where it lands, to the eye: it flies on undrawn, so whatever it would have hit it still hits.
      if (!bullet.landed && bullet.hitCount === 0 && bullet.travelledPrev < MISS_REACH && meetsGround(bullet.prev, bullet.position, groundFn, level, _landed) && !miss.open?.(_landed.x, _landed.z) && !targetAhead(bullet.prev, bullet.direction, targets, bullet.hitScale, bullet.weapon)) {
        bullet.landed = true
        getExplosionPool()?.puff(_landed, over && groundFn(_landed.x, _landed.z) <= level(_landed.x, _landed.z) ? over.puff : miss.puff, missScale(_landed.distanceTo(camera.position)))
        sfx().miss(placeSound(_landed))
      }
      if (bullet.landed) continue

      _drawn.copy(bullet.muzzleOffset).multiplyScalar(muzzleOffsetWeight(bullet.travelled)).add(bullet.position)
      const depth = _toBullet.subVectors(_drawn, camera.position).dot(_forward)
      const radius = drawnBulletRadius(fullRadius, depth, tanHalf)
      scaleVec.set(radius, radius, radius)
      tempMatrix.makeTranslation(_drawn.x, _drawn.y, _drawn.z)
      tempMatrix.scale(scaleVec)
      mesh.setMatrixAt(drawn++, tempMatrix)

      if (isE2E && radius > 0) {
        maxFrac = Math.max(maxFrac, screenRadiusFraction(radius, depth, tanHalf))
        if (bullet.bornAt > newestBorn) {
          newestBorn = bullet.bornAt
          e2eBullets.newest.copy(_drawn)
        }
      }
    }

    mesh.count = drawn
    mesh.instanceMatrix.needsUpdate = true
    if (isE2E) {
      e2eBullets.drawn = live
      e2eBullets.screenFrac = maxFrac
      e2eBullets.maxScreenFrac = Math.max(e2eBullets.maxScreenFrac, maxFrac)
      e2eBullets.hasNewest = newestBorn > -Infinity
    }

    // Centralized collision pass — flag hits first, process after
    if (targets.length > 0 && live > 0) {
      // Phase 1: pure math — flag hits, no side effects
      const iceStands = statueCount() > 0
      for (let b = live - 1; b >= 0; b--) {
        const bullet = liveBulletBuffer.current[b]
        if (!bullet.alive) continue
        if (collideSegment(bullet, targets, testHitOnly, flagHit, iceStands)) {
          bullet.alive = false
          bullet.position.set(0, -9999, 0)
        }
      }

      // The guns that take more than their bullet meets, once every bullet has its own target.
      splashHits(targets, camera)

      // Phase 2: process hits — side effects happen outside the hot loop
      processFlaggedHits()
    }
  })

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, poolSize]} frustumCulled={false}>
      <sphereGeometry args={[1, 8, 8]} />
      <meshStandardMaterial
        color={bulletColor}
        emissive={bulletColor}
        emissiveIntensity={2}
        toneMapped={false}
      />
    </instancedMesh>
  )
}
