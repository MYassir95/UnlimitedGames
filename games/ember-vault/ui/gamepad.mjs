import { cameraGroundBasis } from "../../../template/src/graphics/camera.js";

/**
 * Standard-layout button numbers for each action. The right thumb can stay on the stick: triggers and bumpers fight.
 * The left trigger holds up a shield, and dodges for a hero without one.
 */
export const PAD_BUTTONS = { attack: [7], dodge: [0, 1], block: [6], skill1: [4], skill2: [5], ultimate: [3], interact: [2], tree: [8] };
const CONFIRM = 0, BACK = 1, PREVIOUS = 4, NEXT = 5, TREE = 8, OPTIONS = 9, RESET_CAMERA = 11;
const DPAD = { 12: "up", 13: "down", 14: "left", 15: "right" };
const PADS = 4, DEADZONE = 0.28, FIRST_REPEAT = 0.36, REPEAT = 0.13;
/** Metres in front of the hero where aimed ground skills land, with the stick at rest and at its edge. */
const AIM_NEAR = 3, AIM_FAR = 8;

/** The template reads buttons as bindings, so pads share every action with the keyboard. Any connected pad works. */
export function withPad(bindings) {
  const merged = { ...bindings };
  for (const [action, buttons] of Object.entries(PAD_BUTTONS)) {
    merged[action] = [...(merged[action] ?? []), ...Array.from({ length: PADS }, (_, gamepadIndex) => buttons.map((button) => ({ type: "gamepad-button", button, gamepadIndex }))).flat()];
  }
  return merged;
}

/** A stick as a direction and a strength from 0 to 1, with its resting wobble taken out. */
export function stick(x = 0, y = 0) {
  const length = Math.hypot(x, y);
  if (!(length > DEADZONE)) return { x: 0, y: 0, strength: 0 };
  return { x: x / length, y: y / length, strength: Math.min(1, (length - DEADZONE) / (0.95 - DEADZONE)) };
}

/** Up on the stick is away from the camera, whichever way it is turned. */
export function onGround({ x, y }, yaw) {
  const { right, forward } = cameraGroundBasis(yaw);
  return { x: right.x * x - forward.x * y, z: right.z * x - forward.z * y };
}

/** Turns the sticks into the intent's plain directions. Without the right stick the hero faces where it walks. */
export function steer(intent, { left, right, yaw, hero, facing }) {
  const move = left.strength ? onGround(left, yaw) : { x: 0, z: 0 };
  const aim = right.strength ? onGround(right, yaw) : left.strength ? move : facing;
  const reach = AIM_NEAR + (AIM_FAR - AIM_NEAR) * (right.strength || 0.4);
  return { ...intent, move, aim, cursor: { x: hero.x + aim.x * reach, z: hero.z + aim.z * reach }, follow: false };
}

const direction = ({ x, y, strength }) => strength < 0.35 ? null : Math.abs(x) > Math.abs(y) ? (x > 0 ? "right" : "left") : y > 0 ? "down" : "up";

/** Holding a direction repeats it, slowly at first, as a held arrow key does. */
export function createRepeater() {
  let held = null, next = 0;
  return (wanted, time) => {
    if (!wanted) { held = null; return null; }
    if (wanted !== held) { held = wanted; next = time + FIRST_REPEAT; return wanted; }
    if (time < next) return null;
    next = time + REPEAT;
    return wanted;
  };
}

/**
 * Reads the sticks and drives menus. Buttons for the game's own actions go through `input` and its bindings.
 * `menu` takes `move(direction)`, `confirm()`, `back()`, `tree()`, `cycle(step)`, `options()` and `sticks({ left, right, zoom, dt })`.
 */
export function createGamepad({ input, menu, onUse = () => {}, getPads = () => globalThis.navigator?.getGamepads?.() ?? [], now = () => performance.now() / 1000 }) {
  const repeat = createRepeater();
  let active = null, last = now(), played = false;

  const sticks = () => ({ left: stick(active?.axes[0], active?.axes[1]), right: stick(active?.axes[2], active?.axes[3]) });

  /** Once per step, before the input module forgets this step's presses. */
  function update({ playing, camera }) {
    const time = now(), dt = Math.min(0.1, time - last), opened = played && !playing;
    last = time;
    played = playing;
    const pads = [...getPads()].filter((pad) => pad?.connected !== false && pad);
    const touched = pads.find((pad) => pad.buttons.some(({ pressed }) => pressed) || stick(pad.axes[0], pad.axes[1]).strength || stick(pad.axes[2], pad.axes[3]).strength);
    // Browsers hand out a fresh snapshot each time, so follow the pad by its slot.
    active = touched ?? pads.find((pad) => pad.index === active?.index) ?? null;
    if (touched) onUse(touched.id);
    if (!active) return;
    const pressed = input.events.filter(({ type }) => type === "gamepadbuttondown").map(({ button }) => button);
    const down = (button) => Boolean(active.buttons[button]?.pressed);
    if (pressed.includes(OPTIONS)) menu.options();
    if (playing) {
      if (pressed.includes(RESET_CAMERA)) camera.reset();
      const turn = down(15) - down(14), zoom = down(13) - down(12);
      if (turn) camera.orbit(turn * dt * 1.8);
      if (zoom) camera.zoom(zoom * dt * 14);
      return;
    }
    // The press that opened this screen is not also a press in it.
    if (opened) return;
    const { left, right } = sticks();
    const way = repeat(Object.entries(DPAD).find(([button]) => down(button))?.[1] ?? direction(left), time);
    if (way) menu.move(way);
    if (pressed.includes(CONFIRM)) menu.confirm();
    else if (pressed.includes(BACK)) menu.back();
    else if (pressed.includes(TREE)) menu.tree();
    else if (pressed.includes(PREVIOUS)) menu.cycle(-1);
    else if (pressed.includes(NEXT)) menu.cycle(1);
    if (right.strength || down(6) || down(7)) menu.sticks({ right, zoom: down(7) - down(6), dt });
  }

  return {
    update,
    steer(intent, view) {
      active = [...getPads()].find((pad) => pad && pad.index === active?.index) ?? active;
      return active ? steer(intent, { ...sticks(), ...view }) : intent;
    },
  };
}
