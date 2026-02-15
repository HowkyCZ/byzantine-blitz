/**
 * Canvas component: smooth interpolation between ticks.
 * Stores previous chariot state and lerps positions + lanes each frame.
 * Supports cinematic "bullet time" effect for interesting actions.
 */

import { useEffect, useRef, useCallback } from 'react'
import type { CinematicEvent, CinematicState, Race, ChariotIconType } from '../game/types'
import {
  runTickMovement,
  getInitiativeActions,
  executeSingleAction,
  applyDeferredAttackResult,
} from '../game/race'
import { SECTION_LENGTH, SECTION_COUNT } from '../game/constants'
import { loadSprites } from './sprites'
import { draw, getTotalWorldPx } from './draw'
import {
  ActiveVisualEffect,
  ChariotVisualTransform,
  createActiveEffect,
  computeTransform,
  isEffectActive,
} from './effects'
import {
  processPendingIcons,
  getActiveIcon,
  pruneAllExpiredIcons,
} from './chariotIcons'
import {
  type ActiveDurabilityBar,
  processPendingDurabilityBars,
  getDurabilityBarDrawStates,
  isDurabilityBarActive,
} from './durabilityBars'

const TICK_INTERVAL_MS = 500
const TICK_INTERVAL_FAST_MS = 150
const CINEMATIC_EASE_IN_MS = 400
const CINEMATIC_HOLD_MS = 800
const CINEMATIC_EASE_OUT_MS = 400
const CINEMATIC_CHAIN_WINDOW_MS = 700  // If a new cinematic starts within this window, use short ease-in
const CINEMATIC_CHAIN_EASEIN_MS = 250  // Short ease-in when chaining across ticks
const CINEMATIC_TRANSITION_MS = 300
const CINEMATIC_FOCUS_MARGIN_PX = 20
const CINEMATIC_SKIP_LAST_N = 2
const ATTACK_BURST_COUNT = 4
const ATTACK_BURST_DURATION_MS = 250
const ATTACK_RETURN_DURATION_MS = 450

/** Ease-out curve: fast start, slow end */
function easeOut(t: number): number {
  return 1 - (1 - t) * (1 - t)
}

/** Chariot width in pixels (matches draw.ts) */
function getChariotWidthPx(canvasHeight: number): number {
  const TRACK_START = 0.30
  const LANE_HEIGHT_FRAC = (1.0 - TRACK_START) / 6
  const laneH = LANE_HEIGHT_FRAC * canvasHeight
  const chariotHeight = laneH * 1.365
  return chariotHeight * (1440 / 810)
}

function isValidCinematicFocus(
  chariotId: string,
  race: Race,
  scrollX: number,
  canvasWidth: number,
  canvasHeight: number
): boolean {
  const chariot = race.chariots.find((c) => c.id === chariotId && !c.destroyed)
  if (!chariot) return false

  const alive = race.chariots.filter((c) => !c.destroyed)
  if (alive.length <= CINEMATIC_SKIP_LAST_N) return true

  const sortedByPos = [...alive].sort(
    (a, b) => (b.section * SECTION_LENGTH + b.position) - (a.section * SECTION_LENGTH + a.position)
  )
  const lastNIds = new Set(
    sortedByPos.slice(-CINEMATIC_SKIP_LAST_N).map((c) => c.id)
  )
  if (lastNIds.has(chariotId)) return false

  const unitsToPixels = canvasWidth / SECTION_LENGTH
  const worldPx = (chariot.section * SECTION_LENGTH + chariot.position) * unitsToPixels
  const screenX = worldPx - scrollX
  const chariotWidth = getChariotWidthPx(canvasHeight)
  if (screenX < CINEMATIC_FOCUS_MARGIN_PX) return false
  if (screenX > canvasWidth - chariotWidth - CINEMATIC_FOCUS_MARGIN_PX) return false
  return true
}

export interface RaceCanvasProps {
  race: Race | null
  running: boolean
  onTick: () => void
  debug?: boolean
  /** When true, chariots are hidden (idle/start screen). */
  hideChariots?: boolean
  /** 0..1 progress of chariots running onto track when race starts. */
  chariotEnterProgress?: number
  /** When true, ticks run faster and cinematic is skipped. */
  fastForward?: boolean
  /** When true, the progress HUD is not drawn on canvas (overlay used instead). */
  hideProgressHud?: boolean
  /** When true, menu preview mode: infinite scrolling track with chariots, no game logic. */
  menuPreview?: boolean
}

