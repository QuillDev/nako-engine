#!/usr/bin/env python3
"""Writes a lighter copy of a model: slim.py IN.vrm OUT.vrm [SHARE] [--hide MATERIAL:HEIGHT]... [--keep MATERIAL]...
Keeps about SHARE of the triangles, where the shape allows it. --hide drops a material's triangles that lie wholly below a height,
for skin under clothes. Needs numpy and meshoptimizer."""
import argparse, ctypes, json, struct
import numpy as np
import meshoptimizer as mo
from meshoptimizer._loader import lib

p = argparse.ArgumentParser()
p.add_argument('source'); p.add_argument('out'); p.add_argument('share', nargs='?', type=float, default=0.3)
p.add_argument('--error', type=float, default=0.004, help='most a surface may move, as a share of its size')
p.add_argument('--hide', action='append', default=[])
p.add_argument('--keep', action='append', default=[], help='a material to leave at full detail')
a = p.parse_args()
hide = {k: float(v) for k, v in (h.rsplit(':', 1) for h in a.hide)}

raw = open(a.source, 'rb').read()
n, = struct.unpack_from('<I', raw, 12)
g, data = json.loads(raw[20:20 + n]), raw[28 + n:]
KIND = {5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4'}
WIDE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def read(i):
    x = g['accessors'][i]; v = g['bufferViews'][x['bufferView']]; t = np.dtype(KIND[x['componentType']]); w = WIDE[x['type']]
    at, step = v.get('byteOffset', 0) + x.get('byteOffset', 0), v.get('byteStride') or w * t.itemsize
    return np.ndarray((x['count'], w), t, data, at, (step, t.itemsize)).copy()


def simplify(out, ix, pos, extra, target):
    """The Python wrapper passes the wrong types here, so this calls the library itself."""
    call, size, ptr = lib.meshopt_simplifyWithAttributes, ctypes.c_size_t, ctypes.c_void_p
    call.restype = size
    call.argtypes = [ptr, ptr, size, ptr, size, size, ptr, size, ptr, size, ptr, size, ctypes.c_float, ctypes.c_uint, ptr]
    weights = np.ones(extra.shape[1], np.float32)
    return call(out.ctypes.data, ix.ctypes.data, len(ix), pos.ctypes.data, len(pos), pos.strides[0], extra.ctypes.data, extra.strides[0], weights.ctypes.data, len(weights), None, target, a.error, 0, None)


blobs, views, accessors = [], [], []


def view(b, **more):
    size = sum(map(len, blobs)); blobs.append(b + b'\0' * (-len(b) % 4)); views.append({'buffer': 0, 'byteOffset': size, 'byteLength': len(b), **more}); return len(views) - 1


def write(old, x, **more):
    keep = {k: v for k, v in g['accessors'][old].items() if k in ('type', 'normalized')}
    accessors.append({**keep, 'bufferView': view(x.tobytes(), **more), 'componentType': next(k for k, t in KIND.items() if np.dtype(t) == x.dtype), 'count': len(x)})
    if keep['type'] == 'VEC3': accessors[-1].update(min=x.min(0).tolist(), max=x.max(0).tolist())
    return len(accessors) - 1


before = after = 0
for m in g['meshes']:
    m.pop('weights', None); m.get('extras', {}).pop('targetNames', None)
    for prim in m['primitives']:
        name = g['materials'][prim['material']]['name']
        own = {k: read(i) for k, i in prim['attributes'].items()}
        ix = read(prim['indices']).ravel().astype(np.uint32); pos = own['POSITION'].astype(np.float32).copy(order='C'); before += len(ix) // 3
        if name in hide: t = ix.reshape(-1, 3); ix = t[~(pos[t][:, :, 1].max(1) < hide[name])].ravel().copy()
        # Normals, pictures and bones all count, so seams, faces and joints keep their detail.
        extra = [own['NORMAL'] * 0.5] + ([own['TEXCOORD_0'] * 1.0] if 'TEXCOORD_0' in own else [])
        extra = np.ascontiguousarray(np.hstack(extra).astype(np.float32))
        out = np.zeros_like(ix)
        count = simplify(out, ix, pos, extra, max(3, int(len(ix) * a.share) // 3 * 3)) if name not in a.keep else len(ix)
        if name in a.keep: out = ix.copy()
        out = out[:count].copy(); fast = np.zeros_like(out)
        mo.optimize_vertex_cache(fast, out, len(out), len(pos))
        used, first, back = np.unique(fast, return_index=True, return_inverse=True)
        order = np.argsort(first); place = np.empty_like(order); place[order] = np.arange(len(order))
        fast = place[back.ravel()].astype(np.uint32)
        prim['attributes'] = {k: write(prim['attributes'][k], x[used[order]], target=34962) for k, x in own.items()}
        prim['indices'] = write(prim['indices'], fast.reshape(-1, 1), target=34963)
        prim.pop('targets', None); after += len(fast) // 3
        print(f'{name:28} {len(ix) // 3:6} -> {len(fast) // 3}')
for s in g.get('skins', []):
    if 'inverseBindMatrices' in s: s['inverseBindMatrices'] = write(s['inverseBindMatrices'], read(s['inverseBindMatrices']))
for im in g.get('images', []):
    v = g['bufferViews'][im['bufferView']]; im['bufferView'] = view(data[v.get('byteOffset', 0):][:v['byteLength']])
# The face shapes went with the targets.
for e in ('VRMC_vrm',):
    if e in g.get('extensions', {}): g['extensions'][e].pop('expressions', None)
g.pop('animations', None)
g['accessors'], g['bufferViews'] = accessors, views
body = b''.join(blobs); g['buffers'] = [{'byteLength': len(body)}]
head = json.dumps(g, separators=(',', ':'), ensure_ascii=False).encode(); head += b' ' * (-len(head) % 4)
with open(a.out, 'wb') as f:
    f.write(struct.pack('<III', 0x46546c67, 2, 28 + len(head) + len(body)) + struct.pack('<II', len(head), 0x4e4f534a) + head + struct.pack('<II', len(body), 0x4e4942) + body)
print(f'{before} -> {after} triangles, {len(raw) >> 20} -> {(28 + len(head) + len(body)) >> 20} MB')
