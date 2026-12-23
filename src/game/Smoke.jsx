import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { race } from './session'
import { ROAD, KERB } from './vehicle'

const MAX = 420
const RUBBER = [0.72, 0.72, 0.75], DUST = [0.62, 0.5, 0.34]

function makeSprite() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const ctx = c.getContext('2d')
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.45, 'rgba(255,255,255,0.45)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(c)
}

// Tyre smoke on tarmac, dust on sand and dirt, for every car in the session.
export function Smoke() {
  const tex = useMemo(makeSprite, [])

  const data = useMemo(
    () => ({
      pos: new Float32Array(MAX * 3),
      aLife: new Float32Array(MAX), // normalised 1->0, the shader attribute
      life: new Float32Array(MAX), // seconds remaining
      max: new Float32Array(MAX),
      size: new Float32Array(MAX),
      color: new Float32Array(MAX * 3),
      vel: new Float32Array(MAX * 3),
      cursor: 0,
    }),
    [],
  )

  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(data.pos, 3))
    g.setAttribute('aLife', new THREE.BufferAttribute(data.aLife, 1))
    g.setAttribute('aColor', new THREE.BufferAttribute(data.color, 3))
    g.setAttribute('aSize', new THREE.BufferAttribute(data.size, 1))
    return g
  }, [data])

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uTex: { value: tex } },
        vertexShader: `
          attribute float aLife; attribute float aSize; attribute vec3 aColor;
          varying float vLife; varying vec3 vColor;
          void main(){
            vLife = aLife; vColor = aColor;
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            float age = 1.0 - aLife;
            gl_PointSize = aSize * (0.5 + age * 2.6) * (projectionMatrix[1][1] * 330.0 / max(1.5, -mv.z));
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: `
          uniform sampler2D uTex; varying float vLife; varying vec3 vColor;
          void main(){
            float a = texture2D(uTex, gl_PointCoord).a * vLife * 0.3;
            if (a < 0.01) discard;
            gl_FragColor = vec4(vColor, a);
          }`,
      }),
    [tex],
  )

  const emit = (w, strength, dust, vx, vz) => {
    const i = data.cursor
    data.cursor = (i + 1) % MAX
    data.pos.set([w.x + (Math.random() - 0.5) * 0.3, w.y + 0.12, w.z + (Math.random() - 0.5) * 0.3], i * 3)
    data.color.set(dust ? DUST : RUBBER, i * 3)
    data.max[i] = data.life[i] = (0.6 + Math.random() * 0.8) * (0.6 + strength * 0.6)
    data.size[i] = (0.8 + Math.random() * 0.8) * (0.6 + strength * 0.8)
    // dragged along a little by the car, then hangs in the air
    data.vel.set([vx * 0.22 + (Math.random() - 0.5) * 1.6, 0.7 + Math.random() * 1.1, vz * 0.22 + (Math.random() - 0.5) * 1.6], i * 3)
  }

  useFrame((_, dt) => {
    const d = Math.min(dt, 0.05)
    for (const car of race.cars) {
      const v = car.veh
      for (let k = 0; k < 4; k++) {
        const w = v.wheels[k]
        if (!w.contact || v.hold) continue
        const dust = w.surface !== ROAD && w.surface !== KERB
        const amount = dust ? Math.min(1, Math.abs(v.speed) / 26) * 0.8 : w.slip > 0.35 ? w.slip : 0
        if (Math.random() < amount * d * 34) emit(w, amount, dust, car.vx || 0, car.vz || 0)
      }
    }
    for (let i = 0; i < MAX; i++) {
      if (data.life[i] <= 0) {
        data.aLife[i] = 0
        continue
      }
      data.life[i] -= d
      data.pos[i * 3] += data.vel[i * 3] * d
      data.pos[i * 3 + 1] += data.vel[i * 3 + 1] * d
      data.pos[i * 3 + 2] += data.vel[i * 3 + 2] * d
      data.vel[i * 3] *= 0.95
      data.vel[i * 3 + 2] *= 0.95
      data.vel[i * 3 + 1] *= 0.97
      data.aLife[i] = data.life[i] > 0 ? data.life[i] / data.max[i] : 0
    }
    geometry.getAttribute('position').needsUpdate = true
    geometry.getAttribute('aLife').needsUpdate = true
    geometry.getAttribute('aSize').needsUpdate = true
    geometry.getAttribute('aColor').needsUpdate = true
  })

  return <points geometry={geometry} material={material} frustumCulled={false} />
}
