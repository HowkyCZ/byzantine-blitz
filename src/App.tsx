/**
 * Top-level app: canvas fills the entire window.
 * Title, START, and winner are overlays on top of the canvas.
 */

import { useState, useCallback, useRef, useEffect } from 'react'

const FLICKER_TEXTURES = [
  '/assets/flickertexture1.png',
  '/assets/flickertexture2.png',
  '/assets/flickertexture3.png',
]

function randomTextureIndex() {
  return Math.floor(Math.random() * FLICKER_TEXTURES.length)
}

function FastForwardOverlay() {
  const [leftIdx, setLeftIdx] = useState(0)
  const [rightIdx, setRightIdx] = useState(0)

  useEffect(() => {
    const id = setInterval(() => {
      setLeftIdx(randomTextureIndex())
      setRightIdx(randomTextureIndex())
    }, 50)
    return () => clearInterval(id)
  }, [])

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        display: 'flex',
        pointerEvents: 'none',
        opacity: 0.1,
      }}
    >
      <img
        src={FLICKER_TEXTURES[leftIdx]}
        alt=""
        style={{
          width: '50%',
          height: '100%',
          objectFit: 'cover',
        }}
      />
      <img
        src={FLICKER_TEXTURES[rightIdx]}
        alt=""
        style={{
          width: '50%',
          height: '100%',
          objectFit: 'cover',
        }}
      />
    </div>
  )
}
import { createRace } from './game/race'
import type { Race } from './game/types'
import { SECTION_LENGTH, SECTION_COUNT } from './game/constants'
import { WinnerScreen } from './ui/WinnerScreen'
import { StartTransition } from './ui/StartTransition'
import { RaceCanvas } from './renderer/RaceCanvas'

type GamePhase = 'idle' | 'transitioning' | 'racing' | 'finished' | 'transitioningToMenu'

const DEBUG_LANES = false

const CHARIOT_ENTER_DURATION_MS = 800

