export function controls(canvas, host, options, signal) {
  const held = new Set()
  let pointer, lastX, lastY
  const look = () => host.playing && options.look?.() !== false
  function key(name, down) {
    if (held.has(name) === down || (down && !host.playing)) return
    if (down) held.add(name)
    else held.delete(name)
    host.key(name, down)
  }
  function keyboard(event) {
    const name = event.key.length === 1 ? event.key.toLowerCase() : event.key
    if (event.type === 'keyup') return key(name, false)
    if (event.repeat || event.altKey || event.ctrlKey || event.metaKey || !host.playing) return
    if (event.defaultPrevented || options.keyboard?.(name, event) === false) return
    key(name, true)
  }
  window.addEventListener('keydown', keyboard, { signal })
  window.addEventListener('keyup', keyboard, { signal })
  canvas.addEventListener('contextmenu', event => { if (look()) event.preventDefault() }, { signal })
  canvas.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || !look()) return
    pointer = event.pointerId
    lastX = event.clientX
    lastY = event.clientY
    if (event.pointerType !== 'mouse') canvas.setPointerCapture(pointer)
    else if (options.lock?.()) canvas.requestPointerLock?.()?.catch(() => {})
    key('Mouse1', true)
  }, { signal })
  window.addEventListener('pointermove', event => {
    if (!look()) return
    if (event.pointerType === 'mouse') {
      if (document.pointerLockElement === canvas || event.buttons & 2) host.move(event.movementX, event.movementY)
    } else if (event.pointerId === pointer) {
      host.move(event.clientX - lastX, event.clientY - lastY)
      lastX = event.clientX
      lastY = event.clientY
    }
  }, { signal })
  function release(event) {
    if (event.pointerId !== pointer) return
    pointer = null
    key('Mouse1', false)
  }
  window.addEventListener('pointerup', release, { signal })
  window.addEventListener('pointercancel', release, { signal })
  return {
    held, key,
    clear() {
      pointer = null
      held.clear()
      if (document.pointerLockElement === canvas) document.exitPointerLock()
      options.release?.()
    },
  }
}
