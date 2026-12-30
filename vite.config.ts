import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'
import fs from 'fs'
import { createHash } from 'crypto'
import { build as esbuild } from 'esbuild'
import { minify } from 'terser'
import { linkNames, renameLinks, uniqueNames } from './scripts/linkNames.mjs'
import { dropBloomKawaseBlur, dropUnusedBlendFunctions, dropUnusedThreeChunks, joinGlslLines, minifyGlsl, stripChunkIndent } from './scripts/glslMinify.mjs'
import { stripScrim } from './scripts/scrimStrip.mjs'
import { nightVoices } from './src/audio/scores/night'
import { stripBlockout } from './scripts/stripBlockout.mjs'
import { FIBER_FILE, THREE_FILES, shortFiberErrors, shortThreeErrors, tagScoreErrors, tagThrows } from './scripts/errorTags.mjs'
import { cutThreeJson, cutUnusedThree, nullSafeInfoLogs } from './scripts/threeCuts.mjs'
import { assertUnread, dropMethods, unreadIn } from './scripts/unreadMethods.mjs'
import { constToLet } from './scripts/constToLet.mjs'
import { RIDE_FILES_SLOT, rideFiles } from './scripts/rideFiles.mjs'
import { manifestLine, precacheList } from './scripts/swPrecache.mjs'
import { uiPx } from './scripts/uiPx.mjs'

/**
 * Portal pages carry their own share card, canonical URL and structured data, and the zip may
 * not point at another origin: drop those tags, the web app manifest (scoaster.com's) and the
 * VideoGame JSON-LD. The #about text stays.
 */
function portalHtml(): Plugin {
  return {
    name: 'portal-html',
    transformIndexHtml: (html) =>
      html
        .replace(/^\s*(<!-- Share card[^\n]*|<link rel="(canonical|manifest)"[^\n]*|<meta (property="og:|name="twitter:)[^\n]*)\n/gm, '')
        .replace(/^\s*<script type="application\/ld\+json">[\s\S]*?<\/script>\n/m, ''),
  }
}

/** Drops from Alex's gym blockout what the game never reads, on import, leaving his file as he wrote it. */
function stripBlockoutNotes(): Plugin {
  return {
    name: 'strip-blockout-notes',
    enforce: 'pre',
    transform(code, id) {
      if (!id.endsWith('/gym/blockout.json')) return null
      return { code: stripBlockout(code), map: null }
    },
  }
}

// Strips the comments and indentation from the shaders' glsl-tagged source in builds, and renames their functions'
// parameters and locals to one letter, which is what a build's shader errors name (scripts/glslMinify.mjs): the
// game's, and three's, three-stdlib's and drei's, which tag theirs too (drei's Sky, three's PMREM shaders). Three's
// shader chunks are plain strings: they lose their leading tabs only (#1507), and the programs of materials the game
// never uses lose their text (`dropUnusedThreeChunks`, #2204), as do postprocessing's unused blend functions, and its
// bloom loses the blur it never draws (`dropBloomKawaseBlur`, #2597); the rest
// lose the branches of the features the game never turns on, and three its WebXR and shadow map code
// (`cutUnusedThree`, #2479) and its scene saving (`cutThreeJson`, #2648). A lost context's null shader logs no longer throw (`nullSafeInfoLogs`, #1203).
function minifyGlslPlugin(): Plugin {
  return {
    name: 'minify-glsl',
    apply: 'build',
    enforce: 'pre',
    transform(code, id) {
      const game = /\/src\/.*\.tsx?$/.test(id)
      if (id.endsWith('/node_modules/postprocessing/build/index.js')) return { code: dropBloomKawaseBlur(dropUnusedBlendFunctions(code)), map: null }
      if (!game && !/\/node_modules\/(three|three-stdlib|@react-three\/drei)\/.*\.js$/.test(id)) return null
      const chunks = /\/node_modules\/three\/build\/three\.(module|core)\.js$/.test(id)
      if (!chunks && !code.includes('/* glsl */')) return null
      const lib = id.endsWith('/three.module.js') ? nullSafeInfoLogs(cutUnusedThree(dropUnusedThreeChunks(code))) : id.endsWith('/three.core.js') ? cutThreeJson(code) : code
      const out = joinGlslLines(minifyGlsl(chunks ? stripChunkIndent(lib) : lib))
      return out === code ? null : { code: out, map: null }
    },
  }
}

