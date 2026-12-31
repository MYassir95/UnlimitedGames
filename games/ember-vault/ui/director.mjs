/** How the game is framed. High and top-down, and the player cannot turn it; fights open the view as far as they need. */
export const PLAY_VIEW = { yaw: 0, pitch: 1.02, distance: 15.5, fov: 42 };
/** How far the player may zoom, as a share of the framing chosen here. */
const ZOOM = { from: 0.75, to: 1.55 };

/** An enemy this near shares the frame. `ROOM` is how far away one may stand before the camera steps back for it. */
const ENGAGED = 10, ROOM = 4.2, STEP_BACK = 0.8, FARTHEST = 5;
/**
 * A guardian towers over everyone and marks lines that run through the hero and far beyond him. So the camera always
 * stands `least` metres further back, keeps the hero `lift` higher, and looks at the ground between the two only once
 * the guardian is more than `beside` metres away: up close, the space to dodge into is on the hero's other side.
 * In its second half the marks reach right across the arena, so the camera stands at least `turned` metres back.
 */
const GUARDIAN = { room: 1, back: 0.95, least: 2, turned: 5.5, farthest: 8, beside: 2.5, foes: 0.38, lift: 0.45, aim: 0, most: 4.5 };
/** The hero stands a little above the middle, because the health and skills cover the bottom of the screen. */
const LIFT = 0.55;
/** How many metres further back the camera starts in a new place. */
const ARRIVAL = 7;
const LEAD = { move: 0.7, aim: 0.55, foes: 0.2, most: 1.5 };

/**
 * Staged moments. `pace` is how fast the game itself runs: 0 holds it, less than 1 is slow motion. `arrive` and `leave`
 * are the seconds the camera takes to get there and back. A scene with a `cut` closes and opens a veil in that time
 * instead, and its shot stands wherever the picture is best: `turned` away from the line to the hero, and moving in by
 * `push` metres a second. A shot from `aside` swings round until neither of the two hides the other.
 */
export const SCENES = {
  phase: { pace: 0, arrive: 0.26, stay: 0.75, leave: 0.3, skips: 0.25, shot: { distance: 8.6, pitch: 0.43, height: 1.2 } },
  guardian: { pace: 0, cut: true, arrive: 0.25, stay: 2.6, leave: 0.25, skips: 0.8, shot: { distance: 7.6, pitch: 0.09, height: 1.75, turned: -0.45, push: 0.45 } },
  triumph: { pace: 0.22, arrive: 0.5, stay: 1.5, leave: 1, shot: { distance: 8.2, pitch: 0.42, height: 1.2, aside: true } },
  defeat: { pace: 0.4, arrive: 1.1, stay: Infinity, leave: 0, shot: { distance: 6.4, pitch: 0.5, height: 0.6, aside: true } },
};
const ease = (t) => t * t * (3 - 2 * t);
const wrap = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));
const clamp = (value, from, to) => Math.min(to, Math.max(from, value));

/** How far the camera steps back so that everyone in the fight stays on screen, and where between them it looks. */
export function frameFight(hero, foes) {
  const guardian = foes.find(({ boss }) => boss);
  if (guardian) {
    const x = guardian.x - hero.x, z = guardian.z - hero.z, gap = Math.hypot(x, z);
    const lean = gap > GUARDIAN.beside ? GUARDIAN.foes * (1 - GUARDIAN.beside / gap) : 0;
    return { back: clamp((gap - GUARDIAN.room) * GUARDIAN.back, guardian.phase === 2 ? GUARDIAN.turned : GUARDIAN.least, GUARDIAN.farthest), x: x * lean, z: z * lean - GUARDIAN.lift, aim: GUARDIAN.aim, most: GUARDIAN.most };
  }
  let farthest = 0, x = 0, z = 0;
  for (const foe of foes) {
    farthest = Math.max(farthest, Math.hypot(foe.x - hero.x, foe.z - hero.z));
    x += (foe.x - hero.x) / foes.length;
    z += (foe.z - hero.z) / foes.length;
  }
  return { back: clamp((farthest - ROOM) * STEP_BACK, 0, FARTHEST), x: x * LEAD.foes, z: z * LEAD.foes, aim: LEAD.aim, most: LEAD.most };
}

/**
 * Decides where the camera is and how fast the game runs. `still` switches off everything that moves the picture by
 * itself, for players who asked their system for less motion.
 */
