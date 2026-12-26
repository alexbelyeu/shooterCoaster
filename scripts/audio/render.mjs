#!/usr/bin/env node
/**
 * Renders the game's current music / SFX offline in the page (`__SC_TEST__.renderAudio`) and measures it.
 *
 *   npm run build && npm run audio:render -- --music <title|level1..5|results-win|results-lose|<level>.night|<slot>.<theme>> [--seconds 30] [--seam]
 *     [--layers 0..7|ramp|chain]  (the score's intensity layers, 0–7 held, `ramp` up through FRENZY and down again, or `chain`: FRENZY, then a chain of 25, 50 and 100, lost)
 *   npm run audio:render -- --sfx-sheet [--level level1] [--kills | --tow | --cues | --gun | --miss]   (--miss: the world's hit, then a miss on its ground, #2657; --gun: the world's prize gun beside its other guns, held, and its ring, #2426; --kills: the world's guns, hit, combo tiers and every kill sound, its own sheet; --tow: the blimp tow's sounds, #1891;
 *     --cues: the world's wave tell, FRENZY sting and lift, Showstopper, boss arrival / hits / defeat, pickup and stars)
 *   npm run audio:render -- --mix level1 [--seconds 20] [--boss] [--showstopper] [--gun | --miss] [--night] [--links <n>] [--theme <name>] [--kills-over-bed]   (--links: the chain the kills start from, #2724; --gun: the ring taken, the prize gun held; --miss: the rapid gun held on the ground; --night: a Night Ride's score and cues, #2471; --theme: a theme option in its slot's place, `?theme=`;
 *     --kills-over-bed: each kill measured against the music with the ride wind and level 3's Maelstrom roar, not the music alone)
 *   npm run audio:render -- --ride level1   (the ride's sounds: GO's launch whoosh, a chain lift, the drop's wind and rumble to top speed)
 *   npm run audio:render -- --ambience level2 [--seconds 30]   (the world's ambience bed and details alone, its loop seams marked, then gone with the results)
 *   npm run audio:render -- --resume level1 [--unpaused]   (a paused run's resume Ready / GO, the pause gate opening at GO; --unpaused: the same with no pause, the reference)
 *   npm run audio:render -- --launch level2   (level select's launch blip as that level's bank and room land under it: the click check at the swap)
 *   npm run audio:render -- --score <file.scrim | vendored:1..6> [--engine port|original] [--voicing jukebox|game] [--seconds 20]
 *   npm run audio:render -- --score <file.scrim> --chain game [--seconds 20] [--seam | --sting]
 *
 * Music plays through the score engine, SFX through the arcade engine. --score renders one score alone: through
 * the port (default) or the original Scrimshaw page (docs/audio/reference/scrimshaw-jukebox.html), both seeded alike;
 * with --chain game it plays through the game's music chain instead, measured like a level's score. --seam
 * starts 10 s before the first loop seam instead of at the top, so the render crosses it (name suffix -seam); --sting
 * asks for the score's sting near the end, as a boss's defeat does, then the loop again (name suffix -sting).
 * Options: --name <file name> (default music-<track> / sfx-sheet-<level>[-kills|-tow|-cues|-gun] / mix-<level>[-gun] / score-<engine>-<score>)
 *   --out docs/audio/renders  --seed 1  --url <running preview>
 * Writes <out>/<name>.{mp3,json,png}; the float WAV it measured stays in e2e-results/audio/ (a --mix also renders
 * <name>-music.wav, the same mix without SFX but with the world's ambience bed, to measure each kill against the music and bed around it).
 */
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { launchBrowser, startPreview, stopPreview } from '../headless.mjs'
import { killTimes, measure, requireFfmpeg, soundLines, spectrogram, targetTable, toMp3, writeFloatWav } from './measure.mjs'
import { compareTargets } from './metrics.mjs'

const argv = process.argv.slice(2)
const flag = (name) => {
  const i = argv.indexOf(`--${name}`)
  return i >= 0 ? argv[i + 1] : undefined
}
const num = (name) => (flag(name) === undefined ? undefined : Number(flag(name)))

const VENDORED = path.resolve('docs/audio/reference/scrimshaw-jukebox.html')

