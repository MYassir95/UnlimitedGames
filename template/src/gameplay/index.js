export function createScoreSystem(bus) {
  let score = 0;
  const unsubscribe = bus.on("game:collision", ({ points = 1 } = {}) => {
    score += points;
    bus.emit("game:score", { score });
  });

  return {
    get score() {
      return score;
    },
    reset() {
      score = 0;
      bus.emit("game:score", { score });
    },
    dispose: unsubscribe,
  };
}

export function createRoundRules(bus, { targetScore = 5 } = {}) {
  let ended = false;
  const unsubscribe = bus.on("game:score", ({ score }) => {
    if (!ended && score >= targetScore) {
      ended = true;
      bus.emit("game:win", { score });
    }
  });

  return {
    get ended() {
      return ended;
    },
    reset() {
      ended = false;
    },
    dispose: unsubscribe,
  };
}

export function getPlayerMovement(input, yaw) {
  const strafe = (input.isDown("d") || input.isDown("ArrowRight") ? 1 : 0)
    - (input.isDown("a") || input.isDown("ArrowLeft") ? 1 : 0);
  const forward = (input.isDown("w") || input.isDown("ArrowUp") ? 1 : 0)
    - (input.isDown("s") || input.isDown("ArrowDown") ? 1 : 0);
  const length = Math.hypot(strafe, forward) || 1;
  return {
    x: (-Math.cos(yaw) * strafe + Math.sin(yaw) * forward) / length,
    z: (Math.sin(yaw) * strafe + Math.cos(yaw) * forward) / length,
  };
}
