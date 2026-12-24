import type { LevelConfig } from '@/types/level'
import { nextStar } from '@/levels/scoring'
import { ridesLeft } from '@/levels/bossRush'
import { TOUR_STARS } from '@/levels/grandTour'

/** The campaign's ending (#2464), pure: how long each page stays up, and what it says from the save. */

type Saves = Readonly<Record<string, { score: number; stars: number }>>
type EndingLevel = Pick<LevelConfig, 'id' | 'name' | 'biome' | 'maxScore' | 'starThresholds'>

/** The pages in order, seconds each: the showman's goodnight, the worlds going by, what is left to do. */
export const ENDING_PAGES = [
  { page: 'goodnight', seconds: 4 },
  { page: 'worlds', seconds: 9 },
  { page: 'left', seconds: 6.5 },
] as const

export type EndingPage = (typeof ENDING_PAGES)[number]['page']

const fmt = new Intl.NumberFormat('en-US')
const count = (n: number, noun: string) => `${fmt.format(n)} ${noun}${n === 1 ? '' : 's'}`

/** Everything the ending claims, from the save alone. */
export function endingFigures(levels: readonly EndingLevel[], saves: Saves, open: { rush: boolean; tour: boolean }) {
  const worlds = levels.flatMap((l) => {
    const save = saves[l.id]
    return save ? [{ id: l.id, name: l.name, biome: l.biome, stars: save.stars, best: fmt.format(save.score) }] : []
  })
  const stars = worlds.reduce((sum, w) => sum + w.stars, 0)
  const maxStars = levels.length * 3

  const left: string[] = []
  // The star nearest its threshold, as a share of its level's own score.
  const nearest = levels
    .flatMap((l) => {
      const save = saves[l.id]
      const next = save && nextStar(save.score, l.maxScore, l.starThresholds)
      // A star saved under older thresholds stays won.
      return next && next.stars > save.stars ? [{ name: l.name, ...next, share: next.points / l.maxScore }] : []
    })
    .sort((a, b) => a.share - b.share)[0]
  if (nearest) left.push(`Your next star is ${count(nearest.points, 'point')} away, in ${nearest.name}.`)
  if (open.rush) left.push('The Boss Rush is open. Every boss, one after another.')
  if (open.tour) left.push('The Grand Tour is open. Every world in one long ride.')
  else {
    const short = ridesLeft(levels, (id) => saves[id]?.stars ?? 0, TOUR_STARS).length
    left.push(`Two stars on every ride opens the Grand Tour. ${count(short, 'ride')} to go.`)
  }
  left.push('Any ride you have finished takes a house rule now. Call it on its board.')
  return { worlds, stars, maxStars, points: fmt.format(worlds.reduce((sum, w) => sum + saves[w.id].score, 0)), left }
}
