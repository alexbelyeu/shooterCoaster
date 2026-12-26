import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { EnemyFleet } from '@/entities/enemies/enemyFleet'
import { getCollisionTargets, registerCollisionTarget, unregisterCollisionTarget, type TargetSpec } from './CollisionManager'
import { clearTargets, isTarget, markTargets } from './standOut.hot'

const spots = new THREE.InstancedMesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial(), 2)
const at = new THREE.Vector3(3, 4, 5)
const base = { getPosition: () => at, radiusSq: 4, onHit: () => {} }
const body = () => {
  const group = new THREE.Group()
  const mesh = new THREE.Mesh()
  group.add(new THREE.Group().add(mesh))
  return { group, mesh }
}
const marks = (spec: TargetSpec, mesh: THREE.Object3D) => {
  registerCollisionTarget(spec)
  markTargets(spots)
  return isTarget(mesh)
}

afterEach(() => {
  for (const t of [...getCollisionTargets()]) unregisterCollisionTarget(t.id)
  markTargets(spots)
})

describe('Stand-out targets (#2770)', () => {
  it('marks every mesh of a target for as long as it can be hit', () => {
    const { group, mesh } = body()
    markTargets(spots)
    expect(isTarget(mesh), 'a shut weak point').toBe(false)
    expect(marks({ ...base, id: 'wp', weakPoint: true, drawnBy: () => group }, mesh), 'its window open').toBe(true)
    expect(isTarget(new THREE.Mesh())).toBe(false)
    unregisterCollisionTarget('wp')
    markTargets(spots)
    expect(isTarget(mesh), 'shut again').toBe(false)
  })

  it('lets go of the targets when cleared', () => {
    const { group, mesh } = body()
    expect(marks({ ...base, id: 'wp', weakPoint: true, drawnBy: () => group }, mesh)).toBe(true)
    clearTargets()
    expect(isTarget(mesh)).toBe(false)
  })

  it('never marks a climber, a decoy or a shut champion', () => {
    const { group, mesh } = body()
    expect(marks({ ...base, id: 'climber', kind: 'bystander' }, mesh)).toBe(false)
    expect(marks({ ...base, id: 'decoy', kind: 'decoy' }, mesh)).toBe(false)
    const champion = registerCollisionTarget({ ...base, id: 'champion', kind: 'prop', onHit: () => true, drawnBy: () => group })
    champion.kind = 'shield'
    markTargets(spots)
    expect(isTarget(mesh)).toBe(false)
    expect(spots.count).toBe(0)
  })

  it('marks a fleet that draws a target', () => {
    const { group, mesh } = body()
    const fleet = new EnemyFleet(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial(), 4)
    fleet.join(new THREE.Mesh(), new THREE.Scene())
    expect(marks({ ...base, id: 'drone', drawnBy: () => group }, fleet)).toBe(false)
    fleet.join(mesh, new THREE.Scene())
    expect(isTarget(fleet)).toBe(true)
  })

  it('rings the hit sphere of a target that is a spot on a bigger mesh, as many as there is room for', () => {
    for (const id of ['a', 'b', 'c']) registerCollisionTarget({ ...base, id, drawnBy: null })
    markTargets(spots)
    expect(spots.count).toBe(2)
    const m = new THREE.Matrix4()
    spots.getMatrixAt(0, m)
    expect(new THREE.Vector3().setFromMatrixPosition(m)).toEqual(at)
    expect(m.getMaxScaleOnAxis()).toBe(2)
  })
})

/** The source of `dir/<name>.tsx`, and of the components it draws from the same folder. */
function drawnFrom(dir: string, name: string, seen = new Set<string>()): string {
  if (seen.has(name)) return ''
  seen.add(name)
  const source = readFileSync(new URL(`${dir}/${name}.tsx`, import.meta.url), 'utf8')
  const parts = [...source.matchAll(/^import (\w+).* from '\.\/(\w+)'/gm)].filter(([, as]) => source.includes(`<${as}`))
  return source + parts.map(([, , file]) => drawnFrom(dir, file, seen)).join('')
}
const listed = (file: string, table: string) => {
  const source = readFileSync(new URL(file, import.meta.url), 'utf8')
  return [...source.slice(source.indexOf(table)).matchAll(/^ {2}(\w+): (\w+),/gm)].map(([, type, component]) => ({ type, component }))
}

// `registerCollisionTarget` takes no shootable target without its `drawnBy`, so whoever registers through the two bases has the edge.
describe('every enemy and boss has the edge', () => {
  const enemies = listed('../entities/enemies/enemyComponents.ts', 'ENEMY_COMPONENTS')
  const bosses = listed('../entities/bosses/bossComponents.ts', 'BOSS_COMPONENTS')

  it('reads both tables', () => {
    expect(enemies.length).toBeGreaterThan(30)
    expect(bosses.length).toBeGreaterThanOrEqual(10)
  })
  it.each(enemies)('$type', ({ component }) => {
    expect(drawnFrom('../entities/enemies', component)).toContain('drawnBy: () => meshRef.current')
  })
  it.each(bosses)('$type', ({ component }) => {
    expect(drawnFrom('../entities/bosses', component)).toContain('drawnBy: () => parts.get(w.id)')
  })
})
