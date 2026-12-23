import { Suspense } from 'react'
import { Canvas } from '@react-three/fiber'
import { Scene } from './scene/Scene'
import { Effects } from './scene/Effects'
import { HUD } from './ui/HUD'
import { Minimap } from './ui/Minimap'
import { Menu } from './ui/Menu'
import { Pause, Results } from './ui/Overlays'
import { Leaderboard } from './ui/Leaderboard'
import { Countdown } from './ui/Countdown'
import { LoadingScreen } from './ui/LoadingScreen'
import { Hotkeys } from './ui/Hotkeys'
import { Setup } from './ui/Setup'
import { GameAudio } from './ui/GameAudio'
import { JevPanel } from './ui/JevPanel'

export default function App() {
  return (
    <>
      <Canvas
        shadows="percentage"
        dpr={1}
        gl={{ antialias: false, powerPreference: 'high-performance' }}
        camera={{ fov: 56, near: 0.25, far: 3500, position: [0, 80, 0] }}
      >
        <Suspense fallback={null}>
          <Scene />
          <Effects />
        </Suspense>
      </Canvas>

      <HUD />
      <Minimap />
      <Countdown />
      <Menu />
      <Pause />
      <Results />
      <Leaderboard />
      <Hotkeys />
      <Setup />
      <GameAudio />
      <JevPanel />
      <LoadingScreen />
    </>
  )
}
