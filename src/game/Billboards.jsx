import { useMemo } from 'react'
import { useControls, folder } from 'leva'
import * as THREE from 'three'

// Custom branded trackside billboards. The GLB's own billboards are baked into a shared,
// generically-named texture atlas (can't retext them blind), so instead we add our own signs
// with canvas-rendered text — fully Leva-positionable since I can't see where to drop them.

function makeSign(draw) {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 512
  draw(c.getContext('2d'), c.width, c.height)
  const t = new THREE.CanvasTexture(c)
  t.anisotropy = 8
  t.colorSpace = THREE.SRGBColorSpace
  t.needsUpdate = true
  return t
}

function panel(ctx, w, h, accent) {
  const g = ctx.createLinearGradient(0, 0, 0, h)
  g.addColorStop(0, '#12161e')
  g.addColorStop(1, '#080a0e')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)
  ctx.strokeStyle = accent
  ctx.lineWidth = 16
  ctx.strokeRect(8, 8, w - 16, h - 16)
}

const drawBrand = (ctx, w, h) => {
  panel(ctx, w, h, '#19d27e')
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#ffffff'
  ctx.font = '900 300px system-ui, sans-serif'
  ctx.fillText('23kb', w / 2, h / 2 + 10)
  ctx.fillStyle = '#19d27e'
  ctx.font = '700 56px system-ui, sans-serif'
  ctx.fillText('github.com/23kb', w / 2, h - 70)
}

const drawShow = (ctx, w, h) => {
  panel(ctx, w, h, '#c8102e')
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#9fb0c3'
  ctx.font = '700 80px system-ui, sans-serif'
  ctx.fillText("23kb's", w / 2, 130)
  ctx.fillStyle = '#ffffff'
  ctx.font = '900 220px system-ui, sans-serif'
  ctx.fillText('AI FRIDAY', w / 2, h / 2 + 70)
}

function Sign({ tex, x, y, z, rotYDeg, scale, on }) {
  if (!on) return null
  const w = scale
  const ph = scale / 2 // panel is 2:1
  return (
    <group position={[x, y, z]} rotation={[0, THREE.MathUtils.degToRad(rotYDeg), 0]}>
      {/* support posts */}
      <mesh position={[-w * 0.32, -y / 2, 0]} castShadow>
        <boxGeometry args={[0.4, y, 0.4]} />
        <meshStandardMaterial color="#1c2128" roughness={0.8} />
      </mesh>
      <mesh position={[w * 0.32, -y / 2, 0]} castShadow>
        <boxGeometry args={[0.4, y, 0.4]} />
        <meshStandardMaterial color="#1c2128" roughness={0.8} />
      </mesh>
      {/* sign panel (self-lit so it reads at dusk) */}
      <mesh castShadow>
        <planeGeometry args={[w, ph]} />
        <meshStandardMaterial
          map={tex}
          emissive="#ffffff"
          emissiveMap={tex}
          emissiveIntensity={0.55}
          roughness={0.55}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  )
}

export function Billboards() {
  const texA = useMemo(() => makeSign(drawBrand), [])
  const texB = useMemo(() => makeSign(drawShow), [])

  const c = useControls('Billboards', {
    '23kb': folder({
      aOn: { value: true, label: 'show' },
      aX: { value: -60, min: -300, max: 300, step: 0.5, label: 'x' },
      aY: { value: 20, min: 0, max: 60, step: 0.5, label: 'y' },
      aZ: { value: 70, min: -300, max: 300, step: 0.5, label: 'z' },
      aRotYDeg: { value: 105, min: -180, max: 180, step: 1, label: 'rotY' },
      aScale: { value: 12, min: 2, max: 50, step: 0.5, label: 'scale' },
    }),
    'AI Friday': folder({
      bOn: { value: true, label: 'show' },
      bX: { value: 54.5, min: -300, max: 300, step: 0.5, label: 'x' },
      bY: { value: 20, min: 0, max: 60, step: 0.5, label: 'y' },
      bZ: { value: 21, min: -300, max: 300, step: 0.5, label: 'z' },
      bRotYDeg: { value: 80, min: -180, max: 180, step: 1, label: 'rotY' },
      bScale: { value: 10, min: 2, max: 50, step: 0.5, label: 'scale' },
    }),
  })

  return (
    <>
      <Sign tex={texA} x={c.aX} y={c.aY} z={c.aZ} rotYDeg={c.aRotYDeg} scale={c.aScale} on={c.aOn} />
      <Sign tex={texB} x={c.bX} y={c.bY} z={c.bZ} rotYDeg={c.bRotYDeg} scale={c.bScale} on={c.bOn} />
    </>
  )
}
