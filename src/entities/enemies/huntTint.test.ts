import { Group, Mesh } from 'three'
import { describe, expect, it } from 'vitest'
import { dangerBlink } from '@/combat/belay'
import { DUST_BUNNY_HUNT_MAT, DUST_BUNNY_MAT, GYM_ENEMY_WARMUP, RAT_HUNT_MAT, RAT_MAT } from './gymEnemyAssets'
import { flashMesh, restoreMesh } from './hitFlash'
import { HUNT_GLOW, huntGlow, tintHunter } from './huntTint.hot'
import { ENEMY_HIT_FLASH_MAT } from './SharedEnemyAssets'

const rat = () => {
  const [body, head, snout] = [new Group(), new Mesh(undefined, RAT_MAT), new Mesh(undefined, RAT_MAT)]
  const pivot = new Group().add(snout)
  return { body: body.add(head, pivot), meshes: [head, snout] }
}

describe('a hunting pest glows (#3210)', () => {
  it('tints every part while it hunts and puts its own paint back after', () => {
    const { body, meshes } = rat()
    tintHunter(body, RAT_MAT, RAT_HUNT_MAT, true, 1)
    expect(meshes.map((m) => m.material)).toEqual([RAT_HUNT_MAT, RAT_HUNT_MAT])
    tintHunter(body, RAT_MAT, RAT_HUNT_MAT, false, 1)
    expect(meshes.map((m) => m.material)).toEqual([RAT_MAT, RAT_MAT])
  })

  it('leaves the hit flash alone, and a hunt that ended under it leaves no glow behind', () => {
    const { body, meshes } = rat()
    tintHunter(body, RAT_MAT, RAT_HUNT_MAT, true, 1)
    body.traverse(flashMesh)
    tintHunter(body, RAT_MAT, RAT_HUNT_MAT, false, 1.05)
    expect(meshes.map((m) => m.material)).toEqual([ENEMY_HIT_FLASH_MAT, ENEMY_HIT_FLASH_MAT])
    body.traverse(restoreMesh)
    tintHunter(body, RAT_MAT, RAT_HUNT_MAT, false, 1.1)
    expect(meshes.map((m) => m.material)).toEqual([RAT_MAT, RAT_MAT])
  })

  it("is brightest on the chevron's amber beat and never goes out between beats", () => {
    for (const t of [13.6, 13.7, 13.8, 13.9]) expect(huntGlow(t)).toBe(dangerBlink(t) ? HUNT_GLOW.beat : HUNT_GLOW.rest)
    expect(HUNT_GLOW.beat).toBeGreaterThan(HUNT_GLOW.rest)
    expect(HUNT_GLOW.rest).toBeGreaterThan(0)
  })

  it('is warmed up, and compiles no program its own paint does not', () => {
    for (const [own, hunt] of [[RAT_MAT, RAT_HUNT_MAT], [DUST_BUNNY_MAT, DUST_BUNNY_HUNT_MAT]]) {
      expect(GYM_ENEMY_WARMUP).toContain(hunt)
      expect(hunt.customProgramCacheKey()).toBe(own.customProgramCacheKey())
    }
  })
})
