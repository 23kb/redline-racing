// Dev-only: render the live scene from any camera into an overlay, to inspect the track.
//   __shot({ from: [x,y,z], to: [x,y,z], fov })   perspective view
//   __shot({ top: [x,z], size })                   top-down map, returns a world -> pixel mapper
//   __shot()                                       close the overlay
//   __shot({ car: id, at: [forward, right, up] })  look at a car
//   __run(seconds, onFrame)                        step the game at a fixed 60 fps, as fast as it
//                                                  will go; works in a hidden tab. __run() = back to live
import * as THREE from 'three'
import { race, session } from '../game/session'

export function installShot(get) {
  window.__r3f = get
  window.__THREE = THREE
  window.__session = session
  window.__race = race
  window.__run = (seconds, onFrame) => {
    const { setFrameloop, clock, advance, frameloop } = get()
    if (!seconds) { setFrameloop('always'); return }
    if (frameloop !== 'never') setFrameloop('never')
    for (let i = 0; i < seconds * 60; i++) {
      advance(clock.elapsedTime + 1 / 60)
      if (onFrame?.(i / 60) === false) break
    }
  }
  window.__shot = (o) => {
    let box = document.getElementById('dev-shot')
    if (!o) return box?.remove()
    const { gl, scene } = get(), w = 1000, h = 700
    if (o.car !== undefined) {
      const { pos: p, heading: a } = session.entries[o.car], [f, r, u] = o.at || [5, 3, 1.2]
      o = { fov: 42, ...o, to: [p.x, p.y, p.z], from: [p.x + Math.sin(a) * f - Math.cos(a) * r, p.y + u, p.z + Math.cos(a) * f + Math.sin(a) * r] }
    }
    let cam, map
    if (o.top) {
      const s = o.size || 300, hh = (s * h) / w
      cam = new THREE.OrthographicCamera(-s / 2, s / 2, hh / 2, -hh / 2, 1, 2000)
      cam.position.set(o.top[0], 900, o.top[1])
      cam.up.set(0, 0, -1)
      cam.lookAt(o.top[0], 0, o.top[1])
      map = (x, z) => [((x - o.top[0]) / s + 0.5) * w, ((z - o.top[1]) / hh + 0.5) * h]
    } else {
      cam = new THREE.PerspectiveCamera(o.fov || 55, w / h, 0.2, 4000)
      cam.position.set(...o.from)
      cam.lookAt(...o.to)
    }
    cam.updateMatrixWorld()
    const rt = new THREE.WebGLRenderTarget(w, h, { samples: 4, type: THREE.HalfFloatType })
    const fog = scene.fog, buf = new Uint16Array(w * h * 4)
    if (o.top) scene.fog = null
    gl.setRenderTarget(rt)
    gl.clear()
    gl.render(scene, cam)
    gl.readRenderTargetPixels(rt, 0, 0, w, h, buf)
    gl.setRenderTarget(null)
    scene.fog = fog
    rt.dispose()
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    const x = c.getContext('2d'), im = x.createImageData(w, h)
    const conv = (v) => { const l = THREE.DataUtils.fromHalfFloat(v); return 255 * Math.pow(Math.min(1, l / (0.6 + l * 0.6)), 1 / 2.2) }
    for (let y = 0; y < h; y++) for (let i = 0; i < w; i++) {
      const a = ((h - 1 - y) * w + i) * 4, b = (y * w + i) * 4
      for (let k = 0; k < 3; k++) im.data[b + k] = conv(buf[a + k])
      im.data[b + 3] = 255
    }
    x.putImageData(im, 0, 0)
    if (!box) {
      box = document.createElement('div')
      box.id = 'dev-shot'
      box.style = 'position:fixed;inset:0;z-index:9999;background:#000'
      document.body.append(box)
    }
    c.style = 'width:100%;height:100%;object-fit:contain'
    box.replaceChildren(c)
    return { ctx: x, map }
  }
}
