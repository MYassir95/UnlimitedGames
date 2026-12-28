import { DODGE } from "../combat.mjs";
import { SKILL_KEYS } from "../controls.mjs";
import { drawMinimap } from "../minimap.mjs";
import { button } from "./elements.mjs";

export function createHud(session, camera, showRunTree) {
  const status = document.querySelector("#status");
  const map = document.querySelector("#map");
  const actions = document.querySelector("#actions");
  const message = document.querySelector("#message");
  const dodgeMeter = document.querySelector("#dodge");
  let hudTimer = 0, lastHudKey = "", lastMapKey = "";
  let refusal;
  session.bus.on("vault:skill:refused", (event) => { refusal = { ...event, until: session.world.time + 1 }; });
  session.bus.on("vault:zone:entered", () => { refusal = null; });

  function showSkills(line) {
    const { hero, skills, time } = session.world;
    line("b", `Focus ${Math.floor(hero.focus)}/100`);
    for (const [slot, key] of Object.entries(SKILL_KEYS)) {
      const skill = skills.table[slot];
      if (!skill) continue;
      const left = skills.cooldowns[slot];
      const blocked = refusal?.slot === slot && refusal.until > time;
      const state = left ? `${left.toFixed(1)}s` : blocked && refusal.reason === "focus" ? `Need ${skill.cost} Focus`
        : blocked && refusal.reason === "root" ? "Rooted" : skill.cost;
      line(!left && hero.focus >= skill.cost ? "strong" : "span", `${key.toUpperCase()}  ${skill.name} · ${state}`);
    }
  }

  function refresh() {
    if (!session.active) return;
    const { hero } = session.world;
    updateStatus();
    updateMinimap();
    const offers = ["treasure", "shop"].map((kind) => [kind, session.offer(kind)]);
    const hudKey = JSON.stringify([hero.points, hero.gold, offers.map(([, offer]) => offer?.item.id), session.canEnterPortal]);
    if (hudKey === lastHudKey) return;
    lastHudKey = hudKey;
    actions.replaceChildren();
    button(actions, `Passives (${hero.points})`, showRunTree);
    for (const [kind, offer] of offers) {
      if (!offer) continue;
      const { item, price, affordable } = offer;
      button(actions, `${price ? "Buy" : "Take"} ${item.name}: ${item.description}${price ? ` (${price} gold)` : ""}`,
        () => session.takeItem(kind), !affordable);
    }
    if (session.canEnterPortal) {
      const last = session.state.floor === session.state.maxFloors;
      button(actions, last ? "Complete descent" : "Enter portal", session.nextFloor);
    }
  }

  function updateMinimap() {
    const { data, floor, aim } = session.world;
    const p = data.player;
    const mapKey = JSON.stringify([p.x, p.z, aim.x, aim.z, globalThis.devicePixelRatio, camera.yaw, data.zone.explored.length, data.zone.bossDefeated]);
    if (mapKey === lastMapKey) return;
    lastMapKey = mapKey;
    let image = map.firstElementChild;
    if (!image) {
      image = document.createElement("canvas");
      image.className = "minimap";
      map.append(image);
    }
    drawMinimap(image, { floor, yaw: camera.yaw, explored: data.zone.explored, bossDefeated: data.zone.bossDefeated,
      player: p, aim });
  }

  function updateStatus() {
    const { hero: p, stats, runtime } = session.world;
    const maxHealth = stats.health;
    status.replaceChildren();
    const orb = document.createElement("span");
    orb.className = "orb";
    orb.style.setProperty("--fill", `${Math.max(0, p.hp / maxHealth) * 100}%`);
    orb.textContent = Math.ceil(p.hp);
    orb.title = `${Math.ceil(p.hp)} of ${maxHealth} health`;
    const details = document.createElement("div");
    details.className = "stats";
    const line = (tag, text) => {
      const element = document.createElement(tag);
      element.textContent = text;
      details.append(element);
    };
    line("b", `Level ${p.level}`);
    const bar = document.createElement("div"), fill = document.createElement("i");
    bar.className = "xp";
    bar.title = `${p.xp}/${runtime.progression.nextLevelXp} XP`;
    bar.style.setProperty("--fill", `${Math.min(1, p.xp / runtime.progression.nextLevelXp) * 100}%`);
    bar.append(fill);
    details.append(bar);
    line("span", `Zone ${session.state.floor} of ${session.state.maxFloors} · ${p.gold} gold`);
    showSkills(line);
    status.append(orb, details);
    message.textContent = session.message;
  }

  function update(dt) {
    const { dodge } = session.world;
    dodgeMeter.style.setProperty("--fill", `${(1 - dodge.cooldown / DODGE.cooldown) * 100}%`);
    dodgeMeter.classList.toggle("waiting", dodge.cooldown > 0);
    updateMinimap();
    hudTimer += dt;
    if (hudTimer >= 0.25) { hudTimer = 0; refresh(); }
  }

  return { update, refresh, reset() {
    lastHudKey = lastMapKey = "";
    hudTimer = 0;
    refresh();
  } };
}
