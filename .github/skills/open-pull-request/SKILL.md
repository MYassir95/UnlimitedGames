---
name: open-pull-request
description: Prepare, check and open a pull request in the UnlimitedGames repository. Use when work on a branch is ready for review, or when asked to push a branch or open or update a PR here.
---

# Open a pull request

The user reviews and merges. Never merge, enable auto-merge, push to `main` or
force-push. The full rules are in [REPO_MANAGEMENT.md](../../../docs/REPO_MANAGEMENT.md).

Run everything from the repository root.

1. **Bring the branch up to date.**

   ```sh
   git fetch origin --tags
   git merge origin/main
   ```

   Merge rather than rebase once the branch is pushed, because a rebase would need
   a force-push. If a conflict is in another role's work, ask that role.

2. **Run the tests.** CI runs only the first two commands, so a broken game test
   goes unnoticed unless you run the third.

   ```sh
   npm test
   npm test --prefix template
   node --test games/*/*.test.mjs
   ```

3. **Review the diff** with `git diff origin/main...HEAD`. Look for unrelated files,
   secrets, personal details, local paths, and assets missing from `CREDITS.md`.

4. **Commit**, then check the version effect:

   ```sh
   node scripts/version.mjs plan
   ```

   This only prints a plan. It reads committed files, so run it after committing.
   `releases` lists the new versions a merge would publish, including any change
   already on `main` that is not released yet. If a game is listed that you did not
   mean to change, find out why before going on.

5. **Write the description** in a file outside the repository, because the helper
   refuses to run with uncommitted files. Start from
   [the template](../../pull_request_template.md) and keep its headings and
   checklist. Under Verification, give each command with its result and say what you
   could not check. Tick only what is true.

6. **Open the PR:**

   ```sh
   scripts/open-pr.sh "Short title" path/to/body.md
   ```

   It pushes the branch normally and opens a ready-for-review PR into `main`. If the
   push is rejected, fetch and merge the remote branch; do not force it. If `gh`
   cannot find the repository, it is using an account without access. Use the account
   your session provides for this repository, or report the problem; never change
   permissions to get around it.

   If the branch already has an open PR, do not run the helper again. Commit, then
   `git push`. Update the description if it is no longer accurate.

7. **Wait for the checks** with `gh pr checks --watch`, and fix any failure your
   change caused. For a visible change, add a screenshot to the PR.

8. **Hand over** the PR link, what you tested, and what can only be confirmed after
   merging. Close any game copy, browser or server you started.
