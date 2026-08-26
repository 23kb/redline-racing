import { Suspense } from 'react'
import { Canvas } from '@react-three/fiber'
import { Leva } from 'leva'
import { Scene } from './scene/Scene'
import { Effects } from './scene/Effects'
import { HUD } from './ui/HUD'
import { Minimap } from './ui/Minimap'
import { Menu } from './ui/Menu'
import { Leaderboard } from './ui/Leaderboard'
import { Countdown } from './ui/Countdown'
import { LoadingScreen } from './ui/LoadingScreen'
import { MuteButton } from './ui/MuteButton'
import { SetupButton } from './ui/SetupButton'
import { Setup } from './ui/Setup'
import { GameAudio } from './ui/GameAudio'
import { startPosition } from './game/trackPath'

export default function App() {
  return (
    <>
      <Canvas
        shadows
        dpr={[1, 2]}
        gl={{ antialias: false, powerPreference: 'high-performance' }}
        camera={{ fov: 62, near: 0.3, far: 2200, position: [startPosition.x, 9, startPosition.z - 16] }}
      >
        <Suspense fallback={null}>
          <Scene />
          <Effects />
        </Suspense>
      </Canvas>

      <LoadingScreen />
      <HUD />
      <Minimap />
      <Countdown />
      <Menu />
      <Leaderboard />
      <MuteButton />
      <SetupButton />
      <Setup />
      <GameAudio />

      <Leva collapsed />
    </>
  )
}
