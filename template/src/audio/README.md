# Audio

Owns Web Audio playback and browser audio lifecycle. The module does not import other roles.

## API

```js
const audio = createAudioSystem(bus, {
  assets, // optional core asset loader
  sounds: { collision: "/audio/hit.ogg" }, // optional asset URLs by sound name
  volumes: { sfx: 0.8, music: 0.5 }, // each from 0 to 1
  muted: { sfx: false, music: false },
  music: false, // set true to start generated looping music after the first interaction
  limiter: false, // set true to hold peaks down when many sounds overlap
  calibrationStorage, // optional { getItem(key), setItem(key, value) } adapter
  calibrationKey: "unlimited-games-audio-latency",
});

audio.setVolume("sfx", 0.5);
audio.setMuted("music", true);
audio.setEnabled(false); // master mute; accepts a boolean
audio.setMusicEnabled(true); // music is off by default
audio.playSound("collision"); // plays a configured asset or a built-in synthesized sound
audio.scheduleSound("collision", audioTime); // AudioContext.currentTime-based SFX schedule
await audio.playMusic("/audio/song.ogg", { offset: 0, loop: false, when: audioTime });
audio.pauseMusic();
await audio.resumeMusic();
audio.seekMusic(12.5);
const heardSongTime = audio.getSongTime(); // seconds, adjusted for output latency
audio.dispose();
```

`createAudioSystem(bus)` remains supported. The `sounds` map is optional; without it, `game:collision`, `game:score`, and `game:win` play synthesized effects. When a name has an asset URL and an `assets.loadAudio` loader is supplied, playback loads and decodes that asset instead. `playSound(name)` returns a boolean for generated sounds and a promise for asset-backed sounds. `scheduleSound(name, audioTime)` uses an absolute AudioContext time; asset-backed sounds return a promise because the buffer may need loading.

`loadMusic(url)` loads audio bytes with `assets.loadAudio` and decodes/caches an `AudioBuffer`. `playMusic(bufferOrUrl, { offset, loop, when })` schedules that buffer at the absolute AudioContext time `when` (now by default); `pauseMusic`, `resumeMusic`, `stopMusic`, and `seekMusic(seconds)` control its song clock. `getSongTime()` reports the audible playhead in seconds, accounting for `getOutputTimestamp()` when available or output/base latency otherwise. `getSongTimeAt(timeStamp)` maps a timestamp from the `performance.now()` time base to the song clock, for timestamped input. Music is separate from the existing generated background loop controlled by `setMusicEnabled`.

`playBuffer(buffer, options)` starts a decoded `AudioBuffer` (from `loadMusic`) immediately and returns a voice, or `null` when audio is not running. Any number of voices can overlap, which suits varied effects, ambience beds and crossfaded music. The caller chooses which sounds to vary and how many to allow.

```js
const voice = audio.playBuffer(buffer, {
  channel: "sfx", gain: 1, rate: 1, pan: 0, // pan runs from -1 to 1
  offset: 0, delay: 0, fadeIn: 0, // seconds
  loop: false, loopStart: 0, loopEnd: 0, // loop points in seconds, for files with padding at either end
  echo: false, // also send this voice through the echo below
  onEnded: () => {},
});
voice.setGain(0.4, 1.5); // glide over about 1.5 seconds
voice.setPan(-0.5);
voice.stop(0.02); // fade out, then stop
voice.startedAt; // AudioContext time
```

`setEcho({ seconds, level, tone })` gives the voices that ask for it the ring of a room: how long it lasts, how loud it is against the sound itself (from 0) and the pitch in Hz above which it is dull. Call it again when the place changes, or with nothing to switch it off. Browsers without `ConvolverNode` play the voices without an echo.

`releaseMusic(url)` forgets a decoded track, which takes about ten times the memory of its file. Voices already playing it go on, and the next `loadMusic(url)` decodes it again.

`unlock()` resumes audio and resolves to whether it is running. Call it from a click or key handler when the gesture may land outside the canvas, such as on a menu button. `getTime()` returns the AudioContext time, or 0 before unlock. `limiter: true` adds a compressor after both channels, with its automatic make-up gain removed so quiet sounds keep their level. It softens overlaps but is not a hard ceiling, so leave headroom in the mix.

`createTestSong({ bpm, beats, frequency })` returns a synthesized beat-click `AudioBuffer`, so it can be played without an asset. Call it after a user interaction has unlocked Web Audio.

`calibrateLatency(tapTimeStamps, beatTimeStamps)` accepts matching arrays of tap and expected-beat timestamps in milliseconds, both using the `performance.now()` time base. It stores their average signed difference in milliseconds; a positive value means taps were late. The offset is persisted to `localStorage` by default, can be supplied through `calibrationStorage` and `calibrationKey`, and is exposed through `getLatencyOffset()` / `setLatencyOffset(milliseconds)`. Rhythm input subtracts this offset when judging.

Web Audio is created or resumed only after `input:interaction` or an explicit playback call. Unsupported Web Audio leaves generated SFX silent. Resume, suspend, decode, and load failures emit `audio:error` with the error and operation/track details. The system suspends audio while the document is hidden, resumes it after visibility returns if audio was previously unlocked, and removes its bus/document listeners and closes its context on `dispose()`.

## Events

| Event | Behavior |
| --- | --- |
| `input:interaction` | Unlock or resume Web Audio; starts generated music only when enabled. |
| `game:collision` | Play the `collision` asset or synthesized hit. |
| `game:score` | Play the `score` asset or synthesized confirmation. |
| `game:win` | Play the `win` asset or synthesized fanfare. |
| `audio:error` | Report browser audio and optional asset failures. |

## Requests to other roles

None. Existing core bus events cover the audio behaviors; no changes outside `template/src/audio/` are required.
