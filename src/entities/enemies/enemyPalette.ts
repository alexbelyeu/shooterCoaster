/**
 * The enemies' read colours: the paints that cover most of each one's silhouette (sRGB hex), in a module of their own so
 * `enemyColourVision.test.ts` (#838) holds them to the colour-blind contrast bar without the asset modules exporting
 * them (ShaderWarmup walks those modules' exports). The asset modules paint with these.
 */

// SharedEnemyAssets.ts
// Five colours a showman can call by name (the Barker's Call, #1367, `levels/barkerCall.ts`), one name each.
export const BALLOON_COLORS = ['#f65d53', '#f6c61c', '#33cc33', '#3399ff', '#ff33cc']
export const BALLOON_COLOR_NAMES = ['Red', 'Yellow', 'Green', 'Blue', 'Pink'] as const

// birdEnemyAssets.ts
export const CROW_BODY = '#15131a'
export const CROW_SHEEN = '#3a2a55'
export const TOUCAN_BODY = '#141216'
export const TOUCAN_BIB = '#f7d43a'
export const TOUCAN_BILL = '#ff8a1c'
export const TOUCAN_TIP = '#d42e2a'
export const SKUA_BODY = '#4a3122'
export const SKUA_FLASH = '#f2ead8'
export const SKUA_BILL = '#141214'

// desertEnemyAssets.ts
export const SCORPION_BODY_COLOR = '#2a1626'
export const SCORPION_PINCER_COLOR = '#3a1622'
export const SCORPION_LEG_COLOR = '#e0701e'

// arcticEnemyAssets.ts: the snow family (#1343). The snow reads with its blue emissive lift (`SNOW_LIFT_INTENSITY`).
export const SNOW_WHITE = '#f4f8ff'
export const SNOW_LIFT = '#8094c8'
export const SNOW_LIFT_INTENSITY = 1.4
export const SNOW_SCARF = '#1f2a6b'
export const SNOW_COAL = '#141218'
export const SNOW_CARROT = '#ff6a00'
export const SNOW_TWIG = '#6a4026'
export const SNOW_HAT = '#1c1a24'
export const SNOW_HAT_BAND = '#d42e3a'
export const SNOW_BEANIE = '#d42e3a'

// oceanEnemyAssets.ts
export const JELLY_COLORS = ['#ff88cc', '#88ccff', '#cc88ff', '#78f0be']
export const FFISH_BACK = '#3f6e96'
export const FFISH_BODY = '#cfd8e0'
export const FFISH_BELLY = '#f2f6f8'
export const FFISH_FIN = '#b8dcef'
export const FFISH_FIN_EDGE = '#3fd8ec'
export const FFISH_EYE_RING = '#e6dcb4'

// gymEnemyAssets.ts
export const CLIMBER_SHIRT = '#1fa898'
export const CLIMBER_TROUSERS = '#d8e2e2'
export const RAT_FUR = '#6b6058'
export const RAT_BELLY = '#a39589'
export const DUST_GREY = '#bab6ae'
export const DUST_LIGHT = '#cbc7be'
export const DUST_DARK = '#88847d'
export const DUST_CHALK = '#f6f5f0'
export const LANTERNFLY_FOREWING = '#c9b8a0'
export const LANTERNFLY_RED = '#d8282a'
export const LANTERNFLY_BODY = '#1d1a1a'

// jungleEnemyAssets.ts
export const SNAPJAW_MOUTH = '#e8325a'
export const SNAPJAW_LIP = '#9ccc3a'
export const SNAPJAW_TOOTH = '#f6f2e4'
export const SNAPJAW_STALK = '#3f7d2a'
export const TEMPLE_SPIDER_BODY = '#16141a'
export const TEMPLE_SPIDER_BAND = '#ff7a1a'
export const TEMPLE_SPIDER_SILK = '#f2eee4'

// oceanEnemyAssets.ts
export const SHARK_TOP = '#3a5f7a'
export const SHARK_BELLY = '#f2f4f2'

