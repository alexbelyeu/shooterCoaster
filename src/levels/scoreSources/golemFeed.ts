import { SCORE_VALUES } from '../scoring'
import { GOLEM_FEED, golemWorth } from '@/entities/enemies/golemFeed.hot'
import type { ScoreSource } from './types'

/** Imps feed the golem (#1611): a golem on a level with imps can die full, its imps' worth in its one kill. */
export const golemFeed: ScoreSource = {
  killWorth: (level, w) => (w.type === 'lavaGolem' && level.enemies.some((e) => e.type === 'fireImp')
    ? golemWorth(SCORE_VALUES[w.type], GOLEM_FEED.maxFeeds)
    : undefined),
}
