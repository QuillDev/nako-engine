#!/usr/bin/env bash
# Builds the Windows editor as one file: native/windows/build.sh VERSION OUT.exe
# Needs llvm-rc, and Microsoft's SDK as cargo-xwin unpacks it, in XWIN or its usual cache.
set -euo pipefail
version=$1 out=$(realpath -m "$2")
cd "$(dirname "$0")"
x=${XWIN:-$HOME/.cache/cargo-xwin/xwin}
[[ -d $x/sdk/include && -d $x/crt/include ]] || { echo "No Windows SDK in $x. Run cargo xwin cache xwin first" >&2; exit 1; }
printf %s "$version" >VERSION
# Named like a library, so the package can link it.
llvm-rc /fo engine_resources.lib engine.rc
cd ../..
rm -f "$out"
LIB="$x/crt/lib/x86_64;$x/sdk/lib/um/x86_64;$x/sdk/lib/ucrt/x86_64" \
  INCLUDE="$x/crt/include;$x/sdk/include/ucrt;$x/sdk/include/um;$x/sdk/include/shared;$x/sdk/include/winrt" \
  CPATH="$x/crt/include:$x/sdk/include/ucrt:$x/sdk/include/um:$x/sdk/include/shared:$x/sdk/include/winrt" \
  "${BLOOD:-$HOME/.blood/toolchains/v0.0.24/blood}" build editor.native.main --opt 1 --target x86_64-pc-windows-msvc -o "$out"
python3 native/windows/no_console.py "$out"
