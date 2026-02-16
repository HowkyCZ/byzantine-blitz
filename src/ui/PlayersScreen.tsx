/**
 * Players screen: 6 chariot columns, player upgrades, buy point.
 */

import { useState, useEffect, useMemo } from 'react'
import type { GameSave, ChariotDefinition, ChariotStats } from '../game/types'
import { pickRaceLineup } from '../game/race'
import { buyPoint, allocatePlayerPoint, deallocatePlayerPoint } from '../game/upgrades'

const STAT_NAMES_LEFT: (keyof ChariotStats)[] = ['speed', 'maneuver', 'reflexes']
const STAT_NAMES_RIGHT: (keyof ChariotStats)[] = ['weight', 'attack', 'tactics']

const STAT_LABELS: Record<keyof ChariotStats, string> = {
  speed: 'Speed',
  maneuver: 'Maneuver',
  reflexes: 'Reflexes',
  weight: 'Weight',
  attack: 'Attack',
  tactics: 'Tactics',
}

const COLOR_HEX: Record<string, string> = {
  blue: '#2563eb',
  red: '#dc2626',
  green: '#16a34a',
  purple: '#9333ea',
  grey: '#6b7280',
  black: '#1f2937',
}

const TOP_BAR_STYLE = {
  padding: '4px 10px',
  background: '#694635',
  border: '2px solid #d4a689',
  borderRadius: 4,
  fontFamily: '"ArcadeClassic", monospace',
  fontSize: 14,
  color: '#fff',
  WebkitFontSmoothing: 'none' as const,
  MozOsxFontSmoothing: 'unset' as const,
}

export interface PlayersScreenProps {
  save: GameSave
  onSave: (save: GameSave) => void
  onBack: () => void
  onLeaderboard: () => void
}

