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

export interface Penalty {
  amount: number // 0-1 (percentage)
  remainingTicks: number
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
}

export type BarrierType = 'crate' | 'oil' | 'spikes'

export interface Barrier {
  type: BarrierType
  position: number
  lane: number
}

export type TileOrder = '12' | '21'

export interface Section {
  barriers: Barrier[]
  tileOrder: TileOrder
}

export type Action = 'nothing' | 'switch_left' | 'switch_right' | 'attack_left' | 'attack_right'

export interface ScanResult {
  ownLane: {
    barriers: Array<{ type: BarrierType; distance: number }>
    blocker: Chariot | null
  }
  leftLane: {
    free: boolean
    barriers: Array<{ type: BarrierType; distance: number }>
    attackable: Chariot | null
  } | null
  rightLane: {
    free: boolean
    barriers: Array<{ type: BarrierType; distance: number }>
    attackable: Chariot | null
  } | null
}

export interface Race {
  chariots: Chariot[]
  sections: Section[]
  currentTick: number
  finished: boolean
  winner: Chariot | null
  finishOrder: Chariot[]
}
