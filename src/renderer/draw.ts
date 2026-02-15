/**
 * Canvas 2D drawing: background, chariots, barriers, HUD.
 */

import type { Race, BarrierType } from '../game/types'
import { getChariotFrame, getBackgroundTile } from './sprites'
import { computeCamera } from './camera'
import { SECTION_LENGTH } from '../game/constants'

export interface DrawParams {
  ctx: CanvasRenderingContext2D
  race: Race
  chariotPositions: Map<string, { x: number; lane: number }>
  animationFrame: number
  canvasWidth: number
  canvasHeight: number
}

const LANE_HEIGHT_RATIO = 1 / 8
const BARRIER_SIZE = 12

function getLaneY(lane: number, canvasHeight: number): number {
  const laneHeight = canvasHeight * LANE_HEIGHT_RATIO
  const trackTop = canvasHeight * 0.1
  return trackTop + lane * laneHeight + laneHeight / 2
}

export function draw(params: DrawParams): void {
  const { ctx, race, chariotPositions, animationFrame, canvasWidth, canvasHeight } =
    params

  const camera = computeCamera(race)
  const section = race.sections[camera.sectionIndex]
  if (!section) return

  const laneHeight = canvasHeight * LANE_HEIGHT_RATIO
  const trackTop = canvasHeight * 0.1
  const trackHeight = laneHeight * 6

  const unitsToPixels = canvasWidth / SECTION_LENGTH

  ctx.fillStyle = '#3d2914'
  ctx.fillRect(0, 0, canvasWidth, canvasHeight)

  const tileOrder = section.tileOrder
  const tile1 = getBackgroundTile(0)
  const tile2 = getBackgroundTile(1)
  const tiles = tileOrder === '12' ? [tile1, tile2] : [tile2, tile1]

  const tileHeight = trackHeight
  const tile1Width = (tile1.width / tile1.height) * tileHeight
  const tile2Width = (tile2.width / tile2.height) * tileHeight
  const totalTileWidth = tile1Width + tile2Width
  const scale = canvasWidth / totalTileWidth
  const scaledTileHeight = tileHeight * scale
  const scaledTile1Width = tile1Width * scale
  const scaledTile2Width = tile2Width * scale

  ctx.drawImage(
    tiles[0],
    0,
    0,
    tile1.width,
    tile1.height,
    0,
    trackTop,
    scaledTile1Width,
    scaledTileHeight
  )
  ctx.drawImage(
    tiles[1],
    0,
    0,
    tile2.width,
    tile2.height,
    scaledTile1Width,
    trackTop,
    scaledTile2Width,
    scaledTileHeight
  )

  for (const barrier of section.barriers) {
    const bx = barrier.position * unitsToPixels
    if (bx < -BARRIER_SIZE || bx > canvasWidth + BARRIER_SIZE) continue
    const by = getLaneY(barrier.lane, canvasHeight)
    drawBarrier(ctx, barrier.type, bx, by)
  }

  const chariotHeight = laneHeight * 0.9
  const chariotWidth = chariotHeight * (1440 / 810)

  for (const chariot of race.chariots) {
    if (chariot.destroyed) continue
    if (chariot.section !== camera.sectionIndex) continue

    const pos = chariotPositions.get(chariot.id)
    const x = pos ? pos.x : chariot.position * unitsToPixels
    const lane = pos ? pos.lane : chariot.lane
    const y = getLaneY(lane, canvasHeight)

    const frameIndex = Math.floor(animationFrame / 6) % 10
    const img = getChariotFrame(chariot.color, frameIndex)
    if (img && img.complete) {
      ctx.drawImage(
        img,
        0,
        0,
        img.width,
        img.height,
        x - chariotWidth / 2,
        y - chariotHeight / 2,
        chariotWidth,
        chariotHeight
      )
    } else {
      const colorMap: Record<string, string> = {
        blue: '#2563eb',
        red: '#dc2626',
        green: '#16a34a',
        purple: '#9333ea',
        grey: '#6b7280',
        black: '#1f2937',
      }
      ctx.fillStyle = colorMap[chariot.color] ?? '#888'
      ctx.fillRect(x - chariotWidth / 4, y - chariotHeight / 4, chariotWidth / 2, chariotHeight / 2)
    }
  }

  ctx.fillStyle = 'rgba(61, 41, 20, 0.9)'
  ctx.fillRect(0, 0, canvasWidth, 28)
  ctx.strokeStyle = '#8b6914'
  ctx.lineWidth = 2
  ctx.strokeRect(0, 0, canvasWidth, 28)
  ctx.font = '16px "ArcadeClassic", monospace'
  ctx.fillStyle = '#d4a84b'
  ctx.fillText(
    `Section ${camera.sectionIndex + 1} / ${race.sections.length}`,
    12,
    20
  )
}

function drawBarrier(
  ctx: CanvasRenderingContext2D,
  type: BarrierType,
  x: number,
  y: number
): void {
  ctx.save()
  ctx.translate(x, y)
  switch (type) {
    case 'crate':
      ctx.fillStyle = '#8b4513'
      ctx.fillRect(-BARRIER_SIZE / 2, -BARRIER_SIZE / 2, BARRIER_SIZE, BARRIER_SIZE)
      ctx.strokeStyle = '#654321'
      ctx.strokeRect(-BARRIER_SIZE / 2, -BARRIER_SIZE / 2, BARRIER_SIZE, BARRIER_SIZE)
      break
    case 'oil':
      ctx.fillStyle = '#2a2a2a'
      ctx.beginPath()
      ctx.arc(0, 0, BARRIER_SIZE / 2, 0, Math.PI * 2)
      ctx.fill()
      break
    case 'spikes':
      ctx.fillStyle = '#8b0000'
      ctx.beginPath()
      ctx.moveTo(0, -BARRIER_SIZE / 2)
      ctx.lineTo(BARRIER_SIZE / 2, BARRIER_SIZE / 2)
      ctx.lineTo(-BARRIER_SIZE / 2, BARRIER_SIZE / 2)
      ctx.closePath()
      ctx.fill()
      ctx.strokeStyle = '#5c0000'
      ctx.stroke()
      break
  }
  ctx.restore()
}
