import { applyEffects } from "../rules.mjs";
import { createTreeView, stateMark } from "../tree-view.mjs";
import { button, el, openScreen, resume, worded } from "./elements.mjs";
import { buildWith, termsIn, wordsFor } from "./entries.mjs";
import { icon } from "./icons.mjs";
import { prompt, promptText } from "./prompts.mjs";
import { costOf } from "./tree-model.mjs";
import { KIND_WORDS } from "./words.mjs";

const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;
const percent = (value) => `${Math.round(value * 100)}%`;
const number = (value) => String(Number(value.toFixed(1)));
const STATS = [["Health", "health"], ["Damage", "damage"], ["Range", "range"], ["Speed", "speed"]];
const LEGEND = [["owned", "Learned"], ["available", "Available"], ["expensive", "Too expensive"], ["locked", "Locked"], ["excluded", "Excluded"]];

/** Both trees share one view and differ only in what they spend, what they sum up and whether a choice can be undone. */
export function createTreeScreens({ session, play = () => {} }) {
  /**
   * `read` returns the session's tree as it is now, `balance` what there is to spend and `summary` what it all adds up
   * to. `permanent` asks for a second press, because nothing can be refunded.
   */
  function open({ name, title, currency, back, read, balance, summary, permanent = false, reset = null }) {
    const { tree } = read(), card = el("div", { class: "tree-card", "aria-live": "polite" }), sums = el("div", { class: "tree-sums" }), purse = el("p", { class: "purse" });
    let pending = null, looked = null;

    const view = createTreeView({ tree, label: title, inspect(node, state) {
      if (node !== looked) pending = null;
      looked = node;
      drawCard(node, state);
    }, choose(node, state) {
      if (state.state !== "available") return;
      if (permanent && pending !== node.id) { pending = node.id; drawCard(node, state); return; }
      pending = null;
      read().buy(node);
      refresh();
      view.celebrate(node);
      play(permanent ? "levelup" : "item", { gain: 0.8, rate: 1.12 });
    } });

    function drawCard(node, state) {
      if (!node) { card.replaceChildren(); return; }
      const entry = wordsFor(node, permanent ? undefined : buildWith(session, { node: node.id })), cost = costOf(node), have = balance();
      const price = plural(cost, currency), path = state.path, total = path.reduce((sum, step) => sum + costOf(step), 0);
      const kind = node.skill ? KIND_WORDS.skill : KIND_WORDS[node.kind] ?? (permanent ? "Upgrade" : KIND_WORDS.passive);
      const rivals = tree.filter((other) => node.exclusive && other.exclusive === node.exclusive && other !== node).map(({ name: other }) => other);
      const verdict = {
        owned: () => el("p", { class: "verdict owned" }, icon("check"), "Learned"),
        available: () => pending === node.id ? el("p", { class: "verdict sure" }, prompt("confirm"), `Press again to spend ${price}. This is permanent.`)
          : el("p", { class: "verdict available" }, prompt("confirm"), `Learn for ${price}`),
        expensive: () => el("p", { class: "verdict" }, icon("lock"), `Costs ${price}. You have ${have}.`),
        locked: () => [el("p", { class: "verdict" }, icon("lock"), `Locked. ${plural(total, currency)} from here:`),
          el("ol", { class: "path" }, path.map((step) => el("li", {}, step.name, permanent ? el("small", {}, ` ${costOf(step)}`) : null)))],
        excluded: () => el("p", { class: "verdict" }, icon("cross"), `Shut out by ${state.rival.name}.${reset ? " Reset the tree to choose again." : ""}`),
      }[state.state];
      // The most telling first: on a small window only the explanations at the end have to be scrolled to.
      card.replaceChildren(
        el("header", {}, el("span", { class: `medal ${state.state === "owned" ? "gilt" : ""}`, "aria-hidden": "true" }, icon(node)), el("div", {}, el("small", {}, kind), el("h3", {}, node.name))),
        ...entry.lines.map((line, index) => el("p", { class: index ? "aside" : "change" }, worded(line))),
        ...[verdict()].flat(),
        ...rivals.length ? [el("p", { class: "aside" }, state.state === "owned" ? `Shuts out ${rivals.join(" and ")}.` : `Only one of these can be learnt: ${[node.name, ...rivals].join(", ")}.`)] : [],
        ...entry.synergies.map(({ text, active }) => el("p", { class: `synergy ${active ? "active" : ""}` }, icon(active ? "check" : "chain"), el("span", {}, worded(text)))),
        el("dl", { class: "terms" }, termsIn(entry.lines, 1).map(({ word, text }) => el("div", {}, el("dt", {}, word), el("dd", {}, text)))));
      card.scrollTop = 0;
    }

    function refresh() {
      view.update({ ...read(), currency });
      const have = balance();
      purse.replaceChildren(icon(permanent ? "flame" : "tree"), el("b", {}, String(have)), ` ${currency}${have === 1 ? "" : "s"} to spend`);
      sums.replaceChildren(...summary());
      if (resetButton) resetButton.disabled = read().owned.length === 0;
    }

    const resetButton = reset && button("Reset all, free", () => { reset(); refresh(); if (resetButton.disabled) view.focusFirst(); }, { class: "option" });
    refresh();
    const root = openScreen(name, { label: title, back, class: "tree-screen", pad({ right, zoom, dt }) {
      if (right.strength) view.pan(-right.x * right.strength * dt * 900, -right.y * right.strength * dt * 900);
      if (zoom) view.zoom(Math.exp(zoom * dt * 1.6));
    } },
    view.root,
    el("header", { class: "bar" }, el("h2", { class: "metal" }, title), purse, button("Close", back, { class: "quiet" }, prompt("back"), "Close")),
    el("aside", { class: "tree-side", "aria-label": "Details" }, card, sums),
    el("footer", { class: "tree-foot" },
      el("div", { class: "zoom", role: "group", "aria-label": "View" },
        button("Zoom out", () => view.zoom(1 / 1.25), { class: "option square", "aria-label": "Zoom out" }, "−"),
        button("Zoom in", () => view.zoom(1.25), { class: "option square", "aria-label": "Zoom in" }, "+"),
        button("Fit", view.fit, { class: "option", "aria-label": "Show the whole tree" }, "Fit"),
        resetButton),
      el("ul", { class: "legend", "aria-label": "Legend" }, LEGEND.map(([state, word]) => el("li", {}, stateMark(state), word)))));
    view.fit();
    view.focusFirst();
    root.addEventListener("keydown", (event) => {
      const { key } = event;
      if (key === "+" || key === "=") view.zoom(1.25);
      else if (key === "-") view.zoom(1 / 1.25);
      else if (key === "0") view.fit();
      else if (key === "PageDown" || key === "PageUp") card.scrollBy(0, card.clientHeight * (key === "PageDown" ? 0.8 : -0.8));
      else if (reset && key.toUpperCase() === promptText("tree", "keys")) {
        // The game must not see the press that closes the tree, or it would open it again.
        event.stopPropagation();
        back();
      }
    });
  }

  function runSummary() {
    const { build } = session.world, { hero, stats, sources, items } = build;
    return [el("h3", {}, "This build"),
      el("dl", { class: "sums" }, STATS.map(([label, key]) => el("div", { class: stats[key] === hero[key] ? "" : "changed" },
        el("dt", {}, label), el("dd", {}, el("b", {}, number(stats[key])))))),
      el("p", { class: "aside" }, `${plural(sources.passives.length, "passive")} · ${plural(items.length, "item")} · ${sources.meta.length} permanent`)];
  }
  function metaSummary() {
    const { owned, tree, difficulty } = session.metaTree();
    const sums = applyEffects({}, tree.filter(({ id }) => owned.includes(id)));
    const gains = STATS.filter(([, key]) => sums[key]);
    return [el("h3", {}, "Every run from now on"),
      el("dl", { class: "sums" }, gains.map(([label, key]) => el("div", { class: "changed" }, el("dt", {}, label), el("dd", {}, el("b", {}, `+${number(sums[key])}`)))),
        el("div", { class: `wide ${difficulty.enemyMultiplier > 1 ? "changed" : ""}` }, el("dt", {}, "Enemy strength"), el("dd", {}, el("b", {}, percent(difficulty.enemyMultiplier)))),
        el("div", { class: `wide ${difficulty.rewardMultiplier > 1 ? "changed" : ""}` }, el("dt", {}, "Embers earned"), el("dd", {}, el("b", {}, percent(difficulty.rewardMultiplier))))),
      el("p", { class: "aside" }, "What is bought here stays.")];
  }

  return {
    showRunTree(back = resume) {
      open({ name: "passives", title: "Passive tree", currency: "point", back, read: session.runTree, balance: () => session.world.hero.points, summary: runSummary,
        reset: () => session.runTree().reset() });
    },
    showMetaTree(back) {
      open({ name: "meta", title: "Permanent tree", currency: "ember", back, read: session.metaTree, balance: () => session.meta.getCurrency("embers"), summary: metaSummary, permanent: true });
    },
    /** How many permanent nodes the player could buy right now. */
    unspent() {
      const { tree, available } = session.metaTree();
      return tree.filter(available).length;
    },
  };
}
