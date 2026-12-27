import { useState, type ReactElement } from 'react'
import type { BiomeType } from '@/types/level'
import type { TurnedRide } from '@/levels/environments/nightPreset'
import { turnedPostcardSky } from './levelSelectModel'
import { biomeTheme, type BiomeUITheme } from '@/ui/theme'

function ring(cx: number, cy: number, r: number, count: number): [number, number][] {
  return Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]
  })
}
const WHEEL = ring(136, 46, 30, 10)

const EMBERS: [number, number, number][] = [
  [62, 30, 1.4], [84, 18, 1], [118, 24, 1.6], [140, 12, 1], [160, 34, 1.2], [36, 46, 1], [176, 20, 1.3],
]
/** Lit windows in the city's towers. */
const WINDOWS: [number, number][] = [[4, 64], [8, 70], [18, 50], [24, 58], [46, 42], [52, 48], [46, 60], [84, 58], [94, 66], [116, 30], [122, 50], [112, 68], [156, 56], [168, 36], [174, 44], [184, 60], [194, 48]]
const STARS: [number, number][] = [
  [14, 10], [38, 22], [70, 8], [104, 16], [128, 6], [150, 24], [186, 12], [174, 34],
]

/** The Starr: an 8-point star, yellow and black halves per point. */
const STAR_POINTS = Array.from({ length: 8 }, (_, k) => {
  const a = -Math.PI / 2 + (k * Math.PI) / 4
  const at = (r: number, t: number) => `${(150 + r * Math.cos(t)).toFixed(1)} ${(44 + r * Math.sin(t)).toFixed(1)}`
  return { left: `M150 44 L${at(7, a - Math.PI / 8)} L${at(26, a)}Z`, right: `M150 44 L${at(26, a)} L${at(7, a + Math.PI / 8)}Z` }
})

export type Scene = (t: BiomeUITheme) => ReactElement

