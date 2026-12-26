/** The audio step and the music crossfades. */
import { waitFrames, waitVisible } from '../pageChecks.mjs'
import { STEP_LEVELS } from '../shards.mjs'
import { SEED } from '../smokeConfig.mjs'

/** #168: a `from` -> `to` switch must overlap: the latest `to` fade-in needs a `from` fade-out running under it, and its first note must land before that fade-out reaches 0. */
function crossfadeGaps(fades, from, to) {
  const incoming = fades.findLast((f) => f.name === to && f.ramp === 'in')
  if (!incoming) return []
  const overlapping = fades.filter(
    (f) => f !== incoming && f.name === from && f.ramp === 'out' && f.at <= incoming.at + incoming.seconds && f.at + f.seconds >= incoming.at,
  )
  if (!overlapping.length) return [`${from} -> ${to}: no ${from} fade-out overlaps the ${to} fade-in (the switch did not crossfade)`]
  return overlapping
    .filter((out) => incoming.firstNote == null || incoming.firstNote >= out.at + out.seconds)
    .map((out) =>
      incoming.firstNote == null
        ? `${from} -> ${to}: the fade-in logged no first note`
        : `${from} -> ${to}: first note ${(incoming.firstNote - out.at).toFixed(2)} s into a ${out.seconds} s fade-out (a gap)`,
    )
}

/**
 * Results -> next level and level -> level select (#168), after the phone run's results: each must fade out, fade in, leave one bus and pass `crossfadeGaps`.
 * The first switch starts from the results screen, so the results score (its own `results` bus since #645) is the one fading out, not the level's (#707).
 */
export async function musicSwitches(page) {
  const problems = []
  const read = () => page.evaluate(() => window.__SC_TEST__.audio().music)
  const latest = (m) => Math.max(0, ...m.fades.map((f) => f.at))
  const switches = []
  const run = async (label, from, to, act) => {
    const before = await read()
    const playing = before.buses.map((b) => b.name)
    // A switch from a bus that isn't playing can't crossfade: say so, not "no fade-out" (#707).
    if (!playing.includes(from)) problems.push(`${label}: expected the ${from} bus playing before the switch, found ${playing.join(',') || 'none'}`)
    const since = latest(before)
    await act()
    const deadline = Date.now() + 30000
    let m = await read()
    const fresh = () => m.fades.filter((f) => f.at > since)
    const done = () =>
      fresh().some((f) => f.name === from && f.ramp === 'out') && fresh().some((f) => f.name === to && f.ramp === 'in') && m.buses.length === 1
    while (!done() && Date.now() < deadline) {
      await page.waitForTimeout(250)
      m = await read()
    }
    const fades = fresh()
    switches.push({ label, fades })
    if (!done()) problems.push(`${label}: no ${from} fade-out + ${to} fade-in leaving one bus (${m.buses.map((b) => b.name).join(',')})`)
    problems.push(...crossfadeGaps(fades, from, to).map((g) => `${label}: ${g}`))
  }
  await run('results -> next level', 'results', 'level', () => page.evaluate((seed) => window.__SC_TEST__.startLevel('level2', seed), SEED))
  await run('level -> level select', 'level', 'title', () => page.evaluate(() => window.__SC_TEST__.setPhase('levelSelect')))
  return { problems, switches }
}

