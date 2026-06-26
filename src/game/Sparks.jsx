import { forwardRef, useImperativeHandle, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

const MAX = 120

function makeSprite() {
  const c = document.createElement('canvas')
  c.width = c.height = 32
  const ctx = c.getContext('2d')
  const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.4, 'rgba(255,220,150,0.9)')
  g.addColorStop(1, 'rgba(255,140,30,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 32, 32)
  return new THREE.CanvasTexture(c)
}

// GPU points particle burst for collision sparks. Exposes emit(x,y,z,count) via ref.
// Sparks fly outward + up, fall under gravity, and die fast (additive glow).
export const Sparks = forwardRef(function Sparks(_, ref) {
  const tex = useMemo(makeSprite, [])

  const data = useMemo(
    () => ({
      pos: new Float32Array(MAX * 3),
      aLife: new Float32Array(MAX),
      life: new Float32Array(MAX),
      max: new Float32Array(MAX),
      size: new Float32Array(MAX),
      vel: new Float32Array(MAX * 3),
      cursor: 0,
    }),
    [],
  )

  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(data.pos, 3))
    g.setAttribute('aLife', new THREE.BufferAttribute(data.aLife, 1))
    g.setAttribute('aSize', new THREE.BufferAttribute(data.size, 1))
    return g
  }, [data])

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uTex: { value: tex } },
        vertexShader: `
          attribute float aLife; attribute float aSize;
          varying float vLife;
          void main(){
            vLife = aLife;
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = aSize * (200.0 / -mv.z);
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: `
          uniform sampler2D uTex; varying float vLife;
          void main(){
            float a = texture2D(uTex, gl_PointCoord).a * vLife;
            if (a < 0.01) discard;
            vec3 col = mix(vec3(1.0,0.45,0.1), vec3(1.0,0.95,0.7), vLife);
            gl_FragColor = vec4(col, a);
          }`,
      }),
    [tex],
  )

  useImperativeHandle(
    ref,
    () => ({
      emit(x, y, z, count = 8) {
        for (let n = 0; n < count; n++) {
          const i = data.cursor
          data.cursor = (i + 1) % MAX
          data.pos[i * 3] = x
          data.pos[i * 3 + 1] = y
          data.pos[i * 3 + 2] = z
          const ml = 0.18 + Math.random() * 0.3
          data.max[i] = ml
          data.life[i] = ml
          data.size[i] = 0.18 + Math.random() * 0.22
          data.vel[i * 3] = (Math.random() - 0.5) * 9
          data.vel[i * 3 + 1] = 1.5 + Math.random() * 4
          data.vel[i * 3 + 2] = (Math.random() - 0.5) * 9
        }
      },
    }),
    [data],
  )

  useFrame((_, dt) => {
    const d = Math.min(dt, 0.05)
    for (let i = 0; i < MAX; i++) {
      if (data.life[i] <= 0) { data.aLife[i] = 0; continue }
      data.life[i] -= d
      data.pos[i * 3] += data.vel[i * 3] * d
      data.pos[i * 3 + 1] += data.vel[i * 3 + 1] * d
      data.pos[i * 3 + 2] += data.vel[i * 3 + 2] * d
      data.vel[i * 3 + 1] -= 18 * d // gravity
      data.vel[i * 3] *= 0.92
      data.vel[i * 3 + 2] *= 0.92
      data.aLife[i] = data.life[i] > 0 ? data.life[i] / data.max[i] : 0
    }
    geometry.getAttribute('position').needsUpdate = true
    geometry.getAttribute('aLife').needsUpdate = true
    geometry.getAttribute('aSize').needsUpdate = true
  })

  return <points geometry={geometry} material={material} frustumCulled={false} />
})
