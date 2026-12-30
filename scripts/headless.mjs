/** vite preview of a build + headless SwiftShader Chromium (SC_CHROME), for the smoke and the render scripts. */
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { turnSecondsLeft } from './turnClock.mjs'

/** `--name value` on the command line; a bare `--name` (last, or before another flag) is 'true'; `fallback` when absent. */
export function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`)
  if (i < 0) return fallback
  const value = process.argv[i + 1]
  return value === undefined || value.startsWith('--') ? 'true' : value
}

export function stopPreview(proc) {
  proc.kill()
}

/**
 * Serves `dist` under `base` ('' for the site root, '/nested/path' for the portal build); `url` has no trailing slash.
 * The OS picks the port as the server binds and it reports ready over IPC: a random port probed first could be taken in between (#400).
 */
export async function startPreview({ dist = 'dist', base = '', page = '/' } = {}) {
  const proc = spawn(process.execPath, [fileURLToPath(new URL('./previewServer.mjs', import.meta.url)), dist, base], {
    stdio: ['ignore', 'ignore', 'pipe', 'ipc'],
  })
  let stderr = ''
  proc.stderr.on('data', (d) => (stderr = (stderr + d).slice(-4000)))
  const fail = (why) => {
    stopPreview(proc)
    return new Error(`vite preview of ${dist}/ did not start: ${why}${stderr.trim() ? `\n${stderr.trim()}` : ''}`)
  }
  const port = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(fail('no answer in 30 s')), 30_000)
    proc.on('message', (m) => {
      clearTimeout(timer)
      if (m.error) reject(fail(m.error))
      else resolve(m.port)
    })
    proc.on('exit', (code, signal) => {
      clearTimeout(timer)
      reject(fail(`exited (${signal ?? code})`))
    })
  })
  const url = `http://localhost:${port}${base}`
  const res = await fetch(`${url}${page}`).catch((e) => ({ ok: false, status: e.cause?.code ?? e.message }))
  if (!res.ok) throw fail(`${url}${page} answered ${res.status} (did you build ${dist}/?)`)
  // A script that ends without stopPreview() still exits; the child follows when its IPC channel closes.
  proc.unref()
  proc.channel.unref()
  proc.stderr.unref?.()
  return { url, proc }
}

/**
 * Playwright's own SIGTERM handler closes the browser but leaves the script running: a smoke poll that
 * swallows "browser has been closed" then runs to its own deadline, so `timeout 270` overran by minutes
 * (#475). Ours closes the browser and exits 143; a stuck close gets 5 s.
 *
 * In an agent session the script also stops itself (exit 124) when the message's 270 s are up, so one run
 * without `quiet.sh` can't outlast the prompt cache either (#2893).
 */
export async function launchBrowser(extraArgs = []) {
  const left = turnSecondsLeft()
  if (left !== null && left <= 0) {
    console.error("NOT STARTED: this message's earlier commands used its time. Send this one alone in your next message.")
    process.exit(124)
  }
  const browser = await chromium.launch({
    headless: true,
    handleSIGTERM: false,
    executablePath: process.env.SC_CHROME || undefined,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', ...extraArgs],
  })
  const stop = (code) => {
    // A page call the closing browser rejects would end the script as a crash, exit 1, before `code` (#3100).
    process.on('uncaughtException', (e) => console.error('headless: error while closing:', e?.message ?? e))
    setTimeout(() => process.exit(code), 5000).unref()
    browser.close().finally(() => process.exit(code))
  }
  process.once('SIGTERM', () => stop(143))
  if (left !== null) {
    setTimeout(() => {
      console.error("STOPPED: this message's 270 s are up (the prompt cache expires at 5 minutes). Split the work: fewer levels or shots per message.")
      stop(124)
    }, left * 1000).unref()
  }
  return browser
}

/** Wait until `n` more frames have rendered and at least `minMs` passed. */
export async function waitFrames(page, n, minMs = 0) {
  const start = Date.now()
  const f0 = await page.evaluate(() => window.__SC_TEST__.frames)
  await page.waitForFunction(
    ([f, t, ms]) => window.__SC_TEST__.frames >= f && Date.now() - t >= ms,
    [f0 + n, start, minMs],
    { timeout: 120_000, polling: 100 },
  )
}

/** A screenshot PNG drawn at `width` × `height`, as WebP at the best quality that fits `maxBytes` (encoded in the page). */
export async function webpUnder(page, png, { width, height, maxBytes }) {
  const out = await page.evaluate(
    async ([b64, w, h, cap]) => {
      const img = new Image()
      img.src = `data:image/png;base64,${b64}`
      await img.decode()
      const c = document.createElement('canvas')
      c.width = w
      c.height = h
      const ctx = c.getContext('2d')
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(img, 0, 0, w, h)
      for (const quality of [0.8, 0.72, 0.64, 0.56, 0.48]) {
        const data = c.toDataURL('image/webp', quality).split(',')[1]
        if (data.length * 0.75 <= cap) return { data, quality }
      }
      return null
    },
    [png.toString('base64'), width, height, maxBytes],
  )
  if (!out) throw new Error(`a ${width}x${height} WebP is over ${maxBytes / 1024} KB even at quality 0.48`)
  return { webp: Buffer.from(out.data, 'base64'), quality: out.quality }
}
