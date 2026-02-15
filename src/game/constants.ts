/**
 * Game constants from GAME_DESIGN.md
 */

export const SECTION_LENGTH = 1000
export const SECTION_COUNT = 8 // User override from 10
export const LANE_COUNT = 6
export const CHARIOT_COUNT = 6

export const SAME_LANE_BLOCK_RANGE = 40 // ±20
export const LANE_CHANGE_CLEARANCE = 70 // ±35
export const ATTACK_RANGE = 60 // ±30

export const BASE_DURABILITY = 150
export const WEIGHT_DURABILITY_FACTOR = 2

export const PENALTY_DURATION = 2
export const PENALTY_HALF_LIFE = 1

// Speed formula
export const SPEED_BASE = 80
export const SPEED_STAT_MULT = 1.2
export const WEIGHT_SPEED_PENALTY = 0.3
export const SPEED_RANDOM_RANGE = 0.1
export const SPEED_FLOOR = 30

// Vision
export const VISION_BASE = 70
export const REFLEXES_VISION_MULT = 2
export const ADJACENT_VISION_BASE = 0.4
export const TACTICS_VISION_MULT = 0.002

// Initiative
export const INITIATIVE_RANDOM_RANGE = 10

// AI decision constants
export const AGGRESSION_FACTOR = 0.25
export const INERTIA_BONUS = 3
export const BARRIER_DENSITY = 0.0013
export const PENALTY_EFFECT_MULT = 1.5
export const TACTICS_NOISE_K = 0.5
export const TACTICS_POSITIONAL_THRESHOLD = 40

// Lane change botch threshold
export const LANE_CHANGE_BOTCH_SEVERITY = 0.85

// Attack
export const ATTACK_THRESHOLD_BASE = 45
export const ATTACK_STAT_MULT = 0.5

// Barrier counts per section
export const BARRIER_COUNT_MIN = 3
export const BARRIER_COUNT_MAX = 12
export const BARRIER_START_EXCLUDE = 50 // Don't place barriers at the very start
