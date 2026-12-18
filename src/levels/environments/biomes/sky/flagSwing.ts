import * as THREE from 'three'
import { FLAGS, flagPose, type FlagPose } from './gustTells'

// The harbour's windsocks and pennants swing in its own draw (#1468): their cloth is merged into the harbour mesh at
// rest (`skyGeometry.ts` `flagCloth`, each vertex tagged `aFlag`: hoist + flag number), and the vertex shader turns each
// about its hoist by that flag's pose, so the tell adds no object to the scene.

const SWING_PARS = /* glsl */ `
attribute vec4 aFlag;
uniform vec2 uFlagPose[${FLAGS.length}];
// Droop below the horizontal (about z), then yaw about up: flagPose's frame (gustTells.ts)
vec3 flagTurn(vec3 v, vec2 pose) {
  float cy = cos(pose.x), sy = sin(pose.x), cd = cos(pose.y), sd = sin(pose.y);
  vec3 a = vec3(cd * v.x + sd * v.y, -sd * v.x + cd * v.y, v.z);
  return vec3(cy * a.x + sy * a.z, a.y, -sy * a.x + cy * a.z);
}
`

const SWING_NORMAL = /* glsl */ `
if (aFlag.w > 0.5) objectNormal = flagTurn(objectNormal, uFlagPose[int(aFlag.w - 0.5)]);
`

const SWING_VERTEX = /* glsl */ `
if (aFlag.w > 0.5) transformed = aFlag.xyz + flagTurn(transformed - aFlag.xyz, uFlagPose[int(aFlag.w - 0.5)]);
`

/** The harbour's swinging flags: their poses, and the uniform the material reads them from. */
export interface FlagSwing {
  poses: FlagPose[]
  uniform: { value: THREE.Vector2[] }
}

/** The flags hanging limp. */
export function createFlagSwing(): FlagSwing {
  const poses = FLAGS.map((f) => flagPose(0, 1, 0, 0, f.phase, { yaw: 0, droop: 0 }))
  return { poses, uniform: { value: poses.map((p) => new THREE.Vector2(p.yaw, p.droop)) } }
}

/** Patches `material` (the harbour's) to swing the flags by `swing`; returns it. */
export function withFlagSwing<T extends THREE.Material>(material: T, swing: FlagSwing): T {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uFlagPose = swing.uniform
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${SWING_PARS}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${SWING_NORMAL}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${SWING_VERTEX}`)
  }
  material.customProgramCacheKey = () => 'sc-flag-swing'
  return material
}

/** Each frame: every flag's pose in the gust `wind` (`windNow()`) seen along `camera`, into the uniform. */
export function stepFlagSwing(swing: FlagSwing, wind: number, camera: THREE.Camera, time: number) {
  const e = camera.matrixWorld.elements
  for (let i = 0; i < FLAGS.length; i++) {
    const pose = flagPose(wind, e[0], e[2], time, FLAGS[i].phase, swing.poses[i])
    swing.uniform.value[i].set(pose.yaw, pose.droop)
  }
}
