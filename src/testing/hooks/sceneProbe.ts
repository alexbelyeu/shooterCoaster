/** The flicker probe (#2035): the scene without the rider's gun (#3068), drawn down small after each frame's render. */
import { addAfterEffect, addEffect } from '@react-three/fiber'
import { renderComposer } from '@/canvas/post/composerTargets'
import { defineHook } from './defineHook'
import { gunMaterial, probe } from './shared'

declare module '../e2eHook' {
  interface SCTestApi {
    /**
     * From now on draws each rendered frame's scene canvas (no HUD) down to `size` while `when()` holds; null stops.
     * Those frames are rendered without the gun: it points at the last target shot, so it would count as the world's flicker.
     */
    probeScene: (size: { width: number; height: number } | null, when?: () => boolean) => void
    /** Renders the frame `probeScene` just read once more, with the gun, for a picture of it. */
    showGun: () => void
    /** The last frame `probeScene` drew, as base64 luma bytes row by row ('' before one). */
    sceneLuma: () => string
  }
}

function setGunShown(shown: boolean) {
  const material = gunMaterial()
  if (material) material.visible = shown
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
      const probing = () => !when || when()
      const stopHiding = addEffect(() => setGunShown(!probing()))
      // After the render, in its task: the drawing buffer still holds the composer's frame (no `preserveDrawingBuffer`).
      const stopDrawing = addAfterEffect(() => {
        if (!probe.canvas || !probing()) return
        ctx.drawImage(probe.canvas, 0, 0, size.width, size.height)
        scene.drawn = true
      })
      scene.stop = () => {
        stopHiding()
        stopDrawing()
        setGunShown(true)
      }
    },
    showGun: () => {
      setGunShown(true)
      if (!renderComposer()) throw new Error('showGun: no composer is mounted')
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
