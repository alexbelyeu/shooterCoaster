/** The title park after dark, for the campaign's ending (#2464): the fair's night sky, moonlight, its own camera and the park's fireworks. */
import { useEffect, useLayoutEffect, useMemo, useRef, type ComponentType } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { eventBus } from '@/core/EventBus'
import { FIREWORK_SHOW_EVENT } from '@/effects/fireworkEvents'
import SkyDome from '@/levels/environments/SkyDome'
import { atmosphereFor } from '@/levels/environments/nightPreset'
import { loadWorld, type World } from '@/levels/environments/worlds'
import { useGameStore } from '@/store/useGameStore'
import { prefersReducedMotion } from '@/ui/reducedMotion'
import { createRng } from '@/utils/rng'
import type { Vec3 } from '@/utils/vec3'

const NIGHT = atmosphereFor('themePark', 'night')
/** Past the sky dome, which is far bigger than the title's own sky. */
const CAMERA_FAR = 12000
const NO_PADS: readonly Vec3[] = []

/** From over the tents, rising as the wheel turns against the sky. */
const CAMERA_FROM = new THREE.Vector3(-120, 62, 150)
const CAMERA_TO = new THREE.Vector3(-85, 88, 185)
const LOOK_AT = new THREE.Vector3(20, 84, -60)
const RISE_S = 20

const SHELL_EVERY_S = 0.8
const _shell = new THREE.Vector3()

function EndingNight({ water, Fireworks }: { water: THREE.ShaderMaterial; Fireworks?: World['Fireworks'] }) {
  const set = useThree((s) => s.set)
  const size = useThree((s) => s.size)
  const camera = useMemo(() => new THREE.PerspectiveCamera(55, 1, 1, CAMERA_FAR), [])
  const still = useMemo(prefersReducedMotion, [])
  const show = useRef({ t: 0, nextShell: 0, rng: createRng(0x2464) }).current

  useLayoutEffect(() => {
    camera.aspect = size.width / size.height
    camera.updateProjectionMatrix()
  }, [camera, size])

  useLayoutEffect(() => {
    let previous: THREE.Camera | undefined
    set((s) => {
      previous = s.camera
      return { camera }
    })
    return () => set({ camera: previous as typeof camera })
  }, [set, camera])

  useEffect(() => {
    const sky = water.uniforms.uSky.value as THREE.Color
    const deep = water.uniforms.uDeep.value as THREE.Color
    const day = [sky.clone(), deep.clone()]
    sky.set(NIGHT.sky.horizon)
    deep.set(NIGHT.sky.zenith)
    return () => {
      sky.copy(day[0])
      deep.copy(day[1])
    }
  }, [water])

  useFrame((_, delta) => {
    const { ending, setEnding } = useGameStore.getState()
    if (ending === 'opening') setEnding('open')
    show.t += Math.min(delta, 0.1)
    camera.position.lerpVectors(CAMERA_FROM, CAMERA_TO, still ? 0.5 : THREE.MathUtils.smoothstep(show.t, 0, RISE_S))
    camera.lookAt(LOOK_AT)
    if (still || show.t < show.nextShell) return
    show.nextShell = show.t + SHELL_EVERY_S
    _shell.set(show.rng.range(-130, 170), show.rng.range(150, 230), show.rng.range(-260, -160))
    eventBus.emit(FIREWORK_SHOW_EVENT, _shell)
  })

  return (
    <>
      <SkyDome atmosphere={NIGHT} />
      <fog attach="fog" args={[NIGHT.sky.horizon, NIGHT.fogNear, NIGHT.fogFar]} />
      <hemisphereLight color={NIGHT.hemiSkyColor} groundColor={NIGHT.hemiGroundColor} intensity={NIGHT.hemiIntensity} />
      <directionalLight position={NIGHT.sunDirection} color={NIGHT.sunLightColor} intensity={NIGHT.sunLightIntensity} />
      {Fireworks && !still && <Fireworks pads={NO_PADS} />}
    </>
  )
}

/** For `React.lazy`: with the theme park world's fireworks, or a quiet night if its chunk can't be fetched. */
export async function loadEndingNight(): Promise<{ default: ComponentType<{ water: THREE.ShaderMaterial }> }> {
  const Fireworks = await loadWorld('themePark').then((w) => w.Fireworks, () => undefined)
  return { default: ({ water }) => <EndingNight water={water} Fireworks={Fireworks} /> }
}
