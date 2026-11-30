import type { WebGLRenderTarget } from 'three'

interface ComposerTargets {
  inputBuffer: WebGLRenderTarget
  outputBuffer: WebGLRenderTarget
  render?(deltaTime?: number): void
}

let live: ComposerTargets | null = null

/**
 * `<EffectComposer>` callback ref: the library rebuilds the composer on a `multisampling` change and never frees
 * the old one's render targets. Not `composer.dispose()`, which also disposes the shared grade effect.
 * It also keeps the mounted composer for `composerSceneTarget`.
 */
export function freeComposerTargets(composer: ComposerTargets | null) {
  if (!composer) return undefined
  live = composer
  return () => {
    if (live === composer) live = null
    composer.inputBuffer.dispose()
    composer.outputBuffer.dispose()
  }
}

/** The target the composer's render pass draws the scene into (its samples, format and depth attachment), if one is mounted. */
export function composerSceneTarget(): WebGLRenderTarget | null {
  return live?.inputBuffer ?? null
}

/** Renders the mounted composer once more, outside its own frame callback (the on-ride photo's develop, #701); false if none is mounted. */
export function renderComposer(): boolean {
  if (!live?.render) return false
  live.render(0)
  return true
}