/** `vendored:N` → the original page's Nth demo score; anything else is a score file. */
function readScore(arg) {
  const m = /^vendored:(\d)$/.exec(arg)
  if (!m) return { text: fs.readFileSync(arg, 'utf8'), label: path.basename(arg, path.extname(arg)) }
  const tracks = JSON.parse(/^const TRACKS = (\[.*\]);$/m.exec(fs.readFileSync(VENDORED, 'utf8'))[1])
  const track = tracks[Number(m[1]) - 1]
  if (!track) throw new Error(`no vendored score ${m[1]} (1–${tracks.length})`)
  return { text: track.text, label: track.file.replace(/\.scrim$/, '') }
}

const engine = flag('engine')
if (engine !== undefined && !flag('score')) throw new Error('--engine port|original is for --score; the game has one engine')
const theme = flag('theme')
if (theme !== undefined) {
  // Only a --mix puts the theme in its name; anywhere else it would change the sound but not the file.
  if (!flag('mix')) throw new Error('--theme <name> is for --mix (a theme alone: --music <slot>.<name>)')
  const options = (fs.existsSync('src/audio/scores/themes') ? fs.readdirSync('src/audio/scores/themes') : [])
    .filter((f) => f.startsWith(`${flag('mix')}.`) && f.endsWith('.scrim'))
    .map((f) => f.slice(flag('mix').length + 1, -'.scrim'.length))
  if (!options.includes(theme)) {
    throw new Error(`no theme option ${flag('mix')}.${theme} (src/audio/scores/themes/: ${options.join(', ') || 'none for this level'})`)
  }
}
const seam = argv.includes('--seam')
const killsOverBed = argv.includes('--kills-over-bed')
let request
let kind
let defaultName
let original = false
/** The world's prize gun (#2426), in an SFX sheet of its own or held through a mix. */
const gun = argv.includes('--gun')
/** A miss (#2657): its sheet, or the rapid gun held on the ground through a mix. */
const miss = argv.includes('--miss')
if (flag('music')) {
  const layers = ['ramp', 'chain'].includes(flag('layers')) ? flag('layers') : num('layers')
  request = { kind: 'music', track: flag('music'), layers, seconds: num('seconds'), seam }
  kind = 'music'
  defaultName = `music-${flag('music')}${seam ? '-seam' : ''}`
} else if (argv.includes('--sfx-sheet')) {
  const kills = argv.includes('--kills')
  const tow = argv.includes('--tow')
  const cues = argv.includes('--cues')
  request = { kind: 'sfxSheet', level: flag('level'), kills, tow, cues, gun, miss }
  kind = 'sfx'
  defaultName = `sfx-sheet-${flag('level') ?? 'level1'}${kills ? '-kills' : tow ? '-tow' : cues ? '-cues' : gun ? '-gun' : miss ? '-miss' : ''}`
} else if (flag('mix')) {
  // --boss: the boss arrives and falls mid-render, switching the score to its boss section and the sting (#598).
  const boss = argv.includes('--boss')
  // --showstopper: one is loaded in FRENZY and fired into ten enemies, over the boss section (#2367).
  const showstopper = argv.includes('--showstopper')
  // --night: a Night Ride's score and cues (#2471).
  const night = argv.includes('--night')
  request = { kind: 'mix', level: flag('mix'), seconds: num('seconds') ?? (boss ? 30 : undefined), boss, showstopper, gun, night, miss, links: num('links') }
  kind = 'mix'
  defaultName = `${theme ? `theme-${flag('mix')}-${theme}-mix` : `mix-${flag('mix')}${night ? '.night' : ''}`}${boss ? '-boss' : ''}${showstopper ? '-showstopper' : ''}${gun ? '-gun' : ''}${miss ? '-miss' : ''}${flag('links') ? `-links${flag('links')}` : ''}${killsOverBed ? '-bed' : ''}`
} else if (flag('ride')) {
  request = { kind: 'ride', level: flag('ride') }
  kind = 'sfx'
  defaultName = `ride-${flag('ride')}`
} else if (flag('ambience')) {
  // The world's ambience bed and its details alone (#1446), its loop seams marked, fading out for the results.
  request = { kind: 'ambience', level: flag('ambience'), seconds: num('seconds') }
  kind = 'sfx'
  defaultName = `ambience-${flag('ambience')}`
} else if (flag('resume')) {
  const unpaused = argv.includes('--unpaused')
  request = { kind: 'resume', level: flag('resume'), unpaused }
  kind = 'sfx'
  defaultName = `resume-${flag('resume')}${unpaused ? '-unpaused' : ''}`
} else if (flag('launch')) {
  // Level select's launch blip with the level's bank and room landing under it (#246): no click where the graph swaps.
  request = { kind: 'launch', level: flag('launch') }
  kind = 'sfx'
  defaultName = `launch-${flag('launch')}`
} else if (flag('score')) {
  const { text, label } = readScore(flag('score'))
  original = engine === 'original'
  const chain = flag('chain')
  if (chain && (chain !== 'game' || original)) throw new Error('--chain takes only "game", and not with --engine original')
  const sting = argv.includes('--sting')
  if ((seam || sting) && chain !== 'game') throw new Error('--seam and --sting need --chain game')
  if (seam && sting) throw new Error('--seam or --sting, not both')
  request = { kind: 'score', text, seconds: num('seconds') ?? 20, voicing: flag('voicing'), chain, seam, sting }
  kind = 'music'
  defaultName = `score-${chain === 'game' ? 'game' : original ? 'original' : 'port'}-${label}${seam ? '-seam' : sting ? '-sting' : ''}`
} else {
  console.error('usage: npm run audio:render -- --music <title|level1..level5|results-win|results-lose|<level>.night|<slot>.<theme>> [--seam] | --sfx-sheet [--level <id>] [--kills | --tow | --cues | --gun | --miss] | --mix <level> [--boss] [--showstopper] [--gun | --miss] [--night] [--theme <name>] [--kills-over-bed] | --ride <level> | --ambience <level> | --launch <level> | --resume <level> [--unpaused] | --score <file|vendored:N> [--engine port|original] [--chain game [--seam | --sting]] [--name n] [--out dir] [--seed n]')
  process.exit(2)
}
const NAME = flag('name') ?? defaultName
const OUT = path.resolve(flag('out') ?? 'docs/audio/renders')
const SEED = num('seed') ?? 1
const MAX_SECONDS = 30