interface ChariotSnapshot {
  position: number
  lane: number
  section: number
}

export function RaceCanvas({
  race,
  running,
  onTick,
  debug = false,
  hideChariots = false,
  chariotEnterProgress = 1,
  fastForward = false,
  hideProgressHud = false,
  menuPreview = false,
}: RaceCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const animationFrameRef = useRef(0)
  const lastTickTimeRef = useRef(performance.now())
  const prevSnapshotsRef = useRef<Map<string, ChariotSnapshot>>(new Map())
  const currSnapshotsRef = useRef<Map<string, ChariotSnapshot>>(new Map())
  const visualLaneRef = useRef<Map<string, number>>(new Map())
  const scrollXRef = useRef(0)
  const preCinematicScrollXRef = useRef<number | null>(null)
  const tickIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const hasInitialTickRef = useRef(false)
  const cinematicRef = useRef<CinematicState>({
    active: false,
    queue: [],
    currentIndex: 0,
    phase: 'ease-in',
    phaseStartTime: 0,
    intensity: 0,
    focusChariotId: '',
  })
  const activeEffectsRef = useRef<ActiveVisualEffect[]>([])
  const activeDurabilityBarsRef = useRef<ActiveDurabilityBar[]>([])
  const menuScrollXRef = useRef(0)
  const menuChariotPositionsRef = useRef<Map<string, number>>(new Map())
  const menuChariotInitializedRef = useRef(false)

  const takeSnapshot = useCallback(() => {
    if (!race) return
    const snap = new Map<string, ChariotSnapshot>()
    for (const c of race.chariots) {
      snap.set(c.id, { position: c.position, lane: c.lane, section: c.section })
    }
    return snap
  }, [race])

  const doTick = useCallback(() => {
    if (!race || race.finished) return
    if (cinematicRef.current.active) return // Don't tick while cinematic is playing

    const now = performance.now()
    const cinematic = cinematicRef.current

    const currentSnap = takeSnapshot()
    if (currentSnap) prevSnapshotsRef.current = currentSnap

    runTickMovement(race)
    const newSnap = takeSnapshot()
    if (newSnap) currSnapshotsRef.current = newSnap
    lastTickTimeRef.current = now

    const deferAttacks = !fastForward
    const actions = getInitiativeActions(race, deferAttacks)
    const postActionsSnap = takeSnapshot()
    if (postActionsSnap) currSnapshotsRef.current = postActionsSnap
    const hasInteresting = actions.some((a) => a.action !== 'nothing')

    const canvas = canvasRef.current
    const cw = canvas?.width ?? 800
    const ch = canvas?.height ?? 600
    const scrollX = scrollXRef.current
    const hasValidInteresting =
      hasInteresting &&
      actions.some(
        (a) =>
          a.action !== 'nothing' &&
          isValidCinematicFocus(a.chariot.id, race, scrollX, cw, ch)
      )

    if (!hasInteresting || !hasValidInteresting || fastForward) {
      // Actions already executed in getInitiativeActions (including attacks, no defer in fast-forward)
      race.currentTick++
      onTick()
      return
    }

    // Pause tick interval and start cinematic
    if (tickIntervalRef.current) {
      clearInterval(tickIntervalRef.current)
      tickIntervalRef.current = null
    }

    preCinematicScrollXRef.current = scrollXRef.current

    // Build cinematic queue from actions (already executed in initiative order; attacks deferred)
    const queue: CinematicEvent[] = actions.map((a) => {
      if (a.attackData) {
        const attacker = race.chariots.find((c) => c.id === a.attackData!.attackerId)
        const defender = race.chariots.find((c) => c.id === a.attackData!.defenderId)
        if (attacker && defender) {
          const worldPosition = attacker.section * SECTION_LENGTH + (attacker.position + defender.position) / 2
          const lane = (attacker.lane + defender.lane) / 2
          return {
            chariotId: a.chariot.id,
            action: a.action,
            attackData: {
              attackerId: a.attackData.attackerId,
              defenderId: a.attackData.defenderId,
              attackerWins: a.attackData.attackerWins,
              margin: a.attackData.margin,
              worldPosition,
              lane,
            },
          }
        }
      }
      return {
        chariotId: a.chariot.id,
        action: a.action,
      }
    })

    const firstInteresting = queue.findIndex((e) => e.action !== 'nothing')
    let firstFocus = firstInteresting >= 0 ? queue[firstInteresting].chariotId : queue[0]?.chariotId ?? ''
    if (firstFocus && !isValidCinematicFocus(firstFocus, race, scrollX, cw, ch)) {
      const validInteresting = queue.findIndex(
        (e) => e.action !== 'nothing' && isValidCinematicFocus(e.chariotId, race, scrollX, cw, ch)
      )
      firstFocus = validInteresting >= 0 ? queue[validInteresting].chariotId : queue.find((e) => isValidCinematicFocus(e.chariotId, race, scrollX, cw, ch))?.chariotId ?? firstFocus
    }

    cinematicRef.current = {
      active: true,
      queue,
      currentIndex: 0,
      phase: 'ease-in',
      phaseStartTime: now,
      intensity: 0,
      focusChariotId: firstFocus,
      lastEndTime: cinematic.lastEndTime,
    }
    onTick()
  }, [race, onTick, takeSnapshot, fastForward])

  const doTickRef = useRef(doTick)
  doTickRef.current = doTick

  const resumeTickInterval = useCallback(() => {
    if (tickIntervalRef.current) return
    const intervalMs = fastForward ? TICK_INTERVAL_FAST_MS : TICK_INTERVAL_MS
    tickIntervalRef.current = setInterval(() => doTickRef.current(), intervalMs)
  }, [fastForward])

  const renderFrame = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas || !race) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const parent = canvas.parentElement
    const dpr = window.devicePixelRatio || 1
    const logicalW = parent?.clientWidth ?? 800
    const logicalH = parent?.clientHeight ?? 600
    if (parent && (canvas.width !== logicalW * dpr || canvas.height !== logicalH * dpr)) {
      canvas.width = logicalW * dpr
      canvas.height = logicalH * dpr
    }

    const now = performance.now()
    const cinematic = cinematicRef.current

    // Menu preview: infinite scrolling track with chariots, no game logic
    if (menuPreview) {
      const totalWorldPx = getTotalWorldPx(race.tileSequence, logicalW, logicalH)
      const unitsToPixels = logicalW / SECTION_LENGTH

      // Initialize chariot positions in world units, spread across visible area
      if (!menuChariotInitializedRef.current) {
        menuChariotInitializedRef.current = true
        const positions = new Map<string, number>()
        const alive = race.chariots.filter((c) => !c.destroyed)
        const spreadUnits = Math.min(2000, SECTION_COUNT * SECTION_LENGTH * 0.4)
        const spacing = alive.length > 1 ? spreadUnits / (alive.length - 1) : 500
        alive.forEach((c, i) => {
          const worldUnits = i * spacing
          positions.set(c.id, worldUnits * unitsToPixels)
        })
        menuChariotPositionsRef.current = positions
      }

      // Advance scroll and chariot positions (chariots slightly faster so they stay visible)
      const scrollSpeedPx = 2
      const chariotSpeedPx = 2.5
      menuScrollXRef.current += scrollSpeedPx
      if (menuScrollXRef.current >= totalWorldPx) menuScrollXRef.current -= totalWorldPx

      const chariotPositions = new Map<string, number>()
      for (const [id, pos] of menuChariotPositionsRef.current) {
        let newPos = pos + chariotSpeedPx
        if (newPos >= totalWorldPx) newPos -= totalWorldPx
        chariotPositions.set(id, newPos)
      }
      menuChariotPositionsRef.current = chariotPositions

      // Build positions Map for draw (x in world px, lane from chariot index)
      const positions = new Map<string, { x: number; lane: number }>()
      const chariots = race.chariots.filter((c) => !c.destroyed)
      chariots.forEach((c, i) => {
        const worldPx = menuChariotPositionsRef.current.get(c.id) ?? (i * 300 * unitsToPixels)
        positions.set(c.id, { x: worldPx, lane: i })
      })

      ctx.save()
      ctx.scale(dpr, dpr)
      draw({
        ctx,
        race,
        chariotPositions: positions,
        animationFrame: animationFrameRef.current,
        canvasWidth: logicalW,
        canvasHeight: logicalH,
        scrollX: menuScrollXRef.current,
        debug,
        hideChariots: false,
        chariotEnterProgress: 1,
        hideProgressHud: true,
        chariotIcons: new Map(),
        durabilityBars: new Map(),
        menuPreview: true,
      })
      ctx.restore()
      return
    }

    // Advance cinematic state machine
    if (cinematic.active && cinematic.queue.length > 0) {
      const event = cinematic.queue[cinematic.currentIndex]
      const elapsed = now - cinematic.phaseStartTime

      if (
        event.action === 'nothing' &&
        cinematic.phase !== 'ease-out' &&
        cinematic.phase !== 'attack-return'
      ) {
        const chariot = race.chariots.find((c) => c.id === event.chariotId)
        if (chariot) executeSingleAction(race, chariot, event.action)
        cinematic.currentIndex++
        if (cinematic.currentIndex >= cinematic.queue.length) {
          // All events processed — start ease-out instead of snapping
          cinematic.phase = 'ease-out'
          cinematic.phaseStartTime = now
        } else {
          const next = cinematic.queue[cinematic.currentIndex]
          cinematic.focusChariotId = next.chariotId
          if (next.action !== 'nothing') {
            cinematic.phase = 'ease-in'
            cinematic.phaseStartTime = now
            cinematic.intensity = 0
          }
        }
      } else if (cinematic.phase === 'ease-in') {
        // Use short ease-in when chaining from a recently ended cinematic
        const isChain =
          cinematic.lastEndTime != null &&
          cinematic.phaseStartTime - cinematic.lastEndTime < CINEMATIC_CHAIN_WINDOW_MS
        const easeInDuration = isChain
          ? CINEMATIC_CHAIN_EASEIN_MS
          : CINEMATIC_EASE_IN_MS

        if (elapsed >= easeInDuration) {
          const isAttack = event.action === 'attack_left' || event.action === 'attack_right'
          if (isAttack && event.attackData) {
            // Freeze chariots at their current (post-movement) positions before starting bursts
            // so t=0 in attack-bursts doesn't jump them back to pre-movement positions
            const snapNow = takeSnapshot()
            if (snapNow) {
              prevSnapshotsRef.current = snapNow
              currSnapshotsRef.current = new Map(snapNow)
            }
            lastTickTimeRef.current = now
            // Start attack burst animation
            cinematic.phase = 'attack-bursts'
            cinematic.phaseStartTime = now
            cinematic.intensity = 1
            cinematic.attackAnimation = {
              burstIndex: 0,
              burstStartTime: now,
              burstRotation: Math.random() * Math.PI * 2,
              attackData: event.attackData,
            }
          } else {
            cinematic.phase = 'hold'
            cinematic.phaseStartTime = now
            cinematic.intensity = 1
            const chariot = race.chariots.find((c) => c.id === event.chariotId)
            if (chariot) {
              const isLaneChange = event.action === 'switch_left' || event.action === 'switch_right'
              if (isLaneChange) {
                // Lane change already animated during ease-in (doTick snapshots include it); don't reset
              } else {
                const prevSnap = takeSnapshot()
                if (prevSnap) prevSnapshotsRef.current = prevSnap
                executeSingleAction(race, chariot, event.action)
                const newSnap = takeSnapshot()
                if (newSnap) currSnapshotsRef.current = newSnap
                lastTickTimeRef.current = now
              }
            }
            onTick()
          }
        } else {
          cinematic.intensity = easeOut(elapsed / easeInDuration)
        }
      } else if (cinematic.phase === 'hold') {
        if (elapsed >= CINEMATIC_HOLD_MS) {
          const scrollX = scrollXRef.current

          // Look ahead for the next interesting event that is a valid focus
          let nextInterestingIdx = -1
          for (let i = cinematic.currentIndex + 1; i < cinematic.queue.length; i++) {
            if (cinematic.queue[i].action !== 'nothing' &&
                isValidCinematicFocus(cinematic.queue[i].chariotId, race, scrollX, logicalW, logicalH)) {
              nextInterestingIdx = i
              break
            }
          }

          if (nextInterestingIdx >= 0) {
            // Execute all 'nothing' events between current+1 and nextInteresting
            for (let i = cinematic.currentIndex + 1; i < nextInterestingIdx; i++) {
              const evt = cinematic.queue[i]
              const ch = race.chariots.find((c) => c.id === evt.chariotId)
              if (ch) executeSingleAction(race, ch, evt.action)
            }
            cinematic.prevFocusChariotId = cinematic.focusChariotId
            cinematic.currentIndex = nextInterestingIdx
            cinematic.focusChariotId = cinematic.queue[nextInterestingIdx].chariotId
            cinematic.phase = 'transition'
            cinematic.phaseStartTime = now
          } else {
            // No more interesting actions: execute remaining 'nothing' events
            for (let i = cinematic.currentIndex + 1; i < cinematic.queue.length; i++) {
              const evt = cinematic.queue[i]
              const ch = race.chariots.find((c) => c.id === evt.chariotId)
              if (ch) executeSingleAction(race, ch, evt.action)
            }
            cinematic.currentIndex = cinematic.queue.length - 1
            cinematic.phase = 'ease-out'
            cinematic.phaseStartTime = now
          }
        }
        cinematic.intensity = 1
      } else if (cinematic.phase === 'attack-bursts') {
        cinematic.intensity = 1
        if (!cinematic.attackAnimation) {
          // Should not happen, but recover gracefully
          cinematic.phase = 'hold'
          cinematic.phaseStartTime = now
        } else {
          const burstElapsed = now - cinematic.attackAnimation.burstStartTime
          if (burstElapsed >= ATTACK_BURST_DURATION_MS) {
            // Move to next burst
            cinematic.attackAnimation.burstIndex++
            if (cinematic.attackAnimation.burstIndex >= ATTACK_BURST_COUNT) {
              // All bursts done: apply result, then animate chariots back to lanes before easing out
              const attackData = cinematic.attackAnimation.attackData
              const attacker = race.chariots.find((c) => c.id === attackData.attackerId)
              const defender = race.chariots.find((c) => c.id === attackData.defenderId)
              const attackerLane = attacker?.lane ?? 0
              const defenderLane = defender?.lane ?? 0
              const midLane = (attackerLane + defenderLane) / 2
              // Visual pull during bursts uses pullStrength=0.6, so visual lanes were:
              const pullStrength = 0.6
              const visualAttackerLane = attackerLane + (midLane - attackerLane) * pullStrength
              const visualDefenderLane = defenderLane + (midLane - defenderLane) * pullStrength

              applyDeferredAttackResult(race, {
                attackerId: attackData.attackerId,
                defenderId: attackData.defenderId,
                attackerWins: attackData.attackerWins,
                attackerLane,
                defenderLane,
                margin: attackData.margin,
              })

              // Synthetic prev: chariots at their visual pulled lanes so return animates smoothly
              const finalSnap = takeSnapshot()
              const syntheticPrev = new Map<string, ChariotSnapshot>()
              if (finalSnap) {
                for (const [id, snap] of finalSnap) {
                  if (id === attackData.attackerId) {
                    syntheticPrev.set(id, { ...snap, lane: visualAttackerLane })
                  } else if (id === attackData.defenderId) {
                    syntheticPrev.set(id, { ...snap, lane: visualDefenderLane })
                  } else {
                    syntheticPrev.set(id, { ...snap })
                  }
                }
              }
              prevSnapshotsRef.current = syntheticPrev
              currSnapshotsRef.current = finalSnap ?? currSnapshotsRef.current
              lastTickTimeRef.current = now
              cinematic.attackAnimation = undefined
              cinematic.phase = 'attack-return'
              cinematic.phaseStartTime = now
              onTick()
            } else {
              // Start next burst with new random rotation
              cinematic.attackAnimation.burstStartTime = now
              cinematic.attackAnimation.burstRotation = Math.random() * Math.PI * 2
            }
          }
        }
      } else if (cinematic.phase === 'attack-return') {
        cinematic.intensity = 1
        const returnElapsed = now - cinematic.phaseStartTime
        if (returnElapsed >= ATTACK_RETURN_DURATION_MS) {
          // Chariots have animated back; execute remaining events and ease out
          prevSnapshotsRef.current = currSnapshotsRef.current
          const scrollX = scrollXRef.current
          let nextInterestingIdx = -1
          for (let i = cinematic.currentIndex + 1; i < cinematic.queue.length; i++) {
            if (cinematic.queue[i].action !== 'nothing' &&
                isValidCinematicFocus(cinematic.queue[i].chariotId, race, scrollX, logicalW, logicalH)) {
              nextInterestingIdx = i
              break
            }
          }
          if (nextInterestingIdx >= 0) {
            for (let i = cinematic.currentIndex + 1; i < nextInterestingIdx; i++) {
              const evt = cinematic.queue[i]
              const chariot = race.chariots.find((c) => c.id === evt.chariotId)
              if (chariot) executeSingleAction(race, chariot, evt.action)
            }
            cinematic.prevFocusChariotId = cinematic.focusChariotId
            cinematic.currentIndex = nextInterestingIdx
            cinematic.focusChariotId = cinematic.queue[nextInterestingIdx].chariotId
            cinematic.phase = 'transition'
            cinematic.phaseStartTime = now
          } else {
            for (let i = cinematic.currentIndex + 1; i < cinematic.queue.length; i++) {
              const evt = cinematic.queue[i]
              const chariot = race.chariots.find((c) => c.id === evt.chariotId)
              if (chariot) executeSingleAction(race, chariot, evt.action)
            }
            cinematic.currentIndex = cinematic.queue.length - 1
            cinematic.phase = 'ease-out'
            cinematic.phaseStartTime = now
          }
        }
      } else if (cinematic.phase === 'transition') {
        cinematic.intensity = 1
        if (elapsed >= CINEMATIC_TRANSITION_MS) {
          cinematic.prevFocusChariotId = undefined
          const evt = cinematic.queue[cinematic.currentIndex]
          const chariot = race.chariots.find((c) => c.id === evt.chariotId)
          if (chariot) {
            const isLaneChange = evt.action === 'switch_left' || evt.action === 'switch_right'
            if (isLaneChange) {
              // Lane change already in doTick snapshots; don't reset interpolation
            } else {
              const prevSnap = takeSnapshot()
              if (prevSnap) prevSnapshotsRef.current = prevSnap
              executeSingleAction(race, chariot, evt.action)
              const newSnap = takeSnapshot()
              if (newSnap) currSnapshotsRef.current = newSnap
              lastTickTimeRef.current = now
            }
          }
          cinematic.phase = 'hold'
          cinematic.phaseStartTime = now
          onTick()
        }
      } else if (cinematic.phase === 'ease-out') {
        if (elapsed >= CINEMATIC_EASE_OUT_MS) {
          cinematic.active = false
          cinematic.intensity = 0
          cinematic.lastEndTime = now
          if (preCinematicScrollXRef.current != null) {
            scrollXRef.current = preCinematicScrollXRef.current
            preCinematicScrollXRef.current = null
          }
          race.currentTick++
          onTick()
          resumeTickInterval()
        } else {
          cinematic.intensity = 1 - easeOut(elapsed / CINEMATIC_EASE_OUT_MS)
        }
      }
    }

    // --- Visual effects: drain pending, prune expired, compute transforms ---
    if (race.pendingVisualEffects.length > 0) {
      for (const event of race.pendingVisualEffects) {
        activeEffectsRef.current.push(createActiveEffect(event, now))
      }
      race.pendingVisualEffects.length = 0
    }
    activeEffectsRef.current = activeEffectsRef.current.filter((e) =>
      isEffectActive(e, now)
    )

    // --- Chariot icons: drain pending, process, build map ---
    if (race.pendingChariotIcons.length > 0) {
      const tickIntervalMs = fastForward ? TICK_INTERVAL_FAST_MS : TICK_INTERVAL_MS
      processPendingIcons(race.pendingChariotIcons, now, tickIntervalMs)
      race.pendingChariotIcons.length = 0
    }
    const chariotIcons = new Map<string, { iconType: ChariotIconType; flicker: boolean }>()
    for (const c of race.chariots) {
      if (c.destroyed) continue
      const active = getActiveIcon(c.id, now)
      if (active) {
        chariotIcons.set(c.id, active)
      }
    }
    pruneAllExpiredIcons(
      race.chariots.filter((c) => !c.destroyed).map((c) => c.id),
      now
    )

    if (race.pendingDurabilityBars.length > 0) {
      activeDurabilityBarsRef.current = processPendingDurabilityBars(
        race.pendingDurabilityBars,
        activeDurabilityBarsRef.current,
        now
      )
      race.pendingDurabilityBars.length = 0
    }
    activeDurabilityBarsRef.current = activeDurabilityBarsRef.current.filter((b) =>
      isDurabilityBarActive(b, now)
    )
    const durabilityBars = getDurabilityBarDrawStates(activeDurabilityBarsRef.current, now)

    const chariotTransforms = new Map<string, ChariotVisualTransform>()
    for (const effect of activeEffectsRef.current) {
      const transform = computeTransform(effect, now)
      const existing = chariotTransforms.get(effect.chariotId)
      if (existing) {
        existing.laneOffset += transform.laneOffset
        existing.yOffset += transform.yOffset
        existing.rotation += transform.rotation
      } else {
        chariotTransforms.set(effect.chariotId, { ...transform })
      }
    }

    const elapsed = now - lastTickTimeRef.current
    // During attack bursts, freeze time (t=0). During attack-return, use return duration for interpolation.
    const isAttackBursts = cinematic.phase === 'attack-bursts'
    let t: number
    if (!running || isAttackBursts) {
      t = 0
    } else if (cinematic.phase === 'attack-return') {
      t = Math.min(1, elapsed / ATTACK_RETURN_DURATION_MS)
    } else {
      t = Math.min(1, elapsed / TICK_INTERVAL_MS)
    }

    const positions = new Map<string, { x: number; lane: number }>()
    const unitsToPixels = logicalW / 1000

    for (const c of race.chariots) {
      if (c.destroyed) continue

      const prev = prevSnapshotsRef.current.get(c.id)
      const curr = currSnapshotsRef.current.get(c.id)

      let interpX: number
      let interpLane: number

      if (prev && curr && running) {
        const prevAbsPos = prev.section * SECTION_LENGTH + prev.position
        const currAbsPos = curr.section * SECTION_LENGTH + curr.position
        interpX = (prevAbsPos + (currAbsPos - prevAbsPos) * t) * unitsToPixels
        const targetLane = curr.lane
        const startLane = prev.lane
        interpLane = startLane + (targetLane - startLane) * t
        visualLaneRef.current.set(c.id, interpLane)
      } else {
        interpX = (c.section * SECTION_LENGTH + c.position) * unitsToPixels
        interpLane = c.lane
        visualLaneRef.current.set(c.id, c.lane)
      }

      positions.set(c.id, { x: interpX, lane: interpLane })
    }

    // During attack bursts, move attacker and defender vertically toward each other's lanes
    if (cinematic.attackAnimation) {
      const attackData = cinematic.attackAnimation.attackData
      const attackerPos = positions.get(attackData.attackerId)
      const defenderPos = positions.get(attackData.defenderId)
      if (attackerPos && defenderPos) {
        const midLane = (attackerPos.lane + defenderPos.lane) / 2
        const pullStrength = 0.6
        attackerPos.lane = attackerPos.lane + (midLane - attackerPos.lane) * pullStrength
        defenderPos.lane = defenderPos.lane + (midLane - defenderPos.lane) * pullStrength
      }
    }

    const cinematicParams =
      cinematic.active && cinematic.intensity > 0
        ? {
            intensity: cinematic.intensity,
            focusChariotId: cinematic.focusChariotId,
            zoomLevel: 1.0 + 0.3 * cinematic.intensity,
            prevFocusChariotId: cinematic.prevFocusChariotId,
            transitionProgress:
              cinematic.phase === 'transition'
                ? easeOut(Math.min(1, (now - cinematic.phaseStartTime) / CINEMATIC_TRANSITION_MS))
                : undefined,
          }
        : undefined

    // Compute scrollX: pin leader at 80%, or lock at end when leader reached 100%
    const leaderThreshold = logicalW * 0.8
    const raceWorldPx = SECTION_COUNT * SECTION_LENGTH * (logicalW / 1000)
    const extraTilesOverflowPx = 2 * (raceWorldPx / 16)
    const maxScrollX = raceWorldPx + extraTilesOverflowPx - logicalW

    if (!race.finished) {
      if (race.leaderReachedEnd) {
        // Lock camera at current view — leader stays at 80%, chariots move off right
        // Do not update scrollX; freeze the scene as-is
      } else {
        // Normal: follow leader at 80%
        const aliveChariots = race.chariots.filter((c) => !c.destroyed)
        const leaderWorldPx = aliveChariots.reduce<number | null>((best, c) => {
          const pos = positions.get(c.id)
          if (!pos) return best
          if (best === null || pos.x > best) return pos.x
          return best
        }, null as number | null)
        if (leaderWorldPx != null) {
          const leaderScreenX = leaderWorldPx - scrollXRef.current
          if (leaderScreenX >= leaderThreshold) {
            const newScrollX = leaderWorldPx - leaderThreshold
            scrollXRef.current = Math.max(scrollXRef.current, newScrollX, 0)
          }
        }
      }
    }

    if (cinematicParams && cinematicParams.intensity > 0) {
      const focusPos = positions.get(cinematicParams.focusChariotId)
      if (focusPos) {
        const focusScreenX = focusPos.x - scrollXRef.current
        const focusPin = logicalW * 0.5
        if (focusScreenX > logicalW * 0.8) {
          const newScrollX = focusPos.x - focusPin
          scrollXRef.current = Math.max(scrollXRef.current, newScrollX, 0)
        }
      }
    }

    // Clamp scrollX to race end (with 2 extra tiles overflow)
    scrollXRef.current = Math.min(scrollXRef.current, Math.max(0, maxScrollX))

    ctx.save()
    ctx.scale(dpr, dpr)
    draw({
      ctx,
      race,
      chariotPositions: positions,
      animationFrame: animationFrameRef.current,
      canvasWidth: logicalW,
      canvasHeight: logicalH,
      scrollX: scrollXRef.current,
      debug,
      hideChariots,
      chariotEnterProgress,
      cinematicParams,
      chariotTransforms,
      attackAnimation: cinematic.attackAnimation,
      useAttackOverlay:
        cinematic.phase === 'attack-bursts' || cinematic.phase === 'attack-return',
      hideProgressHud,
      chariotIcons,
      durabilityBars,
    })
    ctx.restore()
  }, [race, running, debug, hideChariots, chariotEnterProgress, hideProgressHud, fastForward, menuPreview, onTick, doTick, takeSnapshot, resumeTickInterval])

  useEffect(() => {
    loadSprites().catch(console.error)
  }, [])

  // Initialize snapshots only when NOT running — otherwise we'd overwrite every tick
  // (race reference changes each tick via setState) and break interpolation
  useEffect(() => {
    if (race && !running) {
      const snap = new Map<string, ChariotSnapshot>()
      for (const c of race.chariots) {
        snap.set(c.id, { position: c.position, lane: c.lane, section: c.section })
        visualLaneRef.current.set(c.id, c.lane)
      }
      prevSnapshotsRef.current = snap
      currSnapshotsRef.current = new Map(snap)
      lastTickTimeRef.current = performance.now()
      // Only reset scroll when starting a fresh race (not when race just finished)
      if (race.currentTick === 0) {
        scrollXRef.current = 0
        preCinematicScrollXRef.current = null
      }
      // Reset menu preview state when entering menu preview
      if (menuPreview) {
        menuScrollXRef.current = 0
        menuChariotInitializedRef.current = false
      }
    }
  }, [race, running, menuPreview])

  useEffect(() => {
    if (!running || !race) {
      hasInitialTickRef.current = false
      return
    }

    if (!hasInitialTickRef.current) {
      hasInitialTickRef.current = true
      doTickRef.current()
    }
    const intervalMs = fastForward ? TICK_INTERVAL_FAST_MS : TICK_INTERVAL_MS
    tickIntervalRef.current = setInterval(() => doTickRef.current(), intervalMs)

    let rafId: number
    const loop = () => {
      animationFrameRef.current++
      renderFrame()
      rafId = requestAnimationFrame(loop)
    }
    rafId = requestAnimationFrame(loop)

    return () => {
      if (tickIntervalRef.current) {
        clearInterval(tickIntervalRef.current)
        tickIntervalRef.current = null
      }
      cancelAnimationFrame(rafId)
    }
  }, [running, race, fastForward, doTick, renderFrame])

  // Render idle / finished state
  useEffect(() => {
    if (race && !running) {
      let rafId: number
      const loop = () => {
        animationFrameRef.current++
        renderFrame()
        rafId = requestAnimationFrame(loop)
      }
      rafId = requestAnimationFrame(loop)
      return () => cancelAnimationFrame(rafId)
    }
  }, [race, running, renderFrame])

  return (
    <canvas
      ref={canvasRef}
      style={{
        width: '100%',
        height: '100%',
        display: 'block',
      }}
    />
  )
}
