// Nako UI's window, with the renderer's calls and the scene drawn under it after each step.
import { openWindow as open } from './nako-window.js'
import { openBrowser } from './webgpu/browser.js'
import { webgl } from './webgl.js'
import { save } from './save.js'
import { app } from './app.js'
export * from './blood-window.js'

// Blood names the calls of both renderers, and only one of them gets the canvas.
async function unused(bytes) {
  const calls = WebAssembly.Module.imports(await WebAssembly.compile(bytes)).filter(({ name }) => /^(webgl|browser)_/.test(name))
  return Object.fromEntries(calls.map(({ name }) => [name, () => { throw Error(`${name} has no canvas`) }]))
}

export async function openWindow(...args) {
  let memory
  const wake = () => dispatchEvent(new Event('nako-wake'))
  const canvas = document.getElementById('scene')
  const gpu = await openBrowser(canvas, () => memory, console.error, { needsGpu: true, restored: wake })
  const draws = gpu?.imports ?? webgl(canvas, () => memory, wake)
  let lastClip
  const clipScene = (x, y, w, h, radius, surround) => {
    const clip = `inset(${y}px calc(100% - ${x + w}px) calc(100% - ${y + h}px) ${x}px round ${radius}px)`
    if (lastClip === clip) return
    lastClip = clip
    canvas.style.clipPath = clip
    document.documentElement.style.backgroundColor = `#${surround.toString(16).padStart(6, '0')}`
  }
  const own = await open(...args, { ...await unused(args[0]), ...draws, nako_now: () => performance.now(), nako_has_webgpu: () => Number(!!gpu), nako_clip_scene: clipScene })
  memory = own.exports.memory
  const { exports: e, handle, step: run } = own
  function keep() {
    const length = e.nako_recording(handle, 0, 0) >>> 0, at = e.blood_alloc(length, 16) >>> 0
    e.nako_recording(handle, at, length)
    save('nako-profile', new Uint8Array(memory.buffer, at, length))
    e.blood_free(at, length)
  }
  function fetches() {
    const length = e.nako_fetches(handle, 0, 0) >>> 0, at = e.blood_alloc(length, 16) >>> 0
    e.nako_fetches(handle, at, length)
    const list = JSON.parse(new TextDecoder().decode(new Uint8Array(memory.buffer, at, length)))
    e.blood_free(at, length)
    return list
  }
  const draw = () => {
    const state = e.nako_draw(handle, Math.min(devicePixelRatio || 1, 2), document.timeline.currentTime ?? performance.now())
    document.documentElement.dataset.plays = (state & 1) > 0
    if (state & 2) wake()
    if (state & 4) keep()
    if (state & 8) requestAnimationFrame(wake)
    if (state & 16) app.fetch(fetches())
  }
  // The frame just returned points into Blood's memory, so the scene waits until it has been used.
  own.step = (...args) => { const result = run(...args); queueMicrotask(draw); return result }
  return own
}
