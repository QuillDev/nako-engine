/** Saves JSON under a name of its own, such as nako-profile-2026-12-26-153012.json. */
export function save(name, data) {
  const now = new Date(), two = v => String(v).padStart(2, '0')
  const time = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}-${two(now.getHours())}${two(now.getMinutes())}${two(now.getSeconds())}`
  const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }))
  Object.assign(document.createElement('a'), { href: url, download: `${name}-${time}.json` }).click()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}
