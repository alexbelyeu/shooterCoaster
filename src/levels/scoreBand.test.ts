import { describe, expect, it } from 'vitest'
import { ENEMY_RADII } from '@/entities/spawning/enemyRadii'
import { getAllLevels } from './LevelRegistry'
import { SCORE_VALUES } from './scoring'
import { FINAL_BAND, SCORE_BAND, bandShares, chainLinks, finalBandProblems, hitChance, modelScore, type ReviewedRun } from './scoreBand'

const shares = () => bandShares(Object.fromEntries(getAllLevels().map((l) => [l.id, modelScore(l.enemies, ENEMY_RADII)])))

describe('score band (#1746)', () => {
  it('hits a wider target more often', () => {
    expect(hitChance(0)).toBe(0)
    expect(hitChance(55)).toBeCloseTo(0.61, 2)
    expect(hitChance(150)).toBeGreaterThan(0.99)
  })

  it('takes the median of an even count as the mean of the middle two', () => {
    expect(bandShares({ a: 1, b: 2, c: 4, d: 8 })).toEqual({ a: 1 / 3, b: 2 / 3, c: 4 / 3, d: 8 / 3 })
  })

  it.each(getAllLevels().map((l) => l.id))('%s scores within the band of the median level', (id) => {
    const share = shares()[id]
    expect(share).toBeGreaterThanOrEqual(SCORE_BAND.min)
    expect(share).toBeLessThanOrEqual(SCORE_BAND.max)
  })

  it('catches Antarctica as it was: snowmen worth 30 and 50 behind hit spheres twice their size (17k a run)', () => {
    const radii = { ...ENEMY_RADII, snowman: 150, snowmanScout: 105, snowmanBrute: 180 }
    const points = { ...SCORE_VALUES, snowman: 30, snowmanBrute: 50 }
    const scores = Object.fromEntries(getAllLevels().map((l) => [l.id, modelScore(l.enemies, radii, points)]))
    expect(bandShares(scores).level4).toBeGreaterThan(SCORE_BAND.max)
  })
})

/** Ride reviews (`npm run review`, seed 1337) as `{ score, maxScore }`. */
const runs = (rows: Record<string, [number, number]>): Record<string, ReviewedRun> =>
  Object.fromEntries(Object.entries(rows).map(([id, [score, maxScore]]) => [id, { score, maxScore }]))

