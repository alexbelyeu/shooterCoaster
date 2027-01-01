import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createFight } from '../../shared/champion'
import { champion } from './champion'

const WING = 2
const SLAB = 4 // his first slab among the parts: body, sun and two wings come before

/** The share of the middle slab the rider sees, of the whole of its outline, once the six about it have dropped and it has taken `hits` of its own. */
function middleSeen(hits: number): number {
  const body = new THREE.Group()
  for (const geometry of champion.build()) body.add(new THREE.Mesh(geometry))
  const fight = createFight(champion)
  fight.tick(0)
  for (let i = 1; i < champion.targets.length; i++) fight.hit(i)
  for (let n = 0; n < hits; n++) fight.hit(0)
  fight.tick(champion.seconds - 0.1)
  champion.pose(body, fight.state)
  body.position.set(0, 0, 0)
  body.updateMatrixWorld()
  const slab = body.children[SLAB]
  const eye = new THREE.Raycaster(new THREE.Vector3(0, 0, champion.ahead))
  let outline = 0
  let seen = 0
  for (let x = -40; x <= 40; x += 4) {
    for (let y = -40; y <= 40; y += 4) {
      eye.ray.direction.set(x, y, -champion.ahead).normalize()
      if (!eye.intersectObject(slab).length) continue
      outline++
      if (eye.intersectObject(body)[0].object === slab) seen++
    }
  }
  return seen / outline
}

describe('the sun scarab', () => {
  it.each([0, 1])('shows his last slab in front of the grown sun, %i hits into its two (#2815)', (hits) => {
    expect(middleSeen(hits)).toBeGreaterThan(0.85)
  })

  /** His wings' size `seconds` into a fight, every slab shot off at `beatenAt` if it is given. */
  function wingsAt(seconds: number, beatenAt?: number): number {
    const body = new THREE.Group()
    for (const geometry of champion.build()) body.add(new THREE.Mesh(geometry))
    const fight = createFight(champion)
    for (let age = 0; age <= seconds; age += 0.1) {
      fight.tick(age)
      if (beatenAt !== undefined && age >= beatenAt && !fight.state.beaten) champion.targets.forEach(({ hits }, i) => { for (let n = 0; n < hits; n++) fight.hit(i) })
      champion.pose(body, fight.state)
    }
    return body.children[WING].scale.x
  }

  it('raises his wings over the sky on a slow shot alone, for the picture to change before he leaves (#3276)', () => {
    expect(wingsAt(2)).toBe(1)
    expect(wingsAt(3)).toBeGreaterThan(2)
    expect(wingsAt(3, 2)).toBe(1)
  })
})
