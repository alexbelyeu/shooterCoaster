import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { shippedLevels } from '@/levels/shippedLevels'
import { RUN_SECONDS } from '@/levels/pacing'
import { buildArcTable } from '@/track/arcLength'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { withTunnels } from '@/track/setPieces'
import { getTrackDimensions } from '@/track/trackDimensions'
import { rideModel, rideProfile } from '@/track/ridePhysics'
import { riddenAt } from '@/track/ridePhysics.hot'
import { indexAhead, trackView } from '@/entities/spawning/spawnPlacement'
import { createHeightFunction, createTerrainSurface, getTerrainMeshSize, sampleTrackPath } from '@/utils/terrainNoise'
import { championPath, createFight } from '../../shared/champion'
import { pathAt } from '../../shared/champion.hot'
import { champion } from './champion'

const [TIP, PAD] = [2, 3] // among his parts

describe('the tongue-tied frog', () => {
  const { track } = shippedLevels().find((l) => l.id === 'level8')!
  const { trackScale } = getTrackDimensions(track)
  const curve = createTrackCurve(track)
  const table = withTunnels(buildArcTable(curve), track.tunnels, trackScale)
  const heightFn = createHeightFunction('jungle', sampleTrackPath((t) => curve.getPointAt(t)))
  const drawn = createTerrainSurface(heightFn, getTerrainMeshSize('jungle'))
  const profile = rideProfile(table, rideModel(track, table), RUN_SECONDS)
  const path = championPath(champion, table, profile, trackScale, heightFn)

  it.each([1.75, 2, 3])('keeps the middle of his pad and the tip of his tongue out of the ground all fight, at %f hits a second (#2831)', (rate) => {
    const body = new THREE.Group()
    for (const geometry of champion.build()) body.add(new THREE.Mesh(geometry))
    const padTop = new THREE.Box3().setFromObject(body.children[PAD]).max.y
    const tipEnd = new THREE.Box3().setFromObject(body.children[TIP]).min.y
    const anchor = new THREE.Group().add(body)
    const fight = createFight(champion)
    const point = new THREE.Vector3()
    const over = (part: number, y: number) => {
      body.children[part].localToWorld(point.set(0, y, 0))
      return point.y - drawn(point.x, point.z)
    }
    let landed = 0
    for (let age = 0; age < champion.seconds; age += 0.05) {
      fight.tick(age)
      if (landed < champion.targets[0].hits - 1 && age * rate >= landed + 1) {
        fight.hit(0)
        landed++
      }
      const { eye } = trackView(table, indexAhead(table, 0, riddenAt(profile, champion.from + age) % table.length), trackScale)
      pathAt(path, age, anchor.position)
      anchor.rotation.y = Math.atan2(eye.x - anchor.position.x, eye.z - anchor.position.z)
      champion.pose(body, fight.state)
      anchor.updateMatrixWorld()
      expect(over(PAD, padTop), `pad, ${age.toFixed(2)} s in`).toBeGreaterThan(0)
      expect(over(TIP, tipEnd), `tongue, ${age.toFixed(2)} s in`).toBeGreaterThan(0)
    }
    expect(landed).toBe(champion.targets[0].hits - 1)
  })
})
