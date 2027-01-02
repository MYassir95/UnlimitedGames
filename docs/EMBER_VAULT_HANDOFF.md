# Ember Vault handoff

The project lead updates this file in the same PR when the active milestone,
ownership, evidence or next action changes. Replace stale status instead of
appending a session log. At a provider switch or usage limit, record the
last verified commit, pending work and checks still needed. Keep local paths,
private reports and credentials out of Git.

## Current state

- Last verified gameplay merge is #50 at `91426f9` on main. Milestone 12.2
  targets v0.27.0. Confirm the version inside the next report before comparing.
- Project lead owns integration, PRs and browser coordination. No Copilot
  task has been assigned at this checkpoint. Check current assignments with
  the lead before editing. See [roles](ROLES.md) and [agent guide](../AGENTS.md).
- Current priority is recurring Brave freezes during combat on a resumed
  Floor 1 run. The owner will supply a follow-up export. Keep the game closed
  during owner testing. The lead can assign the read-only review below now.
- #50 passed 806 automated tests and five browser smoke checks. Chrome
  correctly attributed a synthetic 250 ms WebGL delay on High and Low.
  Real-world improvement on the affected PC remains unknown.

## Evidence and next decision

The v0.26.0 baseline recorded 9 gaps of at least 100 ms in 11,369 active
frame intervals. The worst gap was 7,310 ms with 7,288.5 ms in draw and
0.7 ms in saving. Afterburn was charging. Other stalls lacked nearby
attack markers. These timings do not establish a shader or driver cause.

#49 added local JSON export. #50 warmed pooled warnings, health bars and
attack cues offscreen, then split draw timings into scene, glow and composite.
See [diagnostic instructions](../games/ember-vault/README.md#diagnosing-combat-stalls).
Compare a resumed Floor 1 run in Brave at the same quality. Report worst gap,
stalls per 10,000 active intervals, draw pass times, resource count changes
and attack markers. Check sample length and distinguish warm-up from recurring
stalls. CPU submission time can include waits. Avoid adding nested timings.
If stalls persist, target the slowest measured pass with a reproducible test.
Preserve graphics quality, combat timing and save compatibility.

## First Copilot assignment

Copy this brief into a Copilot session with this repository open.

> Testing — Rendering review. Read AGENTS.md, docs/ROLES.md and the Ember Vault
> handoff. Review the merged #50 diff at d7a842f against its parent. Inspect
> games/ember-vault/render/{view,overlays,post}.mjs and diagnostics.mjs.
> Identify any first-use work still occurring during ordinary enemy attacks,
> especially thrust and Afterburn. Check whether the counters can distinguish
> it from driver waits. Read only. No browser, edits, installs, PRs or other
> agents. Return at most three findings with file and line evidence, confidence
> and one test that could disprove each. Keep the reply under 250 words.
> If nothing actionable is found, say so.

## Working across providers

Use one lead and at most two active specialists across providers combined.
Give each a role, bounded files, base commit and acceptance criteria. Prefer
Copilot for independent reviews and focused tests when available. Reserve
integration and final verification for the lead. Use separate branches and
checkouts for simultaneous edits. Never duplicate a live assignment.
Return concise results to the lead and share a reachable commit for changes.
Manual sessions need a copied handback if the lead cannot read their thread.

## Direction after performance verification

The campaign unlocks replayable expeditions. Next is M13 class and subclass
identity, followed by itemization, expedition variety, enemy behavior, world
polish, endgame progression and validation. Story is deferred to the owner.
Campaign gear retention and expedition losses remain undecided. Do not
encode a retention rule or class lore without an owner decision.
