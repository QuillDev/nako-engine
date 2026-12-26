// Nako UI's window, with the scene drawn under it after each step.
import { openWindow as open } from './nako-window.js'
import { draw } from './scene.js'
export * from './blood-window.js'

export async function openWindow(...args) {
  const own = await open(...args), run = own.step
  // The frame just returned points into Blood's memory, so the scene waits until it has been used.
  own.step = (...args) => { const result = run(...args); queueMicrotask(() => draw(own.exports, own.handle)); return result }
  return own
}