export function PlayersScreen({ save, onSave, onBack, onLeaderboard }: PlayersScreenProps) {
  const [lineupIds, setLineupIds] = useState<string[] | null>(null)

  useEffect(() => {
    if (lineupIds === null) {
      const lineup = pickRaceLineup(save.chariots)
      setLineupIds(lineup.map((d) => d.id))
    }
  }, [save.chariots, lineupIds])

  const lineup = useMemo(() => {
    if (!lineupIds) return []
    return lineupIds
      .map((id) => save.chariots.find((c) => c.id === id))
      .filter((c): c is ChariotDefinition => c != null)
  }, [lineupIds, save.chariots])

  const playerChariot = save.chariots.find((c) => c.id === save.playerChariotId)
  const unallocated = playerChariot?.unallocatedPoints ?? 0

  const handleAlloc = (stat: keyof ChariotStats) => {
    const next = allocatePlayerPoint(save, stat)
    if (next) onSave(next)
  }

  const handleDealloc = (stat: keyof ChariotStats) => {
    const next = deallocatePlayerPoint(save, stat)
    if (next) onSave(next)
  }

  const handleBuyPoint = () => {
    const next = buyPoint(save)
    if (next) onSave(next)
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: '#694635',
        display: 'flex',
        flexDirection: 'column',
        zIndex: 100,
      }}
    >
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: 48,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '8px 24px',
        }}
      >
        <button
          onClick={onLeaderboard}
          style={{
            ...TOP_BAR_STYLE,
            cursor: 'pointer',
          }}
        >
          Leaderboard
        </button>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            ...TOP_BAR_STYLE,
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
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1.5fr 1fr 1fr 1fr 1fr 1fr',
          flex: 1,
          gap: 12,
          padding: 24,
          paddingTop: 64,
          minHeight: 0,
        }}
      >
        {lineup.map((def) => {
          const isPlayer = def.isPlayer
          const StatCell = ({ stat }: { stat: keyof ChariotStats }) => (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: isPlayer ? 'space-between' : 'center',
                gap: 4,
              }}
            >
              {isPlayer && (
                <button
                  onClick={() => handleDealloc(stat)}
                  disabled={def.stats[stat] <= 10}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    padding: 0,
                    color: '#d4a689',
                    fontSize: 20,
                    cursor: def.stats[stat] <= 10 ? 'not-allowed' : 'pointer',
                    fontFamily: '"ArcadeClassic", monospace',
                    opacity: def.stats[stat] <= 10 ? 0.4 : 1,
                  }}
                >
                  −
                </button>
              )}
              <div style={{ textAlign: 'center', minWidth: 40 }}>
                <div
                  style={{
                    fontSize: 22,
                    fontWeight: 'bold',
                    color: '#fff',
                    fontFamily: '"ArcadeClassic", monospace',
                  }}
                >
                  {def.stats[stat]}
                </div>
                <div style={{ fontSize: 10, color: '#d4a689' }}>
                  {STAT_LABELS[stat]}
                </div>
              </div>
              {isPlayer && (
                <button
                  onClick={() => handleAlloc(stat)}
                  disabled={unallocated < 1 || def.stats[stat] >= 100}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    padding: 0,
                    color: '#d4a689',
                    fontSize: 20,
                    cursor:
                      unallocated < 1 || def.stats[stat] >= 100
                        ? 'not-allowed'
                        : 'pointer',
                    fontFamily: '"ArcadeClassic", monospace',
                    opacity: unallocated < 1 || def.stats[stat] >= 100 ? 0.4 : 1,
                  }}
                >
                  +
                </button>
              )}
            </div>
          )
          return (
            <div
              key={def.id}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                padding: 12,
              }}
            >
              <div
                style={{
                  fontSize: 20,
                  fontWeight: 'bold',
                  color: COLOR_HEX[def.color] ?? '#e8d4b8',
                  textTransform: 'uppercase',
                  marginBottom: 8,
                  textShadow:
                    '1px 1px 0 #fff, -1px 1px 0 #fff, 1px -1px 0 #fff, -1px -1px 0 #fff, 0 1px 0 #fff, 0 -1px 0 #fff, 1px 0 0 #fff, -1px 0 0 #fff',
                }}
              >
                {def.color}
              </div>
              {isPlayer ? (
                <div
                  style={{
                    fontSize: 12,
                    color: '#d4a689',
                    marginBottom: 8,
                  }}
                >
                  {unallocated} points to spend
                </div>
              ) : (
                <div
                  style={{
                    fontSize: 12,
                    color: '#d4a689',
                    marginBottom: 8,
                  }}
                >
                  {def.name ?? 'Unknown'}
                </div>
              )}
              <div
                style={{
                  display: 'flex',
                  gap: 16,
                  width: '100%',
                  justifyContent: 'center',
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {STAT_NAMES_LEFT.map((stat) => (
                    <StatCell key={stat} stat={stat} />
                  ))}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {STAT_NAMES_RIGHT.map((stat) => (
                    <StatCell key={stat} stat={stat} />
                  ))}
                </div>
              </div>
            </div>
          )
        })}
      </div>

      <div
        style={{
          display: 'flex',
          gap: 16,
          justifyContent: 'center',
          padding: 24,
        }}
      >
        <button
          onClick={handleBuyPoint}
          disabled={save.solidi < 1}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            fontFamily: '"ArcadeClassic", monospace',
            fontSize: 24,
            padding: '14px 48px',
            background: '#694635',
            color: '#fff',
            border: '3px solid #d4a689',
            borderRadius: 4,
            cursor: save.solidi >= 1 ? 'pointer' : 'not-allowed',
            boxShadow: '4px 4px 0 rgba(0,0,0,0.5)',
            opacity: save.solidi >= 1 ? 1 : 0.6,
          }}
        >
          <img
            src="/assets/solidus.png"
            alt=""
            style={{ width: 24, height: 24, imageRendering: 'pixelated' }}
          />
          Buy one point
        </button>
        <button
          onClick={onBack}
          style={{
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
          Back
        </button>
      </div>
    </div>
  )
}
