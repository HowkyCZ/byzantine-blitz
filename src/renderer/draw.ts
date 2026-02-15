/**
 * Canvas 2D drawing: background tiles fill entire canvas,
 * lanes mapped to positions within the tile artwork.
 *
 * The tile artwork contains stands at the top (~30%) and 6 racing lanes below.
 * Lane positions are measured as fractions of the rendered tile height.
 */

import type { Race, Barrier, Powerup, AttackAnimationState, ChariotIconType } from '../game/types'
import type { ChariotVisualTransform } from './effects'
import type { DurabilityBarDrawState } from './durabilityBars'
import { getChariotFrame, getBackgroundTile, getBarrierSprite, getPowerupSprite, getCinematicOverlay, getAttackOverlay, getDustCloud, getTileOverlay, getChariotIcon } from './sprites'
import { SECTION_LENGTH, SECTION_COUNT } from '../game/constants'

export interface CinematicDrawParams {
  intensity: number
  focusChariotId: string
  zoomLevel: number
  /** During transition: the chariot we're panning away from. */
  prevFocusChariotId?: string
  /** 0..1 progress from prevFocus to focusChariot (eased). */
  transitionProgress?: number
}

export interface DrawParams {
  ctx: CanvasRenderingContext2D
  race: Race
  chariotPositions: Map<string, { x: number; lane: number }>
  animationFrame: number
  canvasWidth: number
  canvasHeight: number
  /** Pixel offset of the camera in world space (0 = static, >0 = scrolling). */
  scrollX: number
  debug?: boolean
  /** When true, chariots are hidden (idle screen). */
  hideChariots?: boolean
  /** 0..1 progress of chariots running onto track (0 = off-screen left, 1 = at position). */
  chariotEnterProgress?: number
  /** Cinematic bullet-time effect params. */
  cinematicParams?: CinematicDrawParams
  /** Per-chariot visual transforms (rotation, y-offset, lane offset) from active effects. */
  chariotTransforms?: Map<string, ChariotVisualTransform>
  /** Attack animation state (for dust cloud bursts). */
  attackAnimation?: AttackAnimationState
  /** Use attack overlay (red) instead of normal cinematic overlay. True during attack-bursts and attack-return. */
  useAttackOverlay?: boolean
  /** When true, the progress HUD is not drawn (HTML overlay used instead). */
  hideProgressHud?: boolean
  /** Per-chariot status icons to draw in top-left corner. */
  chariotIcons?: Map<string, { iconType: ChariotIconType; flicker: boolean }>
  /** Per-chariot durability bars (shown when damage is taken). */
  durabilityBars?: Map<string, DurabilityBarDrawState>
  /** When true, menu preview mode: no barriers, powerups, icons, or durability bars. */
  menuPreview?: boolean
}

/** Compute total world pixels for the tile strip (for menu preview looping). */
export function getTotalWorldPx(
  tileSequence: number[],
  canvasWidth: number,
  canvasHeight: number
): number {
  if (!tileSequence.length) return SECTION_COUNT * SECTION_LENGTH * (canvasWidth / SECTION_LENGTH)
  const tileWidths: number[] = []
  for (let i = 0; i < tileSequence.length; i++) {
    const tile = getBackgroundTile(tileSequence[i])
    const natW = (tile.width / tile.height) * canvasHeight
    tileWidths.push(natW)
  }
  const totalStripPx = tileWidths.reduce((a, b) => a + b, 0)
  const avgTileWidth = totalStripPx / tileSequence.length
  const raceWorldPx = SECTION_COUNT * SECTION_LENGTH * (canvasWidth / SECTION_LENGTH)
  return raceWorldPx + 2 * avgTileWidth
}

// Lane mapping: the tiles have stands at top ~30%, then 6 equal lanes fill the rest.
// These are the Y center of each lane as a fraction of the total tile/canvas height.
const TRACK_START = 0.30 // where the track lanes begin (below stands)
const LANE_HEIGHT_FRAC = (1.0 - TRACK_START) / 6 // ~0.1167 per lane

function getLaneCenterY(lane: number, canvasHeight: number): number {
  return (TRACK_START + LANE_HEIGHT_FRAC * (lane + 0.5)) * canvasHeight
}

