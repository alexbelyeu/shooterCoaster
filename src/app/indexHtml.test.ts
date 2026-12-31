import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import TitleLogo from '../ui/screens/TitleLogo'
import { getAllLevels } from '../levels/LevelRegistry'
import { LOGO_TEXT } from '../ui/logoArt'
import html from '../../index.html?raw'
import fs from 'node:fs'

// index.html is what a crawler sees before any JS runs: the share meta, the VideoGame
// JSON-LD and the visually hidden #about text.

function jsonLd(): Record<string, unknown> {
  const match = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)
  if (!match) throw new Error('no JSON-LD script in index.html')
  return JSON.parse(match[1])
}

function metaContent(attr: 'name' | 'property', key: string): string | undefined {
  return html.match(new RegExp(`<meta ${attr}="${key}" content="([^"]*)"`))?.[1]
}

function aboutSection(): string {
  const match = html.match(/<main id="about" class="visually-hidden">([\s\S]*?)<\/main>/)
  if (!match) throw new Error('no #about section in index.html')
  return match[1]
}

const textOf = (markup: string) => markup.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()

describe('index.html structured data', () => {
  it('is one schema.org VideoGame, co-typed as a web app in Google\'s game category, with the required fields', () => {
    const game = jsonLd()
    expect(game['@context']).toBe('https://schema.org')
    expect(game['@type']).toEqual(['VideoGame', 'WebApplication'])
    expect(game.name).toBe('ShooterCoaster')
    expect(game.url).toBe('https://scoaster.com/')
    expect(game.genre).toContain('Shooter')
    expect(game.gamePlatform).toBe('Web browser')
    expect(game.applicationCategory).toBe('GameApplication')
    expect(game.operatingSystem).toBe('Any')
    expect(game.offers).toEqual({ '@type': 'Offer', price: '0', priceCurrency: 'USD' })
    expect(game.author).toEqual({ '@type': 'Person', name: 'Alex Belyeu' })
  })

  it('matches the share card meta', () => {
    const game = jsonLd()
    expect(game.description).toBe(metaContent('name', 'description'))
    expect(game.image).toBe(metaContent('property', 'og:image'))
    expect(game.url).toBe(metaContent('property', 'og:url'))
  })
})

describe('index.html about text', () => {
  it('has exactly one h1 and keeps lang="en"', () => {
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1)
    expect(html).toContain('<html lang="en">')
  })

  it('sits outside #root, visually hidden but not display:none', () => {
    expect(html.indexOf('<main id="about"')).toBeLessThan(html.indexOf('<div id="root">'))
    expect(html).toContain('<div id="root"></div>')
    const style = html.match(/\.visually-hidden \{([\s\S]*?)\}/)?.[1] ?? ''
    expect(style).toContain('clip-path: inset(50%)')
    expect(style).not.toMatch(/display:\s*none|visibility:\s*hidden/)
  })

  it('names every world and stays short', () => {
    const text = textOf(aboutSection())
    for (const level of getAllLevels()) expect(text).toContain(level.name)
    const words = text.split(' ').length
    expect(words).toBeGreaterThanOrEqual(150)
    expect(words).toBeLessThanOrEqual(250)
  })
})

describe('index.html poster', () => {
  it("paints the logo's wordmark before any JS: the SVG the title's build-in starts from, so the car rides on first load with no jump", () => {
    const poster = html.match(/<div class="poster-logo">([\s\S]*?)<\/div>/)?.[1].trim()
    expect(poster).toBe(renderToStaticMarkup(createElement(TitleLogo, { still: true, bare: true })))
  })

  it('preloads files that exist, the still first', () => {
    const files = [...html.matchAll(/<link rel="preload" href="([^"]+)"/g)].map((m) => m[1])
    expect(files[0]).toMatch(/^\/poster\//)
    for (const file of files) expect(fs.existsSync(`public${file}`), file).toBe(true)
  })

  it("finds the logo's and the entrance arch's letters in the cut Lobster file (#3247)", () => {
    const css = fs.readFileSync('src/app/global.css', 'utf8')
    const range = css.match(/lobster-wordmark[\s\S]*?unicode-range: ([^;]+);/)?.[1] ?? ''
    const held = range.split(', ').map((part) => part.slice(2).split('-').map((hex) => parseInt(hex, 16)))
    const missing = [...LOGO_TEXT, ...LOGO_TEXT.toUpperCase()].filter((letter) => {
      const code = letter.charCodeAt(0)
      return !held.some(([from, to = from]) => code >= from && code <= to)
    })
    expect(missing).toEqual([])
  })
})
