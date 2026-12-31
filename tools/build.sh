#!/usr/bin/env bash
# Build the Blood simulation to WebAssembly, and check it first with `check`.
#   tools/build.sh         build docs/play/game.wasm and js/layout.js
#   tools/build.sh check   tests, type check and lint, then build
set -euo pipefail
cd "$(dirname "$0")/.."
BLOOD="${BLOOD:-$HOME/.blood/toolchains/v0.0.28/blood}"
if [[ ! -x "$BLOOD" ]]; then BLOOD=$(command -v blood); fi
"$BLOOD" --version | grep -F "blood 0.0.28 " >/dev/null || { echo "Blood 0.0.28 is required"; exit 1; }
# Apple clang cannot target wasm, so prefer Homebrew LLVM on macOS.
if [[ "$(uname)" == Darwin ]]; then
  for p in /opt/homebrew/opt/llvm /opt/homebrew/opt/llvm@22 /usr/local/opt/llvm; do
    if [[ -x "$p/bin/clang" ]]; then export BLOOD_CC="${BLOOD_CC:-$p/bin/clang}"; break; fi
  done
  for p in /opt/homebrew/opt/lld /opt/homebrew/opt/lld@22 /opt/homebrew/opt/llvm@22 /usr/local/opt/lld; do
    if [[ -x "$p/bin/wasm-ld" ]]; then export BLOOD_WASM_LD="${BLOOD_WASM_LD:-$p/bin/wasm-ld}"; break; fi
  done
fi
# The compiler cache has to live outside the checkout. Set TETHER_CACHE to keep it warm.
if [[ -z "${TETHER_CACHE:-}" ]]; then
  TETHER_CACHE=$(mktemp -d "${TMPDIR:-/tmp}/tether.XXXXXXXX")
  trap 'rm -rf -- "$TETHER_CACHE"' EXIT
fi
mkdir -p "$TETHER_CACHE/tmp"
export XDG_CACHE_HOME="$TETHER_CACHE/cache" BLOOD_DB="$TETHER_CACHE/db" TMPDIR="$TETHER_CACHE/tmp"
if [[ "${1:-}" == test ]]; then shift; exec "$BLOOD" test "$@"; fi
if [[ "${1:-}" == check ]]; then
  "$BLOOD" test
  "$BLOOD" check
  "$BLOOD" lint
fi
"$BLOOD" build sim --emit cdylib --target wasm32-unknown-unknown --release -o "$TETHER_CACHE/game.wasm"
node tools/bindings.mjs "$TETHER_CACHE/game.wasm"
install -m 644 "$TETHER_CACHE/game.wasm" docs/play/game.wasm
