import { useGame } from '../state/store'
import { formatTime } from '../state/telemetry'

export function Pause() {
  const paused = useGame((s) => s.paused)
  const setPaused = useGame((s) => s.setPaused)
  const start = useGame((s) => s.start)
  const toMenu = useGame((s) => s.toMenu)
  const toggleSetup = useGame((s) => s.toggleSetup)
  if (!paused) return null
  return (
    <div className="overlay">
      <div className="card">
        <h2>PAUSED</h2>
        <button className="start" autoFocus onClick={() => setPaused(false)}>RESUME</button>
        <button className="wide" onClick={start}>Restart</button>
        <button className="wide" onClick={toggleSetup}>Car setup</button>
        <button className="wide" onClick={toMenu}>Quit to menu</button>
      </div>
    </div>
  )
}

const ORD = ['', '1ST', '2ND', '3RD', '4TH', '5TH', '6TH']

export function Results() {
  const results = useGame((s) => s.results)
  const phase = useGame((s) => s.phase)
  const start = useGame((s) => s.start)
  const toMenu = useGame((s) => s.toMenu)
  if (phase !== 'finished' || !results) return null
  const me = results.find((r) => r.isPlayer)
  const fastest = Math.min(...results.map((r) => r.best ?? Infinity))
  return (
    <div className="overlay results">
      <div className="card">
        <div className={'finish p' + me.place}>{ORD[me.place]}</div>
        <h2>{me.place === 1 ? 'YOU WIN' : me.place <= 3 ? 'ON THE PODIUM' : 'FINISHED'}</h2>
        <table>
          <tbody>
            {results.map((r) => (
              <tr key={r.id} className={r.isPlayer ? 'me' : ''}>
                <td>{r.place}</td>
                <td><i style={{ background: r.color }} />{r.name}</td>
                <td>{r.place === 1 ? formatTime(r.time * 1000, true) : '+' + r.gap.toFixed(2)}</td>
                <td className={r.best === fastest ? 'fastest' : ''}>{r.best ? formatTime(r.best * 1000, true) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="card-row">
          <button className="start" autoFocus onClick={start}>RACE AGAIN</button>
          <button className="wide" onClick={toMenu}>Menu</button>
        </div>
      </div>
    </div>
  )
}
