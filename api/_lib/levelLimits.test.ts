import { describe, expect, it } from 'vitest'
import { campaignScoreLimits, scoreLimits } from '@/levels/scoreLimits'
import { getLevelConfig } from '@/levels/LevelRegistry'
import { BELL_SHELL, GOLDEN_BALLOON, GOLDEN_TARGET, NIGHT_SIGHT, SCORE_VALUES } from '@/levels/scoring'
import { SHELL_COUNT } from '@/levels/environments/biomes/themePark/ringTheBell'
import { nightSight } from '@/levels/scoreSources/nightSight'
import { stonePests } from '@/levels/scoreSources'
import { LEVEL_LIMITS } from './levelLimits'

describe('api level limits', () => {
  it('match the game\'s scoring code (regenerate with `node scripts/gen-level-limits.mjs`)', () => {
    expect(LEVEL_LIMITS).toEqual(campaignScoreLimits())
  })

  it('allow every kill at 5× on Theme Park, its golden balloons, hidden golden target, every balloon called, Ring the Bell\'s shells and the Night Ride\'s included', () => {
    const level1 = getLevelConfig('level1')!
    // The shells count only while the striker is the registry's own data: moved into the world chunk, the bound would drop them.
    expect(level1.mechanics?.highStriker).toBeTruthy()
    // 135 wave balloons and the balloon animals' 30 loose ones (#1608).
    const balloons = (135 + 30) * SCORE_VALUES.balloon
    expect(scoreLimits(level1).maxScore).toBe((level1.maxScore + 3 * GOLDEN_BALLOON.score + GOLDEN_TARGET.score + balloons - balloons / 5 + SHELL_COUNT * BELL_SHELL.score + NIGHT_SIGHT.maxVisits * NIGHT_SIGHT.score) * 5)
  })

  it("allow the gym's hard route (#720): the V8's rats in its kills and its score", () => {
    const level6 = getLevelConfig('level6')!
    const v8 = level6.enemies.filter((w) => w.route === 'hard')
    expect(v8.length).toBe(1)
    const everyRun = level6.enemies.filter((w) => !w.route).reduce((n, w) => n + w.count, 0)
    const medusa = scoreLimits({ ...level6, enemies: [] }).maxKills
    expect(LEVEL_LIMITS.level6.maxKills).toBe(everyRun + v8[0].count + medusa)
    // Stone pests (#1892): any of its pests shattered in the Medusa's gaze. Its Night Ride's mirror ball (#2520).
    expect(LEVEL_LIMITS.level6.maxScore).toBe((level6.maxScore + GOLDEN_TARGET.score + stonePests.maxScore!(level6) + nightSight.maxScore!(level6)) * 5)
  })
})
