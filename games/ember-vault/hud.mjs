/** Under this share of guard left, one more heavy blow breaks the shield. */
const LOW_GUARD = 0.35;

/** What the block meter says. `state` is also its class, so its look never depends on the words alone. */
export function guardLook({ share, raised, broken }) {
  const state = broken ? "broken" : share < LOW_GUARD ? "low" : raised ? "raised" : "";
  return { state, label: { broken: "Broken", low: "Guard low", raised: "Shield up" }[state] ?? "Block" };
}

/** The in-game display. It is told what to show and touches the page only when something changed. */
export function createHud(root) {
  const find = (selector) => root.querySelector(selector), known = new Map();
  const [vitals, near, boss, message] = ["#vitals", "#guard-near", "#boss", "#message"].map(find);
  const parts = { health: find("#health"), hp: find("#hp b"), most: find("#hp span:last-child"), level: find("#level"), xp: find("#xp"), purse: find("#purse"), passives: find("#passives"),
    dodge: find("#dodge"), guard: find("#guard"), block: find("#block"), blockText: find("#block span"), bossName: find("#boss h2"), bossHealth: find("#boss .meter") };
  function put(key, value, apply) {
    if (known.get(key) === value) return;
    known.set(key, value);
    apply(value);
  }
  const text = (key, value) => put(key, value, () => { parts[key].textContent = value; });
  const fill = (key, share, ...elements) => put(`${key}:fill`, Math.round(Math.max(0, Math.min(1, share)) * 500) / 500, (value) => elements.forEach((element) => element.style.setProperty("--fill", value)));

  return {
    status({ hp, maxHealth, level, xp, nextXp, floor, floors, gold, points }) {
      text("hp", String(Math.max(0, Math.ceil(hp))));
      text("most", `/ ${Math.round(maxHealth)}`);
      fill("health", hp / maxHealth, parts.health);
      put("danger", hp <= maxHealth * 0.3, (danger) => vitals.classList.toggle("danger", danger));
      text("level", `Level ${level}`);
      fill("xp", xp / nextXp, parts.xp);
      put("xp:title", `${xp} of ${nextXp} experience`, (title) => { parts.xp.title = title; });
      text("purse", `Floor ${floor} of ${floors} · ${gold} gold`);
      text("passives", points ? `Passives (${points})` : "Passives");
      put("points", points > 0, (waiting) => parts.passives.classList.toggle("waiting", waiting));
    },
    /** `guard` is null for a hero without a shield. */
    meters({ dodge, guard }) {
      fill("dodge", dodge, parts.dodge);
      put("dodge:waiting", dodge < 1, (waiting) => parts.dodge.classList.toggle("waiting", waiting));
      put("shield", Boolean(guard), (shield) => { parts.guard.hidden = parts.block.hidden = !shield; });
      const { state, label } = guard ? guardLook(guard) : { state: "", label: "Block" };
      if (guard) fill("guard", guard.share, parts.guard, near);
      text("blockText", label);
      put("guard:state", state, () => { for (const element of [parts.guard, parts.block, near]) element.dataset.guard = state; });
    },
    /** The same meter at the hero's feet, where the eyes are in a fight. `at` is in percent of the window, or null. */
    guardAt(at) {
      const shown = Boolean(at && known.get("guard:state"));
      put("near", shown, () => { near.hidden = !shown; });
      if (!shown) return;
      near.style.left = `${at.x}%`;
      near.style.top = `${at.y}%`;
    },
    boss(enemy) {
      put("boss", enemy?.name ?? "", (name) => { boss.hidden = !name; parts.bossName.textContent = name; });
      if (enemy) fill("bossHealth", enemy.share, parts.bossHealth);
    },
    /** A new message fades by itself after a while, so an old one never stays over a fight. */
    message(words) {
      put("message", words, () => {
        message.textContent = words;
        message.style.animation = "none";
        void message.offsetWidth;
        message.style.animation = "";
      });
    },
  };
}
