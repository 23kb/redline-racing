import { EffectComposer, Bloom, Vignette, SMAA, ToneMapping, BrightnessContrast, HueSaturation } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { useLayoutEffect } from 'react'
import { useThree } from '@react-three/fiber'
import { useGame } from '../state/store'

// Tone mapping matters most here: without it the low sun just clips to white.
export function Effects() {
  const low = useGame((s) => s.quality === 'low')
  const gl = useThree((s) => s.gl)
  // the composer turns auto-clear off and leaves it off; without it frames smear into each other
  useLayoutEffect(() => { if (low) gl.autoClear = true }, [low, gl])
  if (low) return null // the renderer's own tone mapping takes over
  return (
    <EffectComposer multisampling={0}>
      <Bloom intensity={0.35} luminanceThreshold={1.1} luminanceSmoothing={0.3} mipmapBlur radius={0.65} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <HueSaturation saturation={0.12} />
      <BrightnessContrast contrast={0.06} />
      <Vignette offset={0.3} darkness={0.5} />
      <SMAA />
    </EffectComposer>
  )
}
