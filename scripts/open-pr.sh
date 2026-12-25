#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 1 || -z "$1" ]]; then
  echo "Usage: scripts/open-pr.sh \"Pull request title\"" >&2
  exit 2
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
  --template .github/pull_request_template.md
