import { DODGE } from "../combat.mjs";
import { BOSSES } from "../data.mjs";
import * as zones from "../zone.mjs";
import { drawMinimap } from "../minimap.mjs";
import { SLOTS } from "./contracts.mjs";
import { attributeOf, button, el, hud, textOf, variableOf } from "./elements.mjs";
import { createReadiness, guardianState, guardState, refusalWords, skillState, trialState } from "./hud-state.mjs";
import { icon } from "./icons.mjs";
import { offerPrompt, SEALED } from "./offers.mjs";
import { prompt } from "./prompts.mjs";
import { inTheFight } from "./director.mjs";
import { oathsOf } from "./entries.mjs";
import { createStanding } from "./standing.mjs";
import { AFFIX_WORDS, placeName, STATUS_WORDS } from "./words.mjs";

/** A message leaves sooner when it hangs over a guardian. */
const LOW = 0.3, REFUSAL = 1.3, MESSAGE = 5, BRIEF = 2.2;
/** Seconds between looks at things that need no more: what is in reach, and the map. */
const SCAN = 0.1, MAP = 0.05;
const share = (value) => String(Math.round(Math.max(0, Math.min(1, value)) * 500) / 500);

/** Health and Focus: one bar each, with a number at the end nearest the hero. */
function createBar(name, label) {
  const value = el("b", {}), of = el("small", {}), root = el("div", { class: `bar-${name}`, role: "img" },
    el("p", {}, el("span", { class: "bar-label" }, label), value, of), el("div", { class: "trough" }, el("i", { class: "lost" }), el("i", { class: "fill" }), el("span", { class: "marks" })));
  return { root, value: textOf(value), of: textOf(of), fill: variableOf(root, "--fill"), name: attributeOf(root, "aria-label"), marks: root.querySelector(".marks") };
}

function createSlot(slot) {
  const face = el("span", { class: "face", "aria-hidden": "true" }), seconds = el("b", { class: "seconds", "aria-hidden": "true" }), cost = el("small", { class: "cost", "aria-hidden": "true" });
  const root = el("div", { class: `slot ${slot}`, role: "img", hidden: true }, face, el("span", { class: "funded" }), el("span", { class: "sweep" }), seconds, cost, prompt(slot));
  return { root, face, seconds: textOf(seconds), cost: textOf(cost), state: attributeOf(root, "data-state"), name: attributeOf(root, "aria-label"),
    cooling: variableOf(root, "--cooling"), funded: variableOf(root, "--funded"), refused: attributeOf(root, "data-refused"), until: 0, rose: createReadiness() };
}

/**
 * Everything drawn over the fight. `update` runs every step and writes only what changed; positions never depend on a
 * value, so a changing number moves nothing. `onReady` is told when Focus first pays for the ultimate.
 */
