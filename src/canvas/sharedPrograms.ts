/**
 * The shader programs every world draws with, built on the title one at a time (#2558), so a first ride's loading
 * screen finds them linked. A program's key takes in the scene's lights, fog and environment and the output target's
 * colour space, so they compile against a stand-in scene lit like a level's; one that stops matching is only built
 * again behind the loading screen, as before (the smoke's `firstVisit` step counts those).
 */
import * as THREE from 'three'
import { createMuzzleFlashMaterial } from '@/combat/muzzleFlashMaterial'
import { createTracerMaterial, createWeaponMaterial } from '@/combat/weaponModel'
import { whenIdle } from '@/core/whenIdle'
import { SHARED_ENEMY_WARMUP } from '@/entities/enemies/SharedEnemyAssets'
import type { Warmable } from '@/entities/enemies/warmable'
import { levelRide } from '@/levels/environments/worlds'
import { createContactShadowMaterial } from '@/levels/environments/shared/contactShadows'
import { createWindStreakMaterial } from '@/track/windStreakMaterial'
import { whenProgramsReady } from './programReadiness'
import { enemySpecimens } from './warmupSpecimens'

/** The size `PMREMGenerator` bakes a scene at (`Atmosphere.tsx`): part of every Standard material's program. */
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

/**
 * Builds them for `levelId`, each once the last is linked and the page idle. Returns its cancel. Whether a level has
 * dark sections, and so their light, is in its ride: one whose world hasn't loaded waits for the loading screen, as
 * a wrong guess would build programs nothing draws. A first visit's level 1 is always known.
 */
export function buildSharedPrograms(gl: THREE.WebGLRenderer, levelId: string, done: () => void): () => void {
  let cancelled = false
  const ride = levelRide(levelId)
  if (!ride) return () => {}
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
