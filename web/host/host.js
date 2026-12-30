import { openBrowser } from './webgpu/browser.js'
import { connectMixer } from './mixer.js'
import { guardExports } from './wasm.js'
import { controls } from './controls.js'

async function bundle(progress) {
  const response = await fetch(new URL('./game.bin', import.meta.url))
  if (!response.ok) throw Error('Could not load game data')
  const size = Number(response.headers.get('content-length'))
  if (!progress || !size || !response.body || response.headers.has('content-encoding')) return new Uint8Array(await response.arrayBuffer())
  const data = new Uint8Array(size), reader = response.body.getReader()
  let offset = 0
  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    data.set(value, offset)
    offset += value.length
    progress(offset / size)
  }
  if (offset !== size) throw Error('Incomplete game data')
  return data
}

function context() {
  try { return new AudioContext() } catch { return null }
}

export async function play(canvas, options = {}) {
  let e, at, host, lost, failed = false
  function fail(error) {
    if (failed) return
    failed = true
    lost = error
    if (host) {
      try { host.close(false) } finally {
        const report = options.error ?? console.error
        report(error)
      }
    }
  }
  const gpu = await openBrowser(canvas, () => e.memory, fail, { needsGpu: true })
  if (!gpu) throw Error('WebGPU unavailable')
  function pass(bytes, call, ...args) {
    const start = e.blood_alloc(bytes.length, 16) >>> 0
    try {
      new Uint8Array(e.memory.buffer, start, bytes.length).set(bytes)
      return call(start, bytes.length, ...args)
    } finally { e.blood_free(start, bytes.length) }
  }
  try {
    const [wasm, data] = await Promise.all([
      WebAssembly.instantiateStreaming(fetch(new URL('./app.wasm', import.meta.url)), { env: gpu.imports }),
      bundle(options.progress),
    ])
    if (failed) throw lost
    e = guardExports(wasm.instance.exports, fail)
    e.__wasm_call_ctors?.()
    at = pass(data, e.play_open)
    if (!at) throw Error('Could not open game')
    const session = launch(canvas, options, e, at, pass, gpu, fail)
    host = session.host
    session.sync()
    return host
  } catch (error) {
    if (host) host.close(false)
    else {
      try { if (at) e.play_close(at) } finally { gpu.close() }
    }
    throw error
  }
}

function launch(canvas, options, e, at, pass, gpu, fail) {
  const encoder = new TextEncoder(), decoder = new TextDecoder()
  const slot = options.save && `nako-games/${options.save}`
  const every = options.every ?? 180
  let age = 0, writable = !!slot, previous = '', closed = false
  function send(call, name, ...args) {
    if (!closed) return pass(encoder.encode(name), call.bind(null, at), ...args)
  }
  function read(save) {
    if (closed) return ''
    let size = 1024
    while (true) {
      const start = e.blood_alloc(size, 16) >>> 0
      let n
      try {
        n = e.play_text(at, +save, start, size) >>> 0
        if (n <= size) return decoder.decode(new Uint8Array(e.memory.buffer, start, n))
      } finally { e.blood_free(start, size) }
      size = n
    }
  }
  if (slot) {
    try { previous = localStorage.getItem(slot) ?? '' }
    catch (error) { writable = false; console.warn('Could not load save', error) }
    if (previous && !send(e.play_resume, previous)) {
      writable = false
      console.warn('Incompatible save left untouched')
    }
  }
  function save() {
    age = 0
    if (!writable || closed) return false
    const text = read(true)
    if (!text) return false
    if (text !== previous) {
      try {
        if ((localStorage.getItem(slot) ?? '') !== previous) {
          writable = false
          console.warn('Save changed in another tab')
          return false
        }
        localStorage.setItem(slot, text)
      } catch (error) { console.warn('Could not save', error); return false }
      previous = text
    }
    return true
  }

  const events = new AbortController(), { signal } = events
  const audio = options.audio === undefined ? context() : options.audio
  const mixer = connectMixer(e, (start, n) => e.play_audio(at, start, n), audio, options.destination, fail)
  let paused = false, sound = true, visible = true
  let request, last, dx = 0, dy = 0
  function wake() {
    if (host.playing && request == null) request = requestAnimationFrame(loop)
  }
  function loop(now) {
    request = null
    if (!host.playing) return
    try {
      const elapsed = last == null ? 0 : Math.min(.25, (now - last) / 1000)
      last = now
      const dt = options.delta?.(elapsed) ?? elapsed
      if (!(dt >= 0 && dt <= 60)) throw Error('Invalid frame time')
      const [w, h] = options.size?.() ?? [canvas.width, canvas.height]
      const status = e.play_draw(at, w, h, dt, dx, dy)
      dx = dy = 0
      if (!status) throw Error('Could not draw frame')
      age += elapsed
      if (every > 0 && age >= every) save()
      const again = options.frame?.(host)
      if (!host.playing) return
      if (sound) mixer?.pump()
      if (again ?? (status === 1 || input.held.size > 0)) wake()
      if (request == null) last = null
    } catch (error) { fail(error) }
  }
  function listen() {
    if (host.playing && sound && audio?.state === 'suspended') audio.resume().catch(() => {})
  }
  function release() {
    dx = dy = 0
    if (closed) return
    e.play_key(at, 0, 0, 0)
    input.clear()
  }
  function sync() {
    if (closed) return
    if (host.playing) { listen(); wake(); return }
    cancelAnimationFrame(request)
    request = last = null
    release()
    save()
    mixer?.stop()
    audio?.suspend().catch(() => {})
  }
  const host = {
    audio, gain: mixer?.gain, wake, save, release,
    get playing() { return !closed && !paused && visible && !document.hidden },
    pause(on = true) { paused = on; sync() },
    sound(on) {
      sound = on
      if (on) { listen(); wake() }
      else { mixer?.stop(); audio?.suspend().catch(() => {}) }
    },
    message() { return read(false) },
    action(name, x = 0, y = 0) { send(e.play_action, name, x, y); wake() },
    move(x, y) { dx += x; dy += y; wake() },
    key(name, down) { send(e.play_key, name, +down); wake() },
    tap(name) { input.key(name, true); input.key(name, false) },
    close(keep = true) {
      if (closed) return
      if (keep) save()
      closed = true
      events.abort()
      observer.disconnect()
      cancelAnimationFrame(request)
      try {
        mixer?.close()
        e.play_close(at)
      } finally {
        if (options.audio === undefined) audio?.close().catch(() => {})
        if (document.pointerLockElement === canvas) document.exitPointerLock()
        gpu.close()
      }
    },
  }
  const input = controls(canvas, host, options, signal)
  for (const name of ['pointerdown', 'pointerup', 'keydown']) window.addEventListener(name, listen, { signal })
  audio?.addEventListener('statechange', () => { if (audio.state === 'running') wake() }, { signal })
  window.addEventListener('blur', release, { signal })
  window.addEventListener('pagehide', event => { if (!event.persisted) host.close() }, { signal })
  document.addEventListener('visibilitychange', sync, { signal })
  const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync() })
  observer.observe(canvas)
  return { host, sync }
}
