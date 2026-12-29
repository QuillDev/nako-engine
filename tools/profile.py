#!/usr/bin/env python3
"""Read a game or editor recording, or compare two offscreen runs of the same views."""
import argparse
import json
import math
import statistics as st
from collections import Counter, defaultdict
from pathlib import Path

CPU, GPU = 0, 1
REPLAY = 'Offscreen replay'


def triples(row):
    if len(row) % 3:
        raise SystemExit('Incomplete span or fact')
    for i in range(0, len(row), 3):
        yield int(row[i]), row[i + 1], row[i + 2]


def load(path):
    with path.open(encoding='utf-8') as file:
        r = json.load(file)
    if r['version'] not in (2, 3):
        raise SystemExit('Unsupported recording version')
    count = len(r['frames'])
    if not count or len(r['spans']) != count or len(r['facts']) != count:
        raise SystemExit('Empty or incomplete recording')
    r['data'] = dict(zip(r['columns'], zip(*r['frames'])))
    # Absent work costs zero. A missing GPU result is unknown for the whole subtree.
    times = [[0.0] * count for _ in r['parts']]
    for n, row in enumerate(r['spans']):
        for part, _, ms in triples(row):
            times[part][n] += ms
    times[CPU], times[GPU] = r['data']['gap'], r['data']['gpu']
    r['times'] = times
    children = defaultdict(list)
    for i, part in enumerate(r['parts']):
        if i > GPU:
            if not 0 <= part['parent'] < i:
                raise SystemExit('Invalid timing tree')
            children[part['parent']].append(i)
    r['children'] = children
    return r


def stats(values):
    v = sorted(values)
    if not v:
        return '     unknown'
    def percentile(p):
        return v[math.ceil(len(v) * p) - 1]
    return ''.join(f'{x:12.3f}' for x in (st.fmean(v), st.median(v), percentile(.95), percentile(.99), v[-1]))


def breakdown(r, n):
    # A parent is inclusive. Only its remainder competes with its children.
    def split(i):
        children = r['children'][i]
        ms = r['times'][i][n] - sum(r['times'][k][n] for k in children)
        if ms > 0:
            name = r['parts'][i]['name'] if i else 'frame'
            yield ms, ('unmeasured in ' if children or not i else '') + name
        for k in children:
            yield from split(k)
    return max(split(CPU), default=(0, 'unknown'))


def models(r, indices):
    if not r.get('geometry'):
        return
    for mode, offset in [('Model', 1), ('Shadow', 3)]:
        calls, triangles = Counter(), Counter()
        for i in indices:
            row = r['geometry'][i]
            for j in range(0, len(row), 5):
                name = r['model_names'][row[j]]
                calls[name] += row[j + offset]
                triangles[name] += row[j + offset + 1]
        total = sum(triangles.values())
        if total:
            print(f'{mode} submissions per frame (not GPU time):')
            for name, t in triangles.most_common(5):
                if t:
                    print(f'  {name:<34}{calls[name]/len(indices):7.1f} calls {t/len(indices):10,.0f} triangles {t/total:6.1%}')


def summary(r, hz, frame):
    data, count = r['data'], len(r['frames'])
    if frame is not None and not 1 <= frame <= count:
        raise SystemExit(f'Frame must be between 1 and {count}')
    indices = range(count) if frame is None else [frame - 1]
    known = [i for i in indices if data['gpu'][i] >= 0]
    gaps = data['gap']
    total = sum(gaps)
    print(r['renderer'], '|', r['card'], '|', r['host'])
    if r['window']:
        print(f"window {r['window']} x{r['scale']:g}, playing {r['is_playing']}")
    n = indices[-1]
    print(f"{data['width'][n]:g}x{data['height'][n]:g}, {r['samples']} samples, {r['objects']} objects, {r['models']} models")
    if r['host'] == REPLAY:
        print(f'{count} offscreen views. No simulation, display or frame pacing.')
    elif total > 0:
        print(f'{count} frames in {total/1000:.2f} s, {1000*count/total:.1f} fps')
    budget = 1000 / hz
    print(f'{sum(g > budget for g in gaps)} intervals over {budget:.3f} ms ({hz:g} Hz), {sum(g > 2*budget for g in gaps)} over twice that')
    print(f"GPU: {len(known)}/{len(indices)} measured, " + ('matched to submissions' if r.get('matched') else 'may belong to earlier frames'))
    if r.get('is_slowed'):
        print('Separating GPU passes slowed some frames.')
    slow = sorted(indices, key=gaps.__getitem__, reverse=True)[:5]
    print('Longest intervals and largest CPU slices (including waits):')
    for i in slow:
        ms, name = breakdown(r, i)
        print(f"  #{i+1} at {data['at'][i]:.3f} ms: {gaps[i]:.3f} ms, {name}: {ms:.3f} ms")
    facts = defaultdict(lambda: defaultdict(list))
    for i in indices:
        for part, name, value in triples(r['facts'][i]):
            facts[part][r['fact_names'][int(name)]].append(value)

    def tree(i, depth, rows):
        indent = '  ' * depth
        label = indent + r['parts'][i]['name']
        if i == CPU:
            label = 'CPU incl. waits'
        if i == GPU and r['is_rough']:
            label += ', roughly'
        values = data['cpu'] if i == CPU else r['times'][i]
        print(f'  {label:<34}' + stats(values[n] for n in rows))
        for name, v in facts[i].items():
            print(f'    {indent}({name}: {st.median(v):g}, at most {max(v):g})')
        for k in sorted(r['children'][i], key=lambda k: -sum(r['times'][k][n] for n in rows)):
            tree(k, depth + 1, rows)

    print(f"  {'ms or counts':<34}        mean      median         95%         99%         max")
    print(f"  {'Interval':<34}" + stats(gaps[i] for i in indices))
    tree(CPU, 0, indices)
    tree(GPU, 0, known)
    for name in ('calls', 'triangles', 'cubes'):
        print(f'  {name:<34}' + stats(data[name][i] for i in indices if data[name][i] >= 0))
    models(r, indices)


