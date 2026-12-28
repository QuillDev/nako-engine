#!/usr/bin/env python3
"""Sums up a recording the editor or a game saved: tools/profile.py FILE"""
import json, statistics as st, sys

r = json.load(open(sys.argv[1]))
if r['version'] != 2: sys.exit('This recording is from an older version of the profiler')
col = {name: i for i, name in enumerate(r['columns'])}
frames, parts, count = r['frames'], r['parts'], len(r['frames'])
if not frames: sys.exit('No frames in this recording')


def threes(row): return zip(row[::3], row[1::3], row[2::3])
def line(name, v): v = sorted(v); print(f"  {name:<34}{sum(v) / count:12.3f}{st.median(v):12.3f}{v[int(len(v) * .95)]:12.3f}{v[-1]:12.3f}") if v else print(f'  {name:<34}  unknown')


# What each part took in each frame. A part a frame didn't have took nothing.
took = [[0.0] * count for _ in parts]
for n, row in enumerate(r['spans']):
    for part, _, ms in threes(row): took[int(part)][n] += ms
facts = {}
for row in r['facts']:
    for part, name, value in threes(row): facts.setdefault((int(part), int(name)), []).append(value)
children = {}
for i, p in enumerate(parts): children.setdefault(p['parent'], []).append(i)


def tree(i, depth):
    for k in sorted(children.get(i, []), key=lambda k: -sum(took[k])):
        line('  ' * depth + parts[k]['name'], took[k])
        for (part, name), v in facts.items():
            if part == k: print(f"  {'  ' * depth}  ({r['fact_names'][name]}: {st.median(v):g}, at most {max(v):g})")
        tree(k, depth + 1)


gaps = [f[col['gap']] for f in frames]
total = sum(gaps)
print(r['renderer'], '|', r['card'], '|', r['host'])
print(f"window {r['window']} x{r['scale']:g}, scene {frames[-1][col['width']]:g}x{frames[-1][col['height']]:g}, {r['samples']} samples, {r['objects']} objects, playing {r['is_playing']}")
print(f"{count} frames in {total / 1000:.1f} s, {1000 * count / total:.1f} fps, {sum(g > 45 for g in gaps)} over 45 ms")
print(f"  {'':<34}        mean      median         95%         max")
line('Frame', gaps)
line('CPU incl. waits', [f[col['cpu']] for f in frames])
for (part, name), v in facts.items():
    if part == 0: print(f"    ({r['fact_names'][name]}: {st.median(v):g}, at most {max(v):g})")
tree(0, 1)
if r.get('is_slowed'): print('  Timing the parts apart slowed some of these frames')
line('GPU, roughly' if r['is_rough'] else 'GPU', [f[col['gpu']] for f in frames if f[col['gpu']] >= 0])
tree(1, 1)
for name in ('calls', 'triangles', 'cubes'): line(name, [f[col[name]] for f in frames if f[col[name]] >= 0])
