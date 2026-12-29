#!/usr/bin/env python3
"""Packs a scene for `measure`, and shows what came back.

    tools/measure.py pack OUT [--city N | --scene scene.json] [--set width=1280 yaw=0.2 ...]
    tools/measure.py show RESULT [PICTURE.png or FILM.mp4]

With --steps it plays the scene and films it, or only times it with --set film=false. The file is a JSON list of what `Step` in measure/film.blood holds.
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
    names = r.get('steps', [])
    for k in dict.fromkeys(x['step'] for x in r.get('played', [])):
        own = [{p['name']: p['ms'] for p in x['parts']} for x in r['played'][1:] if x['step'] == k]
        if not own: continue
        whole = sorted(x['Frame'] for x in own)
        slow = whole[-max(1, len(whole) // 100):]
        print(f"\nstep {k + 1}{' ' + names[k] if k < len(names) else ''}: {len(own)} frames, {1000 / st.mean(whole):.0f} fps, slowest 1% {1000 / st.mean(slow):.0f} fps, worst frame {whole[-1]:.2f} ms")
        print(f"  {'part':<58}{'middle':>8}{'95%':>8}{'worst':>8}")
        for x in own: x['Card'] = sum(v for p, v in x.items() if p.startswith('Card > '))
        for p in sorted(dict.fromkeys(p for x in own for p in x), key=lambda p: (p.startswith('Card'), p.startswith('Card >'))):
            v = sorted(x.get(p, 0) for x in own)
            print(f"  {'  ' * p.count(' > ') + p.split(' > ')[-1]:<58}{st.median(v):>8.2f}{v[int(len(v) * .95)]:>8.2f}{v[-1]:>8.2f}")
    if o.picture: open(o.picture, 'wb').write(d[4 + n:])
