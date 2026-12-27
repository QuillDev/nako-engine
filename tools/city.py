#!/usr/bin/env python3
"""Gets a city model ready for the engine: city.py IN.glb OUT.glb [--scale 0.0025] [--cell 50] [--dim 0.5]
Puts every mesh in place in metres, and cuts it into squares CELL metres wide so the ones out of view can be skipped.
Pictures of a single colour become one pixel. --dim darkens what doesn't glow, for a city at night. Needs numpy and Pillow."""
import argparse, io, json, struct
import numpy as np
from PIL import Image

p = argparse.ArgumentParser()
p.add_argument('source'); p.add_argument('out')
p.add_argument('--scale', type=float, default=0.0025)
p.add_argument('--cell', type=float, default=50)
p.add_argument('--dim', type=float, default=0.5)
a = p.parse_args()

raw = open(a.source, 'rb').read()
n, = struct.unpack_from('<I', raw, 12)
g, data = json.loads(raw[20:20 + n]), raw[28 + n:]
KIND = {5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4'}
WIDE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def read(i):
    x = g['accessors'][i]; v = g['bufferViews'][x['bufferView']]; t = np.dtype(KIND[x['componentType']]); w = WIDE[x['type']]
    return np.ndarray((x['count'], w), t, data, v.get('byteOffset', 0) + x.get('byteOffset', 0), (v.get('byteStride') or w * t.itemsize, t.itemsize)).copy()


def local(node):
    if 'matrix' in node: return np.array(node['matrix'], float).reshape(4, 4).T
    x, y, z, w = node.get('rotation', [0, 0, 0, 1])
    turn = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
    m = np.eye(4); m[:3, :3] = turn * np.array(node.get('scale', [1, 1, 1])); m[:3, 3] = node.get('translation', [0, 0, 0])
    return m


# Everything with one material goes together before it is cut up.
found = {}
def walk(i, m):
    node = g['nodes'][i]; m = m @ local(node)
    for prim in g['meshes'][node['mesh']]['primitives'] if 'mesh' in node else []:
        if prim.get('mode', 4) != 4: continue
        own = prim['attributes']; pos = read(own['POSITION']) @ m[:3, :3].T + m[:3, 3]
        normal = read(own['NORMAL']) @ np.linalg.inv(m[:3, :3]); normal /= np.maximum(np.linalg.norm(normal, axis=1, keepdims=True), 1e-9)
        uv = read(own['TEXCOORD_0']) if 'TEXCOORD_0' in own else np.zeros((len(pos), 2))
        faces = (read(prim['indices']).ravel() if 'indices' in prim else np.arange(len(pos))).reshape(-1, 3)
        if np.linalg.det(m[:3, :3]) < 0: faces = faces[:, ::-1]
        found.setdefault(prim['material'], []).append(np.hstack([pos * a.scale, normal, uv])[faces])
    for c in node.get('children', []): walk(c, m)
for root in g['scenes'][g.get('scene', 0)]['nodes']: walk(root, np.eye(4))

blobs, views, accessors, meshes = [], [], [], []
def view(b, **more):
    at = sum(map(len, blobs)); blobs.append(b + b'\0' * (-len(b) % 4)); views.append({'buffer': 0, 'byteOffset': at, 'byteLength': len(b), **more})
    return len(views) - 1
def accessor(x, shape, kind, target):
    accessors.append({'bufferView': view(x.tobytes(), target=target), 'componentType': kind, 'count': len(x), 'type': shape})
    if shape == 'VEC3': accessors[-1].update(min=x.min(0).tolist(), max=x.max(0).tolist())
    return len(accessors) - 1

total = 0
for material, runs in sorted(found.items()):
    tris = np.concatenate(runs).astype('<f4')
    flat = np.linalg.norm(np.cross(tris[:, 1, :3] - tris[:, 0, :3], tris[:, 2, :3] - tris[:, 0, :3]), axis=1) < 1e-9
    tris = tris[~flat]; total += len(tris)
    _, cell = np.unique(np.floor(tris[:, :, [0, 2]].mean(1) / a.cell), axis=0, return_inverse=True); cell = cell.ravel()
    for k in range(cell.max() + 1):
        points, order = np.unique(tris[cell == k].reshape(-1, 8), axis=0, return_inverse=True)
        meshes.append({'primitives': [{'material': material, 'indices': accessor(order.ravel().astype('<u4'), 'SCALAR', 5125, 34963),
            'attributes': {name: accessor(np.ascontiguousarray(points[:, cut]), shape, 5126, 34962) for name, cut, shape in (('POSITION', slice(0, 3), 'VEC3'), ('NORMAL', slice(3, 6), 'VEC3'), ('TEXCOORD_0', slice(6, 8), 'VEC2'))}}]})

images, pixels = [], 0
for one in g.get('images', []):
    v = g['bufferViews'][one['bufferView']]; b = data[v.get('byteOffset', 0):][:v['byteLength']]
    picture = Image.open(io.BytesIO(b)).convert('RGBA')
    if all(low == high for low, high in picture.getextrema()):
        out = io.BytesIO(); picture.resize((1, 1), Image.NEAREST).save(out, 'PNG'); b, picture = out.getvalue(), picture.resize((1, 1))
        one = {'mimeType': 'image/png'}
    pixels += picture.width * picture.height
    images.append({'mimeType': one['mimeType'], 'bufferView': view(b)})

for m in g['materials']:
    m.pop('extensions', None)
    if any(m.get('emissiveFactor', [])): continue
    own = m.setdefault('pbrMetallicRoughness', {}); c = own.get('baseColorFactor', [1, 1, 1, 1])
    own['baseColorFactor'] = [*(v * a.dim for v in c[:3]), c[3]]

body = b''.join(blobs)
out = {'asset': g['asset'], 'scene': 0, 'scenes': [{'nodes': list(range(len(meshes)))}], 'nodes': [{'mesh': i} for i in range(len(meshes))], 'meshes': meshes,
    'materials': g['materials'], 'textures': g.get('textures', []), 'samplers': g.get('samplers', []), 'images': images, 'accessors': accessors, 'bufferViews': views, 'buffers': [{'byteLength': len(body)}]}
head = json.dumps(out, separators=(',', ':'), ensure_ascii=False).encode(); head += b' ' * (-len(head) % 4)
with open(a.out, 'wb') as f:
    f.write(struct.pack('<III', 0x46546c67, 2, 28 + len(head) + len(body)) + struct.pack('<II', len(head), 0x4e4f534a) + head + struct.pack('<II', len(body), 0x4e4942) + body)
print(f'{total} triangles in {len(meshes)} meshes, {len(images)} pictures taking {pixels * 4 >> 20} MB, {(28 + len(head) + len(body)) >> 20} MB file')
