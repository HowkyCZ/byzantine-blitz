/**
 * Visual effects system: per-chariot transforms (rotation, y-offset, lane offset)
 * that are applied on top of the normal interpolated position.
 *
 * Effects are purely visual and do not affect game state.
 */

import type { VisualEffectEvent, VisualEffectType } from '../game/types'

export interface ActiveVisualEffect {
  type: VisualEffectType
  chariotId: string
  startTime: number
  duration: number
  /** 0-1 intensity scaling. */
  intensity: number
  /** -1 = left/up, +1 = right/down. */
  direction: number
}

export interface ChariotVisualTransform {
  /** Fractional lane offset (e.g. 0.3 = 30% of a lane). Used for failed lane change. */
  laneOffset: number
  /** Pixel offset in Y. Used for barrier shake. */
  yOffset: number
  /** Rotation in radians. Used for swerve effects. */
  rotation: number
}

const EMPTY_TRANSFORM: ChariotVisualTransform = { laneOffset: 0, yOffset: 0, rotation: 0 }

/* ---------- Effect durations ---------- */

function getEffectDuration(type: VisualEffectType, intensity: number): number {
  switch (type) {
    case 'failed-lane-change':
      return 800
    case 'barrier-shake':
      return 400 + intensity * 200 // 400-600ms
    case 'oil-swerve':
      return 600
    default:
      return 500
  }
}

/* ---------- Public API ---------- */

/**
 * Convert a pending event from the game logic into a timed active effect.
 */
export function createActiveEffect(event: VisualEffectEvent, now: number): ActiveVisualEffect {
  return {
    type: event.type,
    chariotId: event.chariotId,
    startTime: now,
    duration: getEffectDuration(event.type, event.intensity),
    intensity: event.intensity,
    direction: event.direction ?? (Math.random() < 0.5 ? -1 : 1),
  }
}

/**
 * Is the effect still playing?
 */
export function isEffectActive(effect: ActiveVisualEffect, now: number): boolean {
  return now - effect.startTime < effect.duration
}

/**
 * Compute the visual transform for a single active effect at the current time.
 */
export function computeTransform(effect: ActiveVisualEffect, now: number): ChariotVisualTransform {
  const t = Math.min(1, (now - effect.startTime) / effect.duration)

  switch (effect.type) {
    case 'failed-lane-change':
      return computeFailedLaneChange(t, effect)
    case 'barrier-shake':
      return computeBarrierShake(t, effect)
    case 'oil-swerve':
      return computeOilSwerve(t, effect)
    default:
      return EMPTY_TRANSFORM
  }
}

/* ---------- Per-effect computation ---------- */

/**
 * Failed lane change: chariot starts moving toward target lane (~30%),
 * wobbles with slight rotations, then returns to original lane.
 */
function computeFailedLaneChange(t: number, effect: ActiveVisualEffect): ChariotVisualTransform {
  // Lateral: smooth bulge toward target lane, then back
  //   sin(π·t) peaks at t=0.5, returns to 0 at t=1
  const laneOffset = Math.sin(Math.PI * t) * 0.3 * effect.direction

  // Rotation: wobble that decays over time
  //   ~8° peak, 2.5 oscillations, amplitude fades out
  const wobbleFreq = 2.5
  const maxAngle = 0.14 // radians (~8°)
  const decay = 1 - t
  const rotation =
    Math.sin(Math.PI * wobbleFreq * t) * maxAngle * decay * effect.direction

  return { laneOffset, yOffset: 0, rotation }
}

/**
 * Barrier hit (crate / spikes): fast vertical shake that decays.
 * Amplitude scales with intensity (more if penalty was applied).
 */
function computeBarrierShake(t: number, effect: ActiveVisualEffect): ChariotVisualTransform {
  const freq = 7 // fast oscillation
  const amplitude = 3 + effect.intensity * 8 // 3-11 px
  const decay = 1 - t
  const yOffset = Math.sin(Math.PI * freq * t) * amplitude * decay

  return { laneOffset: 0, yOffset, rotation: 0 }
}

/**
 * Oil slick: rotational swerve that decays.
 * Amplitude scales with intensity (more if penalty).
 */
function computeOilSwerve(t: number, effect: ActiveVisualEffect): ChariotVisualTransform {
  const freq = 3
  const maxAngle = 0.05 + effect.intensity * 0.17 // ~3° – ~12°
  const decay = 1 - t
  const rotation =
    Math.sin(Math.PI * freq * t) * maxAngle * decay * effect.direction

  return { laneOffset: 0, yOffset: 0, rotation }
}
