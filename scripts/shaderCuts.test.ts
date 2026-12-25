import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { execSync } from 'node:child_process'
import { USED_BLEND_FUNCTIONS, UNUSED_THREE_CHUNKS, dropBloomKawaseBlur, dropUnusedBlendFunctions, dropUnusedThreeChunks } from './glslMinify.mjs'

// The build empties three's programs and postprocessing's blend functions the game never uses (#2204): a material or
// blend that starts using one would draw with an empty shader, so `src/` is held to what the build keeps.
const srcFiles = execSync('git ls-files src', { encoding: 'utf8' })
  .split('\n')
  .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f))
const src = srcFiles.map((f) => fs.readFileSync(f, 'utf8')).join('\n')

const pp = fs.readFileSync(path.resolve('node_modules/postprocessing/build/index.js'), 'utf8')

describe('shader cuts', () => {
  it('src/ uses none of the three materials whose programs the build empties', () => {
    const banned = /\b(MeshToonMaterial|meshToonMaterial|MeshMatcapMaterial|meshMatcapMaterial|MeshNormalMaterial|meshNormalMaterial|LineDashedMaterial|lineDashedMaterial|SpriteMaterial|spriteMaterial|ShadowMaterial|shadowMaterial)\b|new (THREE\.)?Sprite\(|<sprite\b/g
    expect(src.match(banned) ?? []).toEqual([])
  })

  it('src/ blends only with the blend functions the build keeps', () => {
    const used = [...src.matchAll(/BlendFunction\.(\w+)/g)].map((m) => m[1])
    expect(used.filter((fn) => !USED_BLEND_FUNCTIONS.includes(fn))).toEqual([])
  })

  it("empties exactly the unused chunks of three's build", () => {
    const three = fs.readFileSync(path.resolve('node_modules/three/build/three.module.js'), 'utf8')
    const cut = dropUnusedThreeChunks(three)
    expect(three.length - cut.length).toBeGreaterThan(10_000)
    expect(cut).toContain('meshtoon_vert: vertex$4')
    for (const kept of ['meshphysical_frag', 'meshphong_frag', 'meshlambert_frag', 'points_frag', 'depth_frag']) {
      expect(cut.match(new RegExp(`\\n\\t${kept}: ([\\w$]+)`))).not.toBeNull()
    }
    expect(cut).toContain('#define STANDARD')
    expect(cut).not.toContain('#define TOON')
    expect(cut).not.toContain('#define MATCAP')
    expect(UNUSED_THREE_CHUNKS.length).toBe(15)
  })

  it("empties every blend function of postprocessing's build but the kept ones", () => {
    const cut = dropUnusedBlendFunctions(pp)
    expect(cut).toMatch(/\nvar add_default = `vec4 blend\(/)
    expect(cut).toMatch(/\nvar normal_default = `vec4 blend\(/)
    expect(cut).toMatch(/\nvar src_default = `vec4 blend\(/)
    expect(cut).toContain('\nvar screen_default = ``;')
    expect(cut.match(/\nvar \w+_default = `vec4 blend\(/g)).toHaveLength(USED_BLEND_FUNCTIONS.length)
  })
  it('bloom blurs by mipmaps, so the build leaves out the Kawase blur it would carry', () => {
    expect(src.match(/new BloomEffect\(/g)).toHaveLength(1)
    expect(src).toMatch(/new BloomEffect\(\{[^}]*mipmapBlur: true/)
    expect(src).not.toMatch(/mipmapBlurPass\.enabled|\.blurPass\b/)
    const kawase = /new KawaseBlurPass\(\{ kernelSize \}\)/g
    expect(dropBloomKawaseBlur(pp).match(kawase)).toHaveLength(pp.match(kawase)!.length - 1)
  })
})
