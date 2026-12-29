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
  const [wasm, data] = await Promise.all([unpack('@wasm@'), unpack('@bundle@')])
  const env = webgl(canvas, () => e.memory, () => { lost = false; resume() })
  const { instance: { exports: e } } = await WebAssembly.instantiate(wasm, { env })
  e.__wasm_call_ctors()
  function pass(bytes, run) {
    const start = e.blood_alloc(bytes.length, 16) >>> 0
    new Uint8Array(e.memory.buffer, start, bytes.length).set(bytes)
    try { return run(start, bytes.length) } finally { e.blood_free(start, bytes.length) }
  }
  const at = pass(data, (start, n) => e.nako_open(start, n, +reduced.matches))
  if (!at) return failed()
  function wake() {
    if (!request && !lost && visible && !document.hidden) request = requestAnimationFrame(step)
  }
  function step(now) {
    request = 0
    const seconds = last == null ? 1 / 60 : Math.min(.05, (now - last) / 1000)
    last = now
    const result = e.nako_step(at, seconds, +reduced.matches, +redraw)
    redraw = !result
    if (!result && ++retries > 2) { lost = true; failed(); return }
    if (result) retries = 0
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
  function send(input) {
    const grip = pass(encoder.encode(JSON.stringify(input)), (start, n) => e.nako_input(at, start, n))
    canvas.style.cursor = ['pointer', 'grab', 'grabbing'][grip]
    wake()
  }
  for (const [name, phase] of Object.entries({pointerdown:'Down', pointermove:'Move', pointerup:'Up', pointerleave:'Exit', pointercancel:'Cancel', lostpointercapture:'Cancel'})) {
    canvas.addEventListener(name, event => {
      if (!event.isPrimary || (pointer != null && event.pointerId !== pointer)) return
      if (phase === 'Down') {
        if (event.button !== 0) return
        pointer = event.pointerId
        canvas.setPointerCapture(pointer)
      }
      if (phase === 'Up' || phase === 'Cancel') {
        if (pointer == null) return
        pointer = null
      }
      const r = canvas.getBoundingClientRect()
      send({phase, x:(event.clientX - r.left) * canvas.width / r.width, y:(event.clientY - r.top) * canvas.height / r.height})
      if (phase === 'Up' && event.pointerType !== 'mouse') send({phase:'Exit'})
    })
  }
  for (const name of ['keydown', 'keyup']) addEventListener(name, event => {
    if (!event.repeat) send({phase:name === 'keydown' ? 'KeyDown' : 'KeyUp', key:event.key})
  })
  addEventListener('blur', () => { pointer = null; send({phase:'Cancel'}) })
  addEventListener('pagehide', event => { if (!event.persisted) { lost = true; cancelAnimationFrame(request); e.nako_close(at) } })
  document.addEventListener('visibilitychange', resume)
  canvas.addEventListener('webglcontextlost', () => { lost = true; resume() })
  reduced.addEventListener('change', resume)
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; resume() }).observe(canvas)
  wake()
}
play().catch(error => { console.error(error); failed() })
