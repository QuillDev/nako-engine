"""Bundle a standalone game's scenes and only the files named by its registry."""
import json
from pathlib import Path
import struct
import sys

out, *extra = sys.argv[1:]
registry = Path('assets/registry.json')
assets = registry.parent.resolve()
if not assets.is_relative_to(Path.cwd()) or not registry.resolve().is_relative_to(assets):
    raise ValueError('Expected assets/registry.json inside the game')
files = [Path('scene.json'), *map(Path, extra), registry]
for item in json.loads(registry.read_bytes()).get('assets', []):
    path = registry.parent / item['file']
    if not path.resolve().is_relative_to(assets):
        raise ValueError('Asset outside assets directory')
    files.append(path)

with Path(out).open('wb') as bundle:
    for path in dict.fromkeys(files):
        if path.is_absolute() or '..' in path.parts or not path.resolve().is_relative_to(Path.cwd()):
            raise ValueError('Expected a relative path inside the game')
        name = path.as_posix().encode()
        data = path.read_bytes()
        bundle.write(struct.pack('<II', len(name), len(data)))
        bundle.write(name)
        bundle.write(data)
