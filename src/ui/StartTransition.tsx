/**
 * Transition overlay: squares form the only overlay (no background container).
 * Fill: bottom row first, left to right, with random offset so order is not strictly linear.
 * Disappear: same order as fill for symmetric reverse.
 */

import { useState, useEffect, useRef, useMemo } from 'react'

const CELL_DELAY_MS = 8
const RANDOM_SPREAD = 0.4
const HOLD_DURATION_MS = 400

export type TransitionDirection = 'start' | 'back'

export interface StartTransitionProps {
  direction: TransitionDirection
  onComplete: () => void
  onCovered?: () => void
}

function useSquareGrid() {
  const [dimensions, setDimensions] = useState({ cols: 24, rows: 18, cellSize: 24 })
  useEffect(() => {
    const update = () => {
      const w = window.innerWidth
      const h = window.innerHeight
      const cellSize = Math.max(64, Math.floor(Math.min(w, h) / 9))
      const cols = Math.ceil(w / cellSize) + 1
      const rows = Math.ceil(h / cellSize) + 1
      setDimensions({ cols, rows, cellSize })
    }
    update()
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])
  return dimensions
}

export function StartTransition({ direction: _direction, onComplete, onCovered }: StartTransitionProps) {
  const { cols, rows, cellSize } = useSquareGrid()
  const [phase, setPhase] = useState<'filling' | 'holding' | 'sliding'>('filling')
  const [exitAnimationReady, setExitAnimationReady] = useState(false)
  const mountedRef = useRef(true)

  const orderIndices = useMemo(() => {
    const totalCells = rows * cols
    const baseOrder: number[] = []
    const randomOffsets: number[] = []
    for (let i = 0; i < totalCells; i++) {
      const row = Math.floor(i / cols)
      const col = i % cols
      const rowFromBottom = rows - 1 - row
      baseOrder[i] = rowFromBottom * cols + col
      randomOffsets[i] = (Math.random() - 0.5) * 2 * RANDOM_SPREAD * totalCells
    }
    const withEffective = baseOrder.map((base, i) => ({ base, effective: base + randomOffsets[i], i }))
    withEffective.sort((a, b) => a.effective - b.effective)
    const orderIndex = new Array(totalCells)
    withEffective.forEach((item, idx) => {
      orderIndex[item.i] = idx
    })
    return orderIndex
  }, [rows, cols])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  // Squares fill, then hold; call onCovered when fully covered
  useEffect(() => {
    const totalCells = rows * cols
    const fillDuration = totalCells * CELL_DELAY_MS + 400
    const t = setTimeout(() => {
      if (mountedRef.current) {
        setPhase('holding')
        onCovered?.()
      }
    }, fillDuration)
    return () => clearTimeout(t)
  }, [rows, cols, onCovered])

  // Hold -> sliding (squares disappear)
  useEffect(() => {
    if (phase !== 'holding') return
    const t = setTimeout(() => mountedRef.current && setPhase('sliding'), HOLD_DURATION_MS)
    return () => clearTimeout(t)
  }, [phase])

  // Force exit animation restart: clear animation for one frame, then re-apply
  useEffect(() => {
    if (phase !== 'sliding') {
      setExitAnimationReady(false)
      return
    }
    setExitAnimationReady(false)
    const id = requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (mountedRef.current) setExitAnimationReady(true)
      })
    })
    return () => cancelAnimationFrame(id)
  }, [phase])

  const totalCells = rows * cols
  const slideOutDuration = totalCells * CELL_DELAY_MS + 400

  useEffect(() => {
    if (phase !== 'sliding') return
    const t = setTimeout(() => {
      if (mountedRef.current) onComplete()
    }, slideOutDuration)
    return () => clearTimeout(t)
  }, [phase, slideOutDuration, onComplete])

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        overflow: 'hidden',
        pointerEvents: 'auto',
      }}
    >
      {/* No background - only the squares form the overlay */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'grid',
          gridTemplateColumns: `repeat(${cols}, ${cellSize}px)`,
          gridTemplateRows: `repeat(${rows}, ${cellSize}px)`,
          gap: 0,
          background: 'transparent',
          overflow: 'hidden',
        }}
      >
        {Array.from({ length: rows * cols }, (_, i) => {
          const orderIdx = orderIndices[i]
          const fillDelay = orderIdx * CELL_DELAY_MS
          const disappearDelay = orderIdx * CELL_DELAY_MS
          return (
            <div
              key={i}
              style={{
                overflow: 'hidden',
                width: cellSize,
                height: cellSize,
              }}
            >
              <div
                style={{
                  background: '#694635',
                  width: '100%',
                  height: '100%',
                  opacity: phase === 'sliding' && !exitAnimationReady ? 1 : undefined,
                  animation:
                    phase === 'filling' || phase === 'holding'
                      ? 'squarePopIn 0.01s step-end forwards'
                      : phase === 'sliding' && exitAnimationReady
                        ? 'squarePopOut 0.01s step-end forwards'
                        : 'none',
                  animationDelay:
                    phase === 'filling' || phase === 'holding'
                      ? `${fillDelay}ms`
                      : phase === 'sliding' && exitAnimationReady
                        ? `${disappearDelay}ms`
                        : undefined,
                  animationFillMode: 'both',
                }}
              />
            </div>
          )
        })}
      </div>
      <style>{`
        @keyframes squarePopIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes squarePopOut {
          from { opacity: 1; }
          to { opacity: 0; }
        }
      `}</style>
    </div>
  )
}
