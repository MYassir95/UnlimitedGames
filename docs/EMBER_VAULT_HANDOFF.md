# Ember Vault handoff

The project lead updates this file in the same PR when the active milestone,
ownership, evidence or next action changes. Replace stale status instead of
appending a session log. At a provider switch or usage limit, record the
last verified commit, pending work and checks still needed. Keep local paths,
private reports and credentials out of Git.

## Current state

- M14 builds on #53 at `cb5f068`. Inventory and Character sheet share the
  live build. Inspect with I, the HUD or pause. Occupied slots offer Equip
  and Keep in backpack. Legacy runs still activate every carried item.
- UI owns inventory and Progression owns pickups. Testing reviewed both.
  Lead verified a Warden swap, checkpoint state, treasure storage and shop
  purchase in Chrome. Check usability with a full late-game pack next.
- Guardian Ward, Siege Boss, Drowned Lodestone and Iron Piton now pair with
  the Bastion, Vanguard, Riftweaver and Trapper keystones respectively.
  Review combat balance in normal play before tuning them.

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

## Direction after M14

The campaign unlocks replayable expeditions. Next is M15 expedition variety, enemy behavior, world
polish, endgame progression and validation. Story is deferred to the owner.
Campaign gear retention and expedition losses remain undecided. Do not
encode a retention rule or class lore without an owner decision.
