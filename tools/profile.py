#!/usr/bin/env python3
"""Sums up a recording the editor saved: tools/profile.py nako-profile.json"""
import json, statistics as st, sys

r = json.load(open(sys.argv[1]))
col = {name: i for i, name in enumerate(r['columns'])}
frames = r['frames']
if not frames: sys.exit('No frames in this recording')


def pick(rows, name): return [f[col[name]] for f in rows if f[col[name]] >= 0]
def line(name, v): v = sorted(v); print(f"  {name:<24}{st.median(v):8.2f}{v[int(len(v) * .95)]:8.2f}{v[-1]:8.2f}") if v else print(f'  {name:<24} unknown')


print(r['renderer'], '|', r['card'], '|', r['host'])
print(f"window {r['window']} x{r['scale']:g}, scene {frames[-1][col['width']]:g}x{frames[-1][col['height']]:g}, {r['samples']} samples, {r['objects']} objects, playing {r['is_playing']}")
total = sum(pick(frames, 'gap'))
print(f"{len(frames)} frames in {total / 1000:.1f} s, {1000 * len(frames) / total:.1f} fps\n  {'ms':<24}  median     95%     max")
for name in ('gap', 'tick', 'panels', 'paint', 'build', 'submit', 'gpu', 'calls', 'triangles', 'cubes'): line(name, pick(frames, name))
for i, name in enumerate(r['pass_names']): line('gpu: ' + name, [p[i] for p in r['passes'] if len(p) > i])
if len(frames) >= 40:
    q = len(frames) // 4
    print(f"first quarter {st.median(pick(frames[:q], 'gap')):.1f} ms a frame, last {st.median(pick(frames[-q:], 'gap')):.1f}")
if r['tests']:
    whole = r['tests'][0]['draw_ms']
    print(f"\n  {'test':<24}    draw   saves   frame samples")
    for t in r['tests']: print(f"  {t['name']:<24}{t['draw_ms']:8.2f}{whole - t['draw_ms']:8.2f}{t['frame_ms']:8.2f}{t['samples']:8}")
