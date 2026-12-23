import { useEffect } from 'react'
import { useGame } from '../state/store'
import { audio } from '../game/audio'
import { formatTime } from '../state/telemetry'
import { DIFFICULTY } from '../game/race'
import { MEDALS, medalFor } from './medals'

export const COLORS = ['#c8102e', '#f2b705', '#0b4fd8', '#0f8f5f', '#e9edf2', '#15171c', '#ff5a1f', '#6d28d9']

function Pick({ label, value, options, onPick }) {
  return (
    <div className="pick" role="radiogroup" aria-label={label}>
      <span className="pick-label">{label}</span>
      {options.map(([v, text]) => (
        <button key={v} role="radio" aria-checked={v === value} className={v === value ? 'on' : ''} onClick={() => onPick(v)}>{text}</button>
      ))}
    </div>
  )
}

export function Menu() {
  const g = useGame()
  const { phase, playerName, mode, laps, difficulty, carColor, bestLap, quality, autoQuality, setPref } = g
  const named = playerName.trim().length > 0

  const begin = () => {
    if (!named) return
    audio.init() // this click is the gesture that unlocks WebAudio
    document.activeElement?.blur() // or the name box would swallow WASD
    g.start()
  }

  useEffect(() => {
    if (phase !== 'menu') return
    const onKey = (e) => {
      const { playerName: n, leaderboardOpen, setupOpen, start } = useGame.getState()
      if (e.code !== 'Enter' || !n.trim() || leaderboardOpen || setupOpen || document.activeElement?.tagName === 'BUTTON') return
      e.preventDefault()
      audio.init()
      document.activeElement?.blur()
      start()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [phase])

  if (phase !== 'menu') return null
  const medal = medalFor(bestLap)

  return (
    <div className="menu">
      <div className="menu-panel">
        <h1 data-anim style={{ '--i': 0 }}><span className="x">RED</span>LINE</h1>
        <div className="tagline" data-anim style={{ '--i': 1 }}>LAGUNA SECA · 3.6 KM</div>

        <div className="modes" data-anim style={{ '--i': 2 }}>
          <button className={mode === 'race' ? 'on' : ''} onClick={() => setPref('mode', 'race')}>
            <b>RACE</b><span>Last on the grid. Five to pass.</span>
          </button>
          <button className={mode === 'trial' ? 'on' : ''} onClick={() => setPref('mode', 'trial')}>
            <b>TIME TRIAL</b><span>You against your own ghost.</span>
          </button>
        </div>

        <div className="mode-options" data-anim style={{ '--i': 3 }}>
          {mode === 'race' ? (
            <>
              <Pick label="LAPS" value={laps} options={[[1, '1'], [3, '3'], [5, '5']]} onPick={(v) => setPref('laps', v)} />
              <Pick label="RIVALS" value={difficulty} options={Object.entries(DIFFICULTY).map(([k, d]) => [k, d.label])} onPick={(v) => setPref('difficulty', v)} />
            </>
          ) : (
            <div className="medals">
              {MEDALS.map((m) => (
                <span key={m.key} className={'medal ' + m.key + (medal && MEDALS.indexOf(m) >= MEDALS.indexOf(medal) ? ' won' : '')}>
                  <i />{formatTime(m.ms, true)}
                </span>
              ))}
              <span className="medal-best">BEST <b>{bestLap ? formatTime(bestLap, true) : '—'}</b></span>
            </div>
          )}
        </div>

        <div className="swatches" data-anim style={{ '--i': 4 }}>
          <span className="pick-label">PAINT</span>
          {COLORS.map((c) => (
            <button key={c} className={c === carColor ? 'on' : ''} style={{ background: c }} onClick={() => setPref('carColor', c)} aria-label={'Paint ' + c} />
          ))}
        </div>

        <div className="go" data-anim style={{ '--i': 5 }}>
          <input className="name-input" type="text" maxLength={24} placeholder="YOUR NAME" value={playerName} onChange={(e) => g.setPlayerName(e.target.value)} />
          <button className="start" onClick={begin} disabled={!named} title={named ? '' : 'Enter your name first'}>DRIVE</button>
        </div>

        <div className="menu-row" data-anim style={{ '--i': 6 }}>
          <button className="link" onClick={g.toggleLeaderboard}>Leaderboard</button>
          <button className="link" onClick={g.toggleSetup}>Car setup</button>
          <button
            className="link"
            onClick={() => {
              const next = autoQuality ? 'high' : quality === 'high' ? 'low' : 'auto'
              setPref('autoQuality', next === 'auto')
              setPref('quality', next === 'low' ? 'low' : 'high')
            }}
          >
            Graphics: {autoQuality ? 'auto' : quality}
          </button>
        </div>
      </div>

      <div className="menu-keys" data-anim style={{ '--i': 7 }}>
        <span><kbd>WASD</kbd> or gamepad</span>
        <span><kbd>Space</kbd> handbrake</span>
        <span><kbd>C</kbd> camera</span>
        <span><kbd>R</kbd> back to track</span>
        <span><kbd>T</kbd> restart</span>
      </div>
    </div>
  )
}
