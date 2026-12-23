import { useEffect, useState } from 'react'
import { useGame } from '../state/store'
import { fetchLeaderboard, localBoard } from '../state/leaderboard'
import { formatTime } from '../state/telemetry'

export function Leaderboard() {
  const open = useGame((s) => s.leaderboardOpen)
  const toggle = useGame((s) => s.toggleLeaderboard)
  const playerName = useGame((s) => s.playerName)
  const bestLap = useGame((s) => s.bestLap)
  const [rows, setRows] = useState([])

  useEffect(() => {
    if (!open) return
    let alive = true
    const mine = bestLap && playerName ? [{ name: playerName, time_ms: bestLap }] : []
    setRows(localBoard(12, mine)) // show something at once; the online rows join when they arrive
    fetchLeaderboard(12, mine).then((r) => { if (alive) setRows(r) })
    return () => { alive = false }
  }, [open, bestLap, playerName])

  if (!open) return null

  return (
    <div className="lb-overlay" onClick={toggle}>
      <div className="lb" onClick={(e) => e.stopPropagation()}>
        <div className="lb-head">
          <h2>FASTEST LAPS</h2>
          <button className="setup-close" onClick={toggle} title="Close">✕</button>
        </div>
        <div className="lb-body">
          {rows.map((r, i) => (
              <div key={i} className={'lb-row' + (r.name === playerName ? ' me' : '') + (i === 0 ? ' first' : '')}>
                <span className="lb-pos">{i + 1}</span>
                <span className="lb-name">{r.name}{r.cpu && <small>CPU</small>}</span>
                <span className="lb-time">{formatTime(r.time_ms, true)}</span>
              </div>
            ))}
        </div>
        <div className="lb-foot">Laguna Seca · best lap per driver</div>
      </div>
    </div>
  )
}
