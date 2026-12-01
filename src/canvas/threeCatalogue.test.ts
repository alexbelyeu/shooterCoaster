import fs from 'fs'
import path from 'path'
import * as THREE from 'three'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import { threeCatalogue } from './threeCatalogue'

const SRC = path.resolve(__dirname, '..')

/** The DOM and SVG tags the game's JSX uses: they never reach r3f's catalogue. */
const DOM_TAGS = new Set(
  ('a b button canvas circle div ellipse figcaption figure g h1 h2 h3 header i img input label li main ol output p path rect ' +
    'section small span strong style svg text textarea ul').split(' '),
)

/** What the drei and @react-three/postprocessing components the game imports render (Sky, PerspectiveCamera, Float, EffectComposer). */
const LIBRARY_TAGS = ['group', 'perspectiveCamera']

function jsxTags(): Set<string> {
  const tags = new Set<string>()
  for (const rel of fs.readdirSync(SRC, { recursive: true }) as string[]) {
    if (!rel.endsWith('.tsx')) continue
    const file = path.join(SRC, rel)
    const visit = (node: ts.Node): void => {
      if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && ts.isIdentifier(node.tagName)) {
        const name = node.tagName.text
        if (/^[a-z]/.test(name)) tags.add(name)
      }
      ts.forEachChild(node, visit)
    }
    visit(ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, false, ts.ScriptKind.TSX))
  }
  for (const tag of LIBRARY_TAGS) tags.add(tag)
  return tags
}

describe('threeCatalogue', () => {
  it('holds every three.js element the JSX builds, and nothing else', () => {
    const three = [...jsxTags()].filter((tag) => tag !== 'primitive' && !DOM_TAGS.has(tag))
    const needed = three.map((tag) => tag[0].toUpperCase() + tag.slice(1)).sort()
    expect(needed).toEqual(Object.keys(threeCatalogue).sort())
  })

  it('maps each name to the three.js class of that name', () => {
    for (const [name, value] of Object.entries(threeCatalogue)) expect(value, name).toBe(THREE[name as keyof typeof THREE])
  })
})