const SCENES: Record<BiomeType, Scene> = {
  themePark: (t) => (
    <>
      <circle cx="34" cy="24" r="9" fill="#fff6c8" />
      <ellipse cx="70" cy="22" rx="16" ry="5" fill="#fff" opacity="0.75" />
      <ellipse cx="84" cy="18" rx="10" ry="5" fill="#fff" opacity="0.75" />
      <path d="M118 90 L136 46 L154 90" stroke="#5a2147" strokeWidth="3" fill="none" />
      <circle cx="136" cy="46" r="30" stroke={t.accent} strokeWidth="3" fill="none" />
      <circle cx="136" cy="46" r="20" stroke={t.accent} strokeWidth="1.5" fill="none" opacity="0.7" />
      {WHEEL.map(([x, y], i) => (
        <line key={i} x1="136" y1="46" x2={x} y2={y} stroke={t.accent} strokeWidth="1.2" opacity="0.8" />
      ))}
      {WHEEL.map(([x, y], i) => (
        <rect key={i} x={x - 3} y={y} width="6" height="5" rx="1.5" fill={i % 2 ? t.accent2 : '#fff'} />
      ))}
      <circle cx="136" cy="46" r="3.5" fill={t.accent2} />
      <path d="M0 84 Q36 70 76 80 T150 82 T200 76 V100 H0Z" fill="#43b04f" />
      <path d="M0 92 Q60 82 120 92 T200 90 V100 H0Z" fill="#2e8a3c" />
      <path d="M30 86 L42 70 L54 86Z" fill={t.accent} />
      <rect x="31" y="86" width="22" height="6" fill="#fff" />
    </>
  ),
  desert: (t) => (
    <>
      <circle cx="150" cy="44" r="16" fill="#fff0c2" opacity="0.95" />
      <path d="M150 84 L156 62 L176 60 L180 84Z M176 84 L184 54 L200 54 V84Z" fill={t.accent2} opacity="0.85" />
      <path d="M30 84 L72 36 L114 84Z" fill="#b6702d" />
      <path d="M72 36 L114 84 L82 84Z" fill="#83491c" />
      <path d="M104 84 L128 56 L152 84Z" fill="#a8652a" />
      <path d="M128 56 L152 84 L134 84Z" fill="#7a4419" />
      <path d="M0 86 Q50 74 100 86 T200 82 V100 H0Z" fill="#eaa547" />
      <path d="M0 94 Q70 86 140 94 T200 92 V100 H0Z" fill="#d48a33" />
    </>
  ),
  ocean: (t) => (
    <>
      <path d="M48 0 L70 0 L110 76 L30 76Z" fill="#fff" opacity="0.12" />
      <circle cx="58" cy="34" r="11" fill="#fffbe2" />
      <path d="M116 78 L121 44 Q130 34 139 44 L144 78Z" fill="#0c3a50" />
      <path d="M150 80 L153 58 Q159 51 165 58 L168 80Z" fill="#0c3a50" />
      <path d="M121 44 Q130 34 139 44 L136 50 Q130 44 124 50Z" fill="#2c7a4a" />
      <rect x="0" y="74" width="200" height="26" fill="#0d6aa3" />
      <path d="M0 80 Q10 77 20 80 T40 80 T60 80 T80 80 T100 80 T120 80 T140 80 T160 80 T180 80 T200 80" stroke={t.accent} strokeWidth="1.5" fill="none" opacity="0.8" />
      <path d="M0 90 Q12 87 24 90 T48 90 T72 90 T96 90 T120 90 T144 90 T168 90 T192 90" stroke={t.accent} strokeWidth="1.2" fill="none" opacity="0.5" />
      <path d="M70 70 Q78 60 88 66 L84 70Z" fill="#0c3a50" />
    </>
  ),
  arctic: (t) => (
    <>
      {STARS.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="0.9" fill="#fff" opacity="0.85" />
      ))}
      <path d="M-10 40 Q40 10 90 32 T210 22" stroke={t.accent} strokeWidth="9" fill="none" opacity="0.45" />
      <path d="M-10 48 Q50 22 100 40 T210 32" stroke={t.accent2} strokeWidth="6" fill="none" opacity="0.4" />
      <path d="M0 90 L18 62 L30 70 L50 40 L68 64 L82 54 L104 90Z" fill="#e9f5ff" />
      <path d="M50 40 L68 64 L82 54 L104 90 L60 90 L56 60Z" fill="#9fb4ea" />
      <path d="M120 90 L134 66 L150 74 L166 50 L184 72 L200 66 V90Z" fill="#d4e8ff" />
      <path d="M166 50 L184 72 L200 66 V90 L172 90Z" fill="#8ea3dd" />
      <rect x="0" y="88" width="200" height="12" fill="#f4f9ff" />
    </>
  ),
  volcanic: (t) => (
    <>
      <circle cx="96" cy="22" r="14" fill="#3a2a28" opacity="0.85" />
      <circle cx="112" cy="14" r="11" fill="#2c201f" opacity="0.85" />
      <circle cx="84" cy="10" r="9" fill="#2c201f" opacity="0.7" />
      <ellipse cx="100" cy="44" rx="16" ry="6" fill={t.accent} opacity="0.55" />
      <path d="M46 92 L88 44 L112 44 L154 92Z" fill="#1a0e0d" />
      <ellipse cx="100" cy="44" rx="12" ry="3" fill={t.accent2} />
      <path d="M96 46 Q92 58 98 66 T90 92" stroke={t.accent} strokeWidth="3" fill="none" />
      <path d="M106 46 Q112 60 118 70" stroke={t.accent} strokeWidth="2" fill="none" opacity="0.8" />
      {EMBERS.map(([x, y, r], i) => (
        <circle key={i} cx={x} cy={y} r={r} fill={t.accent2} />
      ))}
      <path d="M0 90 Q50 84 100 92 T200 88 V100 H0Z" fill="#0b0606" />
      <path d="M0 96 Q40 92 80 96 T160 95 T200 94" stroke={t.accent} strokeWidth="2" fill="none" opacity="0.9" />
    </>
  ),
  gym: (t) => (
    <>
      <path d="M0 0 H200 V100 H0Z" fill="#e8eae5" />
      {[24, 58, 92, 126, 160].map((x) => (
        <rect key={x} x={x} y="4" width="16" height="9" fill="#dcefff" />
      ))}
      <rect x="0" y="16" width="200" height="3" fill="#6e1f2a" />
      {STAR_POINTS.map((p, i) => (
        <g key={i}>
          <path d={p.left} fill="#f2c230" />
          <path d={p.right} fill="#1d2320" />
        </g>
      ))}
      <circle cx="150" cy="44" r="4" fill="#2a2d30" />
      <path d="M44 88 L50 70 L22 50 L36 44 L64 62 L92 44 L106 50 L78 70 L84 88Z" fill="#c8302a" />
      <path d="M44 88 L50 70 L64 62 L78 70 L84 88Z" fill="#5b55b0" />
      <path d="M0 88 H200 V100 H0Z" fill="#9a9e9b" />
      <path d="M0 88 H200" stroke={t.accent} strokeWidth="1.5" />
    </>
  ),
  // Neon Metropolis: a night skyline round the stepped hero tower and its lit needle, one neon band across it
  city: (t) => (
    <>
      <path d="M0 100 V58 H14 V44 H30 V64 H42 V36 H58 V56 H70 V100Z M150 100 V50 H164 V30 H180 V54 H192 V40 H200 V100Z" fill="#17122a" />
      <path d="M78 100 V52 H100 V100Z M138 100 V60 H152 V100Z" fill="#100c20" />
      <path d="M120 4 V24" stroke="#ffa424" strokeWidth="1.5" />
      <path d="M107 100 V62 H110.5 V44 H114 V24 H126 V44 H129.5 V62 H133 V100Z" fill="#0a0716" />
      <path d="M107 62 H133 M114 24 H126" stroke={t.accent2} strokeWidth="1.5" />
      <path d="M110.5 44 H129.5" stroke={t.accent} strokeWidth="1.5" />
      {WINDOWS.map(([x, y], i) => (
        <rect key={i} x={x} y={y} width="2" height="2" fill="#ffd98a" opacity="0.8" />
      ))}
      <path d="M0 76 H200" stroke={t.accent} strokeWidth="2" opacity="0.9" />
      <path d="M0 92 H200 V100 H0Z" fill="#08060f" />
    </>
  ),
  // Jungle Ruins: the stepped temple and its shrine over the canopy, the waterfall beside it, the track dropping past
  jungle: (t) => (
    <>
      <path d="M150 100 V30 H176 V100Z" fill="#4e5a48" />
      <path d="M156 30 V96 M164 30 V96 M171 30 V96" stroke="#e8f4f0" strokeWidth="2.5" opacity="0.75" />
      <path d="M52 100 V82 H58 V70 H64 V58 H70 V46 H76 V36 H104 V46 H110 V58 H116 V70 H122 V82 H128 V100Z" fill="#6f6a52" />
      <path d="M82 36 V24 H98 V36Z" fill="#5a5644" />
      <path d="M87 36 V29 H93 V36Z" fill="#1c2416" />
      <path d="M0 100 V78 Q12 66 24 76 Q36 62 50 74 Q60 84 70 78 Q84 70 96 80 Q112 70 128 78 Q140 66 152 76 Q168 64 184 74 Q194 68 200 72 V100Z" fill="#2d5a26" />
      <path d="M0 100 V88 Q30 80 60 88 T120 86 T200 88 V100Z" fill="#1d3a18" />
      <path d="M6 58 Q40 30 76 70 T190 52" stroke={t.accent} strokeWidth="3" fill="none" />
    </>
  ),
  // Sky Harbour: the banded lighthouse on its floating island over the cloud sea at dawn, a kite raider, the track's drop
  sky: (t) => (
    <>
      <circle cx="170" cy="30" r="9" fill={t.accent2} />
      <path d="M0 100 V80 Q20 72 40 80 Q62 70 84 79 Q110 70 134 78 Q160 68 184 77 Q194 74 200 76 V100Z" fill="#e8c4b8" />
      <path d="M78 62 H158 L130 90 Q124 96 116 92Z" fill="#b08d74" />
      <path d="M122 66 H156 L130 90 Q124 96 118 92Z" fill="#8f7262" />
      <path d="M74 62 Q118 54 162 62 L158 66 H78Z" fill="#6fa046" />
      <path d="M128 60 L130 24 H138 L140 60Z" fill="#f6f1e6" />
      <path d="M128.6 48 L128.9 40 H139.1 L139.4 48Z M129.4 32 L129.6 27 H138.4 L138.6 32Z" fill="#c8352e" />
      <rect x="129" y="17" width="10" height="7" fill={t.accent2} />
      <path d="M127 17 L134 10 L141 17Z" fill="#c8352e" />
      <path d="M40 18 L47 27 L40 37 L33 27Z" fill={t.accent} />
      <path d="M40 37 Q37 41 41 45 T39 51" stroke={t.accent} strokeWidth="1.2" fill="none" />
      <path d="M0 100 V88 Q26 82 52 88 Q80 80 108 88 Q138 80 166 88 Q186 84 200 86 V100Z" fill="#f6dccb" />
      <path d="M4 76 Q30 40 60 56 T110 46" stroke={t.accent} strokeWidth="3" fill="none" />
    </>
  ),
  // Haunted Mine: the headframe's wheel over the shaft, a lantern on the timbers, the crystal cavern and a red-eyed bat, the drop
  mine: (t) => (
    <>
      <path d="M0 100 V20 Q40 6 100 8 Q160 6 200 20 V100Z" fill="#1c1424" />
      <circle cx="58" cy="22" r="11" fill="none" stroke="#8a6a48" strokeWidth="2.5" />
      <path d="M58 11 V33 M47 22 H69 M50 14 L66 30 M66 14 L50 30" stroke="#8a6a48" strokeWidth="1.2" />
      <path d="M40 100 L48 34 H68 L76 100 M44 70 H72 M46 52 H70" stroke="#6b4a2e" strokeWidth="3" fill="none" />
      <circle cx="72" cy="56" r="5" fill={t.accent2} opacity="0.35" />
      <circle cx="72" cy="56" r="2.2" fill={t.accent2} />
      <path d="M120 92 L128 52 L134 92Z M134 92 L142 40 L150 92Z M150 92 L156 62 L162 92Z" fill={t.accent} />
      <path d="M128 52 L131 92 H134Z M142 40 L146 92 H150Z" fill="#b46cff" />
      <path d="M100 100 V92 Q140 86 200 90 V100Z" fill="#0e0c14" />
      <path d="M0 100 V90 Q30 84 70 92 Q90 96 100 92 V100Z" fill="#3a2f2c" />
      <path d="M160 26 Q166 20 172 26 Q176 22 180 26 Q174 28 172 32 Q170 28 160 26Z" fill="#4a2244" />
      <circle cx="168.6" cy="26" r="0.9" fill="#ff2a2a" />
      <circle cx="171.4" cy="26" r="0.9" fill="#ff2a2a" />
      <path d="M8 40 Q30 36 50 30 Q60 70 96 86 T196 70" stroke={t.accent2} strokeWidth="3" fill="none" />
    </>
  ),
}

