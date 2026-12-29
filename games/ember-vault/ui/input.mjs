import { createInput } from "../../../template/src/core/input.js";
import { getPlayerMovement, createPointerRay, pickGround, pickEntity } from "../../../template/src/genres/arpg/index.js";
import { createPointerControls, LAYOUTS, SKILL_KEYS } from "../controls.mjs";
import { createGamepad, withPad } from "./gamepad.mjs";
import { menuActions, watchMenuKeys } from "./navigation.mjs";
import { setPromptBindings, useDevice, usingPad, watchKeyboard } from "./prompts.mjs";

/** Project clicks when they arrive, but apply each command only at the next unfrozen step. */
export function createGameInput({ canvas, view, camera, director, session, playing, toggleMenu }) {
  const input = createInput(canvas, { getSize: () => view.size });
  const pointer = createPointerControls();
  const pad = createGamepad({ input, menu: { ...menuActions, options: toggleMenu }, onUse: (id) => useDevice("pad", id) });
  watchKeyboard(window);
  watchMenuKeys(window);
  let dragging = false, cursor = null, click = null;

  function release() {
    pointer.release();
    click = null;
    if (session.world) Object.assign(session.world.controls, { bufferedAttack: false, bufferedSkill: null });
  }

  function setLayout(layout) {
    input.setBindings(withPad(LAYOUTS[layout].bindings));
    setPromptBindings(LAYOUTS[layout].bindings);
    pointer.setLayout(layout);
    click = null;
    session.world?.resetControls();
  }

  /** The buttons that turn the camera. The right one holds the shield for a hero who has one. */
  const turning = () => (session.world?.shield ? 4 : 6);

  canvas.addEventListener("contextmenu", (event) => event.preventDefault());
  function pressPointer(event) {
    if (!pointer.press(event)) return;
    const rect = canvas.getBoundingClientRect();
    const ray = createPointerRay({ ...cursor, width: rect.width, height: rect.height, camera });
    const enemies = session.world.enemies.filter((enemy) => enemy.hp > 0)
      .map((enemy) => {
        const radius = enemy.boss ? 1.1 : enemy.elite ? 0.8 : 0.7;
        return { ...enemy, bounds: { min: { x: enemy.x - radius, y: 0, z: enemy.z - radius },
          max: { x: enemy.x + radius, y: enemy.boss ? 3.8 : 2.2, z: enemy.z + radius } } };
      });
    const hit = pickEntity(ray, enemies);
    const point = hit?.entity ?? pickGround(ray);
    if (!point) return;
    click = hit ? { targetId: hit.entity.id } : { walkTo: point };
    if (hit) pointer.pickEnemy();
  }
  canvas.addEventListener("pointerdown", (event) => {
    if (!playing()) return;
    const rect = canvas.getBoundingClientRect();
    cursor = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    if (event.button === 1 || event.button === 2) {
      if (event.button === 2 && session.world.shield) pointer.pressBlock();
      else dragging = true;
      // Also so that letting go outside the window is noticed.
      canvas.setPointerCapture(event.pointerId);
      event.preventDefault();
    } else if (event.button === 0) pressPointer(event);
  });
  window.addEventListener("pointermove", (event) => {
    const rect = canvas.getBoundingClientRect();
    cursor = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    // Pressing a second mouse button arrives as a move, not as a pointerdown.
    if (event.button === 0 && event.buttons & 1 && (dragging || pointer.blocking) && playing()) pressPointer(event);
    if (event.button === 2 && event.buttons & 2 && session.world?.shield && playing()) pointer.pressBlock();
    if (event.button > 0 && event.buttons & turning() && event.buttons & 3) dragging = true;
    if (!(event.buttons & turning())) dragging = false;
    pointer.sync(event);
    if (!dragging) return;
    camera.orbit(event.movementX * 0.008, -event.movementY * 0.008);
    camera.pitch = Math.max(0.45, Math.min(1.35, camera.pitch));
  });
  for (const name of ["pointerup", "pointercancel", "lostpointercapture"]) {
    canvas.addEventListener(name, () => {
      dragging = false;
      pointer.sync({ buttons: 0 });
    });
  }
  window.addEventListener("blur", () => {
    dragging = false;
    release();
  });
  for (const name of ["keydown", "keyup"]) window.addEventListener(name, (event) => pointer.sync({ shiftKey: event.shiftKey }));
  const { zoom, reset: resetCamera } = director;
  canvas.addEventListener("wheel", (event) => {
    event.preventDefault();
    if (playing()) zoom(Math.sign(event.deltaY) * 1.1);
  }, { passive: false });
  window.addEventListener("keydown", (event) => {
    if (event.code === "Escape" && !event.repeat) {
      toggleMenu();
    }
    // Space also presses a focused button, so a dodge must not reopen the menu that was just closed.
    if (event.code === "Space" && playing()) document.activeElement?.blur();
    if (event.code === "KeyC" && playing()) resetCamera();
  });

  function read() {
    const world = session.world;
    const rect = canvas.getBoundingClientRect();
    const point = cursor ?? { x: rect.width / 2, y: rect.height * 0.35 };
    // A held cursor can leave the page. Above it there may be no ground, so its top edge counts instead.
    const cursorGround = rect.width > 0 && rect.height > 0
      ? pickGround(createPointerRay({ x: point.x, y: Math.max(0, point.y), width: rect.width, height: rect.height, camera })) : null;
    const attackPressed = pointer.takePress() || input.wasActionPressed("attack");
    const attack = pointer.attacking || input.isActionDown("attack");
    const holdGround = session.preferences.controls === "click" && (attackPressed || attack);
    const target = world.actors.get(click?.targetId ?? world.controls.targetId);
    if (holdGround || !(target?.hp > 0)) pointer.dropEnemy();
    const intent = { ...click, move: getPlayerMovement(input, camera.yaw), cursor: cursorGround,
      attackPressed, attack, holdGround, dodge: input.wasActionPressed("dodge"),
      blockPressed: pointer.takeBlock() || input.wasActionPressed("block"), block: pointer.blocking || input.isActionDown("block"),
      skill: Object.keys(SKILL_KEYS).find((slot) => input.wasActionPressed(slot)),
      follow: pointer.walking, holdingEnemy: pointer.holdingEnemy };
    click = null;
    // A trigger that would do nothing dodges: it is every hero's way to meet a blow.
    if (usingPad() && !world.shield) intent.dodge ||= intent.blockPressed;
    return usingPad() ? pad.steer(intent, { yaw: camera.yaw, hero: world.hero, facing: world.aim }) : intent;
  }

  /** Whether an action was pressed since the last step, by key or button. */
  const pressed = (action) => input.wasActionPressed(action);

  function endFrame() {
    pad.update({ playing: playing(), camera: { reset: resetCamera, zoom, orbit: (yaw) => camera.orbit(yaw) } });
    input.endFrame();
  }

  session.bus.on("vault:zone:entered", release);
  return { read, release, setLayout, pressed, endFrame, dispose: input.dispose };
}
