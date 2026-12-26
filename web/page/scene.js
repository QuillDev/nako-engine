// Draws the scene with WebGL. The shading matches `mesh.wgsl` in the renderer.
const HEAD = 29, STRIDE = 36

const place = `#version 300 es
layout(location=0) in vec3 pos; layout(location=1) in vec3 normal; layout(location=2) in vec2 uv;
layout(location=3) in float edge; layout(location=4) in float shift;
uniform mat4 viewProj, model; uniform float outline;
out vec3 vNormal; out vec2 vUv; out float vShift;
void main() {
  vec3 n = normalize(model[0].xyz * (normal.x / dot(model[0].xyz, model[0].xyz))
    + model[1].xyz * (normal.y / dot(model[1].xyz, model[1].xyz)) + model[2].xyz * (normal.z / dot(model[2].xyz, model[2].xyz)));
  gl_Position = viewProj * vec4((model * vec4(pos, 1.0)).xyz + n * edge * outline, 1.0);
  // The camera's depth runs from 0 to 1, and WebGL's from -1.
  gl_Position.z = gl_Position.z * 2.0 - gl_Position.w;
  vNormal = n; vUv = uv; vShift = shift;
}`
const paint = `#version 300 es
precision highp float;
in vec3 vNormal; in vec2 vUv; in float vShift;
uniform sampler2D colorMap, shadeMap;
uniform vec4 color, shade, edgeColor, toon, sun; uniform float outline;
out vec4 ink;
vec3 srgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
void main() {
  if (outline > 0.5) { ink = vec4(srgb(edgeColor.rgb), 1.0); return; }
  vec4 lit = texture(colorMap, vUv) * color;
  if (lit.a < 0.5) discard;
  vec3 dark = texture(shadeMap, vUv).rgb * shade.rgb;
  vec3 n = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);
  float soft = max(1.0 - toon.y, 0.001);
  float amount = clamp((dot(n, sun.xyz) + toon.x + vShift + soft) / (2.0 * soft), 0.0, 1.0);
  ink = vec4(srgb(mix(dark, lit.rgb, amount)), 1.0);
}`

const canvas = document.getElementById('scene')
let gl, at, white, wire = { ptr: 0, size: 0 }
const meshes = [], pictures = []
export const view = { x: 0, y: 0, w: 0, h: 0, plays: false }

function texture(w, h, bytes) {
  const own = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, own)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes)
  gl.generateMipmap(gl.TEXTURE_2D)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  return own
}

export function start() {
  gl = canvas.getContext('webgl2', { antialias: true, alpha: false })
  if (!gl) return false
  const program = gl.createProgram()
  for (const [kind, text] of [[gl.VERTEX_SHADER, place], [gl.FRAGMENT_SHADER, paint]]) {
    const shader = gl.createShader(kind)
    gl.shaderSource(shader, text)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false
  gl.useProgram(program)
  at = Object.fromEntries(['viewProj', 'model', 'outline', 'colorMap', 'shadeMap', 'color', 'shade', 'edgeColor', 'toon', 'sun'].map(name => [name, gl.getUniformLocation(program, name)]))
  gl.uniform1i(at.shadeMap, 1)
  gl.enable(gl.DEPTH_TEST)
  gl.cullFace(gl.FRONT)
  white = texture(1, 1, new Uint8Array([255, 255, 255, 255]))
  return true
}

/** Copies one list out of Blood. `size` is the bytes in one item. */
function read(e, call, size) {
  const count = call(0, 0) >>> 0, bytes = count * size
  const ptr = e.blood_alloc(Math.max(bytes, 16), 16) >>> 0
  if (!ptr) throw Error('Not enough memory')
  call(ptr, count)
  const own = new Uint8Array(e.memory.buffer, ptr, bytes).slice()
  e.blood_free(ptr, Math.max(bytes, 16))
  return own
}

/** Hands the model Blood is holding to the graphics card. */
export function take(e, handle, firstMesh, meshCount, firstPicture, pictureCount) {
  for (let i = 0; i < meshCount; i++) {
    const array = gl.createVertexArray()
    gl.bindVertexArray(array)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, read(e, (p, n) => e.nako_points(handle, i, p, n), 40), gl.STATIC_DRAW)
    for (const [slot, size, from] of [[0, 3, 0], [1, 3, 12], [2, 2, 24], [3, 1, 32], [4, 1, 36]]) {
      gl.enableVertexAttribArray(slot)
      gl.vertexAttribPointer(slot, size, gl.FLOAT, false, 40, from)
    }
    const indices = read(e, (p, n) => e.nako_indices(handle, i, p, n), 4)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW)
    meshes[firstMesh + i] = { array, count: indices.length / 4 }
  }
  for (let i = 0; i < pictureCount; i++) {
    const pixels = read(e, (p, n) => e.nako_picture(handle, i, p, n), 1), w = e.nako_picture_width(handle, i) >>> 0
    pictures[firstPicture + i] = texture(w, pixels.length / 4 / w, pixels)
  }
  e.nako_model_done(handle)
}

export function draw(e, handle) {
  let count = e.nako_scene(handle, wire.ptr, wire.size) >>> 0
  if (count > wire.size) {
    if (wire.ptr) e.blood_free(wire.ptr, wire.size * 4)
    wire = { size: count * 2, ptr: e.blood_alloc(count * 8, 16) >>> 0 }
    count = e.nako_scene(handle, wire.ptr, wire.size) >>> 0
  }
  const f = new Float32Array(e.memory.buffer, wire.ptr, count)
  Object.assign(view, { x: f[0], y: f[1], w: f[2], h: f[3], plays: f[28] > 0 })
  document.documentElement.dataset.plays = view.plays
  if (!gl) return
  const scale = Math.min(devicePixelRatio || 1, 2), w = Math.round(view.w * scale), h = Math.round(view.h * scale)
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
  canvas.style.cssText = `left:${view.x}px;top:${view.y}px;width:${view.w}px;height:${view.h}px`
  gl.viewport(0, 0, w, h)
  gl.clearColor(0x18 / 255, 0x18 / 255, 0x1b / 255, 1)
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
  gl.uniformMatrix4fv(at.viewProj, false, f.subarray(4, 20))
  gl.uniform4fv(at.sun, f.subarray(20, 24))
  for (const outline of [0, 1]) {
    // The outline is the inside of a slightly larger shell.
    outline ? gl.enable(gl.CULL_FACE) : gl.disable(gl.CULL_FACE)
    gl.uniform1f(at.outline, outline)
    for (let i = HEAD; i + STRIDE <= count; i += STRIDE) {
      const mesh = meshes[f[i]]
      if (!mesh || (outline && !f[i + 3])) continue
      gl.uniformMatrix4fv(at.model, false, f.subarray(i + 4, i + 20))
      gl.uniform4fv(at.color, f.subarray(i + 20, i + 24))
      gl.uniform4fv(at.shade, f.subarray(i + 24, i + 28))
      gl.uniform4fv(at.edgeColor, f.subarray(i + 28, i + 32))
      gl.uniform4fv(at.toon, f.subarray(i + 32, i + 36))
      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, pictures[f[i + 2] - 1] ?? white)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, pictures[f[i + 1] - 1] ?? white)
      gl.bindVertexArray(mesh.array)
      gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_INT, 0)
    }
  }
}
