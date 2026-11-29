import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { RE_DIRECT_CALL, installDarkLightSkip } from './darkLightSkip'

const count = (s: string, part: string) => s.split(part).length - 1

describe('installDarkLightSkip', () => {
  it('guards the point and spot loops, not the directional one, and installs once', () => {
    // Fails when a three upgrade changes the loops: the patch would silently do nothing.
    expect(count(THREE.ShaderChunk.lights_fragment_begin, RE_DIRECT_CALL)).toBe(3)
    installDarkLightSkip()
    installDarkLightSkip()
    const after = THREE.ShaderChunk.lights_fragment_begin
    expect(count(after, `if ( directLight.visible ) ${RE_DIRECT_CALL}`)).toBe(2)
    const dirLoop = after.slice(after.indexOf('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )'))
    expect(dirLoop).toContain(RE_DIRECT_CALL)
    expect(dirLoop).not.toContain('if ( directLight.visible )')
  })
})
