#!/usr/bin/env bash
set -euo pipefail
version=sf_19
case "$(uname -s):$(uname -m)" in
  Linux:x86_64) arch=x86-64 ;;
  Linux:aarch64|Linux:arm64) arch=arm64 ;;
  *) echo "Use an installed official Stockfish engine on this platform." >&2; exit 1 ;;
esac
cache="${XDG_CACHE_HOME:-$HOME/.cache}/stockfish-coach/$version-$arch"
if [[ -x "$cache/stockfish" ]]; then printf '%s\n' "$cache/stockfish"; exit; fi
mkdir -p "$cache"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
curl -fL --retry 1 --max-time 150 "https://github.com/official-stockfish/Stockfish/releases/download/$version/stockfish-linux-$arch-universal.tar.gz" -o "$work/engine.tgz"
tar -xzf "$work/engine.tgz" -C "$work"
bin="$(find "$work" -type f -name 'stockfish*' -perm /111 | head -n1)"
[[ -n "$bin" ]] || { echo "No executable found in official release" >&2; exit 1; }
cp "$bin" "$cache/stockfish"
printf 'uci\nquit\n' | "$cache/stockfish" | grep -q 'uciok'
printf '%s\n' "$cache/stockfish"