function App() {
  const [phase, setPhase] = useState<GamePhase>('idle')
  const [race, setRace] = useState<Race | null>(() => createRace())
  const [chariotEnterProgress, setChariotEnterProgress] = useState(0)
  const [fastForward, setFastForward] = useState(false)
  const [transitionCovered, setTransitionCovered] = useState(false)
  const raceStartTimeRef = useRef<number | null>(null)

  useEffect(() => {
    if (phase !== 'racing') return
    raceStartTimeRef.current = performance.now()
    const raf = requestAnimationFrame(function tick() {
      const elapsed = performance.now() - (raceStartTimeRef.current ?? 0)
      const progress = Math.min(1, elapsed / CHARIOT_ENTER_DURATION_MS)
      setChariotEnterProgress(progress)
      if (progress < 1) requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(raf)
  }, [phase])

  useEffect(() => {
    if (phase === 'idle') setChariotEnterProgress(0)
  }, [phase])

  const handleStart = useCallback(() => {
    setPhase('transitioning')
    setTransitionCovered(false)
  }, [])

  const handleTransitionCovered = useCallback(() => {
    setTransitionCovered(true)
    setRace(createRace())
  }, [])

  const handleTransitionComplete = useCallback(() => {
    setPhase('racing')
    setChariotEnterProgress(0)
  }, [])

  const handleBackToMenu = useCallback(() => {
    setPhase('transitioningToMenu')
    setTransitionCovered(false)
  }, [])

  const handleTransitionToMenuCovered = useCallback(() => {
    setTransitionCovered(true)
    setRace(createRace())
  }, [])

  const handleTransitionToMenuComplete = useCallback(() => {
    setPhase('idle')
    setTransitionCovered(false)
    setFastForward(false)
  }, [])

  const handleTick = useCallback(() => {
    setRace((r) => {
      if (!r) return r
      // Race was already ticked by RaceCanvas; just sync state and handle finished
      if (r.finished) {
        setPhase('finished')
      }
      return { ...r }
    })
  }, [])

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      {/* Canvas fills entire window */}
      <RaceCanvas
        race={race}
        running={phase === 'racing'}
        onTick={handleTick}
        debug={DEBUG_LANES}
        hideChariots={phase === 'transitioning' || phase === 'transitioningToMenu'}
        chariotEnterProgress={chariotEnterProgress}
        fastForward={fastForward}
        hideProgressHud={true}
        menuPreview={
          phase === 'idle' ||
          (phase === 'transitioning' && !transitionCovered) ||
          (phase === 'transitioningToMenu' && transitionCovered)
        }
      />

      {/* Idle, transitioning (before covered), or back-transition (revealing menu): overlay behind logo/button */}
      {(phase === 'idle' ||
        (phase === 'transitioning' && !transitionCovered) ||
        (phase === 'transitioningToMenu' && transitionCovered)) && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'rgba(45, 35, 30, 0.6)',
            pointerEvents: 'none',
            zIndex: 10,
          }}
        />
      )}

      {/* Idle, transitioning (before covered), or back-transition (revealing menu): logo and START button above overlay */}
      {(phase === 'idle' ||
        (phase === 'transitioning' && !transitionCovered) ||
        (phase === 'transitioningToMenu' && transitionCovered)) && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            pointerEvents: 'none',
            zIndex: 20,
          }}
        >
          <img
            src="/assets/ByzantineBlitz.svg"
            alt="Byzantine Blitz"
            style={{
              height: 80,
              width: 'auto',
              marginBottom: 24,
            }}
          />
          <button
            onClick={handleStart}
            style={{
              pointerEvents:
                phase === 'transitioning' || phase === 'transitioningToMenu' ? 'none' : 'auto',
              fontFamily: '"ArcadeClassic", monospace',
              fontSize: 24,
              padding: '14px 48px',
              background: '#694635',
              color: '#fff',
              border: '3px solid #d4a689',
              borderRadius: 4,
              cursor: 'pointer',
              boxShadow: '4px 4px 0 rgba(0,0,0,0.5)',
            }}
          >
            START
          </button>
        </div>
      )}

      {phase === 'racing' && fastForward && <FastForwardOverlay />}

      {race && (phase === 'idle' || phase === 'racing') && (
        <div
          style={{
            position: 'absolute',
            top: 8,
            left: 30,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            pointerEvents: phase === 'racing' ? 'auto' : 'none',
          }}
        >
          <div
            style={{
              padding: '4px 10px',
              background: '#694635',
              border: '2px solid #d4a689',
              borderRadius: 4,
              fontFamily: '"ArcadeClassic", monospace',
              fontSize: 14,
              color: '#fff',
              WebkitFontSmoothing: 'none',
              MozOsxFontSmoothing: 'unset',
            }}
          >
            {phase === 'idle'
              ? '0%'
              : (() => {
                  const leader = race.chariots
                    .filter((c) => !c.destroyed)
                    .reduce<{ absPos: number } | null>((best, c) => {
                      const absPos = c.section * SECTION_LENGTH + c.position
                      if (!best || absPos > best.absPos) return { absPos }
                      return best
                    }, null)
                  const totalUnits = SECTION_COUNT * SECTION_LENGTH
                  const pct = leader ? Math.min(100, Math.floor((leader.absPos / totalUnits) * 100)) : 0
                  return `${pct}%`
                })()}
          </div>
          {phase === 'racing' && (
            <img
              src={fastForward ? '/assets/ff-active.png' : '/assets/ff-inactive.png'}
              alt={fastForward ? 'Normal speed' : 'Fast forward'}
              title={fastForward ? 'Normal speed' : 'Fast forward'}
              onClick={() => setFastForward((ff) => !ff)}
              style={{
                width: 24,
                height: 24,
                cursor: 'pointer',
              }}
            />
          )}
        </div>
      )}

      {phase === 'transitioning' && (
        <StartTransition
          direction="start"
          onComplete={handleTransitionComplete}
          onCovered={handleTransitionCovered}
        />
      )}

      {phase === 'transitioningToMenu' && (
        <StartTransition
          direction="back"
          onComplete={handleTransitionToMenuComplete}
          onCovered={handleTransitionToMenuCovered}
        />
      )}

      {(phase === 'finished' || (phase === 'transitioningToMenu' && !transitionCovered)) && race && (
        <WinnerScreen
          winner={race.winner}
          finishOrder={race.finishOrder}
          onBackToMenu={handleBackToMenu}
        />
      )}
    </div>
  )
}

export default App
