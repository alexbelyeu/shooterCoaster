/**
 * The shader programs every world draws with, built on the title one at a time (#2558). One whose key (lights, fog,
 * environment, target) stops matching a level's is built again behind the loading screen: the smoke's `programs` step counts them.
 */
import * as THREE from 'three'
import { createMuzzleFlashMaterial } from '@/combat/muzzleFlashMaterial'
import { createTracerMaterial, createWeaponMaterial } from '@/combat/weaponModel'
import { whenIdle } from '@/core/whenIdle'
import { SHARED_ENEMY_WARMUP } from '@/entities/enemies/SharedEnemyAssets'
import type { Warmable } from '@/entities/enemies/warmable'
import { forgetWorldFailures, levelRide, loadWorld } from '@/levels/environments/worlds'
import { getLevelConfig } from '@/levels/LevelRegistry'
import type { LevelRide } from '@/types/level'
import { createContactShadowMaterial } from '@/levels/environments/shared/contactShadows'
import { createWindStreakMaterial } from '@/track/windStreakMaterial'
import { whenProgramsReady } from './programReadiness'
import { enemySpecimens } from './warmupSpecimens'

/** The atlas height of `SkyEnvironment`'s bake (`Atmosphere.tsx`): part of every Standard material's program. */
const ENV_ATLAS_HEIGHT = 1024

/** A page too busy to go idle builds the next one after this long: each takes a few ms of the main thread. */
const IDLE_WAIT_MS = 250

/** Lit like a level: `Atmosphere`'s hemisphere and sun, the death flash (`ParticleExplosionPool`) and a dark section's muzzle flash. */
function levelStandIn(dark: boolean): THREE.Scene {
  const scene = new THREE.Scene()
  scene.add(new THREE.HemisphereLight(), new THREE.DirectionalLight(), new THREE.PointLight())
  if (dark) scene.add(new THREE.SpotLight())
  scene.fog = new THREE.Fog(0)
  // Never sampled or uploaded: only its mapping and height are read.
  const env = new THREE.Texture({ width: 768, height: ENV_ATLAS_HEIGHT } as HTMLImageElement)
  env.mapping = THREE.CubeUVReflectionMapping
  scene.environment = env
  return scene
}

const instanced = (box: THREE.BufferGeometry, material: THREE.Material, coloured: boolean): THREE.InstancedMesh => {
  const mesh = new THREE.InstancedMesh(box, material, 1)
  if (coloured) mesh.setColorAt(0, new THREE.Color())
  return mesh
}

/** What every level draws whatever its world. A plain material's program is its class and flags, so a bare one stands for it. */
function sharedSpecimens(box: THREE.BufferGeometry): THREE.Object3D[] {
  const warmup: Warmable[] = [
    createWeaponMaterial(new THREE.Color()),
    createTracerMaterial(),
    createMuzzleFlashMaterial(),
    createWindStreakMaterial(),
    createContactShadowMaterial(),
    // The golden target's face
    new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }),
    ...SHARED_ENEMY_WARMUP,
  ]
  return [
    ...enemySpecimens(warmup, box),
    // Bullets and the track's footings
    instanced(box, new THREE.MeshStandardMaterial(), false),
    // The death effects' glow, chunks and dust
    instanced(box, new THREE.MeshBasicMaterial(), true),
    instanced(box, new THREE.MeshStandardMaterial({ flatShading: true }), true),
    instanced(box, new THREE.MeshBasicMaterial({ transparent: true, map: new THREE.Texture() }), true),
    // Shot links
    instanced(box, new THREE.MeshBasicMaterial({ transparent: true }), true),
    // Pickups
    instanced(box, new THREE.MeshBasicMaterial({ vertexColors: true }), true),
  ]
}

/** Kept for the page's life: three frees a program with the last material that holds it. */
let specimens: THREE.Object3D[] | null = null
const built = new Set<boolean>()

/** Returns its cancel. A level's ride says whether it has dark sections, and so their light: one in a world's chunk (not level 1's) has that fetched first. */
export function buildSharedPrograms(gl: THREE.WebGLRenderer, levelId: string, done: () => void): () => void {
  let cancel = () => {}
  let cancelled = false
  const start = () => {
    const ride = levelRide(levelId)
    if (ride && !cancelled) cancel = buildForRide(gl, ride, done)
  }
  const biome = getLevelConfig(levelId)?.biome
  if (levelRide(levelId) || !biome) start()
  // A failure is forgotten so PLAY asks for the chunk again (#2578), unless a level is already waiting on it: its boundary forgets that one.
  else whenIdle(() => !cancelled && loadWorld(biome).then(start, () => !cancelled && forgetWorldFailures()))
  return () => {
    cancelled = true
    cancel()
  }
}

function buildForRide(gl: THREE.WebGLRenderer, ride: LevelRide, done: () => void): () => void {
  let cancelled = false
  const dark = (ride.track.darkSections?.length ?? 0) > 0
  if (built.has(dark)) {
    done()
    return () => {}
  }
  const scene = levelStandIn(dark)
  const camera = new THREE.PerspectiveCamera()
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType })
  specimens ??= sharedSpecimens(new THREE.BoxGeometry())
  const stop = () => {
    cancelled = true
    target.dispose()
  }
  const queue = [...specimens]
  const next = () => {
    if (cancelled) return
    const specimen = queue.shift()
    if (!specimen) {
      stop()
      built.add(dark)
      done()
      return
    }
    const previous = gl.getRenderTarget()
    gl.setRenderTarget(target)
    let materials: Set<object>
    try {
      materials = gl.compile(specimen, camera, scene)
    } finally {
      gl.setRenderTarget(previous)
    }
    whenProgramsReady(gl, materials, () => cancelled, () => whenIdle(next, IDLE_WAIT_MS))
  }
  whenIdle(next, IDLE_WAIT_MS)
  return stop
}
