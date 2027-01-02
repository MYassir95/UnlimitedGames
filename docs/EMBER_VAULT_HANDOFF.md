# Ember Vault handoff

The project lead updates this file in the same PR when the active milestone,
ownership, evidence or next action changes. Replace stale status instead of
appending a session log. At a provider switch or usage limit, record the
last verified commit, pending work and checks still needed. Keep local paths,
private reports and credentials out of Git.

## Current state

- M13 builds on #52 at `e0f06b7`. All six subclasses gain innate combat
  triggers from `games/ember-vault/subclasses.mjs`, separate from optional
  keystones. Existing subclass saves gain the trait when resumed.
- Lead owns integration and browser verification. UI handled preparation and
  pause. Testing reviewed the triggers and save path. The browser check
  covered all six selections and the Trapper pause reminder.
- After merge, check feel and balance in normal play before tuning values.
  The four scripted dodge patterns per specialization and guardian showed
  unchanged win counts. They do not measure how players use each trait.

## Performance checkpoint

v0.28.0 recorded zero gaps over 100 ms in 25,131 active intervals on a fresh
Brave Floor 1 run. Worst gap was 33.5 ms. A private window spot check also
felt smooth. The prior v0.27.0 run recorded four stalls, worst 1,300.8 ms.
Cache state and run conditions varied. Keep [diagnostics](../games/ember-vault/README.md#diagnosing-combat-stalls)
available if the issue returns. Only one game session may run at a time.

## Working across providers

Use one lead and at most two active specialists across providers combined.
Give each a role, bounded files, base commit and acceptance criteria. Prefer
Copilot for independent reviews and focused tests when available. Reserve
integration and final verification for the lead. Use separate branches and
checkouts for simultaneous edits. Never duplicate a live assignment.
Return concise results to the lead and share a reachable commit for changes.
Manual sessions need a copied handback if the lead cannot read their thread.

## Direction after M13

The campaign unlocks replayable expeditions. Next is M14 itemization, expedition variety, enemy behavior, world
polish, endgame progression and validation. Story is deferred to the owner.
Campaign gear retention and expedition losses remain undecided. Do not
encode a retention rule or class lore without an owner decision.
