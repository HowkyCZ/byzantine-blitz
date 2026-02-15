/**
 * Section generation: barrier placement, powerup placement, and tile order.
 */

import type { Section, Barrier, BarrierType, Powerup, PowerupType, TileIndices } from './types'
import {
  SECTION_LENGTH,
  BARRIER_COUNT_MIN,
  BARRIER_COUNT_MAX,
  BARRIER_START_EXCLUDE,
  FIRST_SECTION_EXCLUDE_PERCENT,
  MIN_BARRIER_SPACING,
  BACKGROUND_TILE_COUNT,
  POWERUP_COUNT_MIN,
  POWERUP_COUNT_MAX,
  POWERUP_SPAWN_WEIGHTS,
} from './constants'

const BARRIER_TYPES: BarrierType[] = ['crate', 'oil', 'spikes']

const POWERUP_TYPES: PowerupType[] = ['heal', 'bull', 'speed', 'strike']

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min
}

function pickWeightedPowerupType(): PowerupType {
  const total = Object.values(POWERUP_SPAWN_WEIGHTS).reduce((a, b) => a + b, 0)
  let r = Math.random() * total
  for (const type of POWERUP_TYPES) {
    r -= POWERUP_SPAWN_WEIGHTS[type]
    if (r <= 0) return type
  }
  return POWERUP_TYPES[POWERUP_TYPES.length - 1]
}

/**
 * Generate a single section with random barriers and tile order.
 * @param sectionIndex - Used for first section: exclude first 15% of section 0.
 */
export function generateSection(sectionIndex = 0): Section {
  const barrierCount = randomInt(BARRIER_COUNT_MIN, BARRIER_COUNT_MAX)
  const barriers: Barrier[] = []
  const barriersByLane = new Map<number, number[]>()
  const positionMin =
    sectionIndex === 0
      ? Math.floor(SECTION_LENGTH * FIRST_SECTION_EXCLUDE_PERCENT)
      : BARRIER_START_EXCLUDE
  const maxAttempts = barrierCount * 20

  for (let attempts = 0; barriers.length < barrierCount && attempts < maxAttempts; attempts++) {
    const position = randomInt(positionMin, SECTION_LENGTH - 1)
    const lane = randomInt(0, 5) // 0-indexed, 6 lanes

    const existingInLane = barriersByLane.get(lane) ?? []
    const tooClose = existingInLane.some(
      (p) => Math.abs(p - position) < MIN_BARRIER_SPACING
    )
    if (tooClose) continue

    existingInLane.push(position)
    barriersByLane.set(lane, existingInLane)

    const type = BARRIER_TYPES[randomInt(0, BARRIER_TYPES.length - 1)]
    barriers.push({ type, position, lane })
  }

  // Generate powerups (1-6 per section), respecting spacing from barriers and other powerups
  const powerupCount = randomInt(POWERUP_COUNT_MIN, POWERUP_COUNT_MAX)
  const powerups: Powerup[] = []
  const allPositionsByLane = new Map<number, number[]>()
  for (const [lane, positions] of barriersByLane) {
    allPositionsByLane.set(lane, [...positions])
  }
  const maxPowerupAttempts = powerupCount * 20

  for (let attempts = 0; powerups.length < powerupCount && attempts < maxPowerupAttempts; attempts++) {
    const position = randomInt(positionMin, SECTION_LENGTH - 1)
    const lane = randomInt(0, 5)

    const existingInLane = allPositionsByLane.get(lane) ?? []
    const tooClose = existingInLane.some(
      (p) => Math.abs(p - position) < MIN_BARRIER_SPACING
    )
    if (tooClose) continue

    existingInLane.push(position)
    allPositionsByLane.set(lane, existingInLane)

    const type = pickWeightedPowerupType()
    powerups.push({ type, position, lane })
  }

  // Pick two different tile indices (never same tile beside each other)
  const a = randomInt(0, BACKGROUND_TILE_COUNT - 1)
  let b = randomInt(0, BACKGROUND_TILE_COUNT - 1)
  while (b === a) b = randomInt(0, BACKGROUND_TILE_COUNT - 1)
  const tileIndices: TileIndices = [a, b]

  return { barriers, powerups, tileIndices }
}

/**
 * Generate all sections for a race.
 */
export function generateSections(count: number): Section[] {
  const sections: Section[] = []
  for (let i = 0; i < count; i++) {
    sections.push(generateSection(i))
  }
  return sections
}

/**
 * Generate a global tile sequence for the full race strip.
 * No two adjacent tiles are the same.
 * Includes 2 extra tiles at the end for wiggle room past the finish line.
 */
export function generateTileSequence(sectionCount: number): number[] {
  const tiles: number[] = []
  for (let i = 0; i < sectionCount * 2 + 2; i++) {
    let t = randomInt(0, BACKGROUND_TILE_COUNT - 1)
    while (tiles.length > 0 && t === tiles[tiles.length - 1]) {
      t = randomInt(0, BACKGROUND_TILE_COUNT - 1)
    }
    tiles.push(t)
  }
  return tiles
}
