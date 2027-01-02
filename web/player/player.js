// Host only: one canvas, raw input in project coordinates and a display clock.
const canvas = document.querySelector('canvas')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const encoder = new TextEncoder()
async function unpack(text) {
  const data = Uint8Array.from(atob(text), c => c.charCodeAt(0))
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}
function failed() { document.body.textContent = 'Could not play this project. Check the files and WebGL 2 support.' }
async function play() {
  let request, last, retries = 0, redraw = true, visible = true, lost = false, pointer = null
  let loading = document.getElementById('loading')
  const [wasm, data] = await Promise.all([unpack('@wasm@'), unpack('@bundle@')])
  const env = webgl(canvas, () => e.memory, () => { lost = false; resume() })
  const { instance } = await WebAssembly.instantiate(wasm, { env })
  let stopped = false
  const e = guardExports(instance.exports, () => {
    stopped = true
    cancelAnimationFrame(request)
    failed()
  })
  e.__wasm_call_ctors()
  function pass(bytes, run) {
    const start = e.blood_alloc(bytes.length, 16) >>> 0
    new Uint8Array(e.memory.buffer, start, bytes.length).set(bytes)
    try { return run(start, bytes.length) } finally { e.blood_free(start, bytes.length) }
  }
  const at = pass(data, (start, n) => e.nako_open(start, n, +reduced.matches))
  if (!at) return failed()
  // How many of the canvas's pixels there are for each of the project's.
  let scale = 1
  if (e.nako_fills(at)) {
    canvas.classList.add('fills')
    new ResizeObserver(() => {
      if (stopped) return
      const r = canvas.getBoundingClientRect(), ratio = Math.min(devicePixelRatio || 1, 2)
      if (!r.width || !r.height) return
      scale = e.nako_fit(at, Math.round(r.width * ratio), Math.round(r.height * ratio), ratio)
      redraw = true
      wake()
    }).observe(canvas)
  }
  function read(call) {
    const n = call(0, 0)
    if (!n) return ''
    const start = e.blood_alloc(n, 16) >>> 0
    try { call(start, n); return new TextDecoder().decode(new Uint8Array(e.memory.buffer, start, n).slice()) } finally { e.blood_free(start, n) }
  }
  // Storage can be blocked or full. The game still plays without it.
  const name = read((start, n) => e.nako_save_name(at, start, n))
  const place = name && `nako-games/${name}`, settings = `${place}/settings`
  const slot = n => n > 1 ? `${place}/${n}` : place
  let played = 0
  function keep() {
    played = 0
    if (!place || stopped || lost) return
    const text = read((start, n) => e.nako_save(at, start, n))
    if (text) store(slot(e.nako_slot(at)), text)
  }
  function store(key, text) {
    try { localStorage.setItem(key, text) } catch (error) { console.warn('Could not save', error) }
  }
  function offer(key, take) {
    const text = localStorage.getItem(key)
    if (!text || pass(encoder.encode(text), take)) return
    localStorage.setItem(`${key}.unusable`, text)
    localStorage.removeItem(key)
  }
  if (place) try {
    for (let i = 1; i <= e.nako_slots(at); i++) offer(slot(i), (start, n) => e.nako_offer(at, i, start, n))
    offer(settings, (start, n) => e.nako_offer_settings(at, start, n))
  } catch (error) {
    if (stopped) throw error
    console.warn('Could not read the save', error)
  }
  const every = e.nako_save_every(at)
  let audio
  try { audio = new AudioContext() } catch { audio = null }
  const mixer = connectMixer(e, (start, n) => e.nako_audio(at, start, n), audio, undefined, error => console.warn('Could not play sound', error))
  // Browsers keep sound off until the first press.
  function listen() {
    if (!stopped && !document.hidden && audio?.state === 'suspended') audio.resume().catch(() => {})
  }
  for (const name of ['pointerdown', 'pointerup', 'keydown']) addEventListener(name, listen)
  function wake() {
    if (!stopped && !request && !lost && visible && !document.hidden) request = requestAnimationFrame(step)
  }
  function step(now) {
    request = 0
    const seconds = last == null ? 1 / 60 : Math.min(.05, (now - last) / 1000)
    last = now
    const result = e.nako_step(at, seconds, +reduced.matches, +redraw, +(audio?.state === 'running'))
    syncMouse()
    redraw = !result
    if (!result && ++retries > 2) { lost = true; failed(); return }
    if (result) {
      retries = 0
      if (loading) { loading.remove(); loading = null }
    }
    played += seconds
    if (e.nako_wants_save(at) || every > 0 && played >= every) keep()
    if (place) { const text = read((start, n) => e.nako_settings(at, start, n)); if (text) store(settings, text) }
    mixer?.pump()
    if (result === 1) last = null
    else wake()
  }
  function resume() {
    cancelAnimationFrame(request)
    request = 0
    last = null
    redraw = true
    wake()
  }
  let looking = false, pending = false, released = false
  const locked = () => document.pointerLockElement === canvas
  function syncMouse(press = false) {
    if (stopped) return
    const wants = !!e.nako_mouse_look(at)
    const entering = wants && !looking
    looking = wants
    if (!looking) {
      released = false
      if (locked()) document.exitPointerLock()
    } else if ((entering || press) && !locked() && !pending && canvas.requestPointerLock && navigator.userActivation?.isActive) {
      pending = true
      canvas.requestPointerLock()?.catch(() => { pending = false })
    }
  }
  document.addEventListener('pointerlockerror', () => { pending = false })
  document.addEventListener('pointerlockchange', () => {
    pending = false
    if (locked()) {
      if (!looking || stopped) document.exitPointerLock()
    } else if (looking) {
      released = true
      send({phase:'Cancel'})
    }
  })
  canvas.addEventListener('mousemove', event => {
    if (looking && (locked() || event.buttons & 1)) send({phase:'Look', x:event.movementX, y:event.movementY})
  })
  function send(input) {
    if (stopped) return
    const grip = pass(encoder.encode(JSON.stringify(input)), (start, n) => e.nako_input(at, start, n))
    syncMouse()
    canvas.style.cursor = ['pointer', 'grab', 'grabbing'][grip]
    // Browsers only allow this while handling a press.
    const text = read((start, n) => e.nako_copy(at, start, n))
    if (text) navigator.clipboard?.writeText(text).catch(error => console.warn('Could not copy', error))
    wake()
  }
  const fingers = new Set()
  for (const [name, phase] of Object.entries({pointerdown:'Down', pointermove:'Move', pointerup:'Up', pointerleave:'Exit', pointercancel:'Cancel', lostpointercapture:'Cancel'})) {
    canvas.addEventListener(name, event => {
      const touch = event.pointerType === 'touch', finger = event.pointerId
      const place = () => {
        const r = canvas.getBoundingClientRect()
        return {x:(event.clientX - r.left) * canvas.width / r.width / scale, y:(event.clientY - r.top) * canvas.height / r.height / scale}
      }
      // Every finger counts, so one can steer while another presses.
      if (touch) {
        if (phase === 'Down') { fingers.add(finger); canvas.setPointerCapture(finger) }
        else if (!fingers.has(finger)) return
        if (phase === 'Up' || phase === 'Cancel') fingers.delete(finger)
        send({phase, touch, finger, ...place()})
        if (phase === 'Up') send({phase:'Exit', touch, finger})
        return
      }
      if (!event.isPrimary || (pointer != null && event.pointerId !== pointer)) return
      if (looking && pointer == null) {
        if (phase === 'Down' && event.button === 0) syncMouse(true)
        return
      }
      if (phase === 'Down') {
        if (event.button !== 0) return
        pointer = event.pointerId
        canvas.setPointerCapture(pointer)
      }
      if (phase === 'Up' || phase === 'Cancel') {
        if (pointer == null) return
        pointer = null
      }
      send({phase, ...place()})
      if (phase === 'Up' && event.pointerType !== 'mouse') send({phase:'Exit'})
    })
  }
  // One notch of a wheel is 100 pixels or 3 lines. Pages around the game still scroll, and Ctrl still zooms.
  const fills = e.nako_fills(at)
  canvas.addEventListener('wheel', event => {
    if (event.ctrlKey) return
    if (fills) event.preventDefault()
    send({phase:'Wheel', y:event.deltaY / (event.deltaMode ? 3 : 100)})
  }, {passive:false})
  // Holding a finger down isn't a right click.
  canvas.addEventListener('contextmenu', event => { if (event.pointerType !== 'mouse') event.preventDefault() })
  const held = new Map()
  for (const name of ['keydown', 'keyup']) addEventListener(name, event => {
    if (event.repeat) return
    if (looking && !released && name === 'keydown' && event.key !== 'Escape') syncMouse(true)
    const code = event.code || event.key
    const key = held.get(code) ?? (looking && event.key.length === 1 ? event.key.toLowerCase() : event.key)
    if (name === 'keydown') held.set(code, key)
    else held.delete(code)
    send({phase:name === 'keydown' ? 'KeyDown' : 'KeyUp', key})
  })
  addEventListener('blur', () => { pointer = null; fingers.clear(); held.clear(); send({phase:'Cancel'}) })
  addEventListener('pagehide', event => {
    if (stopped) return
    keep()
    if (!event.persisted) {
      mixer?.close()
      stopped = true
      cancelAnimationFrame(request)
      e.nako_close(at)
    }
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { keep(); mixer?.stop(); audio?.suspend().catch(() => {}) } else listen()
    resume()
  })
  canvas.addEventListener('webglcontextlost', () => { lost = true; resume() })
  reduced.addEventListener('change', resume)
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; resume() }).observe(canvas)
  wake()
}
play().catch(error => { console.error(error); failed() })
