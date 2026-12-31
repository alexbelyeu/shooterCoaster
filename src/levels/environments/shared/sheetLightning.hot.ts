import { clamp01 } from '@/utils/ease'

/** When a sheet of lightning lights the sky, in seconds: it swells over `rise` and dies over the last `fall` of its `life`. */
export interface SheetTimes {
  from: number
  life: number
  rise: number
  fall: number
}

/** The sheet's brightness (0..1) at second `t`. */
export function sheetLevel(sheet: SheetTimes, t: number): number {
  const age = t - sheet.from
  return clamp01(Math.min(age / sheet.rise, (sheet.life - age) / sheet.fall))
}