export function createDirector({ camera, bus, still = () => globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false }) {
  let zoom = 1, back = 0, scene = null, clock = 0, kick = { x: 0, z: 0, vx: 0, vz: 0 }, held = null, veiled = false, wait = 0;

  /** 0 at the game's own framing and 1 at the staged one. */
  function share() {
    if (!scene) return 0;
    const { arrive, stay, leave, cut } = SCENES[scene.name];
    if (cut) return clock >= arrive && clock < arrive + stay + leave ? 1 : 0;
    if (clock < arrive) return ease(clock / arrive);
    return clock < arrive + stay ? 1 : 1 - ease(clamp((clock - arrive - stay) / leave, 0, 1));
  }

  function veil(shut) {
    if (veiled !== shut) bus.emit("vault:veil", { shut });
    veiled = shut;
  }

  function end() {
    wait = 0;
    veil(false);
    if (!scene) return;
    scene = null;
    if (held) Object.assign(camera, held);
    held = null;
    bus.emit("vault:scene", { name: null });
  }

  return {
    get scene() { return scene?.name ?? null; },
    get clock() { return clock; },
    /** The game runs at this share of its speed. While the camera glides back it is already play again. */
    get pace() {
      if (wait > 0) return 0;
      if (!scene) return 1;
      const { pace, arrive, stay, cut } = SCENES[scene.name];
      return cut || clock < arrive + stay ? pace : 1;
    },
    get offset() { return kick; },
    /** Holds the game for some seconds, whatever is pressed. Whoever comes back to a fight sees first what is coming. */
    hold(seconds) { wait = seconds; },
    /** A new place is seen from further off for a moment, and the camera comes down to the hero. */
    arrive() { back = still() ? 0 : ARRIVAL; },
    zoom(metres) { zoom = clamp(zoom + metres / PLAY_VIEW.distance, ZOOM.from, ZOOM.to); },
    reset() {
      zoom = 1;
      if (!scene) Object.assign(camera, PLAY_VIEW);
    },
    /** Begins a staged moment at a point, seen from the side of `from`. `about` is passed on to whoever draws the words. */
    stage(name, point, { from, ...about } = {}) {
      if (still()) return;
      end();
      scene = { name, point: { x: point.x, z: point.z }, yaw: from ? Math.atan2(point.x - from.x, point.z - from.z) : camera.yaw };
      clock = 0;
      held = { pitch: camera.pitch, yaw: camera.yaw };
      // Of the two sides, the one that needs the smaller swing.
      const [left, right] = [-1, 1].map((side) => wrap(scene.yaw + side * Math.PI / 2 - camera.yaw));
      scene.swing = from && SCENES[name].shot.aside ? (Math.abs(left) < Math.abs(right) ? left : right) : 0;
      bus.emit("vault:scene", { name, ...about });
    },
    /** Cuts a scene short once it has begun in earnest, so the last blow on the way in does not end it. */
    skip() {
      if (!scene || !(clock >= SCENES[scene.name].skips)) return;
      const { arrive, stay } = SCENES[scene.name];
      clock = Math.max(clock, arrive + stay);
    },
    end,
    /** Whether the player's system asks for less motion. */
    get still() { return still(); },
    /** A blow pushes the picture the way it went, and it springs back. */
    push(direction, strength) {
      if (still() || !direction) return;
      kick.vx += direction.x * strength;
      kick.vz += direction.z * strength;
    },
    /** One step of real time. `hero` stands still while the game is held. True when the picture has cut to another place. */
    update(dt, { hero, aim, moved, foes }) {
      const before = share(), cuts = Boolean(SCENES[scene?.name]?.cut);
      clock += dt;
      wait = Math.max(0, wait - dt);
      if (cuts) veil(clock < SCENES[scene.name].arrive || clock >= SCENES[scene.name].arrive + SCENES[scene.name].stay);
      if (scene && share() === 0 && clock > SCENES[scene.name].arrive) end();
      for (const [at, speed] of [["x", "vx"], ["z", "vz"]]) {
        kick[speed] += (-kick[at] * 420 - kick[speed] * 26) * dt;
        kick[at] += kick[speed] * dt;
      }
      const fight = frameFight(hero, foes);
      back += (fight.back - back) * (1 - Math.exp(-(fight.back > back ? 2.6 : 1.1) * dt));
      const lead = { x: moved.x * LEAD.move + aim.x * fight.aim + fight.x, z: moved.z * LEAD.move + aim.z * fight.aim + fight.z };
      const length = Math.hypot(lead.x, lead.z), most = Math.min(1, fight.most / (length || 1));
      const distance = PLAY_VIEW.distance * zoom + back;
      const own = { x: hero.x + lead.x * most - Math.sin(camera.yaw) * LIFT, y: 0, z: hero.z + lead.z * most - Math.cos(camera.yaw) * LIFT };
      const part = share();
      if (!part) {
        camera.distance = distance;
        const back = cuts && before === 1;
        if (back) camera.followImmediately(own);
        else camera.follow(own);
        camera.update(dt);
        return back;
      }
      const { shot, arrive } = SCENES[scene.name], mix = (from, to) => from + (to - from) * part;
      if (cuts) {
        Object.assign(camera, { distance: shot.distance - shot.push * (clock - arrive), pitch: shot.pitch, yaw: scene.yaw + shot.turned });
        camera.followImmediately({ x: scene.point.x, y: shot.height, z: scene.point.z });
        return before === 0;
      }
      camera.distance = mix(distance, shot.distance);
      camera.pitch = mix(held.pitch, shot.pitch);
      camera.yaw = held.yaw + scene.swing * part;
      camera.follow({ x: mix(own.x, scene.point.x), y: mix(0, shot.height), z: mix(own.z, scene.point.z) });
      camera.update(dt);
      return false;
    },
  };
}

/** Everyone the camera has to keep in view: whoever is near and awake, and a guardian wherever it stands in its arena. */
export const inTheFight = ({ hero, zone, enemies }) => enemies.filter((enemy) => enemy.hp > 0 && !enemy.asleep
  && (enemy.boss ? zone.arenaLocked : Math.hypot(enemy.x - hero.x, enemy.z - hero.z) < ENGAGED));

/** Whether anything may strike the hero at any moment: an enemy near, or a blow, a shot, a fire or a trap on its own. */
export const underThreat = (world) => inTheFight(world).length > 0 || world.fuses.length > 0 || [...world.enemyAttacks.values()].some(({ windup }) => windup > 0)
  || [...world.projectiles, ...world.areas].some(({ team }) => team === "enemy") || Boolean(world.hazards.glowing(world.hero, 3));
