import type { Material, WebGLProgramParametersWithUniforms, WebGLRenderer } from 'three'
import { afterEach, describe, expect, it } from 'vitest'
import { useSettingsStore } from '@/store/useSettingsStore'
import { CLOUD_TIME, setSkyTime, withBeams } from './beams'

/** The uniforms of a compiled `withBeams` material. */
function compiled(): Record<string, { value: number }> {
  const shader = { uniforms: {}, fragmentShader: '' }
  const material = withBeams({ onBeforeCompile: () => {}, customProgramCacheKey: () => '' } as unknown as Material)
  material.onBeforeCompile(shader as unknown as WebGLProgramParametersWithUniforms, null as unknown as WebGLRenderer)
  return shader.uniforms
}

afterEach(() => {
  useSettingsStore.setState({ reducedMotion: false })
  setSkyTime(0)
})

describe('the beams of a long chain', () => {
  it('stop and turn again as Reduced motion changes mid-ride, while the clouds drift on', () => {
    const { uTurn } = compiled()
    setSkyTime(20)
    expect(uTurn.value).toBe(20)
    useSettingsStore.setState({ reducedMotion: true })
    setSkyTime(21)
    expect(uTurn.value).toBe(0)
    expect(CLOUD_TIME.value).toBe(21)
    useSettingsStore.setState({ reducedMotion: false })
    setSkyTime(22)
    expect(uTurn.value).toBe(22)
  })
})
