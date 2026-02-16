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
import { createRaceFromPool, pickRaceLineup } from './game/race'
import type { Race } from './game/types'
import type { GameSave } from './game/types'
import { SECTION_LENGTH, SECTION_COUNT, SOLIDI_REWARD_1ST, SOLIDI_REWARD_2ND, SOLIDI_REWARD_3RD } from './game/constants'
import { loadSave, saveGame } from './game/save'
import { applyRaceRewardsToChariots } from './game/upgrades'
import { WinnerScreen } from './ui/WinnerScreen'
import { PlayersScreen } from './ui/PlayersScreen'
import { LeaderboardScreen } from './ui/LeaderboardScreen'
import { StartTransition } from './ui/StartTransition'
import { RaceCanvas } from './renderer/RaceCanvas'

type GamePhase =
  | 'idle'
  | 'players'
  | 'leaderboard'
  | 'transitioning'
  | 'transitioningToPlayers'
  | 'transitioningFromPlayers'
  | 'racing'
  | 'finished'
  | 'transitioningToMenu'

const DEBUG_LANES = false

const CHARIOT_ENTER_DURATION_MS = 800

function App() {
  const [phase, setPhase] = useState<GamePhase>('idle')
  const [save, setSave] = useState<GameSave>(loadSave)
  const [race, setRace] = useState<Race | null>(null)
  const [chariotEnterProgress, setChariotEnterProgress] = useState(0)
  const [fastForward, setFastForward] = useState(false)
  const [transitionCovered, setTransitionCovered] = useState(false)
  const raceStartTimeRef = useRef<number | null>(null)
  const saveRef = useRef(save)
  saveRef.current = save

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

  useEffect(() => {
    if (race === null && save.chariots.length > 0) {
      setRace(createRaceFromPool(save.chariots))
    }
  }, [race, save.chariots])

  const handleStart = useCallback(() => {
    setPhase('transitioning')
    setTransitionCovered(false)
  }, [])

  const handleTransitionCovered = useCallback(() => {
    setTransitionCovered(true)
    const s = saveRef.current
    const lineup = pickRaceLineup(s.chariots)
    setRace(createRaceFromPool(s.chariots, lineup))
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
    const s = saveRef.current
    setRace(createRaceFromPool(s.chariots))
  }, [])

  const handleTransitionToMenuComplete = useCallback(() => {
    setPhase('idle')
    setTransitionCovered(false)
    setFastForward(false)
  }, [])

  const handlePlayers = useCallback(() => {
    setPhase('transitioningToPlayers')
    setTransitionCovered(false)
  }, [])

  const handleTransitionToPlayersCovered = useCallback(() => {
    setTransitionCovered(true)
  }, [])

  const handleTransitionToPlayersComplete = useCallback(() => {
    setPhase('players')
  }, [])

  const handlePlayersBack = useCallback(() => {
    setPhase('transitioningFromPlayers')
    setTransitionCovered(false)
  }, [])

  const handleTransitionFromPlayersCovered = useCallback(() => {
    setTransitionCovered(true)
  }, [])

  const handleTransitionFromPlayersComplete = useCallback(() => {
    setPhase('idle')
    setTransitionCovered(false)
    saveGame(saveRef.current)
  }, [])

  const handleTick = useCallback(() => {
    setRace((r) => {
      if (!r) return r
      if (r.finished) {
        setPhase('finished')
        setSave((s) => {
          const next = JSON.parse(JSON.stringify(s)) as GameSave
          const playerId = s.playerChariotId
          const finishOrder = r.finishOrder
          for (let i = 0; i < finishOrder.length; i++) {
            const chariot = finishOrder[i]
            const def = next.chariots.find((d) => d.id === chariot.id)
            if (def) {
              def.races++
              if (i === 0) def.wins++
            }
          }
          if (finishOrder.length > 0) {
            const playerPlace = finishOrder.findIndex((c) => c.id === playerId)
            if (playerPlace === 0) next.solidi += SOLIDI_REWARD_1ST
            else if (playerPlace === 1) next.solidi += SOLIDI_REWARD_2ND
            else if (playerPlace === 2) next.solidi += SOLIDI_REWARD_3RD
          }
          applyRaceRewardsToChariots(next, finishOrder, playerId)
          saveGame(next)
          return next
        })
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
        hideChariots={
          phase === 'transitioning' ||
          phase === 'transitioningToMenu' ||
          phase === 'transitioningToPlayers' ||
          phase === 'transitioningFromPlayers'
        }
        chariotEnterProgress={chariotEnterProgress}
        fastForward={fastForward}
        hideProgressHud={true}
        menuPreview={
          phase === 'idle' ||
          (phase === 'transitioning' && !transitionCovered) ||
          (phase === 'transitioningToMenu' && transitionCovered) ||
          (phase === 'transitioningToPlayers' && !transitionCovered) ||
          (phase === 'transitioningFromPlayers' && transitionCovered)
        }
      />

      {/* Full brown overlay only when covered - so fill animation is visible */}
      {((phase === 'transitioningToPlayers' && transitionCovered) ||
        (phase === 'transitioningFromPlayers' && transitionCovered)) && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: '#694635',
            zIndex: 50,
            pointerEvents: 'none',
          }}
        />
      )}

      {/* Overlay behind logo/button. Higher zIndex when covered during back-from-players so squares reveal menu. */}
      {(phase === 'idle' ||
        (phase === 'transitioning' && !transitionCovered) ||
        (phase === 'transitioningToMenu' && transitionCovered) ||
        (phase === 'transitioningToPlayers' && !transitionCovered) ||
        (phase === 'transitioningFromPlayers')) && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'rgba(45, 35, 30, 0.6)',
            pointerEvents: 'none',
            zIndex:
              phase === 'transitioningFromPlayers' && transitionCovered ? 60 : 10,
          }}
        />
      )}

      {/* Logo and buttons. Higher zIndex when covered during back-from-players so squares reveal menu. */}
      {(phase === 'idle' ||
        (phase === 'transitioning' && !transitionCovered) ||
        (phase === 'transitioningToMenu' && transitionCovered) ||
        (phase === 'transitioningToPlayers' && !transitionCovered) ||
        (phase === 'transitioningFromPlayers')) && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            pointerEvents: 'none',
            zIndex:
              phase === 'transitioningFromPlayers' && transitionCovered ? 70 : 20,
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
          <div style={{ display: 'flex', gap: 16, pointerEvents: 'auto' }}>
            <button
              onClick={handleStart}
              style={{
                pointerEvents:
                  phase === 'transitioning' ||
                  phase === 'transitioningToMenu' ||
                  phase === 'transitioningToPlayers' ||
                  phase === 'transitioningFromPlayers'
                    ? 'none'
                    : 'auto',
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
            <button
              onClick={handlePlayers}
              style={{
                pointerEvents:
                  phase === 'transitioning' ||
                  phase === 'transitioningToMenu' ||
                  phase === 'transitioningToPlayers' ||
                  phase === 'transitioningFromPlayers'
                    ? 'none'
                    : 'auto',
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
              Players
            </button>
          </div>
        </div>
      )}

      {phase === 'racing' && fastForward && <FastForwardOverlay />}

      {race && (phase === 'idle' || phase === 'racing') && (
        <div
          style={{
            position: 'absolute',
            top: 8,
            left: 30,
            right: 30,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            pointerEvents: phase === 'racing' ? 'auto' : 'none',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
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
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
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
            <img
              src="/assets/solidus.png"
              alt=""
              style={{ width: 20, height: 20, imageRendering: 'pixelated' }}
            />
            {save.solidi}
          </div>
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

      {phase === 'transitioningToPlayers' && (
        <StartTransition
          direction="start"
          onComplete={handleTransitionToPlayersComplete}
          onCovered={handleTransitionToPlayersCovered}
        />
      )}

      {phase === 'transitioningFromPlayers' && (
        <StartTransition
          direction="back"
          onComplete={handleTransitionFromPlayersComplete}
          onCovered={handleTransitionFromPlayersCovered}
        />
      )}

      {(phase === 'players' ||
        (phase === 'transitioningToPlayers' && transitionCovered) ||
        (phase === 'transitioningFromPlayers' && !transitionCovered)) && (
        <PlayersScreen
          save={save}
          onSave={setSave}
          onBack={handlePlayersBack}
          onLeaderboard={() => setPhase('leaderboard')}
        />
      )}

      {phase === 'leaderboard' && (
        <LeaderboardScreen save={save} onBack={() => setPhase('players')} />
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
