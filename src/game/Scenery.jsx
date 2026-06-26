import { useMemo } from 'react'
import { Instances, Instance } from '@react-three/drei'
import { RigidBody, CuboidCollider } from '@react-three/rapier'
import { RAILS, RAIL_LEN, HALF_WIDTH, startPosition, startYaw, nearest } from './trackPath'

// Solid guardrail colliders (one fixed body, many cuboids) — render INSIDE <Physics>.
export function BarrierColliders() {
  return (
    <RigidBody type="fixed" colliders={false} friction={0.12} restitution={0}>
      {RAILS.map((r, i) => (
        <CuboidCollider key={i} args={[0.12, 0.45, RAIL_LEN / 2]} position={[r.x, 0.45, r.z]} rotation={[0, r.yaw, 0]} />
      ))}
    </RigidBody>
  )
}

// Visual-only dressing: guardrail walls + glowing reflectors, trees, start gantry.
export function Scenery() {
  const trees = useMemo(() => {
    const out = []
    let tries = 0
    while (out.length < 140 && tries < 5000) {
      tries++
      const a = Math.random() * Math.PI * 2
      const r = 28 + Math.random() * 160
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      if (nearest(x, z).dist < HALF_WIDTH + 8) continue
      out.push({ x, z, s: 0.7 + Math.random() * 1.0, rot: Math.random() * Math.PI })
    }
    return out
  }, [])

  const hills = useMemo(() => {
    const out = []
    const count = 18
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.25
      const r = 430 + Math.random() * 150
      out.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, rad: 55 + Math.random() * 55, h: 45 + Math.random() * 75, rot: Math.random() * Math.PI })
    }
    return out
  }, [])

  const gOff = HALF_WIDTH + 1.2

  return (
    <group>
      {/* distant hills (backdrop) */}
      {hills.map((h, i) => (
        <mesh key={i} position={[h.x, -3, h.z]} rotation={[0, h.rot, 0]}>
          <coneGeometry args={[h.rad, h.h, 5]} />
          <meshStandardMaterial color="#1d2733" roughness={1} />
        </mesh>
      ))}

      {/* guardrail walls */}
      <Instances limit={RAILS.length} castShadow receiveShadow>
        <boxGeometry args={[0.22, 0.62, RAIL_LEN]} />
        <meshStandardMaterial color="#3a3d45" metalness={0.5} roughness={0.5} />
        {RAILS.map((r, i) => (
          <Instance key={i} position={[r.x, 0.34, r.z]} rotation={[0, r.yaw, 0]} />
        ))}
      </Instances>
      {/* glowing red reflector strip on top */}
      <Instances limit={RAILS.length}>
        <boxGeometry args={[0.24, 0.09, RAIL_LEN]} />
        <meshStandardMaterial color="#ff2030" emissive="#ff2030" emissiveIntensity={2.2} toneMapped={false} />
        {RAILS.map((r, i) => (
          <Instance key={i} position={[r.x, 0.66, r.z]} rotation={[0, r.yaw, 0]} />
        ))}
      </Instances>

      {/* trees: trunks + foliage */}
      <Instances limit={trees.length} castShadow>
        <cylinderGeometry args={[0.16, 0.24, 1.4, 6]} />
        <meshStandardMaterial color="#503422" roughness={1} />
        {trees.map((t, i) => (
          <Instance key={i} position={[t.x, 0.7 * t.s, t.z]} scale={t.s} rotation={[0, t.rot, 0]} />
        ))}
      </Instances>
      <Instances limit={trees.length} castShadow>
        <coneGeometry args={[1.15, 2.7, 7]} />
        <meshStandardMaterial color="#22351e" roughness={1} />
        {trees.map((t, i) => (
          <Instance key={i} position={[t.x, 2.3 * t.s, t.z]} scale={t.s} rotation={[0, t.rot, 0]} />
        ))}
      </Instances>

      {/* start / finish gantry over the line */}
      <group position={[startPosition.x, 0, startPosition.z]} rotation={[0, startYaw, 0]}>
        <mesh position={[-gOff, 2.6, 0]} castShadow>
          <boxGeometry args={[0.42, 5.2, 0.42]} />
          <meshStandardMaterial color="#2b2e34" metalness={0.6} roughness={0.4} />
        </mesh>
        <mesh position={[gOff, 2.6, 0]} castShadow>
          <boxGeometry args={[0.42, 5.2, 0.42]} />
          <meshStandardMaterial color="#2b2e34" metalness={0.6} roughness={0.4} />
        </mesh>
        <mesh position={[0, 5.35, 0]} castShadow>
          <boxGeometry args={[2 * gOff + 0.4, 0.55, 0.7]} />
          <meshStandardMaterial color="#2b2e34" metalness={0.6} roughness={0.4} />
        </mesh>
        <mesh position={[0, 5.1, 0.36]}>
          <boxGeometry args={[2 * gOff - 0.4, 0.2, 0.05]} />
          <meshStandardMaterial color="#ff2030" emissive="#ff2030" emissiveIntensity={2.6} toneMapped={false} />
        </mesh>
      </group>
    </group>
  )
}
