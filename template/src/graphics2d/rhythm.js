export function createRhythmTrack({
  x = 0,
  y = 0,
  width,
  height,
  laneCount = 4,
  hitLineY = height * 0.82,
  noteWidth = 0.68,
  noteHeight = 16,
  laneColors = ["#38bdf8", "#a78bfa", "#f472b6", "#facc15"],
} = {}) {
  if (![x, y, width, height, laneCount, hitLineY, noteWidth, noteHeight].every(Number.isFinite)
      || width <= 0 || height <= 0 || !Number.isInteger(laneCount) || laneCount <= 0
      || hitLineY < y || hitLineY > y + height || noteWidth <= 0 || noteWidth > 1 || noteHeight <= 0
      || !Array.isArray(laneColors) || laneColors.length === 0
      || laneColors.some((color) => typeof color !== "string")) {
    throw new TypeError("Rhythm track needs positive dimensions, lanes, hit line, and lane colors");
  }
  const laneWidth = width / laneCount;
  return Object.freeze({
    x, y, width, height, laneCount, hitLineY, laneWidth, noteWidth, noteHeight,
    draw(context, {
      notes = [],
      currentTime = 0,
      travelTime = 2,
      lineColor = "rgba(226, 232, 240, 0.22)",
      hitLineColor = "#f8fafc",
      background = "rgba(15, 23, 42, 0.5)",
    } = {}) {
      if (!context || typeof context.fillRect !== "function" || !Array.isArray(notes)
          || !Number.isFinite(currentTime) || !Number.isFinite(travelTime) || travelTime <= 0) {
        throw new TypeError("Rhythm track draw needs a context, note array, time, and positive travelTime");
      }
      context.save();
      try {
        context.fillStyle = background;
        context.fillRect(x, y, width, height);
        context.strokeStyle = lineColor;
        context.lineWidth = 1;
        for (let lane = 1; lane < laneCount; lane += 1) {
          context.beginPath();
          context.moveTo(x + lane * laneWidth, y);
          context.lineTo(x + lane * laneWidth, y + height);
          context.stroke();
        }
        context.strokeStyle = hitLineColor;
        context.lineWidth = 2;
        context.beginPath();
        context.moveTo(x, hitLineY);
        context.lineTo(x + width, hitLineY);
        context.stroke();
        let drawn = 0;
        for (const note of notes) {
          if (!note || !Number.isInteger(note.lane) || note.lane < 0 || note.lane >= laneCount
              || !Number.isFinite(note.time)) {
            throw new TypeError("Rhythm notes need a valid lane index and finite time");
          }
          const noteY = hitLineY - ((note.time - currentTime) / travelTime) * (hitLineY - y);
          if (noteY + noteHeight < y || noteY > y + height) continue;
          const inset = laneWidth * (1 - noteWidth) / 2;
          context.fillStyle = note.color ?? laneColors[note.lane % laneColors.length];
          context.fillRect(
            x + note.lane * laneWidth + inset,
            noteY - noteHeight / 2,
            laneWidth * noteWidth,
            noteHeight,
          );
          drawn += 1;
        }
        return drawn;
      } finally {
        context.restore();
      }
    },
  });
}

export function drawRhythmTrack(context, track, options) {
  if (!track || typeof track.draw !== "function") throw new TypeError("drawRhythmTrack requires a rhythm track");
  return track.draw(context, options);
}
