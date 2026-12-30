// A trap or a thrown import retires the whole instance, including blood_free.
// Stop before notifying the host: closing the mixer and session also calls Wasm.
export function guardExports(exports, fail) {
  let retired = false
  function guard(call) {
    return (...args) => {
      if (retired) return
      try { return call(...args) }
      catch (error) { retired = true; fail(error); throw error }
    }
  }
  return Object.fromEntries(Object.entries(exports).map(([name, value]) =>
    [name, typeof value === 'function' ? guard(value) : value]))
}
