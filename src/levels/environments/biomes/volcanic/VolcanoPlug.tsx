import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { registerCollisionTarget, unregisterCollisionTarget } from '@/combat/CollisionManager'
import { emitBonus } from '@/combat/bonusScore'
import { placeSound, sfx } from '@/audio/sfx'
import { eventBus } from '@/core/EventBus'
import { DEATH_STYLES } from '@/effects/deathStyles'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import { UNCORKED } from '@/levels/scoring'
import { useGameStore } from '@/store/useGameStore'
import { rideProgress } from '@/track/rideProgress.hot'
import type { MechanicProps } from '@/levels/levelMechanics'
import type { ParticleFieldPreset } from '../../shared/types'
import ParticleField from '../../shared/ParticleField'
import { VOLCANO_SITE } from '../../volcanoGeometry'
import { CONE_FLOOD, volcanoBaseY } from './volcanoShared'
import { INFERNO_TOWER, PLUG, PLUG_AXIS, SEAM_COUNT, UNCORKED_LABEL, coneEntryT, dropFloorT, plugBlow, plugCentre, seamPoints, seamsOpen, type Uncorked } from './plug'
import { feedbackSeconds, sceneSeconds } from '@/testing/e2eState'

const seamId = (i: number) => `volcano-seam-${i}`

/** The seams' glow: a slow hiss of a pulse while whole, white-hot once cracked (HDR, so Bloom takes them). */
const SEAM = { whole: new THREE.Color(0xff6a1a), cracked: new THREE.Color(0xffe08a), pulse: 0.5, glow: 3.5, crackedGlow: 5 } as const
/** A seam's slit, world units: long across the dome, thin, a little proud of the crust. */
const SLIT = { length: 110, width: 18, depth: 10, crackedWidth: 2 } as const
/**
 * The cone's light after the blow (`VolcanoFlood.uFlood`): up in `riseS`, held `holdS`, then down over `fadeS` to what the
 * erupting volcano keeps; left to blow on its own, all of it smaller.
 */
const FLOOD = { riseS: 0.3, holdS: 5, fadeS: 6, peak: 1, after: 0.4, timerScale: 0.55 } as const
/** How far the eruption's fog closes in (`eruption:start`): the cone's far wall stays in it. */
const ERUPTION_FOG_FAR = 2600
/** The blow-out's burst (a golem's, scaled up) and a seam's crack (an ember's). */
const BLOW_STYLE = { ...DEATH_STYLES.lavaGolem, scale: 9, lift: 0 }
const SMALL_BLOW_STYLE = { ...DEATH_STYLES.lavaGolem, scale: 5, lift: 0 }
const CRACK_STYLE = { ...DEATH_STYLES.emberWisp, scale: 3 }

/** Ash and embers rising past the car inside the cone (#2325). */
const UPDRAUGHT: ParticleFieldPreset = {
  count: 700,
  box: [700, 700, 600],
  primary: { color: 0x9a6a50, opacity: 0.6, size: 3, maxPixels: 8, velocity: [6, 45, 0], sway: 9, flicker: 0, additive: false },
  secondary: { color: 0xff7a20, opacity: 1, size: 4, maxPixels: 9, velocity: [0, 90, 0], sway: 14, flicker: 0.6, additive: true },
  secondaryShare: 0.7,
}

interface PlugState {
  cracked: boolean[]
  hits: number
  /** Game seconds since the blow-out; -1 while it holds. */
  age: number
  byRider: boolean
  /** The ride's share last frame, -1 before the first: it blows on its own only when the car is seen reaching the floor. */
  lastT: number
  /** Whether the seams are collision targets yet (`seamsOpen`). */
  open: boolean
}

/**
 * Level 5's plug (#1379, `plug.ts`): a crust dome on the cone's wall across from the drop tower, three glowing seams the
 * rider shoots (`prop` targets once the car is inside the cone). The third blows it ("Uncorked!", `UNCORKED`); left, it blows on its own as the car reaches
 * the drop's floor. Either way the blow-out sends `UNCORKED.event` (the Eruption wave pours out of the hole) and
 * `eruption:start`, and floods the cone with light (`CONE_FLOOD`). A run that starts past the floor (a Boss Rush stage) finds it
 * blown, with no eruption. Reset each run (`runId`).
 */
