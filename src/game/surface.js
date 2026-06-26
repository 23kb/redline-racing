// Shared, non-reactive surface state for free-roam grip.
// LagunaTrack fills `tarmacMeshes` with the road-surface meshes (material the user identified
// via the Leva isolate finder). Car.jsx raycasts down against them each few frames and sets
// `onTarmac` — true = full grip, false = dirt/grass = skid. Mutable on purpose (per-frame).
export const surface = {
  tarmacMeshes: [],
  onTarmac: true, // default grippy until the track loads
}

// Which Leva isolateMat index is the tarmac (Umair identified material #19).
export const TARMAC_MAT_INDEX = 19
