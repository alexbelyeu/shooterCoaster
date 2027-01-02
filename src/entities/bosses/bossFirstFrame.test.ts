import { createElement } from 'react'
import { act, createRoot, extend } from '@react-three/fiber'
import { Group, PerspectiveCamera, type WebGLRenderer } from 'three'
import { expect, it, vi } from 'vitest'
import { getCollisionTargets } from '@/combat/CollisionManager'
import { useGameStore } from '@/store/useGameStore'
import BossBase from './BossBase'
import type { BossSpec } from './bossModel'

const SPEC: BossSpec = {
  name: 'Test boss',
  tell: { seconds: 1, label: '' },
  reward: 100,
  weakPoints: [{ id: 'eye', radius: 1, offset: [0, 0, 0], hp: 4, score: 40, phase: 0 }],
}

/** No WebGL: the scene graph mounts, and with `frameloop: 'never'` no frame callback ever runs. */
async function mountUnframed() {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  extend({ Group })
  const gl = { render() {}, setPixelRatio() {}, setSize() {}, shadowMap: {}, xr: { addEventListener() {}, removeEventListener() {} } }
  const root = createRoot({} as HTMLCanvasElement)
  await root.configure({
    gl: gl as unknown as WebGLRenderer,
    camera: new PerspectiveCamera(),
    size: { width: 1, height: 1, top: 0, left: 0 },
    frameloop: 'never',
  })
  const move = vi.fn()
  await act(async () => {
    root.render(createElement(BossBase, {
      id: 'b', active: true, incoming: false, onDone() {}, spec: SPEC, move, body: null, renderWeakPoint: () => null, exitSeconds: 1,
    }))
  })
  return { root, move }
}

it('takes one hit point for a hit before its first frame, and the score stays a number', async () => {
  const { root, move } = await mountUnframed()
  const target = getCollisionTargets().find((t) => t.id === 'boss:b:eye')
  await act(async () => target?.onHit?.())

  expect(move).not.toHaveBeenCalled()
  const { boss, score } = useGameStore.getState()
  expect(boss).toMatchObject({ hp: [3], harm: 1 })
  expect(score).toBe(5)

  await act(async () => root.unmount())
  vi.unstubAllGlobals()
})
