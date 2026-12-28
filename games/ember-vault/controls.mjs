/** The two control layouts. `bindings` are named input actions, so a key is changed here and nowhere else. */
const SHARED = { attack: ["e"], dodge: [" "], block: ["f"], interact: ["g"] };
const BLOCK = ["Right click or F, hold (Warden)", "Raise the shield; raise it just before a blow to open the enemy to a heavy counter"];
const VIEW = [["G", "Use what is nearest: take, buy or enter"], ["Scroll", "Zoom"], ["Esc", "Menu"]];

export const LAYOUTS = {
  wasd: {
    label: "WASD to move",
    bindings: { ...SHARED, moveUp: ["w", "ArrowUp"], moveDown: ["s", "ArrowDown"], moveLeft: ["a", "ArrowLeft"], moveRight: ["d", "ArrowRight"] },
    list: [["W A S D or arrows", "Move"], ["Left click or E", "Attack toward the cursor; hold to keep attacking"],
      ["Space", "Dodge the way you are moving, or toward the cursor"], BLOCK, ...VIEW],
    hint: [["WASD", "move"], ["click", "attack"], ["Space", "dodge"], ["G", "take, buy or enter"]],
  },
  click: {
    label: "Click to move",
    // Named but empty: without them the template falls back to reading WASD itself.
    bindings: { ...SHARED, moveUp: [], moveDown: [], moveLeft: [], moveRight: [] },
    list: [["Left click", "Move there, or attack an enemy; hold to keep moving"], ["Shift + left click or E", "Attack toward the cursor without moving"],
      ["Space", "Dodge toward the cursor"], BLOCK, ...VIEW],
    hint: [["Click", "move or attack"], ["Shift + click", "attack on the spot"], ["Space", "dodge"], ["G", "take, buy or enter"]],
  },
};

/** The first-run hint, which also names the block button when the hero has a shield. */
export const hintFor = (layout, shield) => LAYOUTS[layout].hint.flatMap((entry) =>
  (shield && entry[0] === "Space" ? [entry, ["hold right click", "block"]] : [entry]));

export const layoutOf = (id) => (Object.hasOwn(LAYOUTS, id) ? id : "wasd");

/** What the mouse buttons and Shift mean in the chosen layout. The game feeds it events; it holds no listeners. */
export function createPointerControls() {
  let layout = "wasd", left = false, shift = false, onEnemy = false, pressed = false;
  let right = false, rightPressed = false, rightWas = false, keyWas = false;
  const attacking = () => left && (layout === "wasd" || shift);
  return {
    get attacking() { return attacking(); },
    /** Held on the ground in the click layout: keep walking toward the cursor. */
    get walking() { return left && layout === "click" && !shift && !onEnemy; },
    /** Held on the enemy that was clicked, so a dodge does not forget it. */
    get holdingEnemy() { return left && onEnemy && !attacking(); },
    setLayout(next) { layout = next; this.release(); },
    /** Returns true when the press walks or picks an enemy instead of attacking on the spot. */
    press(event) {
      left = true;
      shift = Boolean(event.shiftKey);
      onEnemy = false;
      pressed ||= attacking();
      return !attacking();
    },
    pressBlock() { right = rightPressed = true; },
    /**
     * Once per step: the right button and the block key as one control. While one is held the other adds nothing,
     * so letting go of either keeps the shield up and using both cannot time a second block.
     */
    block(key) {
      const state = { pressed: (key.pressed && !rightWas) || (rightPressed && !keyWas), held: key.held || right };
      rightWas = right;
      keyWas = key.held;
      rightPressed = false;
      return state;
    },
    pickEnemy() { onEnemy = true; },
    /** The picked enemy is gone: a button that is still held walks again. */
    dropEnemy() { onEnemy = false; },
    /** Any later event tells the true state, so a release that happened elsewhere is noticed. */
    sync({ shiftKey, buttons }) {
      const was = attacking();
      if (buttons !== undefined && !(buttons & 1)) left = false;
      if (buttons !== undefined && !(buttons & 2)) right = false;
      shift = Boolean(shiftKey);
      pressed ||= attacking() && !was;
    },
    release() { left = shift = onEnemy = pressed = right = rightPressed = rightWas = keyWas = false; },
    /** True once per press, so a quick click between two updates still attacks. */
    takePress() {
      const value = pressed;
      pressed = false;
      return value;
    },
  };
}