function getLaneTopY(lane: number, canvasHeight: number): number {
  return (TRACK_START + LANE_HEIGHT_FRAC * lane) * canvasHeight
}

function getLaneHeight(canvasHeight: number): number {
  return LANE_HEIGHT_FRAC * canvasHeight
}

const BARRIER_SIZE_FRAC = 0.9
const CINEMATIC_FOCUS_MARGIN_PX = 20
const TILE_OVERLAP_PX = 1

export function draw(params: DrawParams): void {
  const {
    ctx,
    race,
    chariotPositions,
    animationFrame,
    canvasWidth,
    canvasHeight,
    scrollX,
    debug,
    hideChariots = false,
    chariotEnterProgress = 1,
    cinematicParams,
    chariotTransforms,
    attackAnimation,
    useAttackOverlay = false,
    hideProgressHud = false,
    chariotIcons,
    durabilityBars,
    menuPreview = false,
  } = params

  ctx.imageSmoothingEnabled = false

  const unitsToPixels = canvasWidth / SECTION_LENGTH
  const raceWorldPx = SECTION_COUNT * SECTION_LENGTH * unitsToPixels
  const laneH = getLaneHeight(canvasHeight)

  const enterOffsetPx = 120
  const chariotXOffset = hideChariots ? enterOffsetPx : (1 - chariotEnterProgress) * enterOffsetPx
  const zoomLevel = cinematicParams?.zoomLevel ?? 1
  const focusPos = cinematicParams ? chariotPositions.get(cinematicParams.focusChariotId) : undefined
  const chariotHeight = laneH * 1.365 // 1.3 * 1.05 for 5% size increase
  const chariotWidth = chariotHeight * (1440 / 810)
  const focusScreenX = focusPos ? focusPos.x - scrollX : 0
  const focusFullyOnScreen =
    focusScreenX >= CINEMATIC_FOCUS_MARGIN_PX &&
    focusScreenX <= canvasWidth - chariotWidth - CINEMATIC_FOCUS_MARGIN_PX
  const applyZoom = zoomLevel > 1 && focusPos && focusFullyOnScreen

  if (applyZoom) {
    let fx = focusScreenX - chariotXOffset
    let fy = getLaneCenterY(focusPos!.lane, canvasHeight)

    // Smooth camera pan during transition between chariots
    const cp = cinematicParams!
    if (
      cp.prevFocusChariotId &&
      cp.transitionProgress != null &&
      cp.transitionProgress < 1
    ) {
      const prevPos = chariotPositions.get(cp.prevFocusChariotId)
      if (prevPos) {
        const prevScreenX = prevPos.x - scrollX
        const prevFx = prevScreenX - chariotXOffset
        const prevFy = getLaneCenterY(prevPos.lane, canvasHeight)
        const t = cp.transitionProgress
        fx = prevFx + (fx - prevFx) * t
        fy = prevFy + (fy - prevFy) * t
      }
    }

    ctx.save()
    ctx.translate(fx, fy)
    ctx.scale(zoomLevel, zoomLevel)
    ctx.translate(-fx, -fy)
  }

  // Clear
  ctx.fillStyle = '#5D3E33'
  ctx.fillRect(0, 0, canvasWidth, canvasHeight)

  // Draw tile strip: 18 tiles (16 race + 2 overflow), only visible ones. Map world pixels to strip.
  const tileSequence = race.tileSequence
  if (tileSequence && tileSequence.length > 0) {
    const tileWidths: number[] = []
    for (let i = 0; i < tileSequence.length; i++) {
      const tile = getBackgroundTile(tileSequence[i])
      const natW = (tile.width / tile.height) * canvasHeight
      tileWidths.push(natW)
    }
    const totalStripPx = tileWidths.reduce((a, b) => a + b, 0)
    const avgTileWidth = totalStripPx / tileSequence.length
    const totalWorldPx = raceWorldPx + 2 * avgTileWidth
    const worldPxToStripPx = totalStripPx / totalWorldPx
    const visibleStripStart = scrollX * worldPxToStripPx
    const visibleStripEnd = (scrollX + canvasWidth) * worldPxToStripPx
    const visibleStripW = visibleStripEnd - visibleStripStart

    let acc = 0
    for (let i = 0; i < tileSequence.length; i++) {
      const tile = getBackgroundTile(tileSequence[i])
      const w = tileWidths[i]
      const tileEnd = acc + w
      if (tileEnd <= visibleStripStart || acc >= visibleStripEnd) {
        acc = tileEnd
        continue
      }
      const overlapStart = Math.max(acc, visibleStripStart)
      const overlapEnd = Math.min(tileEnd + TILE_OVERLAP_PX, visibleStripEnd)
      const drawStripW = overlapEnd - overlapStart
      const drawX = ((overlapStart - visibleStripStart) / visibleStripW) * canvasWidth
      const drawW = (drawStripW / visibleStripW) * canvasWidth
      const srcX = Math.max(0, ((overlapStart - acc) / w) * tile.width)
      const srcW = Math.min((drawStripW / w) * tile.width, tile.width - srcX)
      ctx.drawImage(tile, srcX, 0, srcW, tile.height, drawX, 0, drawW, canvasHeight)
      acc = tileEnd
    }

    // Tile texture overlay — dark gritty layer over every tile
    const tileOverlay = getTileOverlay()
    if (tileOverlay && tileOverlay.complete) {
      ctx.save()
      ctx.globalAlpha = 0.25
      ctx.drawImage(tileOverlay, 0, 0, canvasWidth, canvasHeight)
      ctx.globalAlpha = 1
      ctx.restore()
    }
  }

  // Cinematic dark overlay (use attack overlay for attack animations and return phase)
  // Separate from tile overlay: normal blend, 35% opacity (unchanged)
  if (cinematicParams && cinematicParams.intensity > 0) {
    const overlay = useAttackOverlay ? getAttackOverlay() : getCinematicOverlay()
    if (overlay && overlay.complete) {
      ctx.save()
      ctx.globalAlpha = cinematicParams.intensity * 0.35
      ctx.drawImage(overlay, 0, 0, canvasWidth, canvasHeight)
      ctx.restore()
    }
  }

  // Debug lane markers
  if (debug) {
    const colors = [
      'rgba(0,255,0,0.25)',
      'rgba(255,0,0,0.25)',
      'rgba(0,255,0,0.25)',
      'rgba(255,0,0,0.25)',
      'rgba(0,255,0,0.25)',
      'rgba(255,0,0,0.25)',
    ]
    for (let lane = 0; lane < 6; lane++) {
      const top = getLaneTopY(lane, canvasHeight)
      ctx.fillStyle = colors[lane]
      ctx.fillRect(0, top, canvasWidth, laneH)
      ctx.fillStyle = '#fff'
      ctx.font = '24px "ArcadeClassic", monospace'
      ctx.fillText(`${lane + 1}`, canvasWidth / 2 - 6, top + laneH / 2 + 8)
    }
  }

  // Barriers: all sections, absolute world position minus scrollX (skip in menu preview)
  if (!menuPreview) {
  const barrierH = laneH * BARRIER_SIZE_FRAC
  const barrierVerticalOffset = laneH * 0.2 // oil: shift up, away from bottom of lane
  for (let si = 0; si < race.sections.length; si++) {
    const section = race.sections[si]
    for (const barrier of section.barriers) {
      const size = barrier.type === 'crate' ? barrierH * 1.15 : barrierH
      const absWorldPx = (si * SECTION_LENGTH + barrier.position) * unitsToPixels
      const bx = absWorldPx - scrollX
      if (bx < -size || bx > canvasWidth + size) continue
      const by =
        getLaneCenterY(barrier.lane, canvasHeight) -
        (barrier.type === 'oil' ? barrierVerticalOffset : 0)
      drawBarrier(ctx, barrier, bx, by, size)
    }
  }
  }

  // Powerups: floating with subtle bob (smaller than barriers, shifted up for bottom spacing) (skip in menu preview)
  if (!menuPreview) {
  const powerupH = laneH * BARRIER_SIZE_FRAC * 0.55
  const floatOffset = Math.sin(animationFrame * 0.05) * 4
  const powerupVerticalOffset = laneH * 0.2 // shift up, away from bottom of lane
  for (let si = 0; si < race.sections.length; si++) {
    const section = race.sections[si]
    if (!section.powerups) continue
    for (const powerup of section.powerups) {
      if (powerup.collected) continue
      const absWorldPx = (si * SECTION_LENGTH + powerup.position) * unitsToPixels
      const px = absWorldPx - scrollX
      if (px < -powerupH || px > canvasWidth + powerupH) continue
      const py = getLaneCenterY(powerup.lane, canvasHeight) + floatOffset - powerupVerticalOffset
      drawPowerup(ctx, powerup, px, py, powerupH)
    }
  }
  }

  // Chariots: 1.365× lane height, raised above lane separators. Draw any on screen.
  if (!hideChariots) {
    for (const chariot of race.chariots) {
      if (chariot.destroyed) continue

      const pos = chariotPositions.get(chariot.id)
      const worldPx = pos ? pos.x : (chariot.section * SECTION_LENGTH + chariot.position) * unitsToPixels
      const baseX = worldPx - scrollX
      const x = baseX - chariotXOffset
      if (x < -chariotWidth || x > canvasWidth + chariotWidth) continue

      // Apply visual effect transforms (lane offset, y offset, rotation)
      const vfx = chariotTransforms?.get(chariot.id)
      const vfxLaneOffset = vfx?.laneOffset ?? 0
      const vfxYOffset = vfx?.yOffset ?? 0
      const vfxRotation = vfx?.rotation ?? 0

      const lane = (pos ? pos.lane : chariot.lane) + vfxLaneOffset
      const chariotYOffset = laneH * 0.28 // higher in lane, more clearance from bottom separator
      const y = getLaneCenterY(lane, canvasHeight) - chariotYOffset + vfxYOffset

      // Skip frame 0 (idle); use frames 1-9 for run cycle
      const frameIndex = 1 + (Math.floor(animationFrame / 6) % 9)
      const img = getChariotFrame(chariot.color, frameIndex)

      if (vfxRotation !== 0) {
        // Draw with rotation around the chariot's visual center
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(vfxRotation)
        if (img && img.complete) {
          ctx.drawImage(
            img,
            0, 0, img.width, img.height,
            -chariotWidth / 2, -chariotHeight / 2,
            chariotWidth, chariotHeight
          )
        } else {
          const colorMap: Record<string, string> = {
            blue: '#2563eb', red: '#dc2626', green: '#16a34a',
            purple: '#9333ea', grey: '#6b7280', black: '#1f2937',
          }
          ctx.fillStyle = colorMap[chariot.color] ?? '#888'
          ctx.fillRect(-chariotWidth / 4, -chariotHeight / 4, chariotWidth / 2, chariotHeight / 2)
        }
        ctx.restore()
      } else if (img && img.complete) {
        ctx.drawImage(
          img,
          0, 0, img.width, img.height,
          x - chariotWidth / 2, y - chariotHeight / 2,
          chariotWidth, chariotHeight
        )
      } else {
        const colorMap: Record<string, string> = {
          blue: '#2563eb', red: '#dc2626', green: '#16a34a',
          purple: '#9333ea', grey: '#6b7280', black: '#1f2937',
        }
        ctx.fillStyle = colorMap[chariot.color] ?? '#888'
        ctx.fillRect(x - chariotWidth / 4, y - chariotHeight / 4, chariotWidth / 2, chariotHeight / 2)
      }

      const iconInfo = chariotIcons?.get(chariot.id)
      if (iconInfo) {
        const iconImg = getChariotIcon(iconInfo.iconType)
        if (iconImg && iconImg.complete) {
          const iconSize = chariotHeight * 0.22
          const iconX = x - chariotWidth / 2 + 6
          const iconY = y - chariotHeight / 2 + 6
          ctx.drawImage(iconImg, iconX, iconY, iconSize, iconSize)
        }
      }

      const barState = durabilityBars?.get(chariot.id)
      if (barState) {
        drawDurabilityBar(ctx, barState, x, y, chariotWidth, chariotHeight)
      }
    }
  }

  // Dust cloud bursts (attack animations) — draw after chariots so cloud covers them
  if (attackAnimation) {
    const dustCloud = getDustCloud()
    if (dustCloud && dustCloud.complete) {
      const burstElapsed = performance.now() - attackAnimation.burstStartTime
      const burstProgress = Math.min(1, burstElapsed / 250)
      let scale: number
      let alpha: number
      if (burstProgress < 0.3) {
        const t = burstProgress / 0.3
        scale = 0.3 + t * 0.7
        alpha = t
      } else if (burstProgress < 0.7) {
        scale = 1.0
        alpha = 1.0
      } else {
        const t = (burstProgress - 0.7) / 0.3
        scale = 1.0 - t * 0.4
        alpha = 1.0 - t
      }

      // Compute cloud position from actual chariot visual positions (always aligned)
      const atkPos = chariotPositions.get(attackAnimation.attackData.attackerId)
      const defPos = chariotPositions.get(attackAnimation.attackData.defenderId)
      let screenX: number
      let screenY: number
      if (atkPos && defPos) {
        const midWorldX = (atkPos.x + defPos.x) / 2
        screenX = midWorldX - scrollX - chariotXOffset
        const midLane = (atkPos.lane + defPos.lane) / 2
        const chariotYOff = laneH * 0.28
        screenY = getLaneCenterY(midLane, canvasHeight) - chariotYOff
      } else {
        // Fallback to stored position
        const worldPx = attackAnimation.attackData.worldPosition * unitsToPixels
        screenX = worldPx - scrollX - chariotXOffset
        const chariotYOff = laneH * 0.28
        screenY = getLaneCenterY(attackAnimation.attackData.lane, canvasHeight) - chariotYOff
      }

      const cloudSize = laneH * 1.8 * scale
      ctx.save()
      ctx.globalAlpha = alpha * 0.9
      ctx.translate(screenX, screenY)
      ctx.rotate(attackAnimation.burstRotation)
      ctx.drawImage(dustCloud, -cloudSize / 2, -cloudSize / 2, cloudSize, cloudSize)
      ctx.restore()
    }
  }

  // HUD: distance as percentage of total race (sections are invisible)
  if (!hideProgressHud) {
    const hudLeft = 30
    const hudTop = 8
    const hudPadding = 10
    const leader = race.chariots
      .filter((c) => !c.destroyed)
      .reduce<{ absPos: number } | null>((best, c) => {
        const absPos = c.section * SECTION_LENGTH + c.position
        if (!best || absPos > best.absPos) return { absPos }
        return best
      }, null)
    const totalUnits = SECTION_COUNT * SECTION_LENGTH
    const pct = leader ? Math.min(100, Math.floor((leader.absPos / totalUnits) * 100)) : 0
    const hudText = `${pct}%`
    ctx.font = '14px "ArcadeClassic", monospace'
    const hudWidth = ctx.measureText(hudText).width + hudPadding * 2
    const hudHeight = 24

    ctx.fillStyle = '#694635'
    ctx.fillRect(hudLeft, hudTop, hudWidth, hudHeight)
    ctx.strokeStyle = '#d4a689'
    ctx.lineWidth = 2
    ctx.strokeRect(hudLeft, hudTop, hudWidth, hudHeight)
    ctx.fillStyle = '#fff'
    ctx.fillText(hudText, hudLeft + hudPadding, hudTop + 17)
  }

  // Cinematic vignette (edge darkening)
  if (cinematicParams && cinematicParams.intensity > 0) {
    const cx = canvasWidth / 2
    const cy = canvasHeight / 2
    const r = Math.max(canvasWidth, canvasHeight) * 0.7
    const grad = ctx.createRadialGradient(cx, cy, r * 0.3, cx, cy, r)
    grad.addColorStop(0, 'rgba(0,0,0,0)')
    grad.addColorStop(1, `rgba(0,0,0,${0.6 * cinematicParams.intensity})`)
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, canvasWidth, canvasHeight)
  }

  if (applyZoom) {
    ctx.restore()
  }
}

