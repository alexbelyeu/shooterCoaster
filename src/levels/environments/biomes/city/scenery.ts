import type { Block, WorldScenery } from '../../shared/Scenery'

const PINK = '#ff2fb0'
const CYAN = '#2ee8ff'
const AMBER = '#ffa424'
const STEEL = '#39336e'
const DARK = '#150f38'

/** A letter of 3 × 5 blocks from its rows' bits, top left first. */
const letter = (bits: number, x: number, color: string, part: 0 | 1 | 2): Block[] =>
  Array.from({ length: 15 }, (_, i) => i).filter((i) => (bits >> (14 - i)) & 1).map((i) => [3.4, 3.4, 1, color, x + (i % 3) * 3.4, 7 - Math.floor(i / 3) * 3.4, 0, part])
const [A, B, R] = [0b010101111101101, 0b110101110101110, 0b110101110101101]

/** The streets': a hydrant by the station, a bar's sign that loses its R, the last lit office and a signal before the grid goes. */
export const scenery: WorldScenery = {
  glow: true,
  pieces: [
    {
      at: [-566, 9, 568], yaw: -Math.PI / 2, r: 12, move: 'burst', pivot: [0, 8], sound: (s, at) => s.kill(0, 'splash', at),
      blocks: [
        [5, 18, 5, PINK, 0, -2, 0, 0, 8, 1],
        [16, 4, 4, PINK, 0, 1, 0],
        [6, 4, 6, AMBER, 0, 9, 0, 1, 8, 0.4],
        [2, 44, 2, '#bfefff', 0, 29, 0, 2, 6, 3],
      ],
    },
    {
      at: [-152, 110, 218], yaw: 0, r: 19, move: 'swap', pivot: [0, 0], sound: (s, at) => s.kill(0, 'zap', at),
      blocks: [
        [3, 112, 3, STEEL, 0, -66, -3], [42, 24, 2, DARK, 0, 0, -2], [44, 1.4, 2, CYAN, 0, 12, -2], [44, 1.4, 2, CYAN, 0, -12, -2],
        ...letter(B, -16, PINK, 0), ...letter(A, -3.4, PINK, 0), ...letter(R, 9, PINK, 1), ...letter(A, 9, AMBER, 2),
      ],
    },
    {
      at: [-220, 44, -808], yaw: Math.PI / 2, r: 17, move: 'swap', pivot: [0, 0], sound: (s, at) => s.kill(0, 'shatter', at),
      blocks: [
        [46, 62, 12, STEEL, 0, -13, -7],
        ...Array.from({ length: 8 }, (_, i): Block => [7, 8, 1, AMBER, (i % 4) * 11 - 16.5, i < 4 ? 7 : -5, 0, 1]),
        ...Array.from({ length: 8 }, (_, i): Block => [7, 8, 1, DARK, (i % 4) * 11 - 16.5, i < 4 ? 7 : -5, 0, 2]),
      ],
    },
    {
      at: [-141, 54, -872], yaw: Math.PI / 2, r: 15, move: 'ring', pivot: [0, 14], sound: (s, at) => s.kill(0, 'crunch', at),
      blocks: [
        [2.4, 70, 2.4, STEEL, -14, -19, 0], [18, 2.4, 2.4, STEEL, -6, 15, 0],
        [10, 26, 6, DARK, 0, 0, 0, 1], [11, 1.2, 7, CYAN, 0, 13, 0, 1],
        [6, 6, 1, PINK, 0, 8, 3.5, 1], [6, 6, 1, AMBER, 0, 0, 3.5, 1], [6, 6, 1, CYAN, 0, -8, 3.5, 1],
      ],
    },
  ],
}
