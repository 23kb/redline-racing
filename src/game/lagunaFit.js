import * as THREE from 'three'

// Shared, NON-reactive fit state for the real Laguna Seca GLB (free-roam).
// LagunaTrack writes the resolved spawn here whenever its Leva transform changes;
// Car.jsx reads it in doReset(). Mutable on purpose — this changes every frame the
// user drags a slider, and we don't want React re-renders for that.

// `avatar-here` empty node from the GLB, in raw model units (its node has no T/R/S parent).
export const AVATAR_LOCAL = new THREE.Vector3(380.06, 37.82, 85.87)

// Resolved world spawn the car drops onto. Defaults keep the car alive before the GLB loads.
export const lagunaSpawn = {
  x: 0,
  y: 3,
  z: 0,
  yaw: 0,
}
