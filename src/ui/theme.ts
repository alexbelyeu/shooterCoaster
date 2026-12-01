import type { BiomeType } from '@/types/level'

/**
 * Small UI palette shared by the HUD, wave banner, results and level select.
 * Accents follow the per-biome art direction in docs/agents/VISION.md.
 */
export interface BiomeUITheme {
  /** Primary accent: the wave banner's rule, and the world's name plate on level select (tar letters on it). */
  accent: string
  /** Glow colour (accent with alpha) for text-shadow / box-shadow. */
  glow: string
  /** Secondary accent: the landmark highlight on the level-select postcard. */
  accent2: string
  /** Sky gradient behind the postcard, top to bottom: colour and stop (0–1). */
  sky: readonly SkyStop[]
  bg: string
}

/** The house colours, `--fair-*` in `src/app/global.css` (docs/art/PERSONALITY.md "Palette"), for drawing on a canvas. */
export const FAIR = {
  oxblood: '#5b1220',
  oxbloodDeep: '#3a0a13',
  gilt: '#e9b53d',
  giltBlock: '#9a6414',
  vermilion: '#d9301f',
  sky: '#63b7e6',
  cream: '#f6e7c1',
  tar: '#1b110d',
  night: '#1c2147',
} as const

export type SkyStop =readonly [colour: string, at: number]

function theme(t: Omit<BiomeUITheme, 'bg'>): BiomeUITheme {
  const stops = t.sky.map(([c, at]) => `${c} ${Math.round(at * 100)}%`).join(', ')
  return { ...t, bg: `linear-gradient(180deg, ${stops})` }
}

export const BIOME_UI: Record<BiomeType, BiomeUITheme> = {
  themePark: theme({
    accent: '#ff5cad', // candy pink
    glow: 'rgba(255, 92, 173, 0.55)',
    accent2: '#ffd23f',
    sky: [['#2f8ff0', 0], ['#7fd0ff', 0.62], ['#ffe1f0', 1]],
  }),
  desert: theme({
    accent: '#ffb347', // dune gold
    glow: 'rgba(255, 179, 71, 0.55)',
    accent2: '#d9532b',
    sky: [['#f2793a', 0], ['#ffc070', 0.58], ['#ffe6ad', 1]],
  }),
  ocean: theme({
    accent: '#2ee6d6', // lagoon teal
    glow: 'rgba(46, 230, 214, 0.55)',
    accent2: '#2a6fdb',
    sky: [['#1b56b5', 0], ['#46b3e6', 0.58], ['#c4f4ff', 1]],
  }),
  arctic: theme({
    accent: '#8fd3ff', // glacier blue
    glow: 'rgba(143, 211, 255, 0.55)',
    accent2: '#b48cff',
    sky: [['#171f4a', 0], ['#45589f', 0.55], ['#b6d6ff', 1]],
  }),
  volcanic: theme({
    accent: '#ff5a1f', // lava orange
    glow: 'rgba(255, 90, 31, 0.6)',
    accent2: '#ffc933',
    sky: [['#110a0a', 0], ['#3a1410', 0.55], ['#9c2a10', 1]],
  }),
  gym: theme({
    accent: '#22d3c5', // chalk-bag teal
    glow: 'rgba(34, 211, 197, 0.55)',
    accent2: '#ff3355',
    sky: [['#27313d', 0], ['#4b5a6b', 0.6], ['#a9b6c4', 1]],
  }),
  city: theme({
    accent: '#2ee8ff', // the city's cyan neon (`NEON_RGB`)
    glow: 'rgba(46, 232, 255, 0.55)',
    accent2: '#ff2fb0', // its magenta
    sky: [['#05061a', 0], ['#1a1434', 0.55], ['#3a2a48', 1]], // atmosphere.ts city.sky, zenith to the hazy horizon
  }),
  jungle: theme({
    accent: '#ff8a1c', // the toucan's bill (`TOUCAN_BILL`)
    glow: 'rgba(255, 138, 28, 0.55)',
    accent2: '#f7d43a', // its bib
    sky: [['#1f4a5e', 0], ['#3f7f9c', 0.55], ['#c9d8bf', 1]], // atmosphere.ts jungle.sky, zenith to the misty horizon
  }),
  sky: theme({
    accent: '#ee4a4a', // the kite raider's red (#d8262c), lifted to read under tar letters
    glow: 'rgba(238, 74, 74, 0.55)',
    accent2: '#ffe08a', // the dawn sun
    sky: [['#3e5aa6', 0], ['#9c8fc4', 0.55], ['#f3c9b4', 1]], // atmosphere.ts sky: the blue-violet zenith to the peach horizon
  }),
  mine: theme({
    accent: '#52e8ff', // the crystal cavern's cyan (config.ts HALL_COLORS.crystalCyan)
    glow: 'rgba(82, 232, 255, 0.55)',
    accent2: '#ffb45a', // the lanterns
    sky: [['#08070d', 0], ['#1c1424', 0.55], ['#3a2a38', 1]], // atmosphere.ts mine.sky: the cave's dark to its lantern-warm haze
  }),
}

export const DEFAULT_UI_THEME: BiomeUITheme = theme({
  accent: '#ffd23f',
  glow: 'rgba(255, 210, 63, 0.55)',
  accent2: '#ff8c00',
  sky: [['#222', 0], ['#555', 1]],
})

export function biomeTheme(biome: BiomeType | undefined | null): BiomeUITheme {
  return (biome && BIOME_UI[biome]) || DEFAULT_UI_THEME
}
