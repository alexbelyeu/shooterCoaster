import * as THREE from 'three'
import type { HeightFunction } from '@/utils/terrainNoise'
import { mergePainted, painted, paintedPolygon, pose, strand } from '../../shared/paintedParts'
import { VOLCANO_SITE } from '../../volcanoGeometry'

/**
 * The dragon that died on the climb (#2519), its skull at the foot of the hill: level 5's lift goes in between its jaws at
 * 5 s, up under its spine through its ribs and pelvis, past a wing thrown up on the left (#3150), and out of its coiled tail under the spade by 15 s. Painted for the shards' material, so the crack lights it (`wake.ts`). World units, x and y along the rails, z from the rails.
 */

/** Brighter than white, and blue for the red light it stands in: pale bone, not more red rock. */
const BONE = new THREE.Color(2.5, 7, 11)
/** The bones the car passes close under, in shadow (ribs, wing, tail): as pale as the skull, each lit the top of the screen for half a second and was gone (#3298). */
const RIB = new THREE.Color(0.6, 1.8, 2.9)
/** The hips, paler still: long enough overhead to be a new picture on an upright phone, not a flash (#3319). */
const HIPS = new THREE.Color(6, 17, 27)
/** The fire left in its eyes, red far past white. */
const EYES = new THREE.Color(60, 0, 0)
/** The lift hill's rise per unit of x, and its rails' height at x = 0 carried back down the line. */
const SLOPE = 0.376
const RAILS = -22
const PITCH = 0.36
/** The jaws' hinge, the ribs from there up, and the spine's height over the rails. */
const JAW_X = 400
const RIBS = { from: 510, gap: 125, count: 3 } as const
const SPINE_UP = 48
/** The tail's coil round the rails: from and to along the climb, and its radians a unit (negative: down the left first. The crack lights
 *  the right, and coiled that way the bright bones passed the car twice, two flashes on the flicker gate): two whole turns, so it ends over the rails in the spade. */
const TAIL = { from: 930, to: 1190, wind: -Math.PI / 65 } as const

/** The left wing, thrown up on its wrist beside the tail: where the arm leaves the body, the wrist, and the fingers' tips in the ground, back to front.
 *  Below the arm it hangs under the rider's eye, where no enemy flies. x along the climb, `up` over the rails, z from them. */
const WING = { root: [850, -50, -70], wrist: [1130, 24, -120], tips: [[860, -105], [945, -135], [1040, -150], [1150, -150]] } as const
/** Its skin, dry and thin: redder than the bone. */
const SKIN = new THREE.Color(9, 4, 3)

/** The tail's spade, flat over the rails: the last bone the car passes under, across the top of an upright phone's picture. Lower, it hid the embers behind it for half a second. */
const SPADE = { x: 1240, up: 122, size: [100, 10, 95] } as const

const railsY = (x: number) => x * SLOPE + RAILS

/** A tapering bone from the origin: off along z, then down round a quarter ellipse `w` out and `d` deep, `turn` radians of it. */
function bone(w: number, d: number, r: number, turn: number): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(r * 0.3, r, 1, 5, 9)
  const at = geo.attributes.position
  for (let i = 0; i < at.count; i++) {
    const a = (at.getY(i) + 0.5) * turn
    const x = at.getX(i)
    const n = Math.hypot(w * Math.cos(a), d * Math.sin(a))
    at.setXYZ(i, at.getZ(i), d * (Math.cos(a) - 1) + (x * w * Math.cos(a)) / n, w * Math.sin(a) + (x * d * Math.sin(a)) / n)
  }
  return geo
}