/** Title -> level music (#28) crossfades: read from the ramp log, since at ~1 fps a 1 s fade fits between two polls. */
export async function musicCrossfade(page) {
  const problems = []
  const read = () => page.evaluate(() => window.__SC_TEST__.audio())
  const first = await read()
  if (!first.ready) return { problems: ['PLAY tap did not unlock audio'], result: null }
  const deadline = Date.now() + 30000
  let now = first
  while (Date.now() < deadline) {
    const names = now.music.buses.map((b) => b.name)
    if (names.includes('level') && !names.includes('title')) break
    await page.waitForTimeout(250)
    now = await read()
  }
  const { fades, buses } = now.music
  const titleOut = fades.findLast((f) => f.name === 'title' && f.ramp === 'out')
  const levelIn = fades.findLast((f) => f.name === 'level' && f.ramp === 'in')
  if (!titleOut) problems.push('the title music never faded out when the level started')
  else if (titleOut.from < 0.5 || titleOut.seconds < 0.5)
    problems.push(`title music fade-out was not a ramp from full (from ${titleOut.from.toFixed(2)} over ${titleOut.seconds} s)`)
  if (!levelIn || levelIn.seconds < 0.5) problems.push('the level music did not fade in')
  problems.push(...crossfadeGaps(fades, 'title', 'level'))
  if (buses.some((b) => b.name === 'title')) problems.push('the title music bus was never disposed')
  if (!buses.some((b) => b.name === 'level' && !b.fading)) problems.push('no level music playing')
  return { problems, result: { fades, buses } }
}

export const AUDIO_CHECK = { level: STEP_LEVELS.audio[0], next: 'level2', maxNodes: 150, burst: [64, 32] }

/**
 * The score engine (#214, the only engine since #416): a real click unlocks audio and starts the title score; level1 must crossfade from it, keep its
 * long-lived node count flat (≤ maxNodes) while it plays, duck with game time frozen, follow the combo tier with its
 * intensity layers (#321: up to 2 at 3×, 3 at 5×, 7 at 100 links (#2724), held through a pause, back down to 0 a layer at a time), hold its
 * song position while paused and pick it up again, sound its Resume Ready / GO through the pause (#246), then crossfade to
 * the results score, and from there to the title's on level select without opening a level score (#236); then a Night Ride's own
 * take, through pause, restart, day and next (#2471); nothing
 * dropped, no page errors.
 * The arcade SFX (#217): `audioBurst(64, 32)` must stay inside the voice budget (stealing, not growing), keep the SFX
 * node count flat across it, and throw or drop nothing.
 */
