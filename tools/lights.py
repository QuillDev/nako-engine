#!/usr/bin/env python3
"""Makes the room of coloured lights that ?city=lights opens: tools/lights.py assets/lights.glb

Its lamps reach people by the same way and with the same strengths as the Neo Tokyo corner's.
"""
import io, json, struct, sys
import numpy as np
from PIL import Image

# On people, neon counts for more than it measures and white lamps for less, as on the corner.
NEON, PLAIN = 7, .6
HIGH, SIZE = 1.35, .16
# Colour, place, and how bright its strongest part is on someone a metre away. Pink and green are the corner's signs.
LAMPS = [((1, .12, .6), (-2.6, 1), .85), ((.12, .35, 1), (0, 1), .85), ((.2, 1, .35), (2.6, 1), .85),
         ((1, .6, .1), (-2.6, -2.8), .85), ((1, .1, .06), (0, -2.8), .85), ((.95, .97, 1), (4.6, -4.2), .5)]
X, Z, TALL = (-6.5, 6.5), (-6.5, 10), 3.2
SKY = np.array([.035, .075, .11]) * .6
lum = lambda c: c @ np.array([.2126, .7152, .0722])
color = np.array([l[0] for l in LAMPS], float)
at = np.array([(x, HIGH, z) for _, (x, z), _ in LAMPS], float)
most = np.array([l[2] for l in LAMPS])
sat = (color.max(1) - color.min(1)) / color.max(1)
boost = np.where(sat > .75, NEON, PLAIN)


def reach(p):
    d = at - p[:, None]
    n = np.linalg.norm(d, axis=2)
    return d / n[..., None], 1 / (n ** 2 + SIZE ** 2)


def values(p, power):
    """What engine/spots.blood reads at each place: even light, light from one side, and the most coloured light."""
    way, e = reach(p)
    c = e[..., None] * color * power[:, None]
    flat = c.sum(1) * .25 + SKY * .5
    def side(weight):
        s = (way * weight[..., None]).sum(1) + [0, 1e-6, 0]
        s /= np.linalg.norm(s, axis=1, keepdims=True)
        return s, np.clip((way * s[:, None]).sum(2), 0, 1)[..., None]
    to, facing = side(lum(c))
    strong = np.clip((sat - .72) / .14, 0, 1)
    beside, turned = side(c.max(2) * strong)
    return np.hstack([flat, (c * facing).sum(1), to, (c * strong[:, None] * turned).sum(1), beside])


def on_people(p, power):
    """The strongest part of each lamp on someone, by `Daylight.gain`."""
    v = values(p, power)
    y = lum(v[:, :3] + v[:, 3:6])
    d2 = 1 / reach(p)[1] - SIZE ** 2
    return color.max(1) * power * boost / (d2 + .3 ** 2) * (1.15 * (.4 + .6 * y / (y + .14)) / (y + .12))[:, None]


beside = at + [0, 1.15 - HIGH, 1]
power = np.full(len(LAMPS), .05)
for _ in range(400):
    power *= (most / np.diag(on_people(beside, power))) ** .3

STEP = .25
nx, nz = round((X[1] - X[0]) / STEP) + 1, round((Z[1] - Z[0]) / STEP) + 1
spots = np.array([(X[0] + i * STEP, 1.15, Z[0] + k * STEP) for k in range(nz) for i in range(nx)])
near = np.zeros((len(spots), 8, 2))
near[:, :len(LAMPS), 0] = np.arange(len(LAMPS))
near[:, :len(LAMPS), 1] = 1
xyz = lambda v: dict(zip('xyz', [round(float(n), 5) for n in v]))
grid = dict(x=X[0], z=Z[0], step_x=STEP, step_z=STEP, wide=nx, deep=nz, values=[round(float(n), 5) for n in values(spots, power).ravel()], near=[float(n) for n in near.ravel()])
lamps = [dict(at=xyz(a), size=SIZE, color=xyz(c * p * b)) for a, c, p, b in zip(at, color, power, boost)]

blobs, views, acc, meshes, mats, images = [], [], [], [], [], []


def view(b, **more):
    views.append(dict(buffer=0, byteOffset=sum(map(len, blobs)), byteLength=len(b), **more))
    blobs.append(b + b'\0' * (-len(b) % 4))
    return len(views) - 1


def add(points, normals, faces, material, lit=None):
    def put(x, kind, component, target):
        acc.append(dict(bufferView=view(x.tobytes(), target=target), componentType=component, count=len(x), type=kind))
        if kind == 'VEC3': acc[-1].update(min=x.min(0).tolist(), max=x.max(0).tolist())
        return len(acc) - 1
    floats = lambda x: np.asarray(x, '<f4')
    own = dict(POSITION=put(floats(points), 'VEC3', 5126, 34962), NORMAL=put(floats(normals), 'VEC3', 5126, 34962))
    if lit is not None: own['TEXCOORD_1'] = put(floats(lit), 'VEC2', 5126, 34962)
    mats.append(dict(doubleSided=True, **material))
    meshes.append(dict(primitives=[dict(attributes=own, indices=put(np.asarray(faces, '<u4').ravel(), 'SCALAR', 5125, 34963), material=len(mats) - 1)]))


