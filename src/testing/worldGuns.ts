/** Every world's prize gun (#2411, #2425) by its world, for the unit tests that hold all of them to one rule. */
import type { WorldGun } from '@/combat/weapons/worldGun'
import { gun as arctic } from '@/levels/environments/biomes/arctic/gun'
import { gun as city } from '@/levels/environments/biomes/city/gun'
import { gun as desert } from '@/levels/environments/biomes/desert/gun'
import { gun as gym } from '@/levels/environments/biomes/gym/gun'
import { gun as jungle } from '@/levels/environments/biomes/jungle/gun'
import { gun as mine } from '@/levels/environments/biomes/mine/gun'
import { gun as ocean } from '@/levels/environments/biomes/ocean/gun'
import { gun as sky } from '@/levels/environments/biomes/sky/gun'
import { gun as themePark } from '@/levels/environments/biomes/themePark/gun'
import { gun as volcanic } from '@/levels/environments/biomes/volcanic/gun'
import type { BiomeType } from '@/types/level'

export const WORLD_GUNS: Record<BiomeType, WorldGun> = { themePark, desert, ocean, arctic, volcanic, gym, city, jungle, sky, mine }
