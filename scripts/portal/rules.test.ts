import { describe, expect, it } from 'vitest'
import { MAX_FILES, portalProblems } from './rules.mjs'

const html = (text: string) => ({ path: 'index.html', bytes: text.length, text })
const ok = html('<script type="module" src="./assets/index.js"></script><link rel="icon" href="./favicon.ico">')

describe('portalProblems', () => {
  it('passes a relative build', () => {
    const css = { path: 'assets/index.css', bytes: 10, text: "@font-face{src:url(../fonts/inter.woff2)}" }
    const js = { path: 'assets/index.js', bytes: 10, text: 'a.href="https://github.com/alexbelyeu/shooterCoaster"' }
    expect(portalProblems([ok, css, js, { path: 'fonts/inter.woff2', bytes: 48000 }])).toEqual([])
  })

  it('needs index.html at the zip root', () => {
    expect(portalProblems([{ ...ok, path: 'game/index.html' }])).toEqual(['no index.html at the root'])
  })

  it('rejects root-absolute and protocol-relative paths in HTML and CSS', () => {
    expect(portalProblems([html('<script src="/assets/index.js"></script>')])[0]).toMatch(/root-absolute/)
    expect(portalProblems([html('<link href="//cdn.example/x.css">')])[0]).toMatch(/root-absolute/)
    const css = { path: 'assets/a.css', bytes: 1, text: "src:url('/fonts/inter.woff2')" }
    expect(portalProblems([ok, css])).toEqual(["assets/a.css: root-absolute reference `url('/`"])
  })

  it('rejects other-origin URLs in HTML and CSS, and third-party hosts anywhere', () => {
    expect(portalProblems([html('<meta property="og:image" content="https://scoaster.com/og.jpg">')])[0]).toMatch(/other-origin/)
    const js = { path: 'assets/a.js', bytes: 1, text: 'fetch("https://www.googletagmanager.com/gtag/js")' }
    expect(portalProblems([ok, js])).toEqual(['assets/a.js: references googletagmanager'])
    const css = { path: 'a.css', bytes: 1, text: "@import url('https://fonts.googleapis.com/css2?family=Lobster')" }
    expect(portalProblems([ok, css])).toHaveLength(2)
  })

  it("passes an inline SVG's namespace, but not a URL the SVG loads", () => {
    const css = (body: string) => {
      const text = `a{--prize:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'%3E${body}%3C/svg%3E")}`
      return { path: 'a.css', bytes: text.length, text }
    }
    expect(portalProblems([ok, css("%3Cpath d='M0 0'/%3E")])).toEqual([])
    // The minifier writes `%20xmlns=`: no word boundary before it.
    const minified = "a{--p:url(data:image/svg+xml,%3csvg%20xmlns='http://www.w3.org/2000/svg'%3e%3c/svg%3e)}"
    expect(portalProblems([ok, { path: 'a.css', bytes: minified.length, text: minified }])).toEqual([])
    expect(portalProblems([ok, css("%3Cimage href='http://cdn.example/x.png'/%3E")])).toEqual(['a.css: other-origin reference `http://`'])
  })

  it('rejects the share link anywhere: the portal build has no Share button', () => {
    const js = { path: 'assets/a.js', bytes: 1, text: 'const u = "https://scoaster.com/go/share?utm_source=share"' }
    expect(portalProblems([ok, js])).toEqual(['assets/a.js: carries the share link `go/share` (the portal build has no Share)'])
  })

  it('rejects a service worker, as a file or a registration (#999)', () => {
    expect(portalProblems([ok, { path: 'sw.js', bytes: 1 }])).toEqual(['sw.js: a service worker in the portal build'])
    const js = { path: 'assets/a.js', bytes: 1, text: 'navigator.serviceWorker.register("/sw.js")' }
    expect(portalProblems([ok, js])).toEqual(['assets/a.js: registers a service worker (the portal build must not)'])
  })

  it('caps the file count', () => {
    const many = Array.from({ length: MAX_FILES }, (_, i) => ({ path: `f${i}`, bytes: 1 }))
    expect(portalProblems([ok, ...many])).toEqual([`${MAX_FILES + 1} files (limit ${MAX_FILES})`])
  })
})
