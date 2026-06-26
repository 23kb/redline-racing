import { EffectComposer, Bloom, Vignette, SMAA } from '@react-three/postprocessing'

// Postprocessing gives the dusk "expensive" look: headlights, taillights, curbs and
// the low sun bloom; vignette focuses the frame; SMAA cleans the edges.
export function Effects() {
  return (
    <EffectComposer disableNormalPass multisampling={0}>
      <Bloom intensity={0.5} luminanceThreshold={0.8} luminanceSmoothing={0.2} mipmapBlur radius={0.6} />
      <Vignette offset={0.22} darkness={0.78} />
      <SMAA />
    </EffectComposer>
  )
}
