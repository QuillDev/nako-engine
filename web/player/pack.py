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


def loading_color(value):
    if not isinstance(value, str) or not re.fullmatch(r'#[0-9a-fA-F]{6}', value):
        raise ValueError('Expected a loading color in #RRGGBB format')
    return value


here = Path(__file__).resolve().parent
root = here.parents[1]
project, out = map(Path, sys.argv[1:])
assets = project / 'assets'
scene = (project / 'project.json').read_bytes()
settings = json.loads(scene)
loading = settings.get('loading', {})
if not isinstance(loading, dict):
    raise ValueError('Expected loading to be an object')
logo = ''
registry = (assets / 'registry.json').read_bytes()
bundle = bytearray(record(scene) + record(registry))
for asset in json.loads(registry).get('assets', []):
    path = (assets / asset['file']).resolve()
    if not path.is_relative_to(assets.resolve()) or asset['kind'] not in ('Texture', 'Model', 'Sound'):
        raise ValueError('Invalid project asset')
    data = path.read_bytes()
    bundle += record(data)
    if asset['id'] == loading.get('image'):
        mime = {'.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg'}.get(path.suffix.lower())
        if asset['kind'] != 'Texture' or not mime:
            raise ValueError('Expected a PNG or JPEG loading texture')
        logo = f'<img alt="" src="data:{mime};base64,{base64.b64encode(data).decode("ascii")}">'
if 'image' in loading and not logo:
    raise ValueError('Unknown loading image')

parts = {
    'wasm': compressed((root / 'build/player.wasm').read_bytes()),
    'bundle': compressed(bundle),
    'logo': logo,
    'background': loading_color(loading.get('background', '#000000')),
    'color': loading_color(loading.get('color', '#ffffff')),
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