const DURABILITY_BAR_WIDTH_FRAC = 0.6
const DURABILITY_BAR_HEIGHT = 5
const DURABILITY_BAR_OFFSET = 4
const DURABILITY_BAR_FILL = '#7A2E2E'

function drawDurabilityBar(
  ctx: CanvasRenderingContext2D,
  bar: DurabilityBarDrawState,
  chariotX: number,
  chariotY: number,
  chariotWidth: number,
  chariotHeight: number
): void {
  const barWidth = chariotWidth * DURABILITY_BAR_WIDTH_FRAC
  const left = chariotX - barWidth / 2
  const top = chariotY - chariotHeight / 2 - DURABILITY_BAR_HEIGHT - DURABILITY_BAR_OFFSET

  const { maxDurability, durabilityBefore, durabilityAfter, phase, phaseProgress } = bar

  ctx.save()

  if (phase === 'disappear') {
    ctx.globalAlpha = 1 - phaseProgress
  }

  ctx.fillStyle = '#fff'
  ctx.fillRect(left, top, barWidth, DURABILITY_BAR_HEIGHT)
  ctx.strokeStyle = '#fff'
  ctx.lineWidth = 1
  ctx.strokeRect(left, top, barWidth, DURABILITY_BAR_HEIGHT)

  const innerLeft = left + 1
  const innerTop = top + 1
  const innerWidth = barWidth - 2
  const innerHeight = DURABILITY_BAR_HEIGHT - 2

  if (phase === 'damageFade') {
    const isHeal = durabilityAfter > durabilityBefore
    if (isHeal) {
      const fillWidth =
        (durabilityBefore + (durabilityAfter - durabilityBefore) * phaseProgress) /
        maxDurability *
        innerWidth
      ctx.fillStyle = DURABILITY_BAR_FILL
      ctx.fillRect(innerLeft, innerTop, Math.max(0, fillWidth), innerHeight)
    } else {
      const healthyWidth = (durabilityAfter / maxDurability) * innerWidth
      const damageWidth = ((durabilityBefore - durabilityAfter) / maxDurability) * innerWidth
      ctx.fillStyle = DURABILITY_BAR_FILL
      ctx.fillRect(innerLeft, innerTop, healthyWidth, innerHeight)
      ctx.globalAlpha = 1 - phaseProgress
      ctx.fillRect(innerLeft + healthyWidth, innerTop, damageWidth, innerHeight)
    }
  } else if (phase === 'shrink') {
    const currentDurability =
      durabilityBefore + (durabilityAfter - durabilityBefore) * phaseProgress
    const fillWidth = (currentDurability / maxDurability) * innerWidth
    ctx.fillStyle = DURABILITY_BAR_FILL
    ctx.fillRect(innerLeft, innerTop, Math.max(0, fillWidth), innerHeight)
  } else {
    const fillWidth = (durabilityAfter / maxDurability) * innerWidth
    ctx.fillStyle = DURABILITY_BAR_FILL
    ctx.fillRect(innerLeft, innerTop, Math.max(0, fillWidth), innerHeight)
  }

  ctx.restore()
}