describe('final score band (#2073)', () => {
  it.each(getAllLevels().map((l) => l.id))('%s puts as many links in the combo as the median level, within the band', (id) => {
    const share = bandShares(Object.fromEntries(getAllLevels().map((l) => [l.id, chainLinks(l)])))[id]
    expect(share).toBeGreaterThanOrEqual(FINAL_BAND.min)
    expect(share).toBeLessThanOrEqual(FINAL_BAND.max)
  })

  it('catches the ocean as it was: a jelly one link for its three shots', () => {
    const links = Object.fromEntries(getAllLevels().map((l) => [l.id, chainLinks(l, 1)]))
    expect(bandShares(links).level3).toBeLessThan(FINAL_BAND.min)
  })

  it("fails the issue's reviews (20 Dec): level 3 at half the others' score and a third of their share", () => {
    const before = runs({ level3: [5937, 5426], level9: [9940, 3700], level8: [10290, 3755], level10: [10445, 4725], level6: [12057, 3998] })
    expect(finalBandProblems(before)).toEqual([
      "level3: score 0.58x the median level's",
      "level3: score / maxScore 0.41x the median level's",
    ])
  })

  it('passes all ten reviews once a jelly charging is a link and the chain holds through a boss arrival (#2128, 21 Dec)', () => {
    const after = runs({
      level1: [8541, 3749], level2: [9965, 3704], level3: [10119, 5426], level4: [7670, 3341], level5: [10105, 3818],
      level6: [13322, 3998], level7: [8425, 3790], level8: [10860, 3755], level9: [9895, 3580], level10: [11480, 4724],
    })
    expect(finalBandProblems(after)).toEqual([])
  })

  it('passes all ten reviews once a boss fight keeps the chain alive (#2170, 21 Dec)', () => {
    const after = runs({
      level1: [10942, 3749], level2: [12595, 3704], level3: [12679, 5426], level4: [9400, 3341], level5: [13181, 3818],
      level6: [12974, 3998], level7: [10150, 3790], level8: [13160, 3755], level9: [12335, 3580], level10: [14030, 4724],
    })
    expect(finalBandProblems(after)).toEqual([])
  })

  it('passes all ten reviews once a beaten boss banks the chain (#2253, 22 Dec)', () => {
    const after = runs({
      level1: [11830, 3749], level2: [12595, 3705], level3: [15591, 4958], level4: [9400, 3340], level5: [10338, 3818],
      level6: [13834, 3971], level7: [11645, 3985], level8: [13160, 3755], level9: [12410, 3580], level10: [14080, 4725],
    })
    expect(finalBandProblems(after)).toEqual([])
  })

  it('passes all ten reviews once every hit on a boss pays (#2252, 22 Dec)', () => {
    const after = runs({
      level1: [11830, 3749], level2: [12595, 3705], level3: [15801, 4958], level4: [9358, 3340], level5: [10338, 3818],
      level6: [13762, 3971], level7: [11645, 3985], level8: [13160, 3755], level9: [12410, 3580], level10: [14080, 4725],
    })
    expect(finalBandProblems(after)).toEqual([])
  })

  it('passes with levels 2, 5, 6 and 8 reviewed again once a set piece keeps the chain (#2255, 22 Dec)', () => {
    const after = runs({
      level1: [11830, 3749], level2: [12595, 3705], level3: [15801, 4958], level4: [9358, 3340], level5: [14439, 3818],
      level6: [13834, 3971], level7: [11645, 3985], level8: [13325, 3755], level9: [12410, 3580], level10: [14080, 4725],
    })
    expect(finalBandProblems(after)).toEqual([])
  })

  it('keeps Antarctica, whose chain now lasts through the Yeti, in the band and no higher than the median score (#2261, with level 5 keeping its chain, #2258, 22 Dec)', () => {
    const after = runs({
      level1: [11830, 3749], level2: [12595, 3705], level3: [15801, 4958], level4: [11935, 3520], level5: [13324, 3830],
      level6: [13707, 3950], level7: [11955, 3985], level8: [13325, 3755], level9: [12410, 3580], level10: [14080, 4725],
    })
    expect(finalBandProblems(after)).toEqual([])
    expect(bandShares(Object.fromEntries(Object.entries(after).map(([id, r]) => [id, r.score]))).level4).toBeLessThanOrEqual(1)
  })

  it('keeps the Haunted Mine in the band once bats flee the Wyrm over the geode straight (#2290, 22 Dec)', () => {
    const after = runs({
      level1: [11830, 3749], level2: [12595, 3705], level3: [15801, 4958], level4: [11935, 3520], level5: [13324, 3830],
      level6: [13707, 3950], level7: [11955, 3985], level8: [13325, 3755], level9: [12410, 3580], level10: [14555, 4725],
    })
    expect(finalBandProblems(after)).toEqual([])
  })

  it('keeps Antarctica in the band once the Yeti fights beside four skuas, not twelve (#2321, 22 Dec)', () => {
    const after = runs({
      level1: [11830, 3749], level2: [12595, 3705], level3: [15801, 4958], level4: [11610, 3400], level5: [13324, 3830],
      level6: [13707, 3950], level7: [11955, 3985], level8: [13325, 3755], level9: [12410, 3580], level10: [14555, 4725],
    })
    expect(finalBandProblems(after)).toEqual([])
  })

  it('keeps the ocean in the band once jellyfish are dragged under beside the Kraken (#2422, 23 Dec)', () => {
    const after = runs({
      level1: [11830, 3749], level2: [12595, 3705], level3: [16398, 5534], level4: [11610, 3400], level5: [13324, 3830],
      level6: [13707, 3950], level7: [11955, 3985], level8: [13325, 3755], level9: [12410, 3580], level10: [14555, 4725],
    })
    expect(finalBandProblems(after)).toEqual([])
  })

  it('keeps the Climbing Gym in the band with its dust hung where the rider looks (#2416, 23 Dec)', () => {
    const after = runs({
      level1: [11830, 3749], level2: [12595, 3705], level3: [16398, 5534], level4: [11610, 3400], level5: [13324, 3830],
      level6: [14619, 3944], level7: [11955, 3985], level8: [13325, 3755], level9: [12410, 3580], level10: [14555, 4725],
    })
    expect(finalBandProblems(after)).toEqual([])
  })

  it('keeps the ocean in the band with jelly columns through the corkscrew (#2465, 23 Dec)', () => {
    const after = runs({
      level1: [11830, 3749], level2: [12595, 3705], level3: [17523, 5954], level4: [11610, 3400], level5: [13324, 3830],
      level6: [14619, 3944], level7: [11955, 3985], level8: [13325, 3755], level9: [12410, 3580], level10: [14555, 4725],
    })
    expect(finalBandProblems(after)).toEqual([])
  })

  it('passes all ten reviews once trick shots pay and maxScore counts them (#2459, measured again for #2498, 24 Dec)', () => {
    const after = runs({
      level1: [15195, 4684], level2: [14310, 4340], level3: [18573, 6514], level4: [12675, 3960], level5: [15634, 4888],
      level6: [16159, 4504], level7: [14120, 4560], level8: [15690, 4755], level9: [14940, 4230], level10: [16470, 5285],
    })
    expect(finalBandProblems(after)).toEqual([])
  })

  it('passes with the Magma Titan throwing two more drakes and an ember (#2511, 24 Dec)', () => {
    const after = runs({
      level1: [15195, 4684], level2: [14535, 4340], level3: [18573, 6514], level4: [12675, 3960], level5: [16294, 5020],
      level6: [16159, 4504], level7: [14120, 4560], level8: [15690, 4755], level9: [14940, 4230], level10: [16470, 5285],
    })
    expect(finalBandProblems(after)).toEqual([])
  })

  it("passes with level 6's opening filled (#2515)", () => {
    const after = runs({
      level1: [15195, 4684], level2: [14535, 4340], level3: [18573, 6514], level4: [12675, 3960], level5: [16294, 5020],
      level6: [16014, 4504], level7: [14120, 4560], level8: [15690, 4755], level9: [14940, 4230], level10: [16470, 5285],
    })
    expect(finalBandProblems(after)).toEqual([])
  })

  it("passes with level 6's helix filled (#2541)", () => {
    const after = runs({
      level1: [15195, 4684], level2: [14535, 4340], level3: [18573, 6514], level4: [12675, 3960], level5: [16294, 5020],
      level6: [16249, 4504], level7: [14120, 4560], level8: [15690, 4755], level9: [14940, 4230], level10: [16470, 5285],
    })
    expect(finalBandProblems(after)).toEqual([])
  })

  it("passes with level 9's sky busy into the Kite Fortress (#2694)", () => {
    const after = runs({
      level1: [15195, 4684], level2: [14710, 4460], level3: [21268, 6730], level4: [12675, 3960], level5: [16294, 5020],
      level6: [16249, 4504], level7: [14120, 4560], level8: [15690, 4755], level9: [14545, 4260], level10: [17120, 5530],
    })
    expect(finalBandProblems(after)).toEqual([])
  })

  it('passes with the encore on levels 2, 3 and 10 (#2686)', () => {
    const after = runs({
      level1: [15195, 4684], level2: [14710, 4460], level3: [21268, 6730], level4: [12675, 3960], level5: [16294, 5020],
      level6: [16249, 4504], level7: [14120, 4560], level8: [15690, 4755], level9: [14940, 4230], level10: [17120, 5530],
    })
    expect(finalBandProblems(after)).toEqual([])
  })

  it('passes with the encore on level 5 (#2695)', () => {
    const after = runs({
      level1: [15195, 4684], level2: [14710, 4460], level3: [21268, 6730], level4: [12675, 3960], level5: [17619, 5260],
      level6: [16249, 4504], level7: [14120, 4560], level8: [15690, 4755], level9: [14940, 4230], level10: [17120, 5530],
    })
    expect(finalBandProblems(after)).toEqual([])
  })

  it('passes with the encore on levels 4 and 6 (#2695)', () => {
    const after = runs({
      level1: [15195, 4684], level2: [14710, 4460], level3: [21268, 6730], level4: [13375, 4130], level5: [17619, 5260],
      level6: [16849, 4636], level7: [14120, 4560], level8: [15690, 4755], level9: [14940, 4230], level10: [17120, 5530],
    })
    expect(finalBandProblems(after)).toEqual([])
  })

  it('passes with the encore on level 9, its champion in (#2695)', () => {
    const after = runs({
      level1: [15195, 4684], level2: [14710, 4460], level3: [21268, 6730], level4: [13375, 4130], level5: [17619, 5260],
      level6: [16849, 4636], level7: [14120, 4560], level8: [15690, 4755], level9: [14690, 4500], level10: [17120, 5530],
    })
    expect(finalBandProblems(after)).toEqual([])
  })

  it('passes with the encore on level 7, its champion in (#2695)', () => {
    const after = runs({
      level1: [15195, 4684], level2: [14710, 4460], level3: [21268, 6730], level4: [13375, 4130], level5: [17619, 5260],
      level6: [16849, 4636], level7: [13820, 4775], level8: [15690, 4755], level9: [14690, 4500], level10: [17120, 5530],
    })
    expect(finalBandProblems(after)).toEqual([])
  })

  it('passes with the encore on level 8, its champion in (#2695)', () => {
    const after = runs({
      level1: [15195, 4684], level2: [14710, 4460], level3: [21268, 6730], level4: [13375, 4130], level5: [17619, 5260],
      level6: [16849, 4636], level7: [13820, 4775], level8: [16515, 5085], level9: [14690, 4500], level10: [17120, 5530],
    })
    expect(finalBandProblems(after)).toEqual([])
  })

  it('passes with the roost pouring round the Mine Wyrm (#2563)', () => {
    const after = runs({
      level1: [15195, 4684], level2: [14535, 4340], level3: [18573, 6514], level4: [12675, 3960], level5: [16294, 5020],
      level6: [16249, 4504], level7: [14120, 4560], level8: [15690, 4755], level9: [14940, 4230], level10: [16770, 5410],
    })
    expect(finalBandProblems(after)).toEqual([])
  })

  it('passes with the Metropolis kept busy into the Helicopter on a phone (#2736)', () => {
    const after = runs({
      level1: [15195, 4684], level2: [14535, 4340], level3: [18573, 6514], level4: [12675, 3960], level5: [16294, 5020],
      level6: [16249, 4504], level7: [14090, 4535], level8: [15690, 4755], level9: [14940, 4230], level10: [16770, 5410],
    })
    expect(finalBandProblems(after)).toEqual([])
  })
})
