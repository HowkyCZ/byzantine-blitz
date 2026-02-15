/**
 * Game loop: fixed tick rate for simulation, requestAnimationFrame for rendering.
 */

import { useEffect, useRef } from 'react'

const TICK_INTERVAL_MS = 250

export function useGameLoop(
  onTick: () => void,
  onFrame: (animationFrame: number) => void,
  running: boolean
): void {
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const frameRef = useRef<number | null>(null)
  const animationFrameRef = useRef(0)
  const lastTickRef = useRef(0)

  useEffect(() => {
    if (!running) return

    tickRef.current = setInterval(() => {
      onTick()
      lastTickRef.current = performance.now()
    }, TICK_INTERVAL_MS)

    const loop = () => {
      animationFrameRef.current++
      onFrame(animationFrameRef.current)
      frameRef.current = requestAnimationFrame(loop)
    }
    frameRef.current = requestAnimationFrame(loop)

    return () => {
      if (tickRef.current) {
        clearInterval(tickRef.current)
        tickRef.current = null
      }
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current)
        frameRef.current = null
      }
    }
  }, [onTick, onFrame, running])
}
