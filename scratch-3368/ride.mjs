// node ride.mjs <tag> <jobs> <level:shape:seed:hits>...   overlay: $S/<tag>.js  (function(levels){...})
import fs from 'node:fs'
import path from 'node:path'
const W = process.cwd(), S = path.dirname(new URL(import.meta.url).pathname)
const { launchBrowser, startPreview, stopPreview } = await import(`${W}/scripts/headless.mjs`)
const { virtualFrames } = await import(`${W}/scripts/virtualTime.mjs`)
const { thinMetrics } = await import(`${W}/scripts/thinSpells.mjs`)
const { chainLosses, championFight, bossEndingProblems } = await import(`${W}/e2e/pacingMetric.mjs`)
const { reviewShape } = await import(`${W}/scripts/reviewRun.mjs`)
const [tag, jobs, ...rides] = process.argv.slice(2)
const overlay = fs.existsSync(`${S}/${tag}.js`) ? fs.readFileSync(`${S}/${tag}.js`, 'utf8') : 'undefined'
const { proc, url } = await startPreview({ dist: `${S}/dist` })
async function ride(key) {
  const [lv, shape, seed, hits] = key.split(':'); const LEVEL = 'level' + lv
  const { size, touch } = reviewShape(shape === 'd' ? {} : { device: shape === 'p' ? 'phone' : shape })
  const [width, height] = size.split('x').map(Number)
  const t0 = Date.now()
  const browser = await launchBrowser()
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, isMobile: touch })
  await page.clock.install({ time: Date.UTC(2026, 0, 1) }); await page.clock.pauseAt(Date.UTC(2026, 0, 1) + 1000)
  await page.addInitScript(virtualFrames, Number(seed))
  if (!process.env.DRAW) await page.addInitScript(() => {
    const P = WebGL2RenderingContext.prototype
    for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements', 'blitFramebuffer', 'generateMipmap']) P[k] = () => {}
    if (window.WEBGL_multi_draw) 0
  })
  const hook = (f, a) => page.evaluate(f, a)
  const frame = async (ms) => { if (ms > 0) await page.clock.runFor(ms); await hook((m) => { window.__clipFrame(); window.__clipAnimations(m) }, ms) }
  const settle = async (ms, fn) => { const d = Date.now() + 120000; while (!(await hook(fn).catch(() => false))) { if (Date.now() > d) throw new Error('timeout ' + key); await frame(ms); await new Promise((r) => setTimeout(r, 200)) } }
  await page.goto(`${url}/?e2e=1&seed=${seed}&quality=low`)
  await settle(50, () => window.__SC_TEST__?.levels().length > 0 && window.__SC_TEST__.frames >= 3)
  const waves = await hook(([o, l]) => { const f = (0, eval)(`(${o})`); if (f) f(window.__levels()); return window.__levels().find((x) => x.id === l).enemies.map((w) => [w.count + (w.bystanders?.count ?? 0), w.spawnDelay, w.type]) }, [overlay, LEVEL])
  await hook((l) => { window.__SC_TEST__.startLevel(l, undefined, 'day'); const t = window.__SC_TEST__; t.rideTo = 0; t.timerStep = 0; t.rideRate = 0 }, LEVEL)
  await settle(100, () => { const t = window.__SC_TEST__; return t.phase() === 'playing' && t.levelReady() && t.rideTo === null })
  await hook((h) => { const t = window.__SC_TEST__; t.timerStep = null; t.rideRate = null; t.autoFire(true, h); t.__strikes = 0 }, Number(hits))
  const samples = []
  for (let i = 0; i < 1000; i++) {
    await frame(100)
    const s = await hook((per) => {
      const t = window.__SC_TEST__, st = t.stats(), w = t.nextWave(), g = t.sight(), b = t.boss()
      const all = window.__all()
      const k = t.striker()
      if (k && k.rungAt === null && k.padOnScreen) { window.__rs = (window.__rs ?? 0) + per; for (; window.__rs >= 1; window.__rs -= 1) t.strikePad() }
      return { t: w ? g.levelTime : null, phase: st.phase, targets: g.shootable, ids: g.ids, combo: st.combo, lapses: st.comboLapses, score: st.score, live: st.liveEnemies, bossStage: g.bossStage, bossFramed: g.bossFramed, bossTell: b.stage === 'incoming', champion: t.champion(), all }
    }, Number(hits) * 0.1)
    if (s.phase !== 'playing' || s.t == null) { if (samples.length) break; continue }
    samples.push(s)
  }
  const final = await hook(() => window.__SC_TEST__.stats().score)
  await browser.close()
  const end = samples.at(-1).t + 0.1, m = thinMetrics(samples, end), c = championFight(samples), lost = chainLosses(samples)
  const sp = (l) => l.map((x) => `${x.start.toFixed(1)}-${x.end.toFixed(1)}`).join(' ') || '-'
  const won = samples.find((x) => ['defeated', 'done'].includes(x.bossStage))
  const outB = Number(hits) < 3 ? bossEndingProblems(LEVEL, samples, end, lost) : []
  fs.mkdirSync(`${S}/out/${tag}`, { recursive: true })
  fs.writeFileSync(`${S}/out/${tag}/${key.replaceAll(':', '_')}.json`, JSON.stringify({ waves, samples, end, final }))
  console.log(`${tag} ${key}: empty ${sp(m.empty)} | thin ${sp(m.thin)} | ${(m.shareBeforeBoss * 100).toFixed(0)}% | lost ${lost.map((l) => l.t.toFixed(1) + '(' + l.chain + ')').join(' ') || '-'} | champ ${c ? JSON.stringify(c).replace(/["{}]/g, '').slice(0, 60) : 'none'} | boss ${won ? won.t.toFixed(1) : 'UP'} | ${final} ${outB.join(';')} [${Math.round((Date.now() - t0) / 1000)}s]`)
}
const q = [...rides]
await Promise.all(Array.from({ length: Number(jobs) }, async () => { while (q.length) { const k = q.shift(); await ride(k).catch((e) => console.log(k, 'ERR', String(e).slice(0, 300))) } }))
stopPreview(proc); process.exit(0)
