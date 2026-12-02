import { useEffect, useLayoutEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { BlendFunction, BloomEffect, Effect, EffectComposer, EffectPass, RenderPass } from 'postprocessing'
import { HalfFloatType, NoToneMapping } from 'three'
import { useComposerMultisampling, useHeatShimmer, useQualityProfile } from '../useRenderBudget'
import { ColourGradeEffect } from './ColourGradeEffect'
import { HeatShimmerEffect } from './HeatShimmerEffect'
import { freeComposerTargets } from './composerTargets'
import type { GradeConfig } from './colourGrade'

export interface BloomSettings {
  threshold: number
  intensity: number
}

/** postprocessing's `ToneMappingEffect` in its ACES mode, without the adaptive-luminance passes that class always builds (#1316). */
const ACES = /* glsl */ `
#include <tonemapping_pars_fragment>
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  outputColor = vec4(ACESFilmicToneMapping(inputColor.rgb), inputColor.a);
}
`

/**
 * Bloom (not on low quality), the heat shimmer, grade + vignette and ACES tone mapping, merged into one EffectPass;
 * the shimmer needs a depth texture, so only a level that asks for it (not on low quality or touch) pays for one.
 * The composer is postprocessing's own, run the way `@react-three/postprocessing`'s `<EffectComposer>` ran it (#1316:
 * that wrapper brought ~6 KB gz of passes the game never uses into the startup JS): a half-float target, the scene's
 * RenderPass, then the effects, rendered at frame priority 1 so r3f's own render stops.
 */
export default function PostEffects({ bloom, grade, heatShimmer }: { bloom: BloomSettings; grade: GradeConfig; heatShimmer: boolean }) {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  const quality = useQualityProfile()
  const bloomOn = quality.bloom
  const shimmerOn = useHeatShimmer() && heatShimmer
  const multisampling = useComposerMultisampling()

  const composer = useMemo(() => {
    const c = new EffectComposer(gl, { multisampling, frameBufferType: HalfFloatType })
    c.addPass(new RenderPass(scene, camera))
    return c
  }, [gl, scene, camera, multisampling])
  useLayoutEffect(() => freeComposerTargets(composer), [composer])
  useEffect(() => composer.setSize(size.width, size.height), [composer, size])

  // One instance: a grade change only updates uniforms, it never rebuilds the EffectPass
  const gradeEffect = useMemo(() => new ColourGradeEffect(), [])
  useEffect(() => () => gradeEffect.dispose(), [gradeEffect])
  // Built only while a level asks for it and the quality allows it: no other composer carries one
  const shimmerEffect = useMemo(() => (shimmerOn ? new HeatShimmerEffect() : null), [shimmerOn])
  useEffect(() => () => shimmerEffect?.dispose(), [shimmerEffect])
  const bloomEffect = useMemo(
    () =>
      bloomOn
        ? new BloomEffect({
            blendFunction: BlendFunction.ADD,
            luminanceThreshold: bloom.threshold,
            luminanceSmoothing: 0.4,
            intensity: bloom.intensity,
            mipmapBlur: true,
          })
        : null,
    [bloomOn, bloom.threshold, bloom.intensity],
  )
  useEffect(() => () => bloomEffect?.dispose(), [bloomEffect])
  const toneMapping = useMemo(() => new Effect('ToneMappingEffect', ACES, { blendFunction: BlendFunction.SRC }), [])
  useEffect(() => () => toneMapping.dispose(), [toneMapping])
  useLayoutEffect(() => gradeEffect.setGrade(grade), [gradeEffect, grade])

  useLayoutEffect(() => {
    const effects = [bloomEffect, shimmerEffect, gradeEffect, toneMapping].filter((e): e is Effect => e !== null)
    const pass = new EffectPass(camera, ...effects)
    composer.addPass(pass)
    return () => {
      composer.removePass(pass)
      pass.fullscreenMaterial.dispose()
    }
  }, [composer, camera, bloomEffect, shimmerEffect, gradeEffect, toneMapping])

  useEffect(() => {
    const previous = gl.toneMapping
    gl.toneMapping = NoToneMapping
    return () => {
      gl.toneMapping = previous
    }
  }, [gl])

  useFrame((_, delta) => {
    const autoClear = gl.autoClear
    gl.autoClear = true
    composer.render(delta)
    gl.autoClear = autoClear
  }, 1)

  return null
}