/** The landmark art alone, on a transparent ground; the score card (#272) draws it as an image at `width` × `height`. */
export function PostcardArt({ biome, width, height }: { biome: BiomeType; width?: number; height?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100" width={width} height={height} preserveAspectRatio="xMidYMax slice">
      {SCENES[biome](biomeTheme(biome))}
    </svg>
  )
}

/** Two weathered planks nailed across a ride that isn't open yet: [y, angle] of each, in the postcard's 200 × 100 box. */
const PLANKS: [number, number][] = [[24, -7], [62, 5]]

function Planks() {
  return (
    <svg className="level-postcard-planks" viewBox="0 0 200 100" preserveAspectRatio="xMidYMid slice">
      {PLANKS.map(([y, angle]) => (
        <g key={y} transform={`rotate(${angle} 100 ${y + 9})`}>
          <rect x="-30" y={y + 3} width="260" height="18" className="level-postcard-tar" />
          <rect x="-30" y={y} width="260" height="18" fill="#9b6a37" />
          <path d={`M-30 ${y + 6} H230 M-30 ${y + 12} H230`} stroke="#7a4f26" strokeWidth="1.2" />
          {[18, 182].map((x) => (
            <circle key={x} cx={x} cy={y + 9} r="2.4" className="level-postcard-tar" />
          ))}
        </g>
      ))}
    </svg>
  )
}

