import { missPuff, type WorldMiss } from '@/effects/missPuff'

/** Sand, jumping. */
export const miss: WorldMiss = { puff: missPuff(['#e2c58f', '#c9a46a'], 'drop', ['#d4ae74', '#a98058']) }
