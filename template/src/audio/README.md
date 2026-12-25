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
});

audio.setVolume("sfx", 0.5);
audio.setMuted("music", true);
audio.setEnabled(false); // master mute; accepts a boolean
audio.setMusicEnabled(true); // music is off by default
audio.playSound("collision"); // plays a configured asset or a built-in synthesized sound
audio.dispose();
```

`createAudioSystem(bus)` remains supported. The `sounds` map is optional; without it, `game:collision`, `game:score`, and `game:win` play synthesized effects. When a name has an asset URL and an `assets.loadAudio` loader is supplied, playback loads and decodes that asset instead. `playSound(name)` returns a boolean for generated sounds and a promise for asset-backed sounds. Invalid channels, volume values, or unknown synthesized sound names throw.

Web Audio is created or resumed only after `input:interaction`. Unsupported Web Audio leaves the module silent. Resume, suspend, decode, and load failures emit `audio:error` with the error and, for asset failures, the sound name. The system suspends audio while the document is hidden, resumes it after visibility returns if audio was previously unlocked, and removes its bus/document listeners and closes its context on `dispose()`.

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
