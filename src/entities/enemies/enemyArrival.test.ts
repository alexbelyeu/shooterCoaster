import { createElement } from 'react'
import { act, advance, createRoot, extend } from '@react-three/fiber'
import * as THREE from 'three'
import { afterEach, expect, it, vi } from 'vitest'
import { getCollisionTargets } from '@/combat/CollisionManager'
import { advanceGameTime, resetGameTime } from '@/core/gameClock'
import { useGameStore } from '@/store/useGameStore'
import EnemyBase from './EnemyBase'

extend({ Group: THREE.Group })

/** Runs `step`, then every render and effect React has queued; the flag is on only here, as `advance(1)` must run outside `act`. */
async function flushReact(step: () => void = () => {}) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await act(async () => step())
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', false)
}

async function mount(props: Partial<Parameters<typeof EnemyBase>[0]>) {
  const nothing = () => {}
  const canvas = { addEventListener: nothing, removeEventListener: nothing, style: {} } as unknown as HTMLCanvasElement
  const gl = { render: nothing, setSize: nothing, setPixelRatio: nothing, shadowMap: {}, xr: { addEventListener: nothing, removeEventListener: nothing } } as unknown as THREE.WebGLRenderer
  const root = createRoot(canvas)
  await root.configure({ gl: () => gl, frameloop: 'never', size: { width: 64, height: 64, top: 0, left: 0 } })
  await flushReact(() => root.render(createElement(EnemyBase, {
    id: 'ember', type: 'emberWisp', spawnPosition: new THREE.Vector3(), scoreValue: 12, radius: 10, onKill: nothing, updatePosition: nothing, children: null, ...props,
  })))
  advance(0)
  return root
}

const targets = () => getCollisionTargets().map((t) => t.id)

afterEach(() => {
  useGameStore.setState({ phase: 'title' })
  resetGameTime()
})

// Until React had rendered the arrival, a frame saw one target fewer: level 5's lava bombs aimed elsewhere by the runner's speed (#2836).
it.each([
  ['fly-in', { entry: { from: new THREE.Vector3(0, 90, 0), spin: 0, seconds: 1 } }],
  ['wait', { after: 1 }],
])('is a target on the very frame its %s ends, before React renders', async (_, props) => {
  useGameStore.setState({ phase: 'playing' })
  const root = await mount(props)
  expect(targets()).toEqual([])
  advanceGameTime(1)
  advance(1)
  expect(targets()).toEqual(['ember'])
  await flushReact()
  expect(targets()).toEqual(['ember'])
  await flushReact(() => root.unmount())
  expect(targets()).toEqual([])
})
