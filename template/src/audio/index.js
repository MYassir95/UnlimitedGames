export function createAudioSystem(bus) {
  let context = null;
  let enabled = true;

  function unlock() {
    const AudioContextClass = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!enabled || !AudioContextClass) return;
    context ??= new AudioContextClass();
    if (context.state === "suspended") {
      context.resume().catch((error) => bus.emit("audio:error", { error }));
    }
  }

  const unbindInteraction = bus.on("input:interaction", unlock);
  const unbindCollision = bus.on("game:collision", () => {
    if (!enabled || !context || context.state !== "running") return;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.frequency.value = 520;
    gain.gain.setValueAtTime(0.08, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.12);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + 0.12);
  });

  return {
    setEnabled(value) {
      enabled = Boolean(value);
    },
    dispose() {
      unbindInteraction();
      unbindCollision();
      if (context) void context.close();
      context = null;
    },
  };
}
