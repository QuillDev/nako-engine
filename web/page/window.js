// The native window draws the editor over a separate scene canvas.
import { createWindow } from './native.js'
import { connect } from './messages.js'
import { openBrowser } from './browser.js'
import { webgl } from './webgl.js'
import { save } from './save.js'
import { app } from './app.js'

// Blood names the calls of both renderers, and only one of them gets the canvas.
function unused(module) {
  const calls = WebAssembly.Module.imports(module).filter(({ name }) => /^(webgl|browser)_/.test(name))
  return Object.fromEntries(calls.map(({ name }) => [name, () => { throw Error(`${name} has no canvas`) }]))
}

function onError(error) {
  console.error(error)
  const note = document.getElementById('error')
  note.hidden = false
  note.textContent = error.message
}

async function start() {
  let memory, page
  const wake = () => page?.wake()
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
  page = await createWindow({
    canvas: document.getElementById('surface'), transparent: true, onError,
    imports: module => ({ ...unused(module), ...draws, nako_now: () => performance.now(), nako_has_webgpu: () => Number(!!gpu), nako_clip_scene: clipScene }),
  })
  if (page.signal.aborted) return
  const e = page.wasm
  memory = e.memory
  let handle
  try { handle = e.native_open(innerWidth, innerHeight, Number(matchMedia('(prefers-reduced-motion: reduce)').matches)) }
  catch (error) { page.fail(error); return }
  if (!handle) { page.stop(); throw Error('The window could not open.') }
  const messages = connect(page, handle, { keep: app.keep })
  app.start(page, handle, messages, wake)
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
  page.run(() => {
    if (document.hidden) return true
    const state = e.native_turn(handle)
    if (!state) return false
    messages.serve()
    if (page.signal.aborted) return false
    if (state === 2) wake()
    draw()
    return true
  })
}

start().catch(onError)