requireFfmpeg()
fs.mkdirSync(OUT, { recursive: true })
const wavDir = path.resolve('e2e-results/audio')
fs.mkdirSync(wavDir, { recursive: true })

/**
 * In the original page: the same seeded PRNG as the port's render (`createRng`, mulberry32) swapped into Math.random,
 * then its own compiler and `renderOffline`, returned in `renderAudio`'s shape.
 */
async function renderOriginal(page, { text, seconds }, seed) {
  return page.evaluate(
    async ([text, seconds, seed]) => {
      let a = seed >>> 0
      const rng = () => {
        a = (a + 0x6d2b79f5) >>> 0
        let t = a
        t = Math.imul(t ^ (t >>> 15), t | 1)
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
      }
      const song = window.ScrimScore.compile(text)
      if (song.errors.length) throw new Error(song.errors.map((e) => `line ${e.line}: ${e.msg}`).join('\n'))
      const random = Math.random
      Math.random = rng
      let buf
      try {
        buf = await window.ScrimSynth.renderOffline(song, seconds, 44100)
      } finally {
        Math.random = random
      }
      const l = buf.getChannelData(0), r = buf.getChannelData(1)
      const pcm = new Float32Array(l.length * 2)
      for (let i = 0; i < l.length; i++) { pcm[2 * i] = l[i]; pcm[2 * i + 1] = r[i] }
      const bytes = new Uint8Array(pcm.buffer)
      let s = ''
      for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
      const start = 0.05
      const seams = []
      if (song.loop.dur > 0) for (let t = start + song.intro.dur + song.loop.dur; t < seconds - 0.5; t += song.loop.dur) seams.push(t)
      const sec = song.loop.sections[0] ?? song.intro.sections[0]
      return {
        sampleRate: buf.sampleRate, seconds, pcm: btoa(s), events: [{ t: start, name: song.title }], seams,
        bar: sec ? { startS: start + song.intro.dur, barS: sec.barDur } : null,
      }
    },
    [text, seconds, seed],
  )
}