def compare(a, b):
    for r in (a, b):
        if r['host'] != REPLAY or len(r.get('views', [])) != len(r['frames']):
            raise SystemExit('Compare two offscreen replays, not live recordings')
        if not r.get('matched') or r['is_rough'] or not r['card']:
            raise SystemExit('Comparison needs matched GPU results and a known card')
    for key in ('renderer', 'card', 'samples', 'is_slowed', 'views'):
        if a[key] != b[key]:
            raise SystemExit(f'Different {key}: replay the same capture under the same conditions')
    if any(a['data'][k] != b['data'][k] for k in ('width', 'height')):
        raise SystemExit('Different frame sizes')
    count = len(a['frames'])
    pairs = [i for i in range(count) if a['data']['gpu'][i] >= 0 and b['data']['gpu'][i] >= 0]
    if not pairs:
        raise SystemExit('No matching GPU samples')
    print(f"{count} identical input views, {a['renderer']} on {a['card']}, {a['samples']} samples, {len(pairs)} GPU pairs")
    print('Offscreen only. Times in ms. Negative change means less time or work.')
    print(f"  {'':<36}{'mean before':>12}{'after':>12}{'change':>12}{'p95 before':>12}{'after':>12}")

    def line(label, before, after, rows):
        x, y = (sorted(v[i] for i in rows) for v in (before, after))
        if not x:
            return
        j = math.ceil(len(x)*.95) - 1
        print(f'  {label:<36}{st.fmean(x):12.3f}{st.fmean(y):12.3f}{st.fmean(y)-st.fmean(x):+12.3f}{x[j]:12.3f}{y[j]:12.3f}')

    def paths(r, i, prefix):
        yield prefix, r['times'][i]
        for k in r['children'][i]:
            yield from paths(r, k, prefix + '/' + r['parts'][k]['name'])

    for root, rows in [(CPU, range(count)), (GPU, pairs)]:
        label = 'Interval' if root == CPU else 'GPU'
        before, after = (dict(paths(r, root, label)) for r in (a, b))
        for name in dict.fromkeys([*before, *after]):
            if name in before and name in after:
                line(name, before[name], after[name], rows)
            else:
                print(f'  {name}: only measured ' + ('before' if name in before else 'after'))
    for name in ('calls', 'triangles', 'cubes'):
        x, y = a['data'][name], b['data'][name]
        rows = [i for i in range(count) if x[i] >= 0 and y[i] >= 0]
        line(name, x, y, rows)
        print(f'    {sum(x[i] != y[i] for i in rows)}/{len(rows)} pairs changed')
    if a.get('model_names') != b.get('model_names'):
        print('  Model lists differ. Cannot compare submissions by model index.')
    elif a.get('geometry') and b.get('geometry'):
        print(f"  Model submissions changed in {sum(x != y for x, y in zip(a['geometry'], b['geometry']))}/{count} views")


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('file', type=Path)
    parser.add_argument('--hz', type=float, default=60, help='target refresh rate (default 60)')
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--frame', type=int, help='inspect one frame, starting at 1')
    mode.add_argument('--compare', type=Path, metavar='AFTER', help='compare this replay to a later run')
    args = parser.parse_args()
    if not math.isfinite(args.hz) or args.hz <= 0:
        parser.error('--hz must be positive')
    if args.compare:
        compare(load(args.file), load(args.compare))
    else:
        summary(load(args.file), args.hz, args.frame)
