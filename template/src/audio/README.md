# Audio

Owns sound playback and browser audio lifecycle, not game rules or input handling.

- `createAudioSystem(bus)` unlocks Web Audio after `input:interaction` and plays a short hit tone on `game:collision`; exposes `setEnabled(boolean)` and `dispose()`.
- Unsupported Web Audio is a valid silent fallback. Resume failures are surfaced as `audio:error`.

Phase 2 should replace the tone with an asset-backed sound map and keep gesture-unlock and cleanup behavior local to this folder.