export async function audioCheck(page) {
  const problems = []
  const audio = () => page.evaluate(() => window.__SC_TEST__.audio())
  /** Polls `audio()` until `check` holds; returns the last reading. */
  const until = async (check, ms = 30000) => {
    const deadline = Date.now() + ms
    let a = await audio()
    while (!check(a) && Date.now() < deadline) {
      await page.waitForTimeout(250)
      a = await audio()
    }
    return a
  }
  const busNames = (a) => a.music.buses.map((b) => b.name)
  const track = (a) => a.scrim?.tracks.at(-1) ?? null
  const levelTrack = (a) => a.scrim?.tracks.findLast((t) => t.id === AUDIO_CHECK.level) ?? null
  const result = {
    title: false, nodes: [], position: [], sfxNodes: [], voices: null, pausedHeld: null, resumeCountdown: 0, ducked: null, layers: null, results: null,
    levelsStray: 0, nights: [], dropped: 0,
  }

  // The hook installs before React mounts (main.tsx), so the page can be ready before the title's pointerdown listener is:
  // a click then is lost, and a cold production load lost it (#1203). Click once the title is up and its effects have run.
  if (!(await waitVisible(page, '.title-screen', 30000))) return { problems: ['the title screen never showed'], result }
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))))
  const vp = page.viewportSize()
  await page.mouse.click(8, vp.height - 8) // any pointer press on the title unlocks audio
  let a = await until((x) => x.scrim?.current === 'title')
  if (!a.ready) return { problems: ['a click did not unlock audio'], result }
  result.title = a.scrim?.current === 'title'
  if (!result.title) problems.push('the title score never started')

  // Timer held: a slow machine's run timed out under the checks, which then read the results score (#2546).
  await page.evaluate(([lid, seed]) => {
    window.__SC_TEST__.holdLevelTime = true
    window.__SC_TEST__.startLevel(lid, seed)
  }, [AUDIO_CHECK.level, SEED])
  a = await until((x) => x.scrim?.current === AUDIO_CHECK.level && !busNames(x).includes('title'))
  const titleOut = a.music.fades.findLast((f) => f.name === 'title' && f.ramp === 'out')
  const levelIn = a.music.fades.findLast((f) => f.name === 'level' && f.ramp === 'in')
  if (a.scrim?.current !== AUDIO_CHECK.level) problems.push(`the ${AUDIO_CHECK.level} score never started (current "${a.scrim?.current}")`)
  if (!titleOut || titleOut.seconds < 0.5) problems.push('the title score did not fade out')
  if (!levelIn || levelIn.seconds < 0.5) problems.push('the level score did not fade in')
  if (busNames(a).includes('title')) problems.push('the title score bus was never disposed')
  problems.push(...crossfadeGaps(a.music.fades, 'title', 'level'))

  result.nodes.push(a.scrim.nodes)
  result.position.push(track(a)?.position ?? 0)
  await waitFrames(page, 2, { minMs: 3000, maxMs: 30000 })
  a = await audio()
  result.nodes.push(a.scrim.nodes)
  result.position.push(track(a)?.position ?? 0)
  if (result.nodes[1] !== result.nodes[0]) problems.push(`score engine nodes grew while playing: ${result.nodes.join(' -> ')}`)
  if (result.nodes[1] > AUDIO_CHECK.maxNodes) problems.push(`score engine holds ${result.nodes[1]} nodes (≤ ${AUDIO_CHECK.maxNodes})`)
  if (!(result.position[1] > result.position[0] + 1)) problems.push(`the level score is not advancing (${result.position.map((p) => p.toFixed(2)).join(' -> ')} s)`)
  if (!a.scrim.ticking) problems.push('the score scheduler is not ticking')

  const burst = await page.evaluate(([shots, kills]) => window.__SC_TEST__.audioBurst(shots, kills), AUDIO_CHECK.burst)
  const v = burst.sfxVoices
  result.voices = v
  result.sfxNodes.push(burst.sfxNodes)
  if (!v) problems.push('no arcade SFX voice pool')
  else {
    if (v.peak > v.budget) problems.push(`audioBurst(${AUDIO_CHECK.burst}) took ${v.peak} voices (budget ${v.budget})`)
    if (v.played === 0) problems.push(`audioBurst(${AUDIO_CHECK.burst}) played no arcade SFX (bank never baked?)`)
    if (v.stolen + v.rejected === 0) problems.push(`audioBurst(${AUDIO_CHECK.burst}) never stole a voice: the budget is not being exercised`)
  }
  if (burst.dropped) problems.push(`audioBurst: ${burst.dropped} sound(s) dropped by an audio error (${burst.lastDrop?.split('\n')[0]})`)
  await page.evaluate(([shots, kills]) => window.__SC_TEST__.audioBurst(shots, kills), AUDIO_CHECK.burst)
  result.sfxNodes.push((await audio()).sfxNodes)
  if (result.sfxNodes[1] !== result.sfxNodes[0] || !(result.sfxNodes[0] > 0))
    problems.push(`arcade SFX nodes not flat across two bursts: ${result.sfxNodes.join(' -> ')}`)

  await page.evaluate(() => window.__SC_TEST__.setTimeScale(0))
  result.ducked = (await until((x) => x.musicDucked, 20000)).musicDucked
  if (!result.ducked) problems.push('the score was not ducked with game time frozen')
  await page.evaluate(() => window.__SC_TEST__.setTimeScale(1))
  if ((await until((x) => !x.musicDucked, 20000)).musicDucked) problems.push('the score stayed ducked at timeScale 1')

  // Combo windows run on game time: frozen, a primed chain holds while the layers move.
  const layers = { layered: false, rise: [], paused: null, resumed: null, fall: [] }
  result.layers = layers
  const intensity = (x) => levelTrack(x)?.intensity
  await page.evaluate(() => window.__SC_TEST__.setTimeScale(0))
  const beforeLayers = await audio()
  if (beforeLayers.scrim.current !== AUDIO_CHECK.level) problems.push(`the ${AUDIO_CHECK.level} score is not playing for the layer checks (current "${beforeLayers.scrim.current}")`)
  layers.layered = !!levelTrack(beforeLayers)?.layered
  if (!layers.layered) problems.push(`the ${AUDIO_CHECK.level} score has no intensity layers`)
  for (const [count, want] of [[8, 2], [15, 3], [100, 7]]) {
    await page.evaluate((n) => window.__SC_TEST__.primeCombo(n), count)
    layers.rise.push(intensity(await until((x) => intensity(x) === want, 10000)))
    if (layers.rise.at(-1) !== want) problems.push(`a ${count}-kill combo left the score at intensity ${layers.rise.at(-1)} (want ${want})`)
  }

  await page.evaluate(() => window.__SC_TEST__.setPhase('paused'))
  a = await until((x) => levelTrack(x)?.paused)
  layers.paused = intensity(a)
  const held = !!levelTrack(a)?.paused
  const heldAt = levelTrack(a)?.position ?? 0
  await page.waitForTimeout(2000)
  const stillAt = levelTrack(await audio())?.position ?? 0
  // Resume's Ready / GO plays while the run is still paused, on the UI voices past the pause gate (#246).
  const uiBefore = (await audio()).sfxVoices?.ui ?? 0
  const resumeClicked = await page
    .getByRole('button', { name: 'Resume' })
    .click({ timeout: 30000 })
    .then(() => true, () => false)
  if (!resumeClicked) problems.push('Resume button not clickable')
  a = await until((x) => levelTrack(x) && !levelTrack(x).paused)
  const resumed = levelTrack(a)
  // Where it picked up, not where it is by this reading.
  const resumedAt = resumed && resumed.position - (a.now - a.playingSince)
  const uiAfter = (await until((x) => (x.sfxVoices?.ui ?? 0) >= uiBefore + 2, 5000)).sfxVoices?.ui ?? 0
  result.resumeCountdown = uiAfter - uiBefore
  if (result.resumeCountdown < 2) problems.push(`the resume Ready / GO played ${result.resumeCountdown} countdown sound(s) (want 2)`)
  result.pausedHeld = { at: heldAt, after2s: stillAt, resumedAt }
  if (!held) problems.push('pausing the run did not hold the score')
  else if (stillAt !== heldAt) problems.push(`the score moved while paused (${heldAt.toFixed(2)} -> ${stillAt.toFixed(2)} s)`)
  if (!resumed || resumed.paused) problems.push('resuming the run did not resume the score')
  else if (resumedAt > heldAt + 2 || resumedAt < heldAt - 0.5)
    problems.push(`the score did not resume where it stopped (${heldAt.toFixed(2)} -> ${resumedAt.toFixed(2)} s)`)
  layers.resumed = resumed?.intensity ?? null
  if (layers.paused !== 7 || layers.resumed !== 7) problems.push(`the layers moved across the pause (7 -> ${layers.paused} paused -> ${layers.resumed} resumed)`)

  // Read every frame, in the page: a poll from here can miss a step.
  layers.fall = await page.evaluate((level) => new Promise((resolve) => {
    const s = window.__SC_TEST__
    const fall = []
    const deadline = performance.now() + 15000
    const read = () => {
      const i = s.audio().scrim.tracks.findLast((t) => t.id === level)?.intensity
      if (fall.at(-1) !== i) fall.push(i)
      if (i === 0 || performance.now() > deadline) resolve(fall)
      else requestAnimationFrame(read)
    }
    s.primeCombo(0)
    read()
  }), AUDIO_CHECK.level)
  if (layers.fall.at(-1) !== 0) problems.push(`a lost combo left the score at intensity ${layers.fall.at(-1)}`)
  else if (!layers.fall.some((i) => i === 1 || i === 2)) problems.push(`a lost combo cut the layers instead of winding down (${layers.fall.join(' -> ')})`)
  await page.evaluate(() => window.__SC_TEST__.setTimeScale(1))

  await page.evaluate(() => window.__SC_TEST__.endLevel())
  a = await until((x) => x.scrim?.current?.startsWith('results-') && !busNames(x).includes('level'))
  const levelOut = a.music.fades.findLast((f) => f.name === 'level' && f.ramp === 'out')
  const resultsIn = a.music.fades.findLast((f) => f.name === 'results' && f.ramp === 'in')
  // endLevel ends the run on whatever it scored: a 0-1 star run gets the lose cut, 2-3 the win cut (#792).
  result.results = a.scrim?.current ?? null
  if (!result.results?.startsWith('results-')) problems.push(`no results score after the run (current "${a.scrim?.current}")`)
  if (!levelOut || levelOut.seconds < 0.5 || !resultsIn) problems.push('the level score did not crossfade to the results score')
  if (busNames(a).includes('level')) problems.push('the level score bus was never disposed')
  problems.push(...crossfadeGaps(a.music.fades, 'level', 'results'))

  // Results -> Levels fades the results score under the title's and opens no level score on the way (#236).
  await page.evaluate(() => window.__SC_TEST__.setPhase('levelSelect'))
  a = await until((x) => x.scrim?.current === 'title' && !busNames(x).includes('results'))
  await page.waitForTimeout(1500)
  a = await audio()
  const stray = a.music.fades.filter((f) => f.name === 'level' && f.ramp === 'in' && f.at > (resultsIn?.at ?? Infinity))
  result.levelsStray = stray.length
  if (stray.length || busNames(a).includes('level')) problems.push('leaving the results for level select opened a level score')
  if (a.scrim?.current !== 'title') problems.push(`level select did not bring the title score back (current "${a.scrim?.current}")`)

  // The Night Ride's own take (#2471): through a pause and a restart, then the same level by day, by night again, and the next level.
  const { level, next } = AUDIO_CHECK
  const night = `${level}.night`
  const plays = async (score, when) => {
    const x = await until((x) => x.scrim?.current === score && track(x)?.score === score && x.scrim.tracks.length === 1)
    if (x.scrim?.current !== score || track(x)?.score !== score || x.scrim.tracks.length !== 1)
      problems.push(`${when}: "${x.scrim?.current}" plays (${x.scrim?.tracks.map((t) => t.score).join(', ')}), want "${score}" alone`)
    else result.nights.push(score)
  }
  const start = (id, variant) => page.evaluate(([id, seed, variant]) => window.__SC_TEST__.startLevel(id, seed, variant), [id, SEED, variant])
  await start(level, 'night')
  await plays(night, 'a Night Ride')
  await page.evaluate(() => window.__SC_TEST__.setPhase('paused'))
  if (!track(await until((x) => track(x)?.paused, 10000))?.paused) problems.push('pausing a Night Ride did not hold its score')
  await page.evaluate(() => window.__SC_TEST__.restartLevel())
  await plays(night, 'a Night Ride restarted from its pause')
  if (track(await until((x) => !track(x)?.paused, 10000))?.paused) problems.push('a restarted Night Ride left its score paused')
  await start(level, 'day')
  await plays(level, 'the same level by day after its Night Ride')
  await start(level, 'night')
  await plays(night, 'the Night Ride after the day')
  await start(next, 'day')
  await plays(next, 'the next level after a Night Ride')

  a = await audio()
  result.dropped = a.dropped
  if (a.dropped) problems.push(`${a.dropped} sound(s) dropped by an audio error (${a.lastDrop?.split('\n')[0]})`)
  return { problems, result }
}