export default function VolcanoPlug({ heightFn, track }: Pick<MechanicProps<true>, 'heightFn' | 'track'>) {
  const baseY = volcanoBaseY(heightFn)
  const runId = useGameStore((s) => s.runId)
  const dome = useRef<THREE.Group>(null)
  const vent = useRef<THREE.Mesh>(null)
  const slits = useRef<(THREE.Mesh | null)[]>([])
  const state = useRef<PlugState>({ cracked: [], hits: 0, age: -1, byRider: false, lastT: -1, open: false })
  const blowRef = useRef<(byRider: boolean) => void>(() => {})
  const openRef = useRef<() => void>(() => {})
  /** The event's payload for a run that starts past the floor: no rider, the hole where the eruption comes from. */
  const foundBlown = useRef<Uncorked>({ byRider: false, at: { x: 0, y: 0, z: 0 } })
  const floorT = useMemo(() => dropFloorT(track, baseY), [track, baseY])
  const entryT = useMemo(() => coneEntryT(track, baseY), [track, baseY])

  const updraughtAt = useMemo((): [number, number, number] => [(INFERNO_TOWER.x + VOLCANO_SITE.x) / 2, baseY + UPDRAUGHT.box[1] / 2, INFERNO_TOWER.z], [baseY])

  const frame = useMemo(() => {
    const c = plugCentre(baseY)
    const centre = new THREE.Vector3(c.x, c.y, c.z)
    const axis = new THREE.Vector3(PLUG_AXIS.x, PLUG_AXIS.y, PLUG_AXIS.z)
    const seams = seamPoints(baseY).map((p) => new THREE.Vector3(p.x, p.y, p.z))
    // Each slit faces out of the dome where it sits, its length round the dome's axis.
    const slitTurns = seams.map((p) => {
      const out = p.clone().sub(centre).normalize()
      const m = new THREE.Matrix4().lookAt(new THREE.Vector3(), out, axis)
      return new THREE.Quaternion().setFromRotationMatrix(m)
    })
    // The dome's crown (the burst, and where the eruption comes from), and the hole it leaves, just off the wall.
    const mouth = centre.clone().addScaledVector(axis, PLUG.radius * PLUG.bulge)
    const hole = centre.clone().addScaledVector(axis, PLUG.sink + 2)
    return { centre, seams, slitTurns, mouth, hole, turn: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis) }
  }, [baseY])

  const assets = useMemo(
    () => ({
      dome: new THREE.SphereGeometry(1, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(PLUG.radius, PLUG.radius * PLUG.bulge, PLUG.radius),
      crust: new THREE.MeshStandardMaterial({ color: 0x1c1412, emissive: 0x5a1606, roughness: 0.95, flatShading: true }),
      slit: new THREE.OctahedronGeometry(1, 0).scale(SLIT.length / 2, SLIT.width / 2, SLIT.depth / 2),
      slitMaterials: Array.from({ length: SEAM_COUNT }, () => new THREE.MeshBasicMaterial({ color: SEAM.whole, toneMapped: false })),
      vent: new THREE.CircleGeometry(PLUG.radius * 0.8, 24).rotateX(-Math.PI / 2),
      ventMaterial: new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff7a20).multiplyScalar(2.5), toneMapped: false, side: THREE.DoubleSide }),
    }),
    [],
  )
  useEffect(
    () => () => {
      assets.dome.dispose()
      assets.crust.dispose()
      assets.slit.dispose()
      assets.slitMaterials.forEach((m) => m.dispose())
      assets.vent.dispose()
      assets.ventMaterial.dispose()
    },
    [assets],
  )

  useEffect(() => {
    const s = state.current
    s.cracked = new Array(SEAM_COUNT).fill(false)
    s.hits = 0
    s.age = -1
    s.byRider = false
    s.lastT = -1
    s.open = false
    CONE_FLOOD.uFlood.value = 0
    CONE_FLOOD.uFloodAt.value.copy(frame.mouth)
    foundBlown.current = { byRider: false, at: { x: frame.mouth.x, y: frame.mouth.y, z: frame.mouth.z } }
    const blow = (byRider: boolean) => {
      s.age = 0
      s.byRider = byRider
      for (let i = 0; i < SEAM_COUNT; i++) unregisterCollisionTarget(seamId(i))
      getExplosionPool()?.explode(frame.mouth, byRider ? BLOW_STYLE : SMALL_BLOW_STYLE)
      const store = useGameStore.getState()
      sfx().kill(store.combo.count, 'crunch', placeSound(frame.mouth))
      if (byRider) {
        sfx().starChime(2)
        emitBonus(frame.mouth, { points: UNCORKED.score, label: UNCORKED_LABEL }, { big: true })
      }
      const uncorked: Uncorked = { byRider, at: foundBlown.current.at }
      eventBus.emit(UNCORKED.event, uncorked)
      eventBus.emit('eruption:start', ERUPTION_FOG_FAR)
    }
    blowRef.current = blow
    openRef.current = () => frame.seams.forEach((p, i) => {
      registerCollisionTarget({
        id: seamId(i),
        kind: 'prop',
        getPosition: () => p,
        radiusSq: PLUG.seamHitRadius ** 2,
        onHit: () => {
          if (s.cracked[i] || s.age >= 0) return false
          s.cracked[i] = true
          s.hits += 1
          unregisterCollisionTarget(seamId(i))
          getExplosionPool()?.explode(p, CRACK_STYLE)
          sfx().hit(useGameStore.getState().combo.count, placeSound(p))
          if (plugBlow(s.hits, rideProgress(), floorT) === 'rider') blow(true)
          return true
        },
      })
    })
    return () => {
      for (let i = 0; i < SEAM_COUNT; i++) unregisterCollisionTarget(seamId(i))
      CONE_FLOOD.uFlood.value = 0
    }
  }, [frame, floorT, runId])

  useFrame(({ clock }, delta) => {
    const s = state.current
    const t = rideProgress()
    const { phase, timeScale } = useGameStore.getState()
    if (s.age < 0 && phase === 'playing') {
      if (!s.open && seamsOpen(t, entryT, floorT)) {
        s.open = true
        openRef.current()
      }
      // Reached the floor still corked: it blows on its own; a run that starts past it finds it already blown.
      if (plugBlow(s.hits, t, floorT) === 'timer') {
        if (s.lastT >= 0 && s.lastT < floorT) blowRef.current(false)
        else {
          s.age = FLOOD.riseS + FLOOD.holdS + FLOOD.fadeS
          for (let i = 0; i < SEAM_COUNT; i++) unregisterCollisionTarget(seamId(i))
          // Its wave still comes (a jump past the floor meets the waves it passed), with no eruption to see.
          eventBus.emit(UNCORKED.event, foundBlown.current)
        }
      }
      s.lastT = t
    } else if (s.age >= 0 && phase === 'playing') s.age += feedbackSeconds(delta) * timeScale
    const blown = s.age >= 0
    if (dome.current) dome.current.visible = !blown
    if (vent.current) vent.current.visible = blown
    CONE_FLOOD.uFlood.value = blown ? floodAt(s.age) * (s.byRider ? 1 : FLOOD.timerScale) : 0
    if (blown) return
    const time = sceneSeconds(clock.elapsedTime)
    for (let i = 0; i < SEAM_COUNT; i++) {
      const slit = slits.current[i]
      if (!slit) continue
      const cracked = s.cracked[i]
      const glow = cracked ? SEAM.crackedGlow * (0.85 + 0.15 * Math.sin(time * 23 + i)) : SEAM.glow * (1 + SEAM.pulse * Math.sin(time * 3 + i * 2.1))
      assets.slitMaterials[i].color.copy(cracked ? SEAM.cracked : SEAM.whole).multiplyScalar(glow)
      slit.scale.set(1, cracked ? SLIT.crackedWidth : 1, 1)
    }
  })

  return (
    <>
      <group ref={dome}>
        <mesh geometry={assets.dome} material={assets.crust} position={frame.centre} quaternion={frame.turn} />
        {frame.seams.map((p, i) => (
          <mesh
            key={i}
            ref={(m) => {
              slits.current[i] = m
            }}
            geometry={assets.slit}
            material={assets.slitMaterials[i]}
            position={p}
            quaternion={frame.slitTurns[i]}
          />
        ))}
      </group>
      <mesh ref={vent} geometry={assets.vent} material={assets.ventMaterial} position={frame.hole} quaternion={frame.turn} visible={false} />
      <ParticleField preset={UPDRAUGHT} anchor={updraughtAt} />
    </>
  )
}

/** The flood's strength `age` game seconds after the blow (`FLOOD`). */
function floodAt(age: number): number {
  if (age < FLOOD.riseS) return (FLOOD.peak * age) / FLOOD.riseS
  const fading = age - FLOOD.riseS - FLOOD.holdS
  if (fading < 0) return FLOOD.peak
  return fading >= FLOOD.fadeS ? FLOOD.after : FLOOD.peak + (FLOOD.after - FLOOD.peak) * (fading / FLOOD.fadeS)
}
