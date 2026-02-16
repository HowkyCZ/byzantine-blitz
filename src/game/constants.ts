/**
 * Game constants from GAME_DESIGN.md
 */

import type { PowerupType } from './types'

// Section: 1000 units. With avg speed ~100 units/tick, takes ~10 ticks to traverse.
export const SECTION_LENGTH = 1000
export const SECTION_COUNT = 8 // User override from 10
export const LANE_COUNT = 6
export const CHARIOT_COUNT = 6

export const SAME_LANE_BLOCK_RANGE = 40 // ±20
export const LANE_CHANGE_CLEARANCE = 70 // ±35
export const ATTACK_RANGE = 60 // ±30

export const BASE_DURABILITY = 150
export const WEIGHT_DURABILITY_FACTOR = 2
/** Max speed penalty at 0 durability (20% slower). At 50% durability = 10% slower. */
export const DURABILITY_SPEED_PENALTY_MAX = 0.2

export const PENALTY_DURATION = 3
export const PENALTY_HALF_LIFE = 1

// Speed formula
export const SPEED_BASE = 80
export const SPEED_STAT_MULT = 1.2
export const WEIGHT_SPEED_PENALTY = 0.3
export const SPEED_RANDOM_RANGE = 0.15
export const SPEED_FLOOR = 30

// Vision
export const VISION_BASE = 70
export const REFLEXES_VISION_MULT = 2
export const ADJACENT_VISION_BASE = 0.4
export const TACTICS_VISION_MULT = 0.002

// Initiative
export const INITIATIVE_RANDOM_RANGE = 15

// AI decision constants
export const AGGRESSION_FACTOR = 0.25
/** When attacking a faster opponent, boost strategic benefit by this factor (competitive attack). */
export const FASTER_OPPONENT_AGGRESSION_BOOST = 1.5
export const INERTIA_BONUS = 3
export const BARRIER_DENSITY = 0.0013
export const PENALTY_EFFECT_MULT = 1.75
export const TACTICS_NOISE_K = 0.5
export const TACTICS_POSITIONAL_THRESHOLD = 40

// Lane change botch threshold
export const LANE_CHANGE_BOTCH_SEVERITY = 0.85

// Attack
export const ATTACK_THRESHOLD_BASE = 45
export const ATTACK_STAT_MULT = 0.5

// Background tiles (1-indexed filenames: BackgroundTile1.png … BackgroundTile8.png)
export const BACKGROUND_TILE_COUNT = 8

// Barrier counts per section
export const BARRIER_COUNT_MIN = 4
export const BARRIER_COUNT_MAX = 14
export const BARRIER_START_EXCLUDE = 50 // Don't place barriers at the very start
export const FIRST_SECTION_EXCLUDE_PERCENT = 0.15 // First 15% of section 0 is clear
export const MIN_BARRIER_SPACING = 50 // Min units between barriers in same lane
/** Crate barriers already ridden through give this fraction of normal penalty (0.5 = half). */
export const CRATE_RIDDEN_PENALTY_MULT = 0.5

// Powerup counts and spawn weights per section
export const POWERUP_COUNT_MIN = 0
export const POWERUP_COUNT_MAX = 2
export const POWERUP_SPAWN_WEIGHTS: Record<PowerupType, number> = {
  heal: 2,
  bull: 4,
  speed: 5,
  strike: 1,
}
export const POWERUP_BULL_SPEED_REDUCTION = 0.06
export const POWERUP_SPEED_BOOST = 0.30
export const POWERUP_BULL_DURATION = 5
export const POWERUP_SPEED_DURATION = 5
export const POWERUP_STRIKE_STUN_DURATION = 3

// Solidus rewards for race placement
export const SOLIDI_REWARD_1ST = 10
export const SOLIDI_REWARD_2ND = 5
export const SOLIDI_REWARD_3RD = 2
