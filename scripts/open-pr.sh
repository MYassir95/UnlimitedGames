#!/usr/bin/env bash
set -euo pipefail

if [[ $# -lt 1 || $# -gt 2 || -z "$1" ]]; then
  echo "Usage: scripts/open-pr.sh \"Pull request title\" [body-file]" >&2
  exit 2
fi

body_args=(--template .github/pull_request_template.md)
if [[ $# -eq 2 ]]; then
  if [[ ! -f "$2" ]]; then
    echo "Pull request body file does not exist: $2" >&2
    exit 2
  fi
  body_args=(--body-file "$(cd "$(dirname "$2")" && pwd)/$(basename "$2")")
fi

repo_root="$(git rev-parse --show-toplevel)"
cd "$repo_root"

branch="$(git branch --show-current)"
if [[ -z "$branch" ]]; then
  echo "Cannot open a pull request from a detached HEAD." >&2
  exit 1
fi

if [[ "$branch" == "main" ]]; then
  echo "Refusing to push or open a pull request from main." >&2
  exit 1
fi

if [[ -n "$(git status --porcelain)" ]]; then
  echo "Commit or remove working-tree changes before opening a pull request." >&2
  exit 1
fi

git push --set-upstream origin "$branch"
exec gh pr create \
  --base main \
  --head "$branch" \
  --title "$1" \
  "${body_args[@]}"
