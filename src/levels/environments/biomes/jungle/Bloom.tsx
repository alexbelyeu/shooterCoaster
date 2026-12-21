import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { placeSound, sfx } from '@/audio/sfx'
import { gameTime } from '@/core/gameClock'
import { isCoarsePointer, useQualityProfile } from '@/canvas/useRenderBudget'
import { buildDotTexture } from '@/levels/environments/shared/lampGlow'
import type { AtmosphereConfig } from '@/levels/environments/atmosphere'
import type { ArcTable } from '@/track/arcLength'
import { distanceAtT, tAtLoopDistance } from '@/track/arcLength.hot'
import { rideProgress } from '@/track/rideProgress.hot'
import type { HeightFunction } from '@/utils/terrainNoise'
import { bloomArches, bloomFlowers, bloomGrowth, bloomShafts, naveFireflies, type BloomSpan } from './bloom'
import { bloomGeometry } from './bloomGeometry'
import { TEMPLE, TEMPLE_HEIGHT } from './config'
import { fireflyCount } from './jungleLayout'
import { raysGeometry } from './jungleProps'
import { createBloomMaterial, createFireflyMaterial, fireflyGeometry } from './jungleShaders'
import { useDispose } from '../../shared/useDispose'

/** The nave's fireflies at night, a little bigger than the valley's (`JungleNight`). */
const NAVE_FLY_SIZE = 1.5
/** Where the horn sounds from: the temple's top. */
const HORN_AT = new THREE.Vector3(TEMPLE.x, TEMPLE.ground + TEMPLE_HEIGHT, TEMPLE.z)

/**
 * The Bloom (#1418), level 8's mid-run twist: the temple's horn as the car leaves its passage, then the jungle growing in
 * over the ride (`bloom.ts`), creepers, leaves and flowers in one mesh grown by a uniform; the sun shafts through the nave's
 * gaps fading in by day, and at night its fireflies.
 */
export default function Bloom({
  track,
  groundFn,
  span,
  atmosphere,
  night,
}: {
  track: ArcTable
  groundFn: HeightFunction
  span: BloomSpan
  atmosphere: AtmosphereConfig
  night: boolean
}) {
  const a = useMemo(() => {
    const { material, growth } = createBloomMaterial()
    return {
      growth,
      material,
      geometry: bloomGeometry(bloomArches(track, groundFn, span), bloomFlowers(track, groundFn, span)),
    }
  }, [track, groundFn, span])
  useDispose(a.geometry, a.material)

  const shafts = useMemo(() => {
    if (night) return null
    return {
      geometry: raysGeometry(bloomShafts(track, groundFn, span), atmosphere.sunDirection, atmosphere.sunLightColor),
      material: new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, opacity: 0 }),
    }
  }, [night, track, groundFn, span, atmosphere])
  useEffect(() => () => {
    shafts?.geometry.dispose()
    shafts?.material.dispose()
  }, [shafts])

  const flies = useMemo(() => {
    if (!night) return null
    const dot = buildDotTexture()
    return { dot, geometry: fireflyGeometry(naveFireflies(track, groundFn, span)), material: createFireflyMaterial(dot, NAVE_FLY_SIZE) }
  }, [night, track, groundFn, span])
  useEffect(() => () => {
    if (flies) Object.values(flies).forEach((r) => r.dispose())
  }, [flies])
  const { particleScale } = useQualityProfile()
  useEffect(() => {
    if (flies) flies.geometry.setDrawRange(0, fireflyCount(flies.geometry.getAttribute('position').count, isCoarsePointer, particleScale))
  }, [flies, particleScale])

  useEffect(() => {
    const testApi = window.__SC_TEST__
    if (!testApi) return
    testApi.bloom = { growth: 0, wake: tAtLoopDistance(track, span.wake), nave: tAtLoopDistance(track, (span.grown + span.to) / 2) }
    return () => {
      testApi.bloom = null
    }
  }, [track, span])

  const last = useRef(0)
  const group = useRef<THREE.Group>(null)
  useFrame(({ size, viewport }) => {
    const ridden = distanceAtT(track, rideProgress())
    const was = last.current
    last.current = ridden
    // The horn as the car passes the east door; not on a new run starting back at the station
    if (was < span.wake && ridden >= span.wake && ridden - was < span.grown - span.wake) sfx().templeHorn(placeSound(HORN_AT))
    const g = bloomGrowth(span, ridden)
    const testApi = window.__SC_TEST__
    if (testApi?.bloom) testApi.bloom.growth = g
    a.growth.value = g
    // Nothing to draw before the east door: off the scene's draw list (and its object budget) until it starts to grow
    if (group.current) group.current.visible = g > 0
    if (shafts) shafts.material.opacity = g
    if (flies) {
      flies.material.uniforms.uOn.value = g
      flies.material.uniforms.uTime.value = gameTime()
      flies.material.uniforms.uScale.value = size.height * viewport.dpr * 0.5
    }
  })

  return (
    <group ref={group}>
      <mesh geometry={a.geometry} material={a.material} />
      {shafts && <mesh geometry={shafts.geometry} material={shafts.material} renderOrder={3} />}
      {flies && <points geometry={flies.geometry} material={flies.material} frustumCulled={false} />}
    </group>
  )
}
