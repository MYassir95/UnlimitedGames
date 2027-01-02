# Ember Vault handoff

The project lead updates this file in the same PR when the active milestone,
ownership, evidence or next action changes. Replace stale status instead of
appending a session log. At a provider switch or usage limit, record the
last verified commit, pending work and checks still needed. Keep local paths,
private reports and credentials out of Git.

## Current state

- Base: #51 at `84328d2` on main. Copilot completed the #50 rendering review
  and Milestone 12.3 shader changes. The project lead coordinates integration
  and browser testing. See [roles](ROLES.md) and [agent guide](../AGENTS.md).
- Next: after deployment, the owner repeats Floor 1 in Brave on High with
  diagnostics. Keep the game closed during owner testing. Verify the version
  and whether the run was resumed before comparing.
- 807 automated tests and five Chrome smoke checks passed. Short Chrome
  probes confirmed named warm-up programs on both qualities. In a six-second
  sample Low had a 101.1 ms entry gap including 85.8 ms of warm-up; High had
  no gaps over 100 ms. This is not a full playthrough or a Brave result.

## Evidence and next decision

The v0.26.0 baseline recorded 9 gaps of at least 100 ms in 11,369 active
frame intervals. The worst gap was 7,310 ms with 7,288.5 ms in draw and
0.7 ms in saving. Afterburn was charging. Other stalls lacked nearby
attack markers. These timings do not establish a shader or driver cause.

#50 warmed combat cues and split draw timings. On v0.27.0 the High report had
4 stalls in 28,061 intervals (1.43 per 10,000), worst 1,300.8 ms with 1,297.1 ms
in scene. All four had one extra program and no nearby enemy attack markers.
Three had one extra geometry. No net texture changes on those frames.

12.3 precompiles the floor including hidden objects. Inspect `newPrograms`
on stalls and `recentPrograms` for additions after `warmup`. High may add
shadow depth programs on its first scene draw. Program IDs are session-local.
Chrome exposed KHR_parallel_shader_compile; the synchronous first frame
submits programs without awaiting completion. If entry stalls dominate,
investigate awaiting compileAsync behind the veil before advancing play.
See [diagnostic instructions](../games/ember-vault/README.md#diagnosing-combat-stalls).
Compare a resumed Floor 1 run in Brave at the same quality. Report worst gap,
stalls per 10,000 active intervals, draw pass times, resource count changes
and attack markers. Check sample length and distinguish warm-up from recurring
stalls. CPU submission time can include waits. Avoid adding nested timings.
If stalls persist, target the slowest measured pass with a reproducible test.
Preserve graphics quality, combat timing and save compatibility.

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
