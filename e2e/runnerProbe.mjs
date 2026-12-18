/**
 * How fast this runner renders, for a shard with no ride to measure it by (ui, menus, mobile, level1-steps, #1804).
 *
 * A level shard reads the runner from its ride's wall ms per frame (`shardTime.mjs`). A shard with no ride had nothing,
 * so a slow runner failed it on time alone (#1804: `mobile` 7.1 min on a runner where its checks all passed). The probe
 * is a fixed WebGL workload in the run's own browser (SwiftShader, on the CPU like the game): a full-canvas shader drawn
 * PROBE.frames times, each frame read back so it is timed whole. It draws no game code, so a change to the game never
 * moves it.
 *
 * A normal runner's probe comes from level 1's normal ride (budgets.json `smokeRideMsPerFrame.level1`) times
 * PROBE_PER_LEVEL1_RIDE: the probe over level 1's ride on the same machine. That keeps budgets.json the one place a
 * normal runner is defined; the ratio was measured on one machine (a 4-core session, 11 Dec 2026: probe 40 ms, five runs
 * within 1 ms, against level 1's ride at 206 and 209 ms/frame in two runs), which puts a normal CI runner's probe at 87 ms. Off by a little, it scales a ride-less shard
 * a little too much or too little, still capped at MAX_RUNNER_SLOWNESS.
 */

export const PROBE = { width: 640, height: 360, frames: 24, warmupFrames: 3, iterations: 96 }

/** The probe's wall ms per frame over level 1's ride's on the same runner. */
export const PROBE_PER_LEVEL1_RIDE = 40 / 207

/** A normal CI runner's probe, ms per frame, from level 1's normal ride; undefined without one. */
export function normalProbeMsPerFrame(level1RideMsPerFrame) {
  return level1RideMsPerFrame > 0 ? Math.round(level1RideMsPerFrame * PROBE_PER_LEVEL1_RIDE) : undefined
}

/** The median wall ms per probe frame in a fresh page of `browser`, or null when it can't run (no WebGL, a closed browser). */
export async function probeRunner(browser) {
  let ctx = null
  try {
    ctx = await browser.newContext({ viewport: { width: PROBE.width, height: PROBE.height } })
    const page = await ctx.newPage()
    await page.setContent('<canvas></canvas>')
    return await page.evaluate(renderProbe, PROBE)
  } catch {
    return null
  } finally {
    await ctx?.close().catch(() => {})
  }
}

/** Runs in the page: no references outside it. */
function renderProbe({ width, height, frames, warmupFrames, iterations }) {
  const canvas = document.querySelector('canvas')
  canvas.width = width
  canvas.height = height
  const gl = canvas.getContext('webgl2', { antialias: false, preserveDrawingBuffer: false })
  if (!gl) return null
  const shader = (type, src) => {
    const s = gl.createShader(type)
    gl.shaderSource(s, src)
    gl.compileShader(s)
    return s
  }
  const program = gl.createProgram()
  gl.attachShader(program, shader(gl.VERTEX_SHADER, `#version 300 es
void main() { gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0.0, 1.0); }`))
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, `#version 300 es
precision highp float;
uniform float t;
out vec4 color;
void main() {
  vec2 p = gl_FragCoord.xy / vec2(${width}.0, ${height}.0);
  float a = t;
  for (int i = 0; i < ${iterations}; i++) a = sin(a * 1.7 + p.x) * cos(a * 1.3 + p.y) + fract(a * 3.1);
  color = vec4(a, p, 1.0);
}`))
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null
  gl.useProgram(program)
  const t = gl.getUniformLocation(program, 't')
  const pixel = new Uint8Array(4)
  const ms = []
  for (let f = 0; f < frames; f++) {
    const start = performance.now()
    gl.uniform1f(t, f * 0.37)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
    if (f >= warmupFrames) ms.push(performance.now() - start)
  }
  ms.sort((x, y) => x - y)
  return ms[Math.floor(ms.length / 2)]
}
