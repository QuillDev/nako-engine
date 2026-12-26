// Starts the editor, loads its models, and adds held keys, other mouse buttons and touch.
import { start, take, view } from './scene.js'

const KIND = { wheel: 2, move: 4, up: 5, key: 1, release: 100, grab: 101, lean: 102, look: 103, stop: 104, status: 105 }
const MODELS = ['nako']
const encoder = new TextEncoder()
let tell = () => 0
const wake = () => dispatchEvent(new Event('nako-wake'))

async function load(url) {
  const answer = await fetch(new URL(url, import.meta.url))
  if (!answer.ok) throw Error("Couldn't load. Refresh to try again.")
  return new Uint8Array(await answer.arrayBuffer())
}

export const app = {
  wasm: load('./app.wasm'),
  keep: 'nako-engine',
  start(e, handle, put) {
    tell = (kind, a = 0, b = 0, c = 0, d = 0, text = '') => {
      const bytes = encoder.encode(text)
      return put(bytes, at => e.nako_event(handle, kind, 0, a, b, c, d, at, bytes.length))
    }
    const say = text => { tell(KIND.status, 0, 0, 0, 0, text); wake() }
    if (!start()) return say("This browser can't show 3D")
    take(e, handle, 0, 1, 0, 0)
    void (async () => {
      let ok = true
      for (const name of MODELS) {
        const file = await load(`./${name}.vrm`)
        const numbers = e.blood_alloc(16, 16) >>> 0
        ok = !!put(encoder.encode(name), at => put(file, from => e.nako_model(handle, at, name.length, from, file.length, numbers, 4)))
        if (ok) take(e, handle, ...new Uint32Array(e.memory.buffer, numbers, 4).slice())
        e.blood_free(numbers, 16)
      }
      if (ok) say('')
      else wake()
    })().catch(() => say("Nako couldn't load. Refresh to try again."))
  },
}

// These run before Nako UI's own listeners, which are added when the window opens.
const typing = target => target instanceof HTMLInputElement
addEventListener('keyup', v => { if (!typing(v.target) && tell(KIND.release, 0, 0, 0, 0, v.key)) { v.preventDefault(); wake() } }, true)
addEventListener('blur', () => { tell(KIND.stop); wake() })
addEventListener('contextmenu', v => v.preventDefault())
addEventListener('pointerdown', v => {
  if (v.pointerType !== 'touch' && v.button > 0 && tell(KIND.grab, v.clientX, v.clientY, v.button === 1 ? 1 : 0)) { v.preventDefault(); wake() }
}, true)

const stick = document.getElementById('stick'), knob = document.getElementById('knob'), jump = document.getElementById('jump')
/** What each finger is doing. The first one on the editor is left to Nako UI until a second joins it. */
const fingers = new Map()
let pinch = null

function lean(v) {
  const box = stick.getBoundingClientRect(), reach = box.width / 2
  let x = (v.clientX - box.x) / reach - 1, y = (v.clientY - box.y) / reach - 1
  const far = Math.max(1, Math.hypot(x, y))
  x /= far; y /= far
  knob.style.transform = `translate(${x * reach * 0.6}px, ${y * reach * 0.6}px)`
  // A thumb resting near the middle stands still.
  Math.hypot(x, y) < 0.2 ? tell(KIND.lean) : tell(KIND.lean, x, -y)
}
function measure() {
  const [a, b] = [...fingers.values()].filter(one => one.does === 'edit')
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, far: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) }
}

addEventListener('pointerdown', v => {
  if (v.pointerType !== 'touch') return
  const own = { x: v.clientX, y: v.clientY, does: 'edit' }
  if (v.target === stick) own.does = 'walk'
  else if (v.target === jump) own.does = 'jump'
  else if (view.plays) { if (v.clientY < view.y) return; own.does = 'look' }
  fingers.set(v.pointerId, own)
  if (own.does === 'edit') {
    if ([...fingers.values()].filter(one => one.does === 'edit').length !== 2) return
    const now = measure()
    tell(KIND.up)
    if (tell(KIND.grab, now.x, now.y, 1) !== 2) return
    pinch = now
  }
  v.preventDefault()
  v.stopImmediatePropagation()
  if (own.does === 'walk') lean(v)
  if (own.does === 'jump') tell(KIND.key, 0, 0, 0, 0, ' ')
  wake()
}, true)
addEventListener('pointermove', v => {
  const own = fingers.get(v.pointerId)
  if (!own) return
  const [dx, dy] = [v.clientX - own.x, v.clientY - own.y]
  own.x = v.clientX; own.y = v.clientY
  if (own.does === 'edit' && !pinch) return
  v.stopImmediatePropagation()
  if (own.does === 'walk') lean(v)
  if (own.does === 'look') tell(KIND.look, dx, dy)
  if (own.does === 'edit' && [...fingers.values()].filter(one => one.does === 'edit').length === 2) {
    const now = measure()
    tell(KIND.move, now.x, now.y)
    tell(KIND.wheel, now.x, now.y, 0, -100 * Math.log(now.far / pinch.far) / Math.log(1.12))
    pinch = now
  }
  wake()
}, true)
for (const type of ['pointerup', 'pointercancel']) addEventListener(type, v => {
  const own = fingers.get(v.pointerId)
  if (!own) return
  fingers.delete(v.pointerId)
  if (own.does === 'edit' && !pinch) return
  v.stopImmediatePropagation()
  if (own.does === 'walk') { knob.style.transform = ''; tell(KIND.lean) }
  if (own.does === 'edit') { tell(KIND.up); if (![...fingers.values()].some(one => one.does === 'edit')) pinch = null }
  wake()
}, true)
