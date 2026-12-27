#!/usr/bin/env python3
"""Packs a scene for `measure`, and shows what came back.

    tools/measure.py pack OUT [--city N | --scene scene.json] [--set width=1280 yaw=0.2 ...]
    tools/measure.py show RESULT [PICTURE.png or FILM.mp4]

With --steps it plays the scene and films it. The file is a JSON list of what `Step` in measure/film.blood holds.
"""
import argparse, json, pathlib, statistics as st, struct

p = argparse.ArgumentParser()
s = p.add_subparsers(dest='do', required=True)
a = s.add_parser('pack')
a.add_argument('out')
a.add_argument('--city', type=int, default=0)
a.add_argument('--scene')
a.add_argument('--steps')
a.add_argument('--assets', type=pathlib.Path, default=pathlib.Path(__file__).resolve().parent.parent / 'assets')
a.add_argument('--set', nargs='*', default=[])
b = s.add_parser('show')
b.add_argument('result')
b.add_argument('picture', nargs='?')
o = p.parse_args()
if o.do == 'pack':
    job = {'city': o.city, 'models': []}
    files = b''
    if o.scene:
        job['world'] = json.load(open(o.scene))
        here = o.assets
        known = {x['id']: x['file'] for x in json.load(open(here / 'registry.json'))['assets']}
        for name in sorted({x['model'] for x in job['world']['objects'] if x.get('model')}):
            data = (here / known[name]).read_bytes()
            job['models'].append({'id': name, 'size': len(data)})
            files += data
    if o.steps: job['steps'] = json.load(open(o.steps))
    for one in o.set:
        k, v = one.split('=', 1)
        job[k] = json.loads(v)
    head = json.dumps(job).encode()
    open(o.out, 'wb').write(struct.pack('<I', len(head)) + head + files)
else:
    d = open(o.result, 'rb').read()
    n = struct.unpack_from('<I', d)[0]
    r = json.loads(d[4:4 + n])
    if r['error']: raise SystemExit(r['error'])
    print(f"{r['card']}: {r['triangles']:,} triangles, {r['calls']} calls, {r['spots']:,} cubes, {r['samples']} samples")
    for k in ('frame_ms', 'gpu_ms', 'scene_ms', 'send_ms'):
        v = sorted(x for x in r.get(k, []) if x >= 0)
        print(f'{k:<9}', f'median {st.median(v):.2f}  95% {v[int(len(v) * .95)]:.2f}  worst {v[-1]:.2f}' if v else 'unknown')
    if r.get('first_ms'): print(f"loading   read {r['read_ms']:.0f}  first frame {r['first_ms']:.0f}")
    for i, e in enumerate(r['ends']): print(f"step {i + 1:<3} ends at x {e[0]:.2f}  y {e[1]:.2f}  z {e[2]:.2f}  facing {e[3]:.0f}" + ('  (never got there)' if i in r['missed'] else ''))
    for x in r['parts']: print(f"  {x['name']:<30}{x['ms']:.2f}")
    if o.picture: open(o.picture, 'wb').write(d[4 + n:])
