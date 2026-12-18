/** An enemy's hit-sphere radius: its base `radius`, drawn `scale` times bigger, hit `radiusScale` times wider (a thunderhead's tower, #1401). */
export function hitRadiusOf(radius: number, scale: number, radiusScale: number): number {
  return radius * scale * radiusScale
}
