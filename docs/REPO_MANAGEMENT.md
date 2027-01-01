# Repository management

The DevOps role looks after pull requests, CI, deployment and versions. The other [roles](ROLES.md) own the technical decisions in their areas. For the steps to open a pull request, use the [open-pull-request skill](../.github/skills/open-pull-request/SKILL.md).

## Branches and pushes

- Name branches with a lowercase role or change type and a short kebab-case description, such as `feature/physics-raycasts`, `fix/audio-unlock`, `docs/repo-process`, or `integration/browser-game-template`. A branch name assigned by your tool is fine too.
- Work on a topic branch and open a pull request into `main`; never push directly to `main`. GitHub does not currently block such a push, so this depends on everyone following it.
- When a branch is ready, its role or DevOps pushes it normally with `git push --set-upstream origin <branch>`. Push only reviewed, committed work. A rejected non-fast-forward push must be resolved deliberately; never force-push.
- For integrated work, preserve each role's ownership and commits where practical. DevOps may combine or cherry-pick changes only when the integration plan calls for it, and should keep the source branches available for review.

## Commits

Use concise imperative Conventional Commit-style subjects, with a scope when it helps identify ownership:

- `feat(physics): add 3D overlap queries`
- `fix(audio): resume playback after user gesture`
- `docs: describe repository workflow`
- `test(graphics): cover context restoration`
- `ci: run template tests`

Keep commits focused, avoid committing generated or unrelated files, and never include credentials, tokens, or other secrets.

## Pull requests and review

Before opening a pull request:

1. Confirm the branch is based on the intended target and contains only in-scope commits.
2. Run the relevant [tests](../README.md#tests) and checks; report commands and any checks that could not be run.
3. Review the diff for accidental files, secrets, and changes outside your role.
4. Push the branch and open a PR into `main` using [the pull request template](../.github/pull_request_template.md).
5. Complete the PR description and checklist, including behavior changes, verification, and any known limitations.

Address review feedback and wait for the checks to pass. GitHub does not currently require checks or reviews before a merge, so report any failure clearly. Only the repository owner merges; a contributor must not approve their own pull request.

## Automation boundaries

The Tests and Pages workflows both call [the browser workflow](../.github/workflows/browser.yml).
Tests runs on pull requests, including updates. Pages checks pushes to main before deployment.
Branch pushes without a PR do not trigger a separate run. Example games get one extra wait for slow
page requests. Browser errors and a second timeout still fail the check.
The browser job uses Node.js 22 for the built-in WebSocket and the runner's installed
Chrome with SwiftShader. The other jobs keep Node.js 20. The Pages deployment
needs both the site build and browser job to pass, so a smoke failure also
prevents the release job from running.

Reproduce the check with `npm run smoke -- --software`. Check the first failing
game and step in the log. When available, download the `browser-failure`
artifact within seven days for the error report and PNG. Locally these files
are in `_browser/failures/`. Use [the screenshot command](../README.md#browser-checks-and-screenshots)
to inspect a particular scene. Interface changes should update the browser
steps in `scripts/browser/ember.mjs` alongside the game.

Automation may run tests, push a topic branch with a normal fast-forward-only push, and create or update a pull request. After a successful deployment from `main`, the Pages workflow also creates [game version tags and releases](../README.md#game-versions); do not create, move or delete those tags by hand. Automation must stop and report failures rather than bypassing protections or presenting an unsuccessful operation as successful.

The following actions must never be automated:

- Force-pushing any branch, deleting or rewriting a shared branch, or pushing directly to `main`.
- Approving a pull request on behalf of a reviewer, dismissing required reviews, or bypassing required checks.
- Enabling auto-merge or merging a pull request. A human maintainer must review and explicitly approve the merge.
- Committing secrets, changing repository permissions, or weakening branch protections.

The [`scripts/open-pr.sh`](../scripts/open-pr.sh) helper pushes the current clean topic branch normally and asks `gh` to create a PR using the repository template. It refuses to run on `main`; it does not commit, force-push, approve, or merge.

For noninteractive creation, pass a completed UTF-8 body file as the optional
second argument: `scripts/open-pr.sh "feat: describe the change" /path/to/body.md`.
Keep the repository template's headings, comments, and checklist in that file.
