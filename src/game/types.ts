/**
 * Core game types from GAME_DESIGN.md
 */

export type ChariotColor = 'blue' | 'red' | 'green' | 'purple' | 'grey' | 'black'

export interface ChariotStats {
  speed: number
  maneuver: number
  reflexes: number
  weight: number
  attack: number
  tactics: number
}

export type ChariotArchetype =
  | 'double_down'
  | 'jack_of_all'
  | 'random'
  | 'copycat'
  | 'glass_cannon'
  | 'tank'
  | 'tactician'
  | 'brawler'

export interface ChariotDefinition {
  id: string
  color: ChariotColor
  name: string
  stats: ChariotStats
  archetype: ChariotArchetype
  wins: number
  races: number
  isPlayer: boolean
  /** Unallocated points (player chariot only). Base stats are 10 each, this is extra. */
  unallocatedPoints?: number
}

export interface GameSave {
  solidi: number
  chariots: ChariotDefinition[]
  playerChariotId: string
  /** Used by Copycat archetype when player buys a point. */
  lastPlayerStatAllocated?: keyof ChariotStats
  /** Save format version; mismatched versions are discarded. */
  saveVersion?: number
}

export interface Penalty {
  amount: number // 0-1 (percentage)
  remainingTicks: number
}

export type PowerupType = 'heal' | 'bull' | 'speed' | 'strike'

export interface Powerup {
  type: PowerupType
  position: number
  lane: number
  /** True once a chariot has collected this powerup. */
  collected?: boolean
}

export interface ChariotActiveEffects {
  bull?: { remainingTicks: number }
  speed?: { remainingTicks: number }
  strikeStunned?: { remainingTicks: number }
}

export interface Chariot {
  id: string
  color: ChariotColor
  stats: ChariotStats
  maxDurability: number
  currentDurability: number
  position: number
  lane: number
  section: number
  sectionSpeed: number
  previousSectionSpeed?: number
  penalties: Penalty[]
  destroyed: boolean
  /** Active powerup effects (bull, speed, strike stun). */
  activeEffects?: ChariotActiveEffects
}

export type BarrierType = 'crate' | 'oil' | 'spikes'

export interface Barrier {
  type: BarrierType
  position: number
  lane: number
  /** True once a chariot has ridden through this barrier. */
  ridden?: boolean
}

/** Indices of the two background tiles for a section. Never same tile beside each other. */
export type TileIndices = [number, number]

export interface Section {
  barriers: Barrier[]
  powerups: Powerup[]
  tileIndices: TileIndices
}

export type Action = 'nothing' | 'switch_left' | 'switch_right' | 'attack_left' | 'attack_right'

export interface ScanResult {
  ownLane: {
    barriers: Array<{ type: BarrierType; distance: number; ridden?: boolean }>
    powerups: Array<{ type: PowerupType; distance: number }>
    blocker: Chariot | null
  }
  leftLane: {
    free: boolean
    barriers: Array<{ type: BarrierType; distance: number; ridden?: boolean }>
    powerups: Array<{ type: PowerupType; distance: number }>
    attackable: Chariot | null
  } | null
  rightLane: {
    free: boolean
    barriers: Array<{ type: BarrierType; distance: number; ridden?: boolean }>
    powerups: Array<{ type: PowerupType; distance: number }>
    attackable: Chariot | null
  } | null
}

export interface Race {
  chariots: Chariot[]
  sections: Section[]
  /** 16 tile indices for the full race strip (8 sections x 2 tiles). */
  tileSequence: number[]
  currentTick: number
  finished: boolean
  winner: Chariot | null
  finishOrder: Chariot[]
  /** Visual effects waiting to be picked up by the renderer. */
  pendingVisualEffects: VisualEffectEvent[]
  /** Chariot status icons waiting to be picked up by the renderer. */
  pendingChariotIcons: ChariotIconEvent[]
  /** Durability bars to show when chariots take damage. */
  pendingDurabilityBars: DurabilityBarEvent[]
  /** True when first chariot has crossed the finish line. Camera locks at end. */
  leaderReachedEnd?: boolean
  /** Definition IDs for the 6 chariots in this race (for win tracking). */
  chariotDefinitionIds?: string[]
}

export type ChariotIconType =
  | 'defend'
  | 'attack'
  | 'success'
  | 'lane'
  | 'forcedlane'
  | 'slow'
  | 'heal'
  | 'bull'
  | 'speed'
  | 'strike'

export interface ChariotIconEvent {
  chariotId: string
  iconType: ChariotIconType
}

export interface DurabilityBarEvent {
  chariotId: string
  maxDurability: number
  durabilityBefore: number
  durabilityAfter: number
}

export type VisualEffectType = 'failed-lane-change' | 'barrier-shake' | 'oil-swerve'

export interface VisualEffectEvent {
  type: VisualEffectType
  chariotId: string
  /** 0-1 intensity scaling for the effect. */
  intensity: number
  /** -1 = left/up, +1 = right/down. Random if omitted. */
  direction?: number
}

export interface AttackData {
  attackerId: string
  defenderId: string
  attackerWins: boolean
  /** Roll margin for penalty/damage formulas. */
  margin: number
  /** World position where the attack happens (for dust cloud placement). */
  worldPosition: number
  /** Lane where the attack happens. */
  lane: number
}

export interface CinematicEvent {
  chariotId: string
  action: Action
  /** Present if this is an attack action. */
  attackData?: AttackData
}

export interface AttackAnimationState {
  /** Which burst are we on (0-3 for 4 bursts). */
  burstIndex: number
  /** Timestamp when current burst started. */
  burstStartTime: number
  /** Random rotation for current burst (radians). */
  burstRotation: number
  /** Attack data from the event. */
  attackData: AttackData
}

export interface CinematicState {
  active: boolean
  queue: CinematicEvent[]
  currentIndex: number
  phase: 'ease-in' | 'hold' | 'ease-out' | 'transition' | 'attack-bursts' | 'attack-return'
  phaseStartTime: number
  intensity: number
  focusChariotId: string
  /** During transition phase, the chariot we're moving away from. */
  prevFocusChariotId?: string
  /** Timestamp when the last cinematic fully ended (for cross-tick chaining). */
  lastEndTime?: number
  /** Present during attack animations. */
  attackAnimation?: AttackAnimationState
}
