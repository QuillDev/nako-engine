// Flies the same path with each way to draw, then with WebGL on a second load, and saves what each took.
const WAYS = [
  ['Two passes, parts timed apart', { way: 'two', straight: false, splits: true }],
  ['Two passes', { way: 'two', straight: false, splits: false }],
  ['Hidden cubes first, one pass', { way: 'ahead', straight: false, splits: false }],
  ['Hidden cubes first, one pass, on the canvas', { way: 'ahead', straight: true, splits: false }],
  ['All in view, one pass', { way: 'view', straight: false, splits: false }],
  ['All in view, one pass, on the canvas', { way: 'view', straight: true, splits: false }],
]
import { save } from './save.js'

const LOOK = 103, FRAMES = 240, SKIP = 40, ROUNDS = 2, KEY = 'nako-compare'
const params = new URLSearchParams(location.search)

/** What a white slope on black comes out as along its edge. Blended right it has 137, 188 and 225, and 64, 128 and 191 otherwise. */
async function edges() {
  const adapter = await navigator.gpu?.requestAdapter(), device = await adapter?.requestDevice()
  if (!device) return null
  const S = 'bgra8unorm-srgb', out = {}
  const module = device.createShaderModule({ code: '@vertex fn v(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(array(vec2f(-1, -1), vec2f(1, -1), vec2f(-.93, 1))[i], 0, 1); } @fragment fn f() -> @location(0) vec4f { return vec4f(1); }' })
  const pipeline = device.createRenderPipeline({ layout: 'auto', vertex: { module }, fragment: { module, targets: [{ format: S }] }, multisample: { count: 4 } })
  for (const [name, format] of [['own picture', S], ['canvas', 'bgra8unorm']]) {
    const make = (sampleCount, usage) => device.createTexture({ size: [64, 64], format, viewFormats: [S], sampleCount, usage })
    const to = make(1, 17), encoder = device.createCommandEncoder(), read = device.createBuffer({ size: 256 * 64, usage: 9 })
    const pass = encoder.beginRenderPass({ colorAttachments: [{ view: make(4, 16).createView({ format: S }), resolveTarget: to.createView({ format: S }), loadOp: 'clear', clearValue: [0, 0, 0, 1], storeOp: 'discard' }] })
    pass.setPipeline(pipeline); pass.draw(3); pass.end()
    encoder.copyTextureToBuffer({ texture: to }, { buffer: read, bytesPerRow: 256 }, [64, 64])
    device.queue.submit([encoder.finish()])
    await read.mapAsync(1)
    const count = {}
    new Uint8Array(read.getMappedRange()).forEach((v, i) => { if (i % 4 === 0) count[v] = (count[v] ?? 0) + 1 })
    out[name] = count
  }
  device.destroy()
  return out
}

export function compare(e, handle, gpu, draws) {
  const panel = document.createElement('div'), label = document.createElement('p'), start = document.createElement('button')
  panel.id = 'compare'; start.textContent = 'Start benchmark'; start.hidden = true; label.textContent = 'Loading…'
  panel.append(label, start); document.body.append(panel)
  const wake = () => dispatchEvent(new Event('nako-wake'))
  const runs = gpu ? Array(ROUNDS).fill(WAYS).flat() : Array(ROUNDS).fill([['WebGL', null]]).flat()
  let at = -1, n = 0, was = 0, seen = 0, own = null
  const all = []
  const turn = back => { for (let i = 0; i < (back ? n : 1); i++) { const k = back ? n - 1 - i : n; e.nako_event(handle, LOOK, 0, back ? -2 : 2, (Math.floor(k / 60) % 2 ? -0.3 : 0.3) * (back ? -1 : 1), 0, 0, 0, 0) } }
  function next() {
    if (own) all.push(own)
    if (++at === runs.length) return void finish()
    const [name, tune] = runs[at]
    if (tune) Object.assign(gpu.tune, tune)
    own = { name, gaps: [], gpu: [], busy: [], cubes: [], parts: [] }
    n = 0
    label.textContent = `${gpu ? 'WebGPU' : 'WebGL'}: ${at + 1} of ${runs.length}`
  }
  async function finish() {
    at = -1; own = null
    if (gpu) {
      Object.assign(gpu.tune, WAYS[1][1])
      sessionStorage.setItem(KEY, JSON.stringify({ agent: navigator.userAgent, size: [document.getElementById('scene').width, document.getElementById('scene').height], transient: GPUTextureUsage.TRANSIENT_ATTACHMENT ?? null, edges: await edges().catch(x => String(x)), runs: all }))
      params.set('gl', ''); location.search = params
      return
    }
    const result = JSON.parse(sessionStorage.getItem(KEY) ?? '{"runs":[]}')
    result.runs.push(...all)
    sessionStorage.removeItem(KEY)
    const keep = () => save('nako-benchmark', JSON.stringify(result))
    keep()
    label.textContent = 'Done. The file is in your downloads.'
    start.textContent = 'Save again'; start.hidden = false
    start.onclick = keep
    window.compared = result
  }
  const begin = () => {
    start.hidden = true
    // The screen going dark would stop the run.
    navigator.wakeLock?.request('screen').catch(() => {})
    const play = [...document.querySelectorAll('#access button')].find(b => /^Play/.test(b.getAttribute('aria-label') ?? b.textContent))
    play?.click()
    setTimeout(() => { was = 0; next(); wake() }, 1500)
  }
  start.onclick = begin
  // The second half starts by itself, once the models are in.
  const ready = () => {
    if (!document.documentElement.dataset.ready) return void setTimeout(ready, 200)
    if (!gpu && params.has('gl') && sessionStorage.getItem(KEY)) { label.textContent = 'WebGL next…'; setTimeout(begin, 2000) }
    else { label.textContent = ''; start.hidden = false }
  }
  ready()
  return state => {
    if (at < 0) return
    // A frame that was put off is not a frame.
    const now = document.timeline.currentTime, r = gpu?.report(1), ms = gpu ? r.ms : draws.webgl_gpu_ms(0)
    if (now === was) return
    if (n >= SKIP) {
      own.gaps.push(now - was)
      if (!gpu) own.busy.push(ms)
      else if (r.count !== seen) { own.gpu.push(r.ms); own.busy.push(r.busy); own.cubes.push(r.spots); if (r.detailed) own.parts.push([...r.parts]) }
    }
    seen = r?.count ?? 0; was = now
    turn(false)
    if (++n === FRAMES) { turn(true); next() }
    if (at >= 0 && !(state & 1)) requestAnimationFrame(wake)
  }
}
