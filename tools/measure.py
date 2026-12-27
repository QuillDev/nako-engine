#!/usr/bin/env python3
"""Packs a scene for `measure`, and shows what came back.

    tools/measure.py pack OUT [--city N | --scene scene.json] [--set width=1280 yaw=0.2 ...]
    tools/measure.py show RESULT [PICTURE.png]
"""
import argparse, json, pathlib, statistics as st, struct

p = argparse.ArgumentParser()
s = p.add_subparsers(dest='do', required=True)
a = s.add_parser('pack')
a.add_argument('out')
a.add_argument('--city', type=int, default=0)
a.add_argument('--scene')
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
        here = pathlib.Path(__file__).resolve().parent.parent / 'assets'
        known = {x['id']: x['file'] for x in json.load(open(here / 'registry.json'))['assets']}
        for name in sorted({x['model'] for x in job['world']['objects'] if x.get('model')}):
            data = (here / known[name]).read_bytes()
            job['models'].append({'id': name, 'size': len(data)})
            files += data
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
    for k in ('frame_ms', 'gpu_ms'):
        v = sorted(x for x in r[k] if x >= 0)
        print(f'{k:<9}', f'median {st.median(v):.2f}  95% {v[int(len(v) * .95)]:.2f}  worst {v[-1]:.2f}' if v else 'unknown')
    for x in r['parts']: print(f"  {x['name']:<30}{x['ms']:.2f}")
    if o.picture: open(o.picture, 'wb').write(d[4 + n:])
