export const BEHAVIOR_STATUS = Object.freeze({
  SUCCESS: "success",
  FAILURE: "failure",
  RUNNING: "running",
});

function assertNode(node) {
  if (!node || typeof node.tick !== "function") throw new TypeError("child nodes must expose tick(context)");
}

function assertChildren(children) {
  if (!Array.isArray(children)) throw new TypeError("children must be an array");
  children.forEach(assertNode);
}

function resetNode(node) {
  node.reset?.();
}

function checkedStatus(status) {
  if (!Object.values(BEHAVIOR_STATUS).includes(status)) {
    throw new RangeError(`behavior node returned invalid status "${status}"`);
  }
  return status;
}

export function createAction(action) {
  if (typeof action !== "function") throw new TypeError("action must be a function");
  return {
    tick(context) {
      const result = action(context);
      return checkedStatus(result ?? BEHAVIOR_STATUS.SUCCESS);
    },
  };
}

export function createCondition(predicate) {
  if (typeof predicate !== "function") throw new TypeError("predicate must be a function");
  return {
    tick(context) {
      return predicate(context) ? BEHAVIOR_STATUS.SUCCESS : BEHAVIOR_STATUS.FAILURE;
    },
  };
}

export function createSequence(children) {
  assertChildren(children);
  let cursor = 0;
  return {
    tick(context) {
      while (cursor < children.length) {
        const status = checkedStatus(children[cursor].tick(context));
        if (status === BEHAVIOR_STATUS.RUNNING) return status;
        if (status === BEHAVIOR_STATUS.FAILURE) {
          this.reset();
          return status;
        }
        cursor += 1;
      }
      this.reset();
      return BEHAVIOR_STATUS.SUCCESS;
    },
    reset() {
      cursor = 0;
      children.forEach(resetNode);
    },
  };
}

export function createSelector(children) {
  assertChildren(children);
  let cursor = 0;
  return {
    tick(context) {
      while (cursor < children.length) {
        const status = checkedStatus(children[cursor].tick(context));
        if (status === BEHAVIOR_STATUS.RUNNING) return status;
        if (status === BEHAVIOR_STATUS.SUCCESS) {
          this.reset();
          return status;
        }
        cursor += 1;
      }
      this.reset();
      return BEHAVIOR_STATUS.FAILURE;
    },
    reset() {
      cursor = 0;
      children.forEach(resetNode);
    },
  };
}

export function createInverter(child) {
  assertNode(child);
  return {
    tick(context) {
      const status = checkedStatus(child.tick(context));
      if (status === BEHAVIOR_STATUS.SUCCESS) return BEHAVIOR_STATUS.FAILURE;
      if (status === BEHAVIOR_STATUS.FAILURE) return BEHAVIOR_STATUS.SUCCESS;
      return status;
    },
    reset() {
      resetNode(child);
    },
  };
}
