#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
SKILLS_DIR="${SKILLS_DIR:-$HOME/.agents/skills}"
INTENT_TREE_DIR=""

while [ "$#" -gt 0 ]; do
  case "$1" in
    --skills-dir)
      SKILLS_DIR="$2"
      shift 2
      ;;
    --intent-tree)
      INTENT_TREE_DIR="$2"
      shift 2
      ;;
    -h|--help)
      echo "Usage: $0 [--skills-dir DIR] [--intent-tree /path/to/dsh-intent-tree]"
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      exit 1
      ;;
  esac
done

mkdir -p "$SKILLS_DIR"

link_skill() {
  local name="$1"
  local src="$2"
  local dst="$SKILLS_DIR/$name"
  if [ ! -d "$src" ]; then
    echo "[warn] missing skill source: $src" >&2
    return
  fi
  if [ -e "$dst" ] || [ -L "$dst" ]; then
    echo "[skip] $dst already exists"
  else
    ln -s "$src" "$dst"
    echo "[link] $dst -> $src"
  fi
}

for skill_path in "$ROOT_DIR"/skills/*; do
  [ -d "$skill_path" ] || continue
  link_skill "$(basename "$skill_path")" "$skill_path"
done

if [ -n "$INTENT_TREE_DIR" ]; then
  link_skill "intent-tree" "$INTENT_TREE_DIR/packages/dsh-workspace-intent-tree/skills/intent-tree"
fi

echo "Done. Also check https://github.com/sch246/agent-skills and https://github.com/mattpocock/skills."
