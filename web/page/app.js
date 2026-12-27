// Starts the editor, loads its models, and adds held keys, other mouse buttons and touch.
const KIND = { wheel: 2, move: 4, up: 5, key: 1, release: 100, grab: 101, lean: 102, look: 103, stop: 104, status: 105, city: 106, aim: 107, about: 108, town: 109, assets: 110, lost: 111 }
// The cities that are models: the asset, where she starts and which way she faces in degrees.
const TOWNS = { 'neo-tokyo': ['city.neo-tokyo.whole', -7, 0.3, 35, 226], 'neo-tokyo-corner': ['city.neo-tokyo.corner', -0.3, 0.1, 3, 180], lights: ['room.lights.colours', -1.3, 0.05, 5, 180] }
const asked = new URLSearchParams(location.search).get('city'), city = Number(asked) || 0
const town = Object.hasOwn(TOWNS, asked ?? '') ? asked : null
const encoder = new TextEncoder()
let tell = () => 0, plays = () => false
// A scene that plays steps once a frame by itself. A step for each move of a finger would only draw frames nobody sees.
const wake = () => { if (document.documentElement.dataset.plays !== 'true') dispatchEvent(new Event('nako-wake')) }

async function load(url) {
  const answer = await fetch(new URL(url, import.meta.url))
  if (!answer.ok) throw Error("Couldn't load. Refresh to try again.")
  return new Uint8Array(await answer.arrayBuffer())
}

export const app = {
  wasm: load('./app.wasm'),
  // A city opened with ?city=100000 or ?city=neo-tokyo is never kept over the saved scene.
  keep: town ? `nako-engine-${town}` : city ? 'nako-engine-city' : 'nako-engine',
  start(e, handle, put) {
    tell = (kind, a = 0, b = 0, c = 0, d = 0, text = '') => {
      const bytes = encoder.encode(text)
      return put(bytes, at => e.nako_event(handle, kind, 0, a, b, c, d, at, bytes.length))
    }
    const say = text => { tell(KIND.status, 0, 0, 0, 0, text); wake() }
    plays = (x, y) => e.nako_plays_at(handle, x, y) > 0
    tell(KIND.about, 0, 0, 0, 0, JSON.stringify({ agent: navigator.userAgent, ratio: devicePixelRatio, screen: [screen.width, screen.height], cores: navigator.hardwareConcurrency, memory: navigator.deviceMemory, webgpu: !!navigator.gpu, city: town ?? city }))
    if (city) tell(KIND.city, Math.min(city, 2_500_000))
    if (town) { const [id, ...place] = TOWNS[town]; tell(KIND.town, ...place, id) }
    this.fetch = list => list.forEach(async ({ id, file }) => {
      try {
        const bytes = await load(`./${file}`), name = encoder.encode(id)
        put(name, at => put(bytes, from => e.nako_asset(handle, at, name.length, from, bytes.length)))
      } catch { tell(KIND.lost, 0, 0, 0, 0, id) }
      wake()
    })
    load('./registry.json').then(list => { tell(KIND.assets, 0, 0, 0, 0, new TextDecoder().decode(list)); wake() }, () => say("The assets couldn't load. Refresh to try again."))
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

// While the scene plays, the browser hides the mouse and it turns the camera. Escape gives it back, and a click takes it again.
const stage = document.getElementById('surface'), isHeld = () => document.pointerLockElement === stage
let played = false
const hold = () => { if (matchMedia('(pointer: fine)').matches) Promise.resolve(stage.requestPointerLock()).catch(() => {}) }
new MutationObserver(() => {
  const now = document.documentElement.dataset.plays === 'true'
  if (now === played) return
  played = now
  if (now) hold()
  else if (isHeld()) document.exitPointerLock()
}).observe(document.documentElement, { attributeFilter: ['data-plays'] })
addEventListener('pointermove', v => { if (isHeld()) { v.stopImmediatePropagation(); tell(KIND.aim, v.movementX, v.movementY); wake() } }, true)
addEventListener('pointerdown', v => {
  if (isHeld()) { v.preventDefault(); v.stopImmediatePropagation() }
  else if (played && v.pointerType === 'mouse' && plays(v.clientX, v.clientY)) hold()
}, true)
// The held mouse stays where it was, which may be over a button.
addEventListener('wheel', v => {
  if (!isHeld()) return
  v.preventDefault(); v.stopImmediatePropagation()
  tell(KIND.wheel, innerWidth / 2, innerHeight / 2, 0, v.deltaY * (v.deltaMode === 1 ? 24 : 1)); wake()
}, { capture: true, passive: false })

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
  else if (document.documentElement.dataset.plays === 'true') { if (!plays(v.clientX, v.clientY)) return; own.does = 'look' }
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
