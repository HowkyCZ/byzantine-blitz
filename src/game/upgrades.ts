/**
 * Player upgrade logic: buy points with solidi.
 * AI chariots earn solidi from race placement and spend via applyRaceRewardsToChariots.
 */

import type { GameSave, ChariotStats } from './types'
import { allocateByArchetype } from './archetypes'
import {
  SOLIDI_REWARD_1ST,
  SOLIDI_REWARD_2ND,
  SOLIDI_REWARD_3RD,
} from './constants'

/**
 * Buy one point with 1 solidus. Player gets +1 unallocated.
 * Returns updated save or null if insufficient solidi.
 */
export function buyPoint(save: GameSave): GameSave | null {
  if (save.solidi < 1) return null

  const updated = JSON.parse(JSON.stringify(save)) as GameSave
  updated.solidi -= 1

  const playerChariot = updated.chariots.find((c) => c.id === updated.playerChariotId)
  if (playerChariot) {
    playerChariot.unallocatedPoints = (playerChariot.unallocatedPoints ?? 0) + 1
  }

  return updated
}

/**
 * Apply race rewards to AI chariots. Top 3 get solidi (10/5/2) and spend them
 * immediately on stats via their archetype. Player solidi is handled separately.
 */
export function applyRaceRewardsToChariots(
  save: GameSave,
  finishOrder: Array<{ id: string }>,
  playerChariotId: string
): void {
  const rewards = [SOLIDI_REWARD_1ST, SOLIDI_REWARD_2ND, SOLIDI_REWARD_3RD]
  for (let i = 0; i < Math.min(3, finishOrder.length); i++) {
    const chariot = finishOrder[i]
    if (chariot.id === playerChariotId) continue
    const def = save.chariots.find((d) => d.id === chariot.id)
    if (!def) continue
    const points = rewards[i] ?? 0
    if (points > 0) {
      allocateByArchetype(def, points, save.lastPlayerStatAllocated)
    }
  }
}

/**
 * Allocate one of the player's unallocated points to a stat.
 * Call when player clicks + on a stat. Sets lastPlayerStatAllocated for Copycat.
 */
export function allocatePlayerPoint(
  save: GameSave,
  stat: keyof ChariotStats
): GameSave | null {
  const playerChariot = save.chariots.find((c) => c.id === save.playerChariotId)
  if (!playerChariot) return null
  const unallocated = playerChariot.unallocatedPoints ?? 0
  if (unallocated < 1) return null
  if (playerChariot.stats[stat] >= 100) return null

  const updated = JSON.parse(JSON.stringify(save)) as GameSave
  const updatedPlayer = updated.chariots.find((c) => c.id === updated.playerChariotId)!
  updatedPlayer.unallocatedPoints = (updatedPlayer.unallocatedPoints ?? 0) - 1
  updatedPlayer.stats[stat]++
  updated.lastPlayerStatAllocated = stat

  return updated
}

/**
 * Deallocate one point from a stat back to unallocated.
 * Call when player clicks - on a stat.
 */
export function deallocatePlayerPoint(
  save: GameSave,
  stat: keyof ChariotStats
): GameSave | null {
  const playerChariot = save.chariots.find((c) => c.id === save.playerChariotId)
  if (!playerChariot) return null
  if (playerChariot.stats[stat] <= 10) return null

  const updated = JSON.parse(JSON.stringify(save)) as GameSave
  const updatedPlayer = updated.chariots.find((c) => c.id === updated.playerChariotId)!
  updatedPlayer.unallocatedPoints = (updatedPlayer.unallocatedPoints ?? 0) + 1
  updatedPlayer.stats[stat]--

  return updated
}
