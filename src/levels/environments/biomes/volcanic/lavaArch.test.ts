import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { shippedLevel } from '@/levels/shippedLevels'
import { buildArcTable } from '@/track/arcLength'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { getTrackDimensions } from '@/track/trackDimensions'
import { mergePainted } from '../../shared/paintedParts'
import { archFalls, lavaArch } from './lavaArch'
import { OVERFLOW } from './overflow'

const { track } = shippedLevel('level5')
const table = buildArcTable(createTrackCurve(track))
const { eyeHeight, spineOffset, spineRadius } = getTrackDimensions(track)
const [arch, reef] = lavaArch()
const falls = mergePainted(archFalls())
const box = (geo: THREE.BufferGeometry) => new THREE.Box3().setFromBufferAttribute(geo.attributes.position as THREE.BufferAttribute)
const site = box(arch)
/** The rails' points under the arch and over the reef. */
const rails = Array.from({ length: table.count }, (_, i) => new THREE.Vector3(table.x[i], table.y[i], table.z[i]))
  .filter((p) => p.x > box(reef).min.x && p.x < box(reef).max.x && p.z > site.min.z && p.z < site.max.z)

describe('the lava arch on the camelbacks (level5, #2569)', () => {
  it('stands its reef out of the full lake and under the rails', () => {
    expect(rails.length).toBeGreaterThan(20)
    const { max } = box(reef)
    expect(max.y).toBeGreaterThan(OVERFLOW.high)
    for (const p of rails) expect(p.y + spineOffset - spineRadius).toBeGreaterThan(max.y)
  })

  it('leaves the rider room between its falls and under its top', () => {
    const at = falls.attributes.position
    const mesh = new THREE.Mesh(arch, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
    const up = new THREE.Raycaster()
    for (const p of rails) {
      for (let i = 0; i < at.count; i++) expect(Math.abs(at.getZ(i) - p.z)).toBeGreaterThan(3 * eyeHeight)
      up.set(p, new THREE.Vector3(0, 1, 0))
      for (const hit of up.intersectObject(mesh)) expect(hit.distance).toBeGreaterThan(10 * eyeHeight)
    }
  })
})