def wall(start, u, v, n):
    """A flat piece with the lamps' light painted on it. The room is lit evenly by every colour, so their pools can be compared."""
    start, u, v, n = (np.array(x, float) for x in (start, u, v, n))
    w, h = (int(np.linalg.norm(x) * 32) for x in (u, v))
    s, t = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h)
    way, e = reach((start + s[..., None] * u + t[..., None] * v).reshape(-1, 3))
    light = (color * (np.clip(way @ n, 0, 1) * e)[..., None]).sum(1).reshape(h, w, 3) * .7 + SKY * .3
    top = float(light.max())
    q = np.sqrt(light / top)
    # The renderer turns stored sRGB into linear before it squares it.
    q = np.where(q <= .0031308, q * 12.92, 1.055 * q ** (1 / 2.4) - .055) * 255
    f = io.BytesIO()
    Image.fromarray(np.clip(q + np.random.default_rng(1).random(q.shape), 0, 255).astype('uint8')).save(f, 'PNG')
    images.append(dict(mimeType='image/png', bufferView=view(f.getvalue())))
    a, b = .5 / w, .5 / h
    add([start, start + u, start + u + v, start + v], [n] * 4, [0, 1, 2, 0, 2, 3],
        dict(pbrMetallicRoughness=dict(baseColorFactor=[.3, .3, .32, 1]), extensions=dict(NAKO_baked_light=dict(picture=dict(index=len(images) - 1), most=top))), [(a, b), (1 - a, b), (1 - a, 1 - b), (a, 1 - b)])


W, D = X[1] - X[0], Z[1] - Z[0]
wall((X[0], 0, Z[1]), (W, 0, 0), (0, 0, -D), (0, 1, 0))
wall((X[0], 0, Z[0]), (W, 0, 0), (0, TALL, 0), (0, 0, 1))
wall((X[1], 0, Z[1]), (-W, 0, 0), (0, TALL, 0), (0, 0, -1))
wall((X[0], 0, Z[1]), (0, 0, -D), (0, TALL, 0), (1, 0, 0))
wall((X[1], 0, Z[0]), (0, 0, D), (0, TALL, 0), (-1, 0, 0))


def turned(rows, columns=32):
    """A shape turned around the upright, from (radius, height, normal out, normal up) rows."""
    p, n = [], []
    for r, y, out, up in rows:
        for a in np.linspace(0, 2 * np.pi, columns + 1): p.append((np.cos(a) * r, y, np.sin(a) * r)); n.append((np.cos(a) * out, up, np.sin(a) * out))
    c = columns + 1
    return np.array(p), n, [f for i in range(len(rows) - 1) for j in range(columns) for f in ((i * c + j, (i + 1) * c + j, (i + 1) * c + j + 1), (i * c + j, (i + 1) * c + j + 1, i * c + j + 1))]


ball = turned([(np.sin(a) * SIZE, -np.cos(a) * SIZE, np.sin(a), -np.cos(a)) for a in np.linspace(0, np.pi, 17)])
post = turned([(.03, 0, 1, 0), (.03, HIGH - SIZE * .9, 1, 0)], 12)
for c, a in zip(color, at):
    # Just past white, so it glows and keeps its colour.
    add(ball[0] + a, *ball[1:], dict(pbrMetallicRoughness=dict(baseColorFactor=[0, 0, 0, 1]), emissiveFactor=(c * 1.3).tolist()))
    add(post[0] + a * [1, 0, 1], *post[1:], dict(pbrMetallicRoughness=dict(baseColorFactor=[.015, .015, .017, 1])))

body = b''.join(blobs)
g = dict(asset=dict(version='2.0', generator='lights.py'), scene=0, scenes=[dict(nodes=list(range(len(meshes))))], nodes=[dict(mesh=i) for i in range(len(meshes))], meshes=meshes, materials=mats,
         textures=[dict(source=i) for i in range(len(images))], images=images, accessors=acc, bufferViews=views, buffers=[dict(byteLength=len(body))],
         extensionsUsed=['NAKO_baked_light', 'NAKO_light_spots'], extensions=dict(NAKO_light_spots=dict(grids=[grid], lamps=lamps)))
head = json.dumps(g, separators=(',', ':')).encode()
head += b' ' * (-len(head) % 4)
open(sys.argv[1], 'wb').write(struct.pack('<III', 0x46546c67, 2, 28 + len(head) + len(body)) + struct.pack('<II', len(head), 0x4e4f534a) + head + struct.pack('<II', len(body), 0x4e4942) + body)
print('strength on someone a metre from each lamp, by lamp:')
print(on_people(beside, power).round(2))
