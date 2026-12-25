function assertNonNegativeFinite(value, name) {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be a finite non-negative number`);
  }
}

function assertPositiveInteger(value, name) {
  if (!Number.isInteger(value) || value < 1) {
    throw new RangeError(`${name} must be a positive integer`);
  }
}

export function createScoreSystem(bus) {
  let score = 0;
  const addScore = ({ points = 1 } = {}) => {
    score += points;
    bus.emit("game:score", { score });
  };
  const unsubscribers = [
    bus.on("game:collision", addScore),
    bus.on("game:pickup", ({ points = 1 } = {}) => {
      addScore({ points });
    }),
    bus.on("game:enemy-defeated", ({ points = 1 } = {}) => {
      addScore({ points });
    }),
    bus.on("game:score-bonus", addScore),
  ];

  return {
    get score() {
      return score;
    },
    reset() {
      score = 0;
      bus.emit("game:score", { score });
    },
    dispose() {
      for (const unsubscribe of unsubscribers) unsubscribe();
    },
  };
}

export function createComboSystem(bus, { windowSeconds = 1.5, bonusPerStack = 1 } = {}) {
  if (!Number.isFinite(windowSeconds) || windowSeconds <= 0) {
    throw new RangeError("Combo windowSeconds must be a finite positive number");
  }
  assertNonNegativeFinite(bonusPerStack, "Combo bonusPerStack");

  let count = 0;
  let remainingSeconds = 0;
  const updateCombo = ({ points = 1, source } = {}) => {
    if (!Number.isFinite(points) || points <= 0) return;

    count = remainingSeconds > 0 ? count + 1 : 1;
    remainingSeconds = windowSeconds;
    bus.emit("game:combo", { count, multiplier: count, remainingSeconds });
    if (count > 1 && bonusPerStack > 0) {
      bus.emit("game:score-bonus", {
        points: points * bonusPerStack * (count - 1),
        source,
      });
    }
  };
  const unsubscribers = [
    bus.on("game:collision", updateCombo),
    bus.on("game:pickup", updateCombo),
    bus.on("game:enemy-defeated", updateCombo),
  ];

  function clearCombo() {
    count = 0;
    remainingSeconds = 0;
    bus.emit("game:combo", { count, multiplier: 1, remainingSeconds });
  }

  return {
    get count() {
      return count;
    },
    get multiplier() {
      return count || 1;
    },
    update(deltaSeconds) {
      assertNonNegativeFinite(deltaSeconds, "Combo deltaSeconds");
      if (count === 0) return;
      remainingSeconds = Math.max(0, remainingSeconds - deltaSeconds);
      if (remainingSeconds === 0) clearCombo();
    },
    reset: clearCombo,
    dispose() {
      for (const unsubscribe of unsubscribers) unsubscribe();
    },
  };
}

export function createLivesSystem(bus, { lives = 3 } = {}) {
  assertPositiveInteger(lives, "Starting lives");
  const initialLives = lives;
  let currentLives = lives;
  let ended = false;
  const unsubscribe = bus.on("game:damage", ({ amount = 1, source } = {}) => {
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new RangeError("Damage amount must be a finite positive number");
    }
    if (ended) return;

    currentLives = Math.max(0, currentLives - amount);
    const lost = currentLives === 0;
    if (lost) ended = true;
    bus.emit("game:lives", { lives: currentLives });
    if (lost) bus.emit("game:lose", { lives: 0, source });
  });

  return {
    get lives() {
      return currentLives;
    },
    get ended() {
      return ended;
    },
    reset(nextLives = initialLives) {
      assertPositiveInteger(nextLives, "Starting lives");
      currentLives = nextLives;
      ended = false;
      bus.emit("game:lives", { lives: currentLives });
    },
    dispose: unsubscribe,
  };
}

export function createObjectiveSystem(bus, { target = 1 } = {}) {
  assertPositiveInteger(target, "Objective target");
  let anonymousCompletions = 0;
  const completedIds = new Set();
  let complete = false;

  function publish() {
    const completed = anonymousCompletions + completedIds.size;
    if (!complete && completed >= target) {
      complete = true;
      bus.emit("game:objectives", { completed, target, complete });
      bus.emit("game:objectives-complete", { completed, target });
      return;
    }
    bus.emit("game:objectives", { completed, target, complete });
  }

  const unsubscribe = bus.on("game:objective-complete", ({ id } = {}) => {
    if (id === undefined || id === null) {
      anonymousCompletions += 1;
    } else {
      if (completedIds.has(id)) return;
      completedIds.add(id);
    }
    publish();
  });

  return {
    get completed() {
      return anonymousCompletions + completedIds.size;
    },
    get complete() {
      return complete;
    },
    reset() {
      anonymousCompletions = 0;
      completedIds.clear();
      complete = false;
      publish();
    },
    dispose: unsubscribe,
  };
}

export function createRoundRules(bus, { targetScore = 5, targetObjectives = 0 } = {}) {
  assertNonNegativeFinite(targetScore, "Target score");
  assertNonNegativeFinite(targetObjectives, "Target objectives");
  if (!Number.isInteger(targetObjectives)) {
    throw new RangeError("Target objectives must be a non-negative integer");
  }

  let ended = false;
  let score = 0;
  let completedObjectives = 0;
  function checkWin() {
    if (!ended && score >= targetScore && completedObjectives >= targetObjectives) {
      ended = true;
      bus.emit("game:win", { score });
    }
  }
  const unsubscribers = [
    bus.on("game:score", ({ score: nextScore } = {}) => {
      score = nextScore;
      checkWin();
    }),
    bus.on("game:objectives", ({ completed = 0 } = {}) => {
      completedObjectives = completed;
      checkWin();
    }),
    bus.on("game:lose", () => {
      ended = true;
    }),
  ];

  return {
    get ended() {
      return ended;
    },
    reset() {
      ended = false;
    },
    dispose() {
      for (const unsubscribe of unsubscribers) unsubscribe();
    },
  };
}
