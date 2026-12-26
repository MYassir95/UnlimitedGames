# Repository management

The repository manager coordinates specialist contributions and prepares changes for review. Specialists own their modules; the repository manager owns repository-level delivery, not the technical decisions within those modules.

## Branches and pushes

- Name branches with a lowercase role or change type and a short kebab-case description, such as `feature/physics-raycasts`, `fix/audio-unlock`, `docs/repo-process`, or `integration/browser-game-template`.
- Keep `main` protected. Work on a topic branch and open a pull request into `main`; do not push directly to `main`.
- When a specialist branch is ready, the specialist or repository manager pushes it normally with `git push --set-upstream origin <branch>`. Push only reviewed, committed work. A rejected non-fast-forward push must be resolved deliberately; never force-push.
- For integrated work, preserve each specialist's ownership and commits where practical. The repository manager may combine or cherry-pick changes only when the integration plan calls for it, and should keep the source branches available for review.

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
2. Run the relevant tests and checks; report commands and any checks that could not be run.
3. Review the diff for accidental files, secrets, and changes outside the owning module.
4. Push the branch and open a PR into `main` using [the pull request template](../.github/pull_request_template.md).
5. Complete the PR description and checklist, including behavior changes, verification, and any known limitations.

Request review from the relevant module owner and a maintainer. Address review feedback and wait for required checks and approvals before landing changes. A contributor must not approve their own pull request. Only an authorized human maintainer may merge after required reviews and checks are complete.

## Automation boundaries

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
