/**
 * Top-level app: manages game state (idle / racing / finished).
 */

import { useState, useCallback } from 'react'
import { createRace, runTick } from './game/race'
import type { Race } from './game/types'
import { StartScreen } from './ui/StartScreen'
import { WinnerScreen } from './ui/WinnerScreen'
import { RaceCanvas } from './renderer/RaceCanvas'

type GamePhase = 'idle' | 'racing' | 'finished'

function App() {
  const [phase, setPhase] = useState<GamePhase>('idle')
  const [race, setRace] = useState<Race | null>(() => createRace())

  const handleStart = useCallback(() => {
    setPhase('racing')
  }, [])

  const handleTick = useCallback(() => {
    setRace((r) => {
      if (!r || r.finished) return r
      runTick(r)
      if (r.finished) {
        setPhase('finished')
      }
      return { ...r }
    })
  }, [])

  return (
    <div
      style={{
        width: '100vw',
        height: '100vh',
        display: 'flex',
        flexDirection: 'column',
        background: '#2a1810',
      }}
    >
      {phase === 'idle' && race && (
        <>
          <StartScreen chariots={race.chariots} onStart={handleStart} />
          <div
            style={{
              flex: 1,
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <div
              style={{
                width: '90%',
                maxWidth: 900,
                height: 400,
                background: '#3d2914',
                border: '3px solid #8b6914',
                borderRadius: 8,
                overflow: 'hidden',
              }}
            >
              <RaceCanvas race={race} running={false} onTick={() => {}} />
            </div>
          </div>
        </>
      )}
      {phase === 'racing' && race && (
        <div
          style={{
            flex: 1,
            width: '100%',
            minHeight: 0,
          }}
        >
          <RaceCanvas race={race} running={true} onTick={handleTick} />
        </div>
      )}
      {phase === 'finished' && race && (
        <>
          <div
            style={{
              flex: 1,
              width: '100%',
              minHeight: 0,
            }}
          >
            <RaceCanvas race={race} running={false} onTick={() => {}} />
          </div>
          <WinnerScreen
            winner={race.winner}
            finishOrder={race.finishOrder}
          />
        </>
      )}
    </div>
  )
}

export default App