const preview = flag('url') || original ? null : await startPreview()
const url = flag('url') ?? preview?.url
const browser = await launchBrowser()
let result
let musicStem = null
let renderS
try {
  // A tiny canvas: software GL drawing the title scene competes with the render for the CPU.
  const page = await browser.newPage({ viewport: { width: 160, height: 90 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  if (original) {
    // The page's web fonts can't load offline; its scripts don't need them.
    await page.route(/^https?:/, (route) => route.abort())
    await page.goto(pathToFileURL(VENDORED).href, { waitUntil: 'domcontentloaded', timeout: 60_000 })
    await page.waitForFunction(() => window.ScrimSynth && window.ScrimScore, null, { timeout: 60_000 })
  } else {
    const themeQuery = theme ? `&theme=${encodeURIComponent(theme)}` : ''
    await page.goto(`${url}/?e2e=1${themeQuery}`, { timeout: 180_000 })
    await page.waitForFunction(() => window.__SC_TEST__?.phase() === 'title', null, { timeout: 180_000 })
  }
  const t0 = Date.now()
  result = original
    ? await renderOriginal(page, request, SEED)
    : await page.evaluate(([req, seed]) => window.__SC_TEST__.renderAudio(req, seed), [request, SEED])
  // A combat mix's kills are measured against the same mix without SFX: "the music around it" (and its beds, --kills-over-bed).
  if (request.kind === 'mix') {
    const stem = killsOverBed ? 'bed' : 'music'
    musicStem = await page.evaluate(([req, seed]) => window.__SC_TEST__.renderAudio(req, seed), [{ ...request, stem }, SEED])
  }
  renderS = (Date.now() - t0) / 1000
  if (errors.length) throw new Error(`page errors during the render:\n${errors.join('\n')}`)
} finally {
  await browser.close()
  if (preview) stopPreview(preview.proc)
}
if (result.seconds > MAX_SECONDS) throw new Error(`render is ${result.seconds} s; renders stay ≤ ${MAX_SECONDS} s`)

const bytes = Buffer.from(result.pcm, 'base64')
const wav = path.join(wavDir, `${NAME}.wav`)
writeFloatWav(wav, new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4), result.sampleRate)
let musicFile = null
if (musicStem) {
  const stem = Buffer.from(musicStem.pcm, 'base64')
  musicFile = path.join(wavDir, `${NAME}-music.wav`)
  writeFloatWav(musicFile, new Float32Array(stem.buffer, stem.byteOffset, stem.byteLength / 4), musicStem.sampleRate)
}
// A mix's seams (the boss section switches) are judged on its music alone: a kill on the bar line is not a seam jump.
const metrics = measure(wav, { seams: result.seams, clicks: result.clicks ?? [], bar: result.bar, sounds: kind === 'sfx' ? result.events : [], kills: killTimes(result.events), musicFile, seamFile: musicFile })
toMp3(wav, path.join(OUT, `${NAME}.mp3`))
spectrogram(wav, path.join(OUT, `${NAME}.png`))

const report = {
  name: NAME,
  kind,
  request: request.kind === 'score' ? { ...request, text: undefined, score: flag('score'), engine: original ? 'original' : 'port' } : request,
  seed: SEED,
  sampleRate: result.sampleRate,
  measuredFrom: 'the float WAV render (the MP3 is for listening)',
  events: result.events,
  seams: result.seams,
  ...(result.clicks ? { clicks: result.clicks } : {}),
  bar: result.bar,
  metrics,
  targets: compareTargets(metrics, kind).map(({ label, value, unit, status, min, max }) =>
    status === 'info' ? { label, value, unit, status } : { label, value, unit, min, max, status },
  ),
}
fs.writeFileSync(path.join(OUT, `${NAME}.json`), `${JSON.stringify(report, null, 2)}\n`)

const [table] = targetTable(metrics, kind)
console.log(`${NAME}: ${result.seconds} s of audio rendered in ${renderS.toFixed(1)} s → ${path.relative(process.cwd(), OUT)}/${NAME}.{mp3,json,png}\n${table}`)
if (metrics.sounds) console.log(soundLines(metrics.sounds))