function drawBarrier(
  ctx: CanvasRenderingContext2D,
  barrier: Barrier,
  x: number,
  y: number,
  size: number
): void {
  const img = getBarrierSprite(barrier.type, !!barrier.ridden)
  if (img && img.complete) {
    const w = size * (img.width / img.height)
    ctx.drawImage(img, 0, 0, img.width, img.height, x - w / 2, y - size / 2, w, size)
  } else {
    ctx.save()
    ctx.translate(x, y)
    ctx.fillStyle = barrier.ridden ? '#4a4a4a' : '#8b4513'
    ctx.fillRect(-size / 2, -size / 2, size, size)
    ctx.restore()
  }
}

function drawPowerup(
  ctx: CanvasRenderingContext2D,
  powerup: Powerup,
  x: number,
  y: number,
  size: number
): void {
  const img = getPowerupSprite(powerup.type)
  if (img && img.complete) {
    const w = size * (img.width / img.height)
    ctx.drawImage(img, 0, 0, img.width, img.height, x - w / 2, y - size / 2, w, size)
  } else {
    const colors: Record<string, string> = {
      heal: '#22c55e',
      bull: '#b45309',
      speed: '#a855f7',
      strike: '#eab308',
    }
    ctx.save()
    ctx.translate(x, y)
    ctx.fillStyle = colors[powerup.type] ?? '#888'
    ctx.fillRect(-size / 2, -size / 2, size, size)
    ctx.restore()
  }
}