/** Stars pricked into a night postcard's sky, behind the landmark. */
function NightStars() {
  return (
    <svg className="level-postcard-stars" viewBox="0 0 200 100" preserveAspectRatio="xMidYMax slice">
      {STARS.map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r="1.1" />
      ))}
    </svg>
  )
}

/** The world's own frame, printed over the drawn postcard, which shows until it loads and stays if it can't. */
function WorldStill({ src }: { src: string }) {
  const [failed, setFailed] = useState(false)
  if (failed) return null
  // `loading` before `src`: React sets them in this order, and the browser reads `loading` as the fetch starts.
  return <img className="level-postcard-still" loading="lazy" decoding="async" alt="" src={src} onError={() => setFailed(true)} />
}

/**
 * Tiny inline-SVG "postcard" of a biome's hero landmark on its sky; `boarded`: planked up, a ride not open yet;
 * `turned`: on its turned-over ride's sky, by night under stars with the landmark dimmed to the dark (#1057);
 * `still`: the world's rendered frame (`worldStill`) over the drawing (#2249), but at sunrise: it was taken in the dark.
 */
export default function LevelPostcard({ biome, boarded = false, turned, still = null }: { biome: BiomeType; boarded?: boolean; turned?: TurnedRide; still?: string | null }) {
  const night = turned?.to === 'night'
  return (
    <span
      className={`level-postcard${night ? ' is-night' : ''}`}
      style={{ background: turned ? turnedPostcardSky(turned) : biomeTheme(biome).bg }}
      aria-hidden="true"
    >
      {night && <NightStars />}
      <PostcardArt biome={biome} />
      {still && turned?.to !== 'day' && <WorldStill key={still} src={still} />}
      {boarded && <Planks />}
    </span>
  )
}
