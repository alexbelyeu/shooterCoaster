/** The share of a city's blocks lit (Grid Down, #1406), `pitch` apart out to `reach` units from the centre; `litAt` is the power at a block, 0 to 1. */
export function litShare({ litAt, pitch, reach }: { litAt: (x: number, z: number) => number; pitch: number; reach: number }): number {
  const n = Math.ceil(reach / pitch)
  let lit = 0
  let all = 0
  for (let i = -n; i <= n; i++) {
    for (let j = -n; j <= n; j++) {
      if (Math.hypot(i * pitch, j * pitch) > reach) continue
      lit += litAt(i * pitch, j * pitch)
      all++
    }
  }
  return all ? lit / all : 1
}
