import { clamp01 } from '@/utils/ease'

/** In seconds. */
export interface SheetTimes {
  from: number
  life: number
  rise: number
  fall: number
}

export function sheetLevel(sheet: SheetTimes, t: number): number {
  const age = t - sheet.from
  return clamp01(Math.min(age / sheet.rise, (sheet.life - age) / sheet.fall))
}