export function createHud({ session, inventory, camera, lessons, showTree, showMenu, onReady = () => {} }) {
  const { bus } = session;
  const health = createBar("health", "Health"), focus = createBar("focus", "Focus");
  const slots = Object.fromEntries(SLOTS.map((slot) => [slot, createSlot(slot)]));
  const dodge = createSlot("dodge");
  dodge.face.append(icon("dodge"));
  dodge.root.hidden = false;
  dodge.name("Dodge");
  dodge.root.id = "dodge";
  const block = createSlot("block");
  block.face.append(icon("shield"));
  block.low = attributeOf(block.root, "data-low");

  const wardAmount = el("b", {}), ward = el("span", { class: "ward", hidden: true }, icon("amulet"), wardAmount), standing = createStanding({ session });
  health.root.querySelector("p").prepend(ward);
  const items = el("ul", { class: "items", "aria-label": "Carried" });
  const level = el("b", {}), xp = el("div", { class: "xp", role: "img" }, el("i", {})), gold = el("b", {});
  const points = el("span", { class: "count" }), treeButton = button("Passives", showTree, { class: "hud-button", key: "passives" }, icon("tree"), points, prompt("tree"));
  const bag = button("Inventory", inventory, { class: "hud-button", title: "Inventory", "aria-label": "Inventory", key: "inventory" }, icon("pack"), prompt("inventory"));
  const menuButton = button("Menu", showMenu, { class: "hud-button", key: "menu", id: "menu", "aria-label": "Menu" }, icon("menu"), prompt("menu"));
  const map = el("canvas", { class: "minimap", role: "img", "aria-label": "Floor minimap" });
  const place = el("p", { class: "place" }), title = el("div", { class: "arrival", "aria-live": "polite" });
  const message = el("p", { class: "message", "aria-live": "polite" });
  const offer = el("p", { class: "near", "aria-live": "polite", hidden: true });
  // Said at the hero's feet, where the eye already is. Each lasts about a second.
  const whisper = el("p", { class: "whisper", "aria-hidden": "true" });
  const foe = { root: el("div", { class: "guardian", role: "img", hidden: true }) };
  foe.name = el("b", {});
  foe.trait = el("small", {});
  foe.states = el("ul", { class: "foe-states" });
  foe.root.append(el("p", {}, foe.name, foe.trait), el("div", { class: "trough" }, el("i", { class: "lost" }), el("i", { class: "fill" }), el("span", { class: "half" })), el("div", { class: "stagger" }, el("i", {})), foe.states);

  const ascent = el("div", { class: "ascended", role: "status" });
  hud.append(
    el("div", { class: "hud-top-left" }, place, lessons.root), foe.root, message, title,
    el("div", { class: "hud-top-right" }, el("div", { class: "map" }, map)),
    el("div", { class: "hud-left" }, ascent, items, el("div", { class: "progress" }, el("p", {}, "Level ", level, el("span", { class: "gold" }, icon("coin"), gold, el("span", { class: "visually-hidden" }, " gold"))), xp)),
    whisper, offer,
    el("div", { class: "rail" }, el("div", { class: "vital" }, standing.root, health.root), el("div", { class: "slots" }, dodge.root, block.root, ...SLOTS.map((slot) => slots[slot].root)), focus.root),
    el("div", { class: "hud-right" }, bag, treeButton, menuButton));

  const set = {
    level: textOf(level), gold: textOf(gold), xp: variableOf(xp, "--fill"), xpName: attributeOf(xp, "aria-label"), low: attributeOf(document.body, "data-low"),
    points: textOf(points), pointsHidden: attributeOf(points, "hidden"), treeName: attributeOf(treeButton, "aria-label"), treeCall: attributeOf(treeButton, "data-call"),
    message: textOf(message), messageGone: attributeOf(message, "data-gone"), foeHidden: attributeOf(foe.root, "hidden"), foeName: textOf(foe.name), foeTrait: textOf(foe.trait), foeLabel: attributeOf(foe.root, "aria-label"),
    foeFill: variableOf(foe.root, "--fill"), foeStagger: variableOf(foe.root, "--stagger"), foeSecond: attributeOf(foe.root, "data-second"), foeFooting: attributeOf(foe.root, "data-footing"), foeLesser: attributeOf(foe.root, "data-lesser"),
    ward: textOf(wardAmount), wardHidden: attributeOf(ward, "hidden"), warded: attributeOf(health.root, "data-warded"), silent: attributeOf(items, "data-silent"),
    focusReady: attributeOf(focus.root, "data-ready"), focusHidden: attributeOf(focus.root, "hidden"), bare: attributeOf(hud, "data-bare"),
  };
  const readiness = createReadiness();
  let foeStates = "", knownSkills = null, clock = 0, scan = 0, mapTimer = 0, mapSeen = "", lastMessage = "", eliteShown = null, messageUntil = 0, itemsSeen = "", offerSeen = "", near = null;

  bus.on("vault:skill:refused", (event) => {
    const slot = slots[event.slot];
    if (!slot) return;
    tell("no", session.world.skills.table[event.slot], event.slot, refusalWords(event));
    slot.until = clock + REFUSAL;
    // Asked again at once, the shake starts over.
    slot.refused(null);
    void slot.root.offsetWidth;
    slot.refused(event.reason);
  });
  // Gold and experience already tell of an ordinary kill, so its line would only bury the ones that matter.
  bus.on("vault:enemy:death", ({ id }) => { if (!session.world.actors.get(id)?.boss) lastMessage = session.message; });
  bus.on("rpg:level:up", ({ ownerId, level: reached }) => {
    if (ownerId !== "hero") return;
    // In a fight the middle of the screen belongs to the enemies, so it is said beside the level instead.
    (inTheFight(session.world).length ? ascent : title).replaceChildren(el("div", { class: "ascent" }, el("b", { class: "metal" }, `Level ${reached}`), el("span", { class: "rule" }), el("small", {}, "A point to spend in the passive tree ", prompt("tree"))));
    pulse(xp, "full");
  });
  bus.on("vault:gold:lost", () => pulse(gold.parentElement, "robbed"));
  bus.on("vault:last-stand", ({ source, gold: paid }) => {
    const entry = session.world.build.entries.find(({ id }) => id === source);
    say(`${entry?.name ?? (source === "web" ? "Your last ember" : "Something you carry")} turned that blow aside${paid ? ` for ${paid} gold` : ""}.`);
  });

  /** `kind` is `no` for a refusal and `ready` for a skill that can be used again. */
  function tell(kind, skill, slot, words) {
    const { hero } = session.world, m = camera.getViewProjection(globalThis.innerWidth / globalThis.innerHeight);
    const w = m[3] * hero.x + m[11] * hero.z + m[15];
    if (w <= 0) return;
    whisper.style.left = `${(1 + (m[0] * hero.x + m[8] * hero.z + m[12]) / w) * 50}%`;
    whisper.style.top = `${(1 - (m[1] * hero.x + m[9] * hero.z + m[13]) / w) * 50}%`;
    whisper.dataset.kind = kind;
    whisper.replaceChildren(icon({ ...skill, skill: slot }), ...(words ? [el("span", {}, words)] : []));
    pulse(whisper, "said");
  }

  /** Runs an element's one-off animation from its start. */
  function pulse(element, name) {
    element.classList.remove(name);
    void element.offsetWidth;
    element.classList.add(name);
  }

  function setSkills() {
    const { table } = session.world.skills;
    const known = SLOTS.filter((slot) => table[slot]?.land);
    block.root.hidden = !session.world.shield;
    for (const slot of SLOTS) {
      slots[slot].root.hidden = !known.includes(slot);
      if (known.includes(slot)) slots[slot].face.replaceChildren(icon({ ...table[slot], skill: slot }));
    }
    set.focusHidden(!known.length);
    // Each skill's cost is notched into the bar, so what is affordable reads off its fill.
    focus.marks.replaceChildren(...known.filter((slot) => table[slot].cost < 100).map((slot) => el("i", { style: { "--at": table[slot].cost / 100 } })));
  }

  function drawSkills(hero, skills) {
    for (const slot of SLOTS) {
      const skill = skills.table[slot], view = slots[slot];
      if (!skill?.land) continue;
      const { state, short, seconds, cooling, funded } = skillState(skill, { focus: hero.focus, cooldown: skills.cooldowns[slot], casting: skills.casting?.slot === slot });
      view.state(state);
      view.seconds(seconds ? String(seconds) : "");
      view.cooling(String(cooling));
      view.funded(String(funded));
      view.cost(String(skill.cost));
      if (view.rose(state === "ready")) {
        pulse(view.root, "risen");
        if (inTheFight(session.world).length) tell("ready", skill, slot, slot === "ultimate" ? skill.name : "");
      }
      view.name(`${skill.name}: ${state === "cooling" ? `ready in ${seconds} s` : short ? `needs ${short} more Focus` : state}`);
      if (view.until && clock > view.until) { view.until = 0; view.refused(null); }
    }
    const { ultimate } = skills.table, ready = Boolean(ultimate?.land) && hero.focus >= ultimate.cost && !skills.cooldowns.ultimate;
    set.focusReady(ready);
    if (readiness(ready)) onReady();
  }

  function drawVitals(world, dt = 0) {
    const { hero, stats, runtime, dodge: roll } = world, now = standing.update(world, dt);
    set.ward(String(now.ward));
    set.wardHidden(!now.ward);
    set.warded(now.ward > 0);
    set.silent(now.silent);
    const maximum = Math.round(stats.health), left = Math.max(0, Math.ceil(hero.hp));
    health.value(String(left));
    health.of(`/ ${maximum}`);
    health.fill(share(hero.hp / stats.health));
    health.name(`Health ${left} of ${maximum}${now.ward ? `, ward ${now.ward}` : ""}`);
    set.low(hero.hp > 0 && hero.hp / stats.health <= LOW);
    focus.value(String(Math.floor(hero.focus)));
    focus.of("/ 100");
    focus.fill(share(hero.focus / 100));
    focus.name(`Focus ${Math.floor(hero.focus)} of 100`);
    dodge.cooling(String(Math.round(roll.cooldown / DODGE.cooldown * 50) / 50));
    dodge.state(roll.cooldown > 0 ? "cooling" : "ready");
    dodge.root.classList.toggle("waiting", roll.cooldown > 0);
    if (world.shield) {
      const { state, left: guard, low, cooling, words } = guardState(world.shield, stats);
      block.state(state);
      block.funded(String(guard));
      block.low(low);
      block.cooling(String(cooling));
      block.name(words);
    }
    const next = runtime.progression.nextLevelXp;
    set.level(String(hero.level));
    set.xp(share(hero.xp / next));
    set.xpName(`${hero.xp} of ${next} experience`);
    set.gold(String(hero.gold));
    set.points(String(hero.points));
    set.pointsHidden(!hero.points);
    set.treeCall(hero.points > 0);
    set.treeName(hero.points ? `Passives, ${hero.points} to spend` : "Passives");
  }

  /** The nearest elite in the fight. Of two, the one already shown stays. */
  function eliteNear(world) {
    const elites = inTheFight(world).filter(({ elite }) => elite), away = ({ x, z }) => Math.hypot(x - world.hero.x, z - world.hero.z);
    const elite = elites.find(({ id }) => id === eliteShown) ?? elites.sort((a, b) => away(a) - away(b))[0];
    eliteShown = elite?.id ?? null;
    return elite;
  }

  /** The guardian of the floor, a champion that is awake, or whoever leads the pack. */
  function drawGuardian(world) {
    const { zone, events, statuses: effects } = world;
    if (events.trial && !zone.arenaLocked) return drawTrial(events.trial);
    const boss = zone.arenaLocked && !zone.bossDefeated && zone.boss.hp > 0 ? zone.boss : events.champion ?? eliteNear(world);
    set.foeHidden(!boss);
    if (!boss) return;
    set.foeLesser(!boss.boss);
    if (title.firstChild) title.replaceChildren();
    const staggered = effects.get(boss.id, "stagger"), { name, share: left, second, stagger } = guardianState({ name: BOSSES.find(({ id }) => id === boss.id)?.name ?? boss.name, ...boss }, effects.buildup.get(boss.id), boss.staggerLimit);
    set.foeName(name);
    set.foeTrait(AFFIX_WORDS[boss.affix] ?? "");
    set.foeFill(share(left));
    // While it stands helpless, the bar runs out with the moment.
    set.foeStagger(String(staggered ? Math.round(staggered.remaining / staggered.duration * 50) / 50 : stagger));
    set.foeFooting(staggered ? "lost" : stagger >= 0.7 ? "failing" : null);
    drawFoeStates(effects.active.get(boss.id));
    set.foeSecond(second && Boolean(boss.boss));
    set.foeLabel(`${name}: ${Math.ceil(left * 100)}% health${second && boss.boss ? ", second phase" : ""}`);
  }

  /** What the hero's blows have left on it, redrawn when the kinds change. */
  function drawFoeStates(active) {
    const kinds = [...(active?.keys() ?? [])].filter((kind) => STATUS_WORDS[kind]).sort(), seen = kinds.join();
    if (seen === foeStates) return;
    foeStates = seen;
    foe.states.replaceChildren(...kinds.map((kind) => el("li", { class: `on-${kind}` }, icon(kind), STATUS_WORDS[kind])));
  }

  /** A trial takes the place of its enemies' names: what must be done, and how far it is. */
  function drawTrial(trial) {
    const { name, trait, left } = trialState(trial);
    set.foeHidden(false);
    set.foeLesser(true);
    if (title.firstChild) title.replaceChildren();
    drawFoeStates();
    set.foeName(name);
    set.foeTrait(trait);
    set.foeFill(share(left));
    set.foeStagger("0");
    set.foeSecond(false);
    set.foeLabel(`${name}: ${trait}`);
  }

  function say(text) {
    set.message(text);
    messageUntil = clock + (foe.root.hidden ? MESSAGE : BRIEF);
    set.messageGone(false);
  }
  function drawMessage() {
    if (session.message !== lastMessage) {
      lastMessage = session.message;
      say(lastMessage);
    } else if (messageUntil && clock > messageUntil) {
      messageUntil = 0;
      set.messageGone(true);
    }
  }

  /** Things that change now and then, compared by their ids. */
  function drawLists(world) {
    const { hero, build, data } = world;
    standing.drawStatuses(world);
    const carried = [data.relic, ...build.items.map(({ id }) => id), ...hero.oaths ?? []].join();
    if (carried !== itemsSeen) {
      const grown = itemsSeen !== "" && carried.length > itemsSeen.length;
      itemsSeen = carried;
      const entries = [...build.sources.relic, ...build.items, ...oathsOf(hero)];
      items.replaceChildren(...entries.map((entry, index) => el("li", { class: [grown && index === entries.length - 1 && "new", entry.bonuses && "bonus", entry.boon && "oath"].filter(Boolean).join(" ") }, icon(entry), el("span", { class: "visually-hidden" }, entry.name))));
    }
  }

  function drawOffer() {
    const [offerNear] = session.offers();
    near = offerNear ?? (session.sealed ? { ...session.sealed, sealed: true } : null) ?? (session.canEnterPortal ? { id: "portal", portal: true } : null);
    const last = session.state.floor === session.state.maxFloors;
    const { title: name, note } = !near ? {} : near.portal ? { title: last ? "Leave the vault" : "Enter the portal", note: last ? "Complete the descent" : placeName(session.state.floor + 1) } : near.sealed ? { ...SEALED, ...(near.title && { title: near.title, note: near.note }) } : offerPrompt(near);
    const seen = near ? `${name}|${note}` : "";
    if (seen === offerSeen) return;
    offerSeen = seen;
    offer.hidden = !near;
    if (near) offer.replaceChildren(button(name, interact, { class: "near-button", key: "near" }, prompt("interact"), el("b", {}, name), el("small", {}, note)));
  }

  function drawMap() {
    const { data, floor, aim, time } = session.world, { player, zone } = data;
    const phases = zones.hazardPhase && floor.hazards?.map((hazard) => zones.hazardPhase(hazard, time).phase).join();
    const leader = session.world.events.bellLeader;
    const seen = `${leader?.x.toFixed(1)} ${leader?.z.toFixed(1)} ${player.x.toFixed(2)} ${player.z.toFixed(2)} ${aim.x.toFixed(2)} ${aim.z.toFixed(2)} ${camera.yaw.toFixed(3)} ${zone.explored.length} ${zone.bossDefeated} ${phases} ${zone.eventStates ? JSON.stringify(zone.eventStates) : ""}`;
    if (seen === mapSeen) return;
    mapSeen = seen;
    drawMinimap(map, { floor, leader, yaw: camera.yaw, explored: zone.explored, bossDefeated: zone.bossDefeated, player, aim, hazardTime: time, eventStates: zone.eventStates });
  }

  function refresh() {
    if (!session.active) return;
    const { world } = session;
    if (world.skills.table !== knownSkills) { knownSkills = world.skills.table; setSkills(); }
    drawVitals(world);
    drawSkills(world.hero, world.skills);
    drawGuardian(world);
    drawLists(world);
    drawMessage();
    drawOffer();
    drawMap();
  }

  function update(dt) {
    const { world } = session;
    clock += dt;
    drawVitals(world, dt);
    drawSkills(world.hero, world.skills);
    drawGuardian(world);
    drawMessage();
    lessons.update(world, dt);
    scan += dt;
    if (scan >= SCAN) { scan = 0; drawLists(world); drawOffer(); }
    mapTimer += dt;
    if (mapTimer >= MAP) { mapTimer = 0; drawMap(); }
  }

  // The map is measured only when the window changes, not on every look.
  globalThis.addEventListener("resize", () => { mapSeen = ""; });
  let interact = () => {};
  return {
    update, refresh,
    onInteract(action) { interact = () => action(near); },
    get near() { return near; },
    /** A run taken up again is already under way: it needs no introduction. */
    returnToZone() { title.replaceChildren(); refresh(); },
    /** A new floor: name it once, large, with what to do there, and leave the name in the corner. */
    enterZone() {
      const { floor, maxFloors } = session.state;
      knownSkills = null;
      mapSeen = itemsSeen = offerSeen = "";
      place.replaceChildren(el("b", {}, placeName(floor)), el("small", {}, `Floor ${floor} of ${maxFloors}`));
      lastMessage = session.message;
      set.messageGone(true);
      title.replaceChildren(el("div", {}, el("b", { class: "metal" }, placeName(floor)), el("span", { class: "rule" }), el("small", {}, lastMessage)));
      whisper.classList.remove("said");
      for (const slot of Object.values(slots)) { slot.until = 0; slot.refused(null); slot.root.classList.remove("risen"); slot.rose = createReadiness(); }
      refresh();
    },
  };
}
