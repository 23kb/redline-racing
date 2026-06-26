import { useEffect, useState } from 'react'
import { useGame } from '../state/store'
import { fetchLeaderboard } from '../state/leaderboard'
import { formatTime } from '../state/telemetry'

export function Leaderboard() {
  const open = useGame((s) => s.leaderboardOpen)
  const toggle = useGame((s) => s.toggleLeaderboard)
  const playerName = useGame((s) => s.playerName)
  const [rows, setRows] = useState(null)

  useEffect(() => {
    if (!open) return
    let alive = true
    setRows(null)
    fetchLeaderboard(12).then((r) => { if (alive) setRows(r) })
    return () => { alive = false }
  }, [open])

  if (!open) return null

  return (
    <div className="lb-overlay" onClick={toggle}>
      <div className="lb" onClick={(e) => e.stopPropagation()}>
        <div className="lb-head">
          <h2>🏁 LEADERBOARD</h2>
          <button className="setup-close" onClick={toggle} title="Close">✕</button>
        </div>
        <div className="lb-body">
          {rows == null ? (
            <div className="lb-loading">loading…</div>
          ) : (
            rows.map((r, i) => (
              <div key={i} className={'lb-row' + (r.name === playerName ? ' me' : '') + (i === 0 ? ' first' : '')}>
                <span className="lb-pos">{i + 1}</span>
                <span className="lb-name">{r.name}</span>
                <span className="lb-time">{formatTime(r.time_ms, true)}</span>
              </div>
            ))
          )}
        </div>
        <div className="lb-foot">fastest lap per driver · global</div>
      </div>
    </div>
  )
}
