import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { guardLuminance } from './bloomGuard'
import { useFrame, useThree } from '@react-three/fiber'
import { BlendFunction, BloomEffect, Effect, EffectComposer, EffectPass, RenderPass } from 'postprocessing'
import { HalfFloatType, NoToneMapping } from 'three'
import { useSettingsStore } from '@/store/useSettingsStore'
import { useComposerMultisampling, useHeatShimmer, useQualityProfile } from '../useRenderBudget'
import { ColourGradeEffect } from './ColourGradeEffect'
import { HeatShimmerEffect } from './HeatShimmerEffect'
import { standOutEffect } from './standOutEffect'
import { freeComposerTargets } from './composerTargets'
import { installTargetMask } from './standOutMask'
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

/** The Mirror Ride (#2652): every effect reads the frame left for right, so the canvas, its photo and its kill-cam all show it flipped. */
const MIRROR = /* glsl */ `void mainUv(inout vec2 uv) { uv.x = 1.0 - uv.x; }`

/**
 * Bloom (not on low quality), the heat shimmer, grade + vignette and ACES tone mapping, merged into one EffectPass;
 * the shimmer needs a depth texture, so only a level that asks for it (not on low quality or touch) pays for one.
 * The composer is postprocessing's own, run the way `@react-three/postprocessing`'s `<EffectComposer>` ran it (#1316:
 * that wrapper brought ~6 KB gz of passes the game never uses into the startup JS): a half-float target, the scene's
 * RenderPass, then the effects, rendered at frame priority 1 so r3f's own render stops.
 */
export default function PostEffects({ bloom, grade, heatShimmer, mirror }: { bloom: BloomSettings; grade: GradeConfig; heatShimmer: boolean; mirror: boolean }) {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)
  const get = useThree((s) => s.get)
  const size = useThree((s) => s.size)
  const quality = useQualityProfile()
  const bloomOn = quality.bloom
  const shimmerOn = useHeatShimmer() && heatShimmer
  const multisampling = useComposerMultisampling()

  const composer = useMemo(() => {
    const c = new EffectComposer(gl, { multisampling, frameBufferType: HalfFloatType })
    c.addPass(new RenderPass(scene, get().camera))
    return c
  }, [gl, scene, get, multisampling])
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
            luminanceSmoothing: 0.4,
            mipmapBlur: true,
          })
        : null,
    [bloomOn],
  )
  useLayoutEffect(() => {
    if (!bloomEffect) return
    const luminance = bloomEffect.luminanceMaterial
    luminance.fragmentShader = guardLuminance(luminance.fragmentShader)
    luminance.needsUpdate = true
  }, [bloomEffect])
  useLayoutEffect(() => {
    if (!bloomEffect) return
    bloomEffect.luminanceMaterial.threshold = bloom.threshold
    bloomEffect.intensity = bloom.intensity
  }, [bloomEffect, bloom])
  useEffect(() => () => bloomEffect?.dispose(), [bloomEffect])
  const toneMapping = useMemo(() => new Effect('ToneMappingEffect', ACES, { blendFunction: BlendFunction.SRC }), [])
  useEffect(() => () => toneMapping.dispose(), [toneMapping])
  const mirrorEffect = useMemo(() => (mirror ? new Effect('MirrorEffect', MIRROR) : null), [mirror])
  useEffect(() => () => mirrorEffect?.dispose(), [mirrorEffect])
  const standOut = useSettingsStore((s) => s.standOutTargets)
  const edgeEffect = useMemo(() => (standOut ? standOutEffect(gl) : null), [standOut, gl])
  useEffect(() => () => edgeEffect?.dispose(), [edgeEffect])
  const targetMask = useRef<ReturnType<typeof installTargetMask> | null>(null)
  useLayoutEffect(() => {
    if (!standOut) return
    const mask = (targetMask.current = installTargetMask(gl, scene, () => get().camera))
    return () => {
      targetMask.current = null
      mask.remove()
    }
  }, [standOut, gl, scene, get])
  useLayoutEffect(() => gradeEffect.setGrade(grade), [gradeEffect, grade])

  useLayoutEffect(() => {
    // First: the shimmer's bounds are the scene's, so it reads coordinates already flipped.
    const effects = [mirrorEffect, bloomEffect, shimmerEffect, gradeEffect, toneMapping, edgeEffect].filter((e): e is Effect => e !== null)
    const pass = new EffectPass(get().camera, ...effects)
    composer.addPass(pass)
    return () => {
      composer.removePass(pass)
      pass.fullscreenMaterial.dispose()
    }
  }, [composer, get, mirrorEffect, bloomEffect, shimmerEffect, gradeEffect, toneMapping, edgeEffect])
  // A new camera (the title's, the ride's) is handed over, never a new composer: its programs last from the title into the ride (#2558).
  useLayoutEffect(() => composer.setMainCamera(camera), [composer, camera])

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
    targetMask.current?.mark()
    composer.render(delta)
    gl.autoClear = autoClear
  }, 1)

  return null
}
