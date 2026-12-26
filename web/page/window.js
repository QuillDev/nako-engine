// Nako UI's window, with the renderer's calls and the scene drawn under it after each step.
import { openWindow as open } from './nako-window.js'
import { webgl } from './webgl.js'
export * from './blood-window.js'

export async function openWindow(...args) {
  let memory
  const own = await open(...args, webgl(document.getElementById('scene'), () => memory))
  memory = own.exports.memory
  const run = own.step
  const draw = () => { document.documentElement.dataset.plays = own.exports.nako_draw(own.handle, Math.min(devicePixelRatio || 1, 2)) > 0 }
  // The frame just returned points into Blood's memory, so the scene waits until it has been used.
  own.step = (...args) => { const result = run(...args); queueMicrotask(draw); return result }
  return own
}
