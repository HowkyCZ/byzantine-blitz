/**
 * Canvas component for rendering the race.
 */

import { useEffect, useRef, useCallback } from 'react'
import type { Race } from '../game/types'
import { loadSprites } from './sprites'
import { draw } from './draw'

export interface RaceCanvasProps {
  race: Race | null
  running: boolean
  onTick: () => void
}

export function RaceCanvas({ race, running, onTick }: RaceCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const animationFrameRef = useRef(0)

  const renderFrame = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas || !race) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const parent = canvas.parentElement
    if (parent && (canvas.width !== parent.clientWidth || canvas.height !== parent.clientHeight)) {
      canvas.width = parent.clientWidth
      canvas.height = parent.clientHeight
    }

    const positions = new Map<string, { x: number; lane: number }>()
    const unitsToPixels = canvas.width / 1000
    for (const c of race.chariots) {
      if (!c.destroyed) {
        positions.set(c.id, {
          x: c.position * unitsToPixels,
          lane: c.lane,
        })
      }
    }

    draw({
      ctx,
      race,
      chariotPositions: positions,
      animationFrame: animationFrameRef.current,
      canvasWidth: canvas.width,
      canvasHeight: canvas.height,
    })
  }, [race])

  useEffect(() => {
    loadSprites().catch(console.error)
  }, [])

  useEffect(() => {
    if (!running || !race) return

    const tickInterval = setInterval(onTick, 250)

    let rafId: number
    const loop = () => {
      animationFrameRef.current++
      renderFrame()
      rafId = requestAnimationFrame(loop)
    }
    rafId = requestAnimationFrame(loop)

    return () => {
      clearInterval(tickInterval)
      cancelAnimationFrame(rafId)
    }
  }, [running, race, onTick, renderFrame])

  useEffect(() => {
    if (race && !running) {
      renderFrame()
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