// Ships the music scores (`*.scrim?raw`) without their comments and `about` prose in builds (scripts/scrimStrip.mjs).
function stripScrimNotesPlugin(): Plugin {
  return {
    name: 'strip-scrim-notes',
    apply: 'build',
    enforce: 'pre',
    load(id) {
      if (!id.endsWith('.scrim?raw')) return null
      const file = id.slice(0, -'?raw'.length)
      const score = stripScrim(fs.readFileSync(file, 'utf8'), nightVoices(path.basename(file, '.scrim')))
      // A template literal: a line break is one character in it, two (`\n`) in a string
      return `export default \`${score.replace(/[\\`$]/g, '\\$&')}\``
    },
  }
}

/**
 * Builds throw `Error('<file>:<line>')` (the file's name without its extension) in place of the game's literal error
 * messages (scripts/errorTags.mjs, #2149), and three's logged and thrown misuse messages keep only their first words (#2353, #2377), react-three-fiber's their first sentence (#2855). The e2e hook and the turntable keep theirs: the smoke and the art tools print them.
 */
function tagThrowsPlugin(): Plugin {
  const src = path.resolve(__dirname, 'src') + '/'
  return {
    name: 'tag-throws',
    apply: 'build',
    enforce: 'pre',
    transform(code, id) {
      if (THREE_FILES.test(id)) return { code: shortThreeErrors(code), map: null }
      if (FIBER_FILE.test(id)) return { code: shortFiberErrors(code), map: null }
      if (id === `${src}audio/scrim/score.ts`) return { code: tagScoreErrors(code), map: null }
      if (!id.startsWith(src) || /^(testing|dev)\//.test(id.slice(src.length)) || !/\.tsx?$/.test(id) || !code.includes('throw new Error(')) return null
      return { code: tagThrows(code, path.basename(id).replace(/\.tsx?$/, '')), map: null }
    },
  }
}

/** Drops the library methods nothing in the game names, and fails a build that names one (scripts/unreadMethods.mjs, #2723). Not the turntable or the Blender crow, whose model loader calls more of three. */
function dropUnreadMethods(): Plugin {
  return {
    name: 'drop-unread-methods',
    apply: 'build',
    enforce: 'pre',
    transform(code, id) {
      const names = unreadIn(id)
      return names ? { code: dropMethods(code, names), map: null } : null
    },
    generateBundle(_, bundle) {
      assertUnread(Object.values(bundle).flatMap((out) => (out.type === 'chunk' ? [out.code] : [])))
    },
  }
}

/** Builds declare with `let` inside functions, which terser and gzip pack smaller than a mix with `const` (scripts/constToLet.mjs, #2222). */
function constToLetPlugin(): Plugin {
  return {
    name: 'const-to-let',
    apply: 'build',
    renderChunk(code) {
      return { code: constToLet(code, this.parse(code)), map: null }
    },
  }
}

/**
 * Marks our module-level scratch vectors, matrices and colours as free of side effects, which Rollup can't tell from three's
 * constructors: unmarked, one keeps a small shared module (`bossLimbs`, `useSlipAway`) from folding under `experimentalMinChunkSize` (#2452).
 */
function pureThreeMath(): Plugin {
  const scratch = /^((?:export )?const \w+ = )(?=new THREE\.(?:Vector[23]|Matrix[34]|Quaternion|Euler|Color|Box3|Raycaster)\()/gm
  return {
    name: 'pure-three-math',
    apply: 'build',
    transform(code, id) {
      if (!id.startsWith(path.resolve(__dirname, 'src'))) return null
      return { code: code.replace(scratch, '$1/* @__PURE__ */ '), map: null }
    },
  }
}

/**
 * r3f's `Canvas` runs `extend(THREE)`, which keeps every three.js export in the bundle. Builds register only the classes
 * the game's JSX builds instead (`src/canvas/threeCatalogue.ts`, #1189). Fails the build if r3f no longer has that line.
 */
function r3fCatalogue(): Plugin {
  return {
    name: 'r3f-catalogue',
    apply: 'build',
    transform(code, id) {
      if (!id.endsWith('/@react-three/fiber/dist/react-three-fiber.esm.js')) return null
      if (!code.includes('extend(THREE)')) this.error('r3f-catalogue: extend(THREE) not found in @react-three/fiber: update the plugin for this r3f version')
      const catalogue = JSON.stringify(path.resolve(__dirname, 'src/canvas/threeCatalogue.ts'))
      return { code: `import { threeCatalogue } from ${catalogue};\n` + code.replace('extend(THREE)', 'extend(threeCatalogue)'), map: null }
    },
  }
}

/** Writes the chunks each ride downloads over `__RIDE_FILES__` in `src/canvas/rideAhead.ts` (#3018, scripts/rideFiles.mjs). The chunk that holds it names every one of them, directly or through its imports, so its own hash moves with theirs. */
function rideFilesPlugin(): Plugin {
  return {
    name: 'ride-files',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const holders = Object.values(bundle).flatMap((out) => (out.type === 'chunk' && out.code.includes(RIDE_FILES_SLOT) ? [out] : []))
      if (!holders.length) this.error(`ride-files: no chunk reads ${RIDE_FILES_SLOT}`)
      const files = JSON.stringify(rideFiles(bundle))
      for (const chunk of holders) chunk.code = chunk.code.replaceAll(RIDE_FILES_SLOT, () => files)
    },
  }
}

/** Writes `sw.js` (#999): `src/sw/sw.ts` bundled under the line naming what it precaches (`scripts/swPrecache.mjs`). */
function serviceWorker(): Plugin {
  let publicDir = ''
  return {
    name: 'service-worker',
    apply: 'build',
    enforce: 'post',
    configResolved(config) {
      publicDir = config.publicDir
    },
    async generateBundle(_, bundle) {
      const contents = new Map<string, string | Uint8Array>()
      for (const out of Object.values(bundle)) contents.set('/' + out.fileName, out.type === 'chunk' ? out.code : out.source)
      for (const d of fs.readdirSync(publicDir, { recursive: true, withFileTypes: true })) {
        if (d.isFile()) contents.set('/' + path.relative(publicDir, path.join(d.parentPath, d.name)).split(path.sep).join('/'), fs.readFileSync(path.join(d.parentPath, d.name)))
      }
      const files = precacheList(contents.keys())
      const digest = createHash('sha256')
      for (const f of files) digest.update(f).update(contents.get(f)!)
      const { outputFiles } = await esbuild({
        entryPoints: [path.resolve(__dirname, 'src/sw/sw.ts')],
        bundle: true,
        write: false,
        minify: true,
        format: 'iife',
        target: 'es2020',
      })
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: manifestLine(files, `sc-${digest.digest('hex').slice(0, 16)}`) + outputFiles[0].text })
    },
  }
}

