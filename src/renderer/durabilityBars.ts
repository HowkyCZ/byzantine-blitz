/**
 * Durability bar state management.
 * Handles phased animation: damage fade, shrink, hold, disappear.
 */

import type { DurabilityBarEvent } from '../game/types'

export interface ActiveDurabilityBar {
  chariotId: string
  startTime: number
  maxDurability: number
  durabilityBefore: number
  durabilityAfter: number
}

export type DurabilityBarPhase = 'damageFade' | 'shrink' | 'hold' | 'disappear'

export interface DurabilityBarDrawState {
  chariotId: string
  phase: DurabilityBarPhase
  phaseProgress: number
  maxDurability: number
  durabilityBefore: number
  durabilityAfter: number
}

export const DURABILITY_BAR_PHASE_MS = {
  damageFade: 200,
  shrink: 100,
  hold: 1200,
  disappear: 300,
}

const TOTAL_DURATION_MS =
  DURABILITY_BAR_PHASE_MS.damageFade +
  DURABILITY_BAR_PHASE_MS.shrink +
  DURABILITY_BAR_PHASE_MS.hold +
  DURABILITY_BAR_PHASE_MS.disappear

/**
 * Merge pending durability bar events into active bars.
 * New damage for the same chariot replaces the existing bar.
 */
export function processPendingDurabilityBars(
  pending: DurabilityBarEvent[],
  activeBars: ActiveDurabilityBar[],
  now: number
): ActiveDurabilityBar[] {
  if (pending.length === 0) return activeBars

  const byChariot = new Map<string, ActiveDurabilityBar>()
  for (const bar of activeBars) {
    if (isDurabilityBarActive(bar, now)) {
      byChariot.set(bar.chariotId, bar)
    }
  }

  for (const event of pending) {
    byChariot.set(event.chariotId, {
      chariotId: event.chariotId,
      startTime: now,
      maxDurability: event.maxDurability,
      durabilityBefore: event.durabilityBefore,
      durabilityAfter: event.durabilityAfter,
    })
  }

  return Array.from(byChariot.values())
}

export function isDurabilityBarActive(bar: ActiveDurabilityBar, now: number): boolean {
  return now - bar.startTime < TOTAL_DURATION_MS
}

/**
 * Get draw state for each active bar with computed phase and progress.
 */
export function getDurabilityBarDrawStates(
  activeBars: ActiveDurabilityBar[],
  now: number
): Map<string, DurabilityBarDrawState> {
  const result = new Map<string, DurabilityBarDrawState>()
  for (const bar of activeBars) {
    if (!isDurabilityBarActive(bar, now)) continue

    const elapsed = now - bar.startTime
    let phase: DurabilityBarPhase
    let phaseProgress: number

    if (elapsed < DURABILITY_BAR_PHASE_MS.damageFade) {
      phase = 'damageFade'
      phaseProgress = elapsed / DURABILITY_BAR_PHASE_MS.damageFade
    } else if (elapsed < DURABILITY_BAR_PHASE_MS.damageFade + DURABILITY_BAR_PHASE_MS.shrink) {
      phase = 'shrink'
      phaseProgress =
        (elapsed - DURABILITY_BAR_PHASE_MS.damageFade) / DURABILITY_BAR_PHASE_MS.shrink
    } else if (
      elapsed <
      DURABILITY_BAR_PHASE_MS.damageFade +
        DURABILITY_BAR_PHASE_MS.shrink +
        DURABILITY_BAR_PHASE_MS.hold
    ) {
      phase = 'hold'
      phaseProgress = 1
    } else {
      phase = 'disappear'
      phaseProgress =
        (elapsed -
          DURABILITY_BAR_PHASE_MS.damageFade -
          DURABILITY_BAR_PHASE_MS.shrink -
          DURABILITY_BAR_PHASE_MS.hold) /
        DURABILITY_BAR_PHASE_MS.disappear
    }

    result.set(bar.chariotId, {
      chariotId: bar.chariotId,
      phase,
      phaseProgress,
      maxDurability: bar.maxDurability,
      durabilityBefore: bar.durabilityBefore,
      durabilityAfter: bar.durabilityAfter,
    })
  }
  return result
}
