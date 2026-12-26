// Nako UI's window, with the renderer's calls and the scene drawn under it after each step.
import { openWindow as open } from './nako-window.js'
import { webgl } from './webgl.js'
export * from './blood-window.js'

export async function openWindow(...args) {
  let memory
  const own = await open(...args, webgl(document.getElementById('scene'), () => memory, () => dispatchEvent(new Event('nako-wake'))))
  memory = own.exports.memory
  const run = own.step
  // What our own code took since the last draw, for the figures F3 shows.
  let spent = 0
  const draw = () => {
    const from = performance.now(), cpu = spent
    const state = own.exports.nako_draw(own.handle, Math.min(devicePixelRatio || 1, 2), document.timeline.currentTime ?? from, cpu)
    spent = performance.now() - from
    document.documentElement.dataset.plays = (state & 1) > 0
    if (state & 2) dispatchEvent(new Event('nako-wake'))
  }
  // The frame just returned points into Blood's memory, so the scene waits until it has been used.
  own.step = (...args) => { const from = performance.now(), result = run(...args); spent += performance.now() - from; queueMicrotask(draw); return result }
  return own
}
