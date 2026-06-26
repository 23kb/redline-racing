import { useEffect, useRef } from 'react'
import gsap from 'gsap'
import { useGame } from '../state/store'
import { audio } from '../game/audio'
import { formatTime } from '../state/telemetry'

export function Menu() {
  const phase = useGame((s) => s.phase)
  const start = useGame((s) => s.start)
  const bestLap = useGame((s) => s.bestLap)
  const playerName = useGame((s) => s.playerName)
  const setPlayerName = useGame((s) => s.setPlayerName)
  const toggleLeaderboard = useGame((s) => s.toggleLeaderboard)
  const ref = useRef()

  const named = playerName.trim().length > 0

  const begin = () => {
    if (!named) return
    audio.init() // this click is the gesture that unlocks WebAudio
    start()
  }

  useEffect(() => {
    if (phase === 'menu' && ref.current) {
      const els = ref.current.querySelectorAll('[data-anim]')
      gsap.fromTo(
        els,
        { y: 34, opacity: 0 },
        { y: 0, opacity: 1, stagger: 0.08, duration: 0.7, ease: 'power3.out' },
      )
    }
  }, [phase])

  useEffect(() => {
    const onKey = (e) => {
      // don't hijack keys while typing the name; require a name before launching
      const typing = document.activeElement?.tagName === 'INPUT'
      if (phase === 'menu' && e.code === 'Enter' && named) {
        e.preventDefault()
        begin()
      } else if (phase === 'menu' && e.code === 'Space' && !typing && named) {
        e.preventDefault()
        begin()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase])

  if (phase !== 'menu') return null

  return (
    <div className="menu" ref={ref}>
      <div className="kicker" data-anim>TIME&nbsp;TRIAL</div>
      <h1 data-anim><span className="x">RED</span>LINE</h1>
      <div className="tagline" data-anim>FIND THE APEX. BEAT YOUR TIME.</div>
      {bestLap != null && (
        <div className="best" data-anim>BEST LAP <b>{formatTime(bestLap, true)}</b></div>
      )}
      <input
        className="name-input"
        data-anim
        type="text"
        maxLength={24}
        placeholder="ENTER YOUR NAME"
        value={playerName}
        onChange={(e) => setPlayerName(e.target.value)}
        onKeyDown={(e) => { if (e.code === 'Enter' && named) begin() }}
      />
      <button className="start" data-anim onClick={begin} disabled={!named} title={named ? '' : 'Enter your name first'}>
        DRIVE ▸
      </button>
      <div className="menu-row" data-anim>
        <button className="menu-setup" onClick={() => useGame.getState().toggleSetup()}>⚙ CAR SETUP</button>
        <button className="menu-setup" onClick={toggleLeaderboard}>🏁 LEADERBOARD</button>
      </div>
      <div className="controls" data-anim>
        <span><kbd>WASD</kbd> / <kbd>↑↓←→</kbd> drive</span>
        <span><kbd>Space</kbd> handbrake</span>
        <span><kbd>R</kbd> reset</span>
        <span><kbd>M</kbd> mute</span>
      </div>
      <div className="footer">REDLINE · a three.js vibe build</div>
    </div>
  )
}
