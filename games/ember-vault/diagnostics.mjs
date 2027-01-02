const round = value => Math.round(value * 10) / 10;

/** One interval runs from the beginning of a callback to the beginning of the next.
 * Subtimers overlap their parent. Renderer timings measure CPU calls, not GPU completion. */
export function createRecorder(now = () => performance.now()) {
  const stalls = [], attacks = [], programs = [];
  let previous;
  let frame, count = 0, frames = 0, worst = 0;

  function begin(active) {
    const start = now();
    if (frame && active) {
      const gap = start - frame.start;
      frames++;
      worst = Math.max(worst, gap);
      if (gap >= 100) {
        count++;
        stalls.push({ ...frame, start: round(frame.start), gap: round(gap),
          outsideCallback: round(Math.max(0, gap - frame.callback)),
          nearAttacks: attacks.filter(event => event.time >= frame.start - 1500) });
        if (stalls.length > 60) stalls.shift();
      }
    }
    frame = active ? { start, callback: 0 } : null;
  }

  return {
    begin,
    get count() { return count; },
    end() { if (frame) frame.callback = round(now() - frame.start); },
    resetInterval() { frame = previous = null; },
    add(key, start) {
      if (frame) frame[key] = round((frame[key] ?? 0) + now() - start);
    },
    program({ id, name, type }, phase) {
      const entry = { id, name: name || type, type, phase, time: round(now()) };
      programs.push(entry);
      if (programs.length > 128) programs.shift();
      if (frame) (frame.newPrograms ??= []).push(entry);
    },
    resources(info, post) {
      const programs = info.programs.length, { geometries, textures } = info.memory;
      if (frame) {
        frame.resources = { post, programs, geometries, textures };
        if (previous) frame.resourceChange = { programs: programs - previous.programs,
          geometries: geometries - previous.geometries, textures: textures - previous.textures };
      }
      previous = frame?.resources;
    },
    attack(phase, { attackerId, attack, windup }) {
      if (!frame || attackerId === "hero") return;
      attacks.push({ time: round(now()), phase, attack, windupSeconds: windup });
      if (attacks.length > 24) attacks.shift();
    },
    report() { return { frames, count, worst: round(worst), stalls: stalls.slice(), recentAttacks: attacks.slice(), recentPrograms: programs.slice() }; },
  };
}

export function installDiagnostics(recorder, session, version, playing) {
  const button = document.createElement("button");
  button.type = "button";
  button.style.cssText = "position:fixed;top:42%;right:6px;z-index:9999;font:13px system-ui;padding:6px;background:#171716;color:white;pointer-events:auto";
  document.body.append(button);
  for (const phase of ["start", "swing", "strike"]) {
    session.bus.on(`vault:attack:${phase}`, event => recorder.attack(phase, event));
  }
  document.addEventListener("visibilitychange", recorder.resetInterval);
  window.addEventListener("blur", recorder.resetInterval);
  button.addEventListener("pointerdown", event => event.stopPropagation());
  button.onclick = () => {
    const report = { version, units: "ms unless specified; timestamps relative to page load",
      timing: "update includes save and attackStart. render includes warmup, overlays and draw. draw includes scene, glow and composite CPU submission. Resource changes are net counts since the previous active frame.",
      ...recorder.report() };
    recorder.resetInterval();
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }));
    link.download = "ember-vault-diagnostics.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    button.blur();
  };
  let shown = -1;
  return callback => requestAnimationFrame(time => {
    recorder.begin(!document.hidden && document.hasFocus() && playing());
    const count = recorder.count;
    if (shown !== count) {
      shown = count;
      button.textContent = `Export diagnostics · ${count} stall${count === 1 ? "" : "s"}`;
    }
    try { callback(time); } finally { recorder.end(); }
  });
}
