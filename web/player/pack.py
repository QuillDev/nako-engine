"""Include only the project, its registry and the files the registry names."""
import base64
import gzip
import html
import json
from pathlib import Path
import re
import struct
import sys


def compressed(data):
    return base64.b64encode(gzip.compress(data, mtime=0)).decode('ascii')


def record(data):
    return struct.pack('<I', len(data)) + data


here = Path(__file__).resolve().parent
root = here.parents[1]
project, out = map(Path, sys.argv[1:])
assets = project / 'assets'
scene = (project / 'project.json').read_bytes()
settings = json.loads(scene)
registry = (assets / 'registry.json').read_bytes()
bundle = bytearray(record(scene) + record(registry))
for asset in json.loads(registry).get('assets', []):
    path = (assets / asset['file']).resolve()
    if not path.is_relative_to(assets.resolve()) or asset['kind'] not in ('Texture', 'Model', 'Sound'):
        raise ValueError('Invalid project asset')
    bundle += record(path.read_bytes())

parts = {
    'wasm': compressed((root / 'build/player.wasm').read_bytes()),
    'bundle': compressed(bundle),
    'title': html.escape(settings.get('title', 'Nako Engine')),
    'width': str(int(settings['width'])), 'height': str(int(settings['height'])),
    'guard': (here.parent / 'host/wasm.js').read_text(encoding='utf-8'),
    'mixer': (here.parent / 'host/mixer.js').read_text(encoding='utf-8'),
    'renderer': (root / 'nako-native/renderer/webgl/webgl.js').read_text(encoding='utf-8'),
}


def fill(file):
    return re.sub(r'@([a-z]+)@', lambda m: parts[m[1]], (here / file).read_text(encoding='utf-8'))


parts['player'] = fill('player.js')
out.write_text(fill('page.html'), encoding='utf-8')