// infernoEnemyAssets.ts
export const IMP_ORANGE = '#ff7a1a'
export const IMP_DARK = '#7a2208'
export const OBSIDIAN = ['#141014', '#1c151a', '#251b1f'] as const
export const LAVA = '#ff5a1a'
export const LAVA_HOT = '#ffc040'
export const DRAKE_CHARCOAL = '#2a1e1e'
export const DRAKE_MEMBRANE = '#8a1a1a'
export const DRAKE_GLOW = '#ff5a14'
/** The Ember Wisp is all glow: its core's emissive ramp (cool flank, body, white-hot heart), its rim and its ribbons' root and tip. */
export const WISP_EMBER = '#d04545'
export const WISP_FLAME = '#ffc26f'
export const WISP_WHITE = '#fff7e1'
export const WISP_RIM = '#ff3a10'
export const WISP_RIBBON_ROOT = '#ff8a2a'
export const WISP_RIBBON_TIP = '#a01010'

// cityEnemyAssets.ts
export const DRONE_BODY = '#2a2e3a'
export const DRONE_DOME = '#3c4354'
export const DRONE_GLOW = '#2ee8ff'
export const DRONE_TAIL = '#ff2fb0'
/** A spotter's searchlight (#1404): warm white against the drones' cyan. */
export const SPOTTER_LAMP = '#ffe6b8'
/** The haze round the beam's core: the lamp's colour, dim. */
export const SPOTTER_HAZE = '#806c4c'
/** A blind drone's rim (#1404): the cyan gone grey. */
export const DRONE_BLIND_RIM = '#4a6670'
export const BOT_FACE = '#ff2fb0'
export const BOT_GLYPH = '#14161e'
/** A repair drone (#1613): safety-orange paint, lit, under an orange rim; its rotor rings burn orange, its welder white-hot. */
export const REPAIR_BODY = '#a04810'
export const REPAIR_GLOW = '#ff8a1e'
export const REPAIR_TIP = '#fff2c0'

// skyEnemyAssets.ts
export const KITE_SAIL = '#d8262c'
export const KITE_PANEL = '#ffe08a'
export const KITE_SPAR = '#3a2418'
export const KITE_COAT = '#1d2850'
export const KITE_SKIN = '#f0c39a'
export const KITE_GOGGLE = '#ffc23a'

export const PUFF_BODY = '#5a5f7a'
export const PUFF_BELLY = '#40435a'
export const PUFF_EYE = '#f4f1ea'
export const PUFF_PUPIL = '#141420'
export const PUFF_BROW = '#23243a'
export const PUFF_BOLT = '#ffd23a'
/** The thunderhead (#1401): a dark-indigo tower, its darker belly, its sunlit top. */
export const THUNDER_BODY = '#3b3770'
export const THUNDER_BELLY = '#26234a'
export const THUNDER_TOP = '#d9cdf2'
/** The sky manta (#1344): a deep teal back read from above against the cloud sea and the world below, a pale gold belly it
 *  shows rearing up at the car, its wingtips glowing gold (unlit), black eyes. */
export const MANTA_BACK = '#14606a'
export const MANTA_BELLY = '#f2d68a'
export const MANTA_EDGE = '#ffc93a'
export const MANTA_EYE = '#10141a'

// mineEnemyAssets.ts
export const BAT_FUR = '#4a2244'
export const BAT_WING = '#2c1430'
export const BAT_RED = '#ff2a2a'
export const BAT_FANG = '#f2e6dc'
export const GHOST_GLOW = '#7dffb0'
export const GHOST_IRON = '#2a2e2c'
export const GHOST_FACE = '#0c1612'
export const GHOST_TAIL = '#4fc888'
export const MINER_BONE = '#e8e0cc'
export const MINER_LAMP = '#ffd84a'
export const MINER_HELMET = '#4a3a2c'
export const MINER_SOCKET = '#1a1210'
export const MINER_RUST = '#5a4a40'
export const MINER_RIM = '#8a3a22'
export const MINER_IRON = '#2a2624'
export const MINER_HAFT = '#6b4a2e'