/** The raised wing: arm, fingers, a claw at the wrist, and the skin between them, torn in a deep scallop at the ground. */
function wing(groundFn: HeightFunction): THREE.BufferGeometry[] {
  const [root, wrist] = [WING.root, WING.wrist].map(([x, up, z]) => new THREE.Vector3(x, railsY(x) + up, VOLCANO_SITE.z + z))
  const tips = WING.tips.map(([x, z]) => new THREE.Vector3(x, groundFn(x, VOLCANO_SITE.z + z) - 10, VOLCANO_SITE.z + z))
  const skin: number[] = []
  const ends = [root, ...tips]
  for (let i = 1; i < ends.length; i++) {
    const edge = Array.from({ length: 7 }, (_, j) => {
      const u = j / 6
      return ends[i - 1].clone().lerp(ends[i], u).lerp(wrist, i > 1 ? 1.4 * u * (1 - u) : 0)
    })
    for (let j = 1; j < edge.length; j++) skin.push(...wrist.toArray(), ...edge[j - 1].toArray(), ...edge[j].toArray())
  }
  return [
    paintedPolygon(skin, SKIN),
    strand(root, wrist, 11, RIB, 5),
    strand(wrist, wrist.clone().add(new THREE.Vector3(-30, 60, 10)), 8, RIB, 5, 0.1),
    ...tips.map((tip) => strand(wrist, tip, 7, RIB, 5, 0.4)),
  ]
}

/** The whole skeleton, in the shards' material. */
export function dragon(groundFn: HeightFunction): THREE.BufferGeometry {
  const bones: THREE.BufferGeometry[] = []
  // The skull and the pelvis in their own frame: x up the rails from the jaws' hinge, y over them.
  const skull = [
    painted(new THREE.DodecahedronGeometry(1, 1).scale(52, 34, 46), BONE, [0, 72, 0]),
    painted(new THREE.CylinderGeometry(20, 44, 110, 6).scale(0.45, 1, 1), BONE, [-70, 58, 0], [0, 0, 1.7]),
  ]
  for (const side of [-1, 1]) {
    skull.push(
      painted(new THREE.DodecahedronGeometry(9), EYES, [-38, 80, side * 26]),
      // Horns back over the neck, the lower jaw's two arms, the pelvis (a broad vault either side, over the rails past the last rib).
      painted(bone(110, -70, 9, 1.5), BONE, [10, 92, side * 26], [0, 1.6 - side * 0.5, 0]),
      painted(new THREE.CylinderGeometry(4.5, 9, 130, 5), BONE, [-55, -20, side * 30], [side * 0.1, 0, 1.6]),
      painted(new THREE.DodecahedronGeometry(1, 1).scale(70, 44, 34), HIPS, [262, 68, side * 26], [side * 0.6, 0, 0]),
    )
    for (let i = 0; i < 6; i++) {
      for (const up of [0, 1]) skull.push(painted(new THREE.ConeGeometry(4.5, 22, 5), BONE, [-112 + i * 18, up ? 39 : -7, side * (18 + i * 4)], [up * Math.PI, 0, 0]))
    }
    for (let i = 0; i < RIBS.count; i++) {
      const x = RIBS.from + i * RIBS.gap
      const w = 70
      const y = railsY(x) + SPINE_UP
      bones.push(painted(bone(w, (y - groundFn(x, VOLCANO_SITE.z + side * w)) / 1.2, 8, 1.87), RIB, [x, y, VOLCANO_SITE.z], [0, side < 0 ? Math.PI : 0, 0]))
    }
  }
  bones.push(...wing(groundFn), painted(new THREE.OctahedronGeometry(1, 1).scale(...SPADE.size), BONE, [SPADE.x, railsY(SPADE.x) + SPADE.up, VOLCANO_SITE.z], [0, 0, PITCH]))
  // The spine, a knuckle and its spike at a time, then the tail wound round the rails.
  for (let x = JAW_X + 50; x < TAIL.to; x += x < TAIL.from ? 40 : 9) {
    const a = Math.max(0, x - TAIL.from) * TAIL.wind
    // The tail's end lifts away from the rails to the spade.
    const lift = 1.6 * Math.max(0, x - TAIL.to + 40)
    const at = (up: number, r = up + lift): [number, number, number] => [x, railsY(x) + r * Math.cos(a), VOLCANO_SITE.z + r * Math.sin(a)]
    bones.push(painted(new THREE.DodecahedronGeometry(9), RIB, at(SPINE_UP)))
    bones.push(painted(new THREE.ConeGeometry(4.5, 34, 5), RIB, at(SPINE_UP + 16), [a, 0, -0.5]))
  }
  return mergePainted([mergePainted(skull).applyMatrix4(pose([JAW_X, railsY(JAW_X), VOLCANO_SITE.z], [0, 0, PITCH], [1.6, 1.6, 1.6])), ...bones])
}
