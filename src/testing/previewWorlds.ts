import type { LevelSelectSource } from '@/ui/screens/levelSelectModel'

/** The e2e hook's stand-in worlds (#1191): `extra` locked copies past the last, to check the wall at ten worlds before they ship. */
export function withPreviewWorlds<T extends LevelSelectSource>(levels: readonly T[], extra: number): T[] {
  if (extra <= 0 || levels.length === 0) return [...levels]
  const id = (k: number) => `preview${k + 1}`
  const real = levels.map((l, k) => (k === levels.length - 1 ? { ...l, nextLevel: id(0) } : l))
  const fake = Array.from({ length: extra }, (_, k) => ({
    ...levels[k % levels.length],
    id: id(k),
    name: `World ${levels.length + k + 1}`,
    nextLevel: k + 1 < extra ? id(k + 1) : null,
  }))
  return [...real, ...fake]
}
