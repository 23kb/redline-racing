// Headless verification of the production leva stub (src/dev/leva-stub.js).
// Replicates the EXACT useControls call shapes used by Scene.jsx, LagunaTrack.jsx,
// CarModel.jsx and Billboards.jsx and asserts every destructured key gets its declared
// default. Run: node test-leva-stub.mjs
// (aliased — it's a plain function here, but the `use*` name trips hook lint rules)
import { useControls as levaStub, folder } from './src/dev/leva-stub.js'

let failed = 0
function check(name, cond, detail = '') {
  if (!cond) failed++
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? '  (' + detail + ')' : ''}`)
}

// Scene.jsx
const world = levaStub('World', { debugPhysics: false })
check('Scene: debugPhysics default false', world.debugPhysics === false)

// LagunaTrack.jsx (folders flatten to top-level keys, same as real leva)
const t = levaStub('Laguna Seca', {
  transform: folder({
    scale: { value: 0.41, min: 0.005, max: 0.8, step: 0.001 },
    posX: { value: 0, min: -300, max: 300, step: 0.5 },
    rotYDeg: { value: 0, min: -180, max: 180, step: 1 },
  }),
  spawn: folder({
    spawnYawDeg: { value: -122, min: -180, max: 180, step: 1 },
    spawnLift: { value: 2.3, min: 0, max: 15, step: 0.1 },
    colliderYOffset: { value: -0.2, min: -20, max: 20, step: 0.1 },
  }),
  debug: folder({
    showVisual: true,
    showCollider: false,
    isolateMat: { value: -1, min: -1, max: 20, step: 1 },
    hideMats: { value: '' },
    smoothIters: { value: 3, min: 0, max: 6, step: 1 },
    smoothLambda: { value: 0.5, min: 0, max: 1, step: 0.05 },
  }),
})
check('LagunaTrack: nested folder values flatten',
  t.scale === 0.41 && t.posX === 0 && t.rotYDeg === 0 &&
  t.spawnYawDeg === -122 && t.spawnLift === 2.3 && t.colliderYOffset === -0.2,
  `scale=${t.scale} yaw=${t.spawnYawDeg}`)
check('LagunaTrack: boolean + string shorthand',
  t.showVisual === true && t.showCollider === false && t.hideMats === '' && t.isolateMat === -1)

// CarModel.jsx
const cm = levaStub('Car model', {
  rotationY: { value: Math.PI, min: 0, max: Math.PI * 2, step: Math.PI / 2 },
  yTrim: { value: 0, min: -0.6, max: 0.6, step: 0.01 },
  bodyColor: '#c8102e',
})
check('CarModel: rotationY/yTrim/bodyColor defaults', cm.rotationY === Math.PI && cm.yTrim === 0 && cm.bodyColor === '#c8102e')

// Billboards.jsx (numeric-keyed folders)
const c = levaStub('Billboards', {
  '23kb': folder({ aOn: { value: true }, aX: { value: -60 }, aScale: { value: 12 } }),
  'AI Friday': folder({ bOn: { value: true }, bX: { value: 54.5 }, bScale: { value: 10 } }),
})
check('Billboards: quoted folder keys flatten', c.aOn === true && c.aX === -60 && c.aScale === 12 && c.bScale === 10)

console.log(failed === 0 ? '\nALL PASS ✅' : `\n${failed} FAILURES ❌`)
process.exit(failed === 0 ? 0 : 1)