// `vite build --mode portal` (`npm run build:portal`): relative asset URLs, so the zip plays from any sub-path.
// `vite build --mode turntable` (`npm run turntable`): only the dev pages (the enemy turntable, the ride elements), into dist-turntable/.
/** Gives each binding the chunks share one name in the whole build (#2851), and each minified chunk calls it that inside too (#2222): scripts/linkNames.mjs. An output plugin, so it runs after Vite's terser. */
function linkNamesPlugin(): Plugin {
  return {
    name: 'link-names',
    async renderChunk(minified, chunk, _options, meta) {
      const chunks = Object.values(meta.chunks)
      // three and r3f keep Rollup's names, so a change in the game doesn't have players download them again. A name a chunk's own module exports stays: a dynamic import reads it.
      const names = uniqueNames(chunks, ({ name, facadeModuleId }, exported) =>
        name === 'three' || name === 'r3f' || !!(facadeModuleId && this.getModuleInfo(facadeModuleId)?.exports?.includes(exported)))
      const { code, whole } = renameLinks(minified, this.parse(minified), chunk.fileName, names, (source) => path.posix.join(path.posix.dirname(chunk.fileName), source))
      const unread = whole.find((file) => meta.chunks[file] && !meta.chunks[file].facadeModuleId)
      if (unread) this.error(`${chunk.name}: a dynamic import of ${unread} that renameLinks can't read`)
      const nameCache = { vars: { props: linkNames(this.parse(code)) }, props: { props: {} } }
      // Anonymous functions become arrows where they use no `this` (#2367), only in chunks made wholly of our own `src/` modules.
      // A chunk with any `node_modules` module (three, r3f, and React, zustand and the rest in the main chunk) is left alone: three
      // calls some with `new` (WebGLState's buffers), which an arrow can't be, so one that is fails the build.
      const ours = !chunk.moduleIds.some((id) => id.includes('node_modules'))
      const compress = ours ? { defaults: false, unsafe_arrows: true } : false
      const out = await minify(code, { ecma: 2020, module: true, compress, nameCache })
      if (/\bnew ?\((?:\([\w$,]*\)|[\w$]+)=>/.test(out.code ?? '')) this.error(`${chunk.name}: an arrow called with new`)
      return { code: out.code ?? code, map: null }
    },
  }
}

export default defineConfig(({ mode, command }) => {
  const portal = mode === 'portal'
  const turntable = mode === 'turntable'
  const { version } = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'package.json'), 'utf8'))
  const commit = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7)
  return {
    base: portal ? './' : '/',
    plugins: [react(), stripBlockoutNotes(), minifyGlslPlugin(), r3fCatalogue(), pureThreeMath(), stripScrimNotesPlugin(), tagThrowsPlugin(), constToLetPlugin(), turntable || process.env.SC_BLENDER_CROW === '1' ? [] : dropUnreadMethods(), turntable ? [] : rideFilesPlugin(), portal ? portalHtml() : turntable ? [] : serviceWorker()],
    define: {
      // Vercel sets VERCEL=1 during its builds; gates Web Analytics (src/app/analyticsGate.ts). Portal builds never send it.
      __BUILT_ON_VERCEL__: JSON.stringify(process.env.VERCEL === '1' && !portal),
      // The portal zip has no results Share: its scoaster.com link would take the portal's players off it (#254).
      __PORTAL_BUILD__: JSON.stringify(portal),
      // Sent with online leaderboard scores (`client_version`, #365).
      __APP_VERSION__: JSON.stringify(commit ? `${version}+${commit}` : version),
      // Builds keep the name for `rideFilesPlugin` to fill.
      ...(command === 'serve' && { __RIDE_FILES__: 'null' }),
      // The Blender crow spike (#1040): its chunk, loader and GLB only in dev and `SC_BLENDER_CROW=1` builds (the turntable imports it itself).
      __BLENDER_CROW__: JSON.stringify(mode === 'development' || process.env.SC_BLENDER_CROW === '1'),
    },
    css: { postcss: { plugins: [uiPx()] } },
    resolve: {
      alias: [
        { find: '@', replacement: path.resolve(__dirname, './src') },
        // zustand's `traditional` (r3f's stores) takes useSyncExternalStore from the shim for React < 18; React 19 has it (#2204).
        { find: /^use-sync-external-store\/shim\/with-selector(\.js)?$/, replacement: 'use-sync-external-store/with-selector.js' },
      ],
    },
    build: {
      outDir: portal ? 'dist-portal' : turntable ? 'dist-turntable' : 'dist',
      // Vite's default floor (Chrome 87, Firefox 78, Safari 14) has esbuild lower every `?.` (a Chrome 87-90 V8 bug) and
      // class fields (Firefox 78, Safari 14). Mid-2021 browsers ship both natively: ~1.7 KB gz less JS (#834, DECISIONS).
      // No `es2020` entry: it held class fields back to `__publicField` calls in every browser (#2204).
      target: ['chrome91', 'edge91', 'firefox90', 'safari15'],
      sourcemap: false,
      // Terser over esbuild's minifier: ~24 KB gz less JS in all, ~12 of it at startup, for ~8 s more build (#1026, DECISIONS).
      // Three passes is where it stops paying (a fourth finds ~20 B more, in one world), and `inline: 1` keeps a helper with
      // arguments a call, which gzips smaller than its body pasted at each use (#2222, DECISIONS). Builds drop `console.warn` / `console.log`
      // calls, three's ~80 warnings with their text (~1.8 KB gz, #1507): no player reads them, the smoke and telemetry read
      // only errors, and `npm run dev` (unminified) still prints them. `console.error` stays.
      // `pure_getters` takes a property read as free of side effects: a bare `void el.offsetWidth` that forces a layout is dropped, so
      // call `getBoundingClientRect()`, as lint asks. Never `unsafe`: it reads an exported `{ value: 0 }` that only other chunks write as 0 for
      // good (`DUSK`: no world's sky turned to dusk), and no test sees it (#2943, DECISIONS).
      minify: 'terser',
      terserOptions: { ecma: 2020, module: true, compress: { passes: 3, inline: 1, pure_getters: true, pure_funcs: ['console.warn', 'console.log'] } },
      rollupOptions: {
        ...(turntable && { input: [path.resolve(__dirname, 'turntable.html'), path.resolve(__dirname, 'rides.html')] }),
        output: {
          plugins: [linkNamesPlugin()],
          // Folds shared chunks under ~2.5 KB (bossAim, trackScatter, the score layers, perfRecorder, screenShake, the
          // service worker's registrar…) into a chunk that imports them: each costs its own gzip frame and import lines.
          // 1000 → 2500 saved 1.5 KB gz in all for +0.6 KB at startup (#1507; 1000 was #1030's, when startup had no room).
          // 2500 → 6000 won back 1.4 KB of shared JS for +2 KB raw at startup (320.7 of 321 KB gz) while main was over its 530 KB (#1682, #1746).
          // Rollup only folds where it changes no side effect any entry runs.
          experimentalMinChunkSize: 6000,
          // No empty imports of what a chunk's imports import: Vite's preload list names them all already (~30 B gz a world, #2366).
          hoistTransitiveImports: false,
          // A world's chunk (#862, `levels/environments/worlds.ts`) is named after its biome: `world-desert-<hash>.js`.
          // A theme option waiting on Alex's pick (`audio/scores/index.ts`) is `theme-<slot>.<name>-<hash>.js`, which check:bundle's total leaves out.
          chunkFileNames: (chunk) => {
            const biome = /\/biomes\/(\w+)\/world\.ts$/.exec(chunk.facadeModuleId ?? '')?.[1]
            if (biome) return `assets/world-${biome}-[hash].js`
            // The level core keeps its name whatever rollup folds into it: the smoke's chunk routes and the bundle budgets find it by `LevelScene-` (the fold named it `waterfall-` once, #2396).
            if (chunk.moduleIds.some((id) => id.endsWith('/canvas/LevelScene.tsx'))) return 'assets/LevelScene-[hash].js'
            const theme = /\/audio\/scores\/themes\/([\w-]+\.[\w-]+)\.scrim/.exec(chunk.facadeModuleId ?? '')?.[1]
            return theme ? `assets/theme-${theme}-[hash].js` : 'assets/[name]-[hash].js'
          },
          manualChunks: {
            three: ['three'],
            r3f: ['@react-three/fiber', '@react-three/drei'],
            // The modules most enemy worlds import (the paint, the hit flash, the face-the-rider hook, the fleets and the ground burst), as one chunk: one import line a world, not six (#2396).
            enemyKit: ['bosses/groundBurst.ts', 'enemies/enemyFleet.ts', ...['enemyPaint.ts', 'useFaceRider.ts', 'useFleetSeat.tsx', 'hitFlash.ts'].map((m) => `enemies/${m}`)].map((m) => path.resolve(__dirname, `src/entities/${m}`)),
          },
        },
      },
    },
  }
})
