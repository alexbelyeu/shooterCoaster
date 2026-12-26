import * as THREE from 'three'

/**
 * What the neon signs show (#2767): pictures bent out of tubes, each an SVG path on an 8 by 8 grid, y down. No brands and
 * no words. The arrow repeats along a sign; every other takes turns with the one after it.
 */
export const GLYPHS = [
  'M4 0V8M1 4L4 8 7 4', // arrow
  'M0 4Q4 -1 8 4 4 9 0 4M2.7 4A1 1 0 0 0 5.3 4 1 1 0 0 0 2.7 4M4 0V1', // open eye
  'M0 3H8Q7 7 4 7T0 3M3 8H5M2 2Q1 1 2 0M4 2Q3 1 4 0M5 3L8 0', // noodle bowl
  'M6 4Q3 -1 0 4 3 9 6 4L8 1V7ZM2 3V4', // fish
  'M0 1H8L4 5ZM4 5V8M2 8H6M4 3L6 0', // cocktail
  'M4 0L5 3H8L5.6 5 6.5 8 4 6 1.5 8 2.4 5 0 3H3Z', // star
  'M6 0A4 4 0 1 0 6 8 5 5 0 0 1 6 0Z', // moon
  'M1 0H7L1 8H7', // Z
  'M5 0L1 4H4L3 8 7 3H4Z', // bolt
  'M4 8Q0 5 0 3A2 2 0 0 1 4 2 2 2 0 0 1 8 3Q8 5 4 8Z', // heart
]

/** Every picture side by side, a unit of margin round each: its tubes, brighter down their middles. Caller disposes. */
export function glyphMap(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = GLYPHS.length * 128
  canvas.height = 128
  const ctx = canvas.getContext('2d')!
  ctx.scale(12.8, 12.8)
  ctx.translate(1, 1)
  ctx.lineCap = ctx.lineJoin = 'round'
  for (const glyph of GLYPHS) {
    for (const [color, width] of [['#595959', 0.9], ['#fff', 0.4]] as const) {
      ctx.strokeStyle = color
      ctx.lineWidth = width
      ctx.stroke(new Path2D(glyph))
    }
    ctx.translate(10, 0)
  }
  const map = new THREE.CanvasTexture(canvas)
  map.anisotropy = 4
  return map
}
