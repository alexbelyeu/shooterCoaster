/** The pacing step's flicker probe (#2035): the scene as the rider saw it, drawn down small after each frame's render. */
import { addAfterEffect } from '@react-three/fiber'
import { defineHook } from './defineHook'
import { probe } from './shared'

declare module '../e2eHook' {
  interface SCTestApi {
    /** From now on draws each rendered frame's scene canvas (no HUD) down to `size` while `when()` holds; null stops. */
    probeScene: (size: { width: number; height: number } | null, when?: () => boolean) => void
    /** The last frame `probeScene` drew, as base64 luma bytes row by row ('' before one). */
    sceneLuma: () => string
  }
}

const scene: { ctx: CanvasRenderingContext2D | null; drawn: boolean; stop: (() => void) | null } = { ctx: null, drawn: false, stop: null }

export default defineHook({
  install: () => ({
    probeScene: (size, when) => {
      scene.stop?.()
      scene.stop = null
      scene.drawn = false
      scene.ctx = size ? Object.assign(document.createElement('canvas'), size).getContext('2d', { willReadFrequently: true }) : null
      const ctx = scene.ctx
      if (!size || !ctx) return
      // After the render, in its task: the drawing buffer still holds the composer's frame (no `preserveDrawingBuffer`).
      scene.stop = addAfterEffect(() => {
        if (!probe.canvas || (when && !when())) return
        ctx.drawImage(probe.canvas, 0, 0, size.width, size.height)
        scene.drawn = true
      })
    },
    sceneLuma: () => {
      const ctx = scene.ctx
      if (!ctx || !scene.drawn) return ''
      const px = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height).data
      let luma = ''
      for (let i = 0; i < px.length; i += 4) luma += String.fromCharCode(Math.round(0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]))
      return btoa(luma)
    },
  }),
})
