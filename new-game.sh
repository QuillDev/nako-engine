#!/usr/bin/env bash
# ./new-game.sh DIR "TITLE"     a new game in DIR, ready to play
# ./new-game.sh --skills DIR    give a game that is already there the newest skills and ./nako. Its own files stay as they are
set -euo pipefail
from=$(cd "$(dirname "$0")" && pwd)/starter
usage() { sed -n 2,3p "$0" >&2; exit 2; }
[ $# = 2 ] || usage
if [ "$1" = --skills ]; then
  to=$2
  [ -d "$to" ] || { echo "there is no folder $to" >&2; exit 1; }
  mkdir -p "$to/.agents/skills" "$to/.claude" "$to/tests"
  for skill in "$from"/.agents/skills/*/; do
    name=$(basename "$skill"); rm -rf -- "$to/.agents/skills/$name"; cp -R "$skill" "$to/.agents/skills/$name"
  done
  [ -e "$to/.claude/skills" ] || ln -s ../.agents/skills "$to/.claude/skills"
  cp "$from/nako" "$to/nako"
  for file in nako.json AGENTS.md CLAUDE.md; do [ -e "$to/$file" ] || cp "$from/$file" "$to/$file"; done
  echo "$to has the newest skills"
  exit
fi
to=$1 title=$2
[ ! -e "$to" ] || [ -z "$(ls -A "$to")" ] || { echo "$to isn't empty" >&2; exit 1; }
mkdir -p "$to"
cp -R "$from/." "$to/"
rm -rf -- "$to/build"
python3 - "$to" "$title" <<'P'
import json, pathlib, re, sys
to, title = pathlib.Path(sys.argv[1]), sys.argv[2]
folder = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-") or re.sub(r"[^a-z0-9]+", "-", to.resolve().name.lower()).strip("-")
file = to / "project.json"
file.write_text(file.read_text().replace('"New game"', json.dumps(title, ensure_ascii=False)).replace('"save": "new-game"', f'"save": "{folder}"'))
for name in ("AGENTS.md", "GAME.md"): (to / name).write_text((to / name).read_text().replace("New game", title, 1))
P
[ -e "$to/.git" ] || git -C "$to" init -q -b main
echo "$to is ready. cd there and run ./nako check"
