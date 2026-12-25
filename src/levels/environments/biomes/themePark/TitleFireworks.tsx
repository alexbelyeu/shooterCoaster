/** New Year's fireworks over the title park (#2653): shells in the title camera's view, off to the logo's sides, silent as the ending's. */
import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { eventBus } from '@/core/EventBus'
import Fireworks from '@/effects/Fireworks'
import { FIREWORK_SHOW_EVENT } from '@/effects/fireworkEvents'
import { createRng } from '@/utils/rng'
import type { Vec3 } from '@/utils/vec3'

const NO_PADS: readonly Vec3[] = []
const SHELL_EVERY_S = 0.8
const SHELL_AHEAD = 420
const _shell = new THREE.Vector3()

export default function TitleFireworks() {
  const show = useRef({ t: 0, nextShell: 0, side: 1, rng: createRng(0x2653) }).current

  useFrame(({ camera }, delta) => {
    show.t += Math.min(delta, 0.1)
    if (show.t < show.nextShell) return
    show.nextShell = show.t + SHELL_EVERY_S
    show.side = -show.side
    const { fov, aspect } = camera as THREE.PerspectiveCamera
    const halfHeight = SHELL_AHEAD * Math.tan(THREE.MathUtils.degToRad(fov / 2))
    _shell.set(show.side * show.rng.range(0.35, 0.8) * halfHeight * aspect, show.rng.range(0.45, 0.85) * halfHeight, -SHELL_AHEAD)
    eventBus.emit(FIREWORK_SHOW_EVENT, _shell.applyMatrix4(camera.matrixWorld))
  })

  return <Fireworks pads={NO_PADS} />
}
