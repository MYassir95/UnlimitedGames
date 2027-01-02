/** The two control layouts. `bindings` are named input actions, so a key is changed here and nowhere else. */
export const SKILL_KEYS = { skill1: "q", skill2: "e", ultimate: "r" };
const SHARED = { interact: ["g"], tree: ["t"], inventory: ["i"], attack: ["v"], dodge: [" "], block: ["f"], ...Object.fromEntries(Object.entries(SKILL_KEYS).map(([slot, key]) => [slot, [key]])) };
const ABILITY = ["Right click or F", "Warden: hold the shield up; raised just before a blow, it opens the enemy to a counter. Arcanist: Rift Step. Ranger: Fan of Arrows."];
const OTHERS = [["Scroll", "Zoom"], ["C", "Reset the zoom"], ["G", "Interact"], ["T", "Passive tree"], ["I", "Inventory"], ["Esc", "Menu"]];
const SKILLS = [["Q / E", "Use a skill toward the cursor"], ["R", "Use your ultimate at full Focus"]];
const HINT = [["Q / E", "skills"], ["R", "ultimate"], ["Space", "dodge"], ["C", "reset zoom"]];

export const LAYOUTS = {
  wasd: {
    label: "WASD to move",
    bindings: { ...SHARED, moveUp: ["w", "ArrowUp"], moveDown: ["s", "ArrowDown"], moveLeft: ["a", "ArrowLeft"], moveRight: ["d", "ArrowRight"] },
    list: [["W A S D or arrows", "Move"], ["Left click or V", "Attack toward the cursor. Hold to repeat or draw a piercing arrow."], ...SKILLS,
      ["Space", "Dodge the way you are moving, or toward the cursor"], ABILITY, ...OTHERS],
    hint: [["WASD", "move"], ["click / V", "attack"], ...HINT],
  },
  click: {
    label: "Click to move",
    // Named but empty: without them the template falls back to reading WASD itself.
    bindings: { ...SHARED, moveUp: [], moveDown: [], moveLeft: [], moveRight: [] },
    list: [["Left click", "Move there, or attack an enemy. Hold to keep moving."], ["Shift + left click or V", "Attack on the spot. Hold to draw a piercing arrow."], ...SKILLS,
      ["Space", "Dodge toward the cursor"], ABILITY, ...OTHERS],
    hint: [["Click", "move or attack"], ["V", "attack on the spot"], ...HINT],
  },
};

export const layoutOf = (id) => (Object.hasOwn(LAYOUTS, id) ? id : "wasd");

/** For a hero without a shield, the button that would raise it casts the skill in its place, once per press. */
export function withAbility(intent, { shield }) {
  if (shield) return intent;
  return { ...intent, block: false, blockPressed: false, skill: intent.skill ?? (intent.blockPressed ? "secondary" : undefined) };
}

/** What the mouse buttons and Shift mean in the chosen layout. The game feeds it events; it holds no listeners. */
export function createPointerControls() {
  let layout = "wasd", left = false, shift = false, onEnemy = false, pressed = false, right = false, raised = false;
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
    /** The right button: the shield, or the skill in its place. It means the same in both layouts. */
    pressBlock() { right = raised = true; },
    get blocking() { return right; },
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
    release() { left = shift = onEnemy = pressed = right = raised = false; },
    /** True once per press, so a quick click between two updates still attacks. */
    takePress() {
      const value = pressed;
      pressed = false;
      return value;
    },
    /** The same for the shield: a tap between two updates still raises it. */
    takeBlock() {
      const value = raised;
      raised = false;
      return value;
    },
  };
}
