import type { WebGLProgram, WebGLRenderer } from 'three'

const kept = new WeakSet<WebGLProgram>()

/** Holds every program linked so far for the page's life: three deletes one with the last material that uses it (#2558). */
export function keepPrograms(gl: Pick<WebGLRenderer, 'info'>): void {
  for (const program of gl.info.programs ?? []) {
    if (kept.has(program)) continue
    kept.add(program)
    program.usedTimes++
  }
}
