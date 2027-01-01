import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { placeSound, sfx } from '@/audio/sfx'
import type { AtmosphereConfig } from '@/levels/environments/atmosphere'
import type { ArcTable } from '@/track/arcLength'
import { distanceAtT, tAtLoopDistance } from '@/track/arcLength.hot'
import { rideProgress } from '@/track/rideProgress.hot'
import type { HeightFunction } from '@/utils/terrainNoise'
import { bloomArches, bloomFlowers, bloomGrowth, NAVE_FLIES, NAVE_SHAFTS, type BloomSpan } from './bloom'
import { bloomGeometry } from './bloomGeometry'
import { TEMPLE_SITE, TEMPLE_HEIGHT } from './config'
import Fireflies from './Fireflies'
import { fireflies, godRays } from './jungleLayout'
import { sunShafts } from './jungleProps'
import { createBloomMaterial } from './jungleShaders'
import { DUSK } from '../../shared/dusk'
import { useDispose } from '../../shared/useDispose'

/** The nave's fireflies at night, a little bigger than the valley's (`JungleNight`). */
const NAVE_FLY_SIZE = 1.5
/** Where the horn sounds from: the temple's top. */
const HORN_AT = new THREE.Vector3(TEMPLE_SITE.x, TEMPLE_SITE.y + TEMPLE_HEIGHT, TEMPLE_SITE.z)

/**
 * The Bloom (#1418), level 8's mid-run twist: the temple's horn as the car leaves its passage, then the jungle growing in
 * over the ride (`bloom.ts`), creepers, leaves and flowers in one mesh grown by a uniform; the sun shafts through the nave's
 * gaps fading in by day and out again with the Guardian's dusk, and at night its fireflies.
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
      shafts: night ? null : sunShafts(godRays(track, groundFn, NAVE_SHAFTS, span.from, span.to), atmosphere),
      flies: night ? fireflies(track, groundFn, NAVE_FLIES, span.from, span.to) : null,
    }
  }, [night, track, groundFn, span, atmosphere])
  useDispose(a)

  const last = useRef(0)
  const group = useRef<THREE.Group>(null)
  useFrame(() => {
    const ridden = distanceAtT(track, rideProgress())
    const was = last.current
    last.current = ridden
    // The horn as the car passes the east door; not on a new run starting back at the station
    if (was < span.wake && ridden >= span.wake && ridden - was < span.grown - span.wake) sfx().templeHorn(placeSound(HORN_AT))
    const g = bloomGrowth(span, ridden)
    const testApi = window.__SC_TEST__
    // eslint-disable-next-line sc/no-hot-path-alloc -- only under `?e2e=1`
    if (testApi) testApi.bloom = { growth: g, wake: tAtLoopDistance(track, span.wake), nave: tAtLoopDistance(track, (span.grown + span.to) / 2) }
    a.growth.value = g
    // Nothing to draw before the east door: off the scene's draw list (and its object budget) until it starts to grow
    if (group.current) group.current.visible = g > 0
    if (a.shafts) a.shafts.material.opacity = g * (1 - DUSK.value)
  })

  return (
    <group ref={group}>
      <mesh geometry={a.geometry} material={a.material} />
      {a.shafts && <mesh {...a.shafts} renderOrder={3} />}
      {a.flies && <Fireflies flies={a.flies} size={NAVE_FLY_SIZE} on={a.growth} />}
    </group>
  )
}
