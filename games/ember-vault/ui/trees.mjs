import { REGIONS } from "../data.mjs";
import { describeWhole } from "../describe.mjs";
import { createTreeView, stateMark } from "../tree-view.mjs";
import { button, el, openScreen, resume, worded } from "./elements.mjs";
import { buildWith, termsIn, wordsFor } from "./entries.mjs";
import { icon } from "./icons.mjs";
import { bondsOf, statChanges } from "./moments.mjs";
import { statChange } from "./offers.mjs";
import { prompt, promptText } from "./prompts.mjs";
import { costOf, matching } from "./tree-model.mjs";
import { KIND_WORDS, tidy } from "./words.mjs";

const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;
const number = (value) => String(Number(value.toFixed(1)));
const STATS = [["Health", "health"], ["Damage", "damage"], ["Range", "range"], ["Speed", "speed"]];
const LEGEND = [["owned", "Learned"], ["available", "Available"], ["expensive", "Too expensive"], ["locked", "Locked"], ["excluded", "Excluded"]];
/** Steps of the same name in a row are one step to read. */
const steps = (path) => path.reduce((list, { name }) => {
  if (list.at(-1)?.name === name) list.at(-1).times += 1;
  else list.push({ name, times: 1 });
  return list;
}, []);

/** Both trees share one view and differ only in what they spend, what they sum up and how a choice is undone. */
export function createTreeScreens({ session, play = () => {} }) {
  /**
   * `read` returns the session's tree as it is now, `balance` what there is to spend and `summary` what it all adds up
   * to. The permanent web has a purse that outlives the run and `REGIONS`. Its nodes are given back one by one, which
   * takes a second press, so that a wrong button never undoes a choice.
   */
  function open({ name, title, currency, back, read, balance, summary, web = false, reset }) {
    const { tree } = read(), card = el("div", { class: "tree-card", "aria-live": "polite" }), sums = el("div", { class: "tree-sums" }), purse = el("p", { class: "purse" });
    const regionOf = (node) => REGIONS.find(({ id }) => id === node.region), hero = session.preferences.classId;
    let pending = null, looked = null, seen = null;

    const view = createTreeView({ tree, label: title, regions: web ? REGIONS : [], first: (node) => [undefined, hero].includes(regionOf(node)?.classId), inspect(node, state) {
      if (node !== looked) pending = null;
      looked = node;
      seen = state;
      drawCard(node, state);
    }, choose(node, state, again) {
      if (state.state === "owned" && web && read().returnable(node)) {
        if (pending !== node.id) { pending = node.id; drawCard(node, state); return; }
        if (again) return;
        pending = null;
        read().giveBack(node);
        refresh();
        play("learn", { rate: 0.6 });
      }
      if (state.state !== "available") {
        if (state.state !== "owned" && !again) play("refuse");
        return;
      }
      read().buy(node);
      refresh();
      view.celebrate(node);
      // What changes how the hero fights sounds larger than one more step on the way there.
      if (node.skill || ["notable", "keystone", "hardship"].includes(node.kind)) play("learn", { rate: web ? 0.85 : 1 });
      else play("spend");
    } });

    view.root.addEventListener("focusout", () => {
      if (!pending) return;
      pending = null;
      drawCard(looked, seen);
    });

    /** What learning it would bring within reach, so a way can be planned without visiting every node. */
    function beyond(node) {
      const { owned } = read(), next = tree.filter((other) => (web ? node.links?.includes(other.id) || other.links?.includes(node.id) : other.requires?.includes(node.id)) && !owned.includes(other.id));
      return next.length ? el("section", { class: "beyond" }, el("h4", {}, web ? "Beside it" : "Leads to"), el("ul", {}, next.slice(0, 5).map((other) => el("li", {},
        el("span", { class: "tile small", "aria-hidden": "true" }, icon(other)), el("div", {}, el("b", {}, other.name), el("small", { class: "cost" }, plural(costOf(other), currency)), el("p", {}, worded(wordsFor(other).lines[0]))))))) : null;
    }
    function drawCard(node, state) {
      if (!node) { card.replaceChildren(); return; }
      const after = web ? null : buildWith(session, { node: node.id }), entry = wordsFor(node, after ?? undefined), cost = costOf(node), have = balance();
      const price = plural(cost, currency), path = state.path, total = path.reduce((sum, step) => sum + costOf(step), 0);
      const kind = node.skill ? KIND_WORDS.skill : KIND_WORDS[node.kind] ?? KIND_WORDS.passive, { places } = read(), free = web ? places.most - places.used : Infinity;
      const filling = path.filter((step) => step.kind !== "hardship").length, crowded = web && filling > free;
      const sure = (text) => el("p", { class: "verdict sure" }, prompt("confirm"), text);
      const { world } = session, fresh = !web && state.state !== "owned", changes = fresh ? statChanges(world.build, after) : [];
      const bonds = fresh ? bondsOf(node, world.build, world.data, entry.synergies.filter(({ active }) => active).map(({ text }) => text).join(" ")) : [];
      const rivals = tree.filter((other) => node.exclusive && other.exclusive === node.exclusive && other !== node).map(({ name: other }) => other);
      const verdict = {
        owned: () => pending === node.id ? sure(`Press again to give it back for ${price}.`) : [el("p", { class: "verdict owned" }, icon("check"), "Learned"),
          web && el("p", { class: "aside" }, read().returnable(node) ? [prompt("confirm"), ` Give it back for ${price}`] : "It holds up what lies beyond it. Give that back first.")],
        available: () => el("p", { class: "verdict available" }, prompt("confirm"), `Learn for ${price}`, el("small", {}, `leaves ${have - cost}`)),
        expensive: () => el("p", { class: "verdict" }, icon(web ? "flame" : "tree"), crowded ? `All ${places.most} places are taken. Give something back to make room.` : `${plural(cost - have, `more ${currency}`)} needed. It costs ${cost}, and you have ${have}.`),
        locked: () => [el("p", { class: "verdict" }, icon("lock"), el("span", {}, "Locked. The way here costs ", el("b", { class: have >= total ? "enough" : "" }, plural(total, currency)), `, and you have ${have}.`)),
          el("ol", { class: "path" }, steps(path).map(({ name: step, times }) => el("li", {}, step, times > 1 ? el("small", {}, ` ×${times}`) : null))),
          crowded && el("p", { class: "aside" }, `It takes ${plural(filling, "place")}, and ${free} of ${places.most} ${free === 1 ? "is" : "are"} free.`)],
        excluded: () => el("p", { class: "verdict" }, icon("cross"), `Shut out by ${state.rival.name}. Reset the tree to choose again.`),
      }[state.state];
      // The most telling first: on a small window only the explanations at the end have to be scrolled to.
      card.replaceChildren(
        el("header", {}, el("span", { class: `medal ${state.state === "owned" ? "gilt" : ""}`, "aria-hidden": "true" }, icon(node)), el("div", {}, el("small", {}, web ? [regionOf(node).name, node.kind && kind].filter(Boolean).join(" · ") : kind), el("h3", {}, node.name))),
        ...entry.lines.map((line, index) => el("p", { class: index ? "aside" : "change" }, worded(line))),
        ...changes.length ? [el("ul", { class: "changes" }, changes.map(statChange))] : [],
        ...entry.classId && entry.classId !== hero ? [el("p", { class: "aside" }, "Only the Warden carries a shield.")] : [],
        ...[verdict()].flat().filter(Boolean),
        ...web && node.kind === "hardship" ? [el("p", { class: "aside" }, "A hardship takes none of your places.")] : [],
        ...rivals.length ? [el("p", { class: "aside" }, state.state === "owned" ? `Shuts out ${rivals.join(" and ")}.` : `Only one of these can be learnt: ${[node.name, ...rivals].join(", ")}.`)] : [],
        ...[...entry.synergies, ...bonds].map(({ text, active }) => el("p", { class: `synergy ${active ? "active" : ""}` }, icon(active ? "check" : "chain"), el("span", {}, worded(text)))),
        beyond(node),
        el("dl", { class: "terms" }, termsIn(entry.lines, 1).map(({ word, text }) => el("div", {}, el("dt", {}, word), el("dd", {}, text)))));
      card.scrollTop = 0;
    }

    function refresh() {
      view.update({ ...read(), currency });
      const have = balance(), { places, owned } = read();
      purse.replaceChildren(icon(web ? "flame" : "tree"), el("b", {}, String(have)), ` ${currency}${have === 1 ? "" : "s"} to spend`,
        ...web ? [el("span", { class: "places" }, el("b", {}, String(places.used)), ` of ${places.most} places taken`)] : []);
      sums.replaceChildren(...summary());
      askReset(false);
      resetButton.disabled = owned.length === 0;
    }

    // Taking a whole web back is a lot to do by accident. The points of one run are not.
    let asked = false;
    const resetButton = button("Reset all, free", ({ detail }) => {
      if (web && !asked) { askReset(true); return; }
      if (web && detail > 1) return;
      reset();
      refresh();
      view.focusFirst();
    }, { class: "option", on: { blur: () => askReset(false) } });
    function askReset(now) {
      asked = now;
      resetButton.setAttribute("aria-pressed", String(now));
      resetButton.textContent = now ? "Press again to give everything back" : "Reset all, free";
    }
    const search = web ? searchFor(tree, view) : null;
    refresh();
    const root = openScreen(name, { label: title, back, class: "tree-screen", pad({ right, zoom, dt }) {
      if (right.strength) view.pan(-right.x * right.strength * dt * 900, -right.y * right.strength * dt * 900);
      if (zoom) view.zoom(Math.exp(zoom * dt * 1.6));
    } },
    view.root,
    el("header", { class: "bar" }, el("h2", { class: "metal" }, title), purse, search?.root, button("Close", back, { class: "quiet" }, prompt("back"), "Close")),
    el("aside", { class: "tree-side", "aria-label": "Details" }, card, sums),
    el("footer", { class: "tree-foot" },
      el("div", { class: "zoom", role: "group", "aria-label": "View" },
        button("Zoom out", () => view.zoom(1 / 1.25), { class: "option square", "aria-label": "Zoom out" }, "−"),
        button("Zoom in", () => view.zoom(1.25), { class: "option square", "aria-label": "Zoom in" }, "+"),
        button("Fit", view.fit, { class: "option", "aria-label": "Show the whole tree" }, "Fit"),
        resetButton),
      el("ul", { class: "legend", "aria-label": "Legend" }, LEGEND.filter(([state]) => state !== "excluded" || tree.some(({ exclusive }) => exclusive)).map(([state, word]) => el("li", {}, stateMark(state), word)))));
    view.fit();
    view.focusFirst();
    root.addEventListener("keydown", (event) => {
      const { key } = event;
      // A key that is held presses once. Otherwise it would confirm what it has only just asked for.
      if (event.repeat && (key === "Enter" || key === " ")) event.preventDefault();
      if (key === "+" || key === "=") view.zoom(1.25);
      else if (key === "-") view.zoom(1 / 1.25);
      else if (key === "0") view.fit();
      else if (key === "PageDown" || key === "PageUp") card.scrollBy(0, card.clientHeight * (key === "PageDown" ? 0.8 : -0.8));
      else if (key === "/" && search) {
        event.preventDefault();
        search.focus();
      } else if (!web && key.toUpperCase() === promptText("tree", "keys")) {
        // The game must not see the press that closes the tree, or it would open it again.
        event.stopPropagation();
        back();
      }
    });
  }

  /** Finds nodes by any word on their card. Enter goes from one to the next, and Down hands the keyboard to the one in view. */
  function searchFor(tree, view) {
    const texts = new Map(tree.map((node) => [node, [node.name, KIND_WORDS[node.kind] ?? "", REGIONS.find(({ id }) => id === node.region).name, ...wordsFor(node).lines].join(" ")]));
    const count = el("output", { "aria-live": "polite" });
    let found = null, at = -1;
    const field = el("input", { type: "search", placeholder: "Search", "aria-label": "Search the tree", autocomplete: "off", spellcheck: "false", on: {
      input() {
        const before = found;
        found = matching(tree, field.value, (node) => texts.get(node));
        at = -1;
        // Everything found should be in sight, wherever the tree was left.
        if (found && !before) view.fit();
        view.mark(found);
        count.textContent = found ? `${found.length} found${found.length ? ", Enter for next" : ""}` : "";
      },
      keydown(event) {
        // What is typed here is for the search alone. Escape leaves the search before it leaves the tree.
        event.stopPropagation();
        if (event.key === "Enter" && found?.length) {
          at = event.shiftKey ? (Math.max(at, 0) || found.length) - 1 : (at + 1) % found.length;
          view.visit(found[at]);
          count.textContent = `${at + 1} of ${found.length}`;
        }
        if (event.key !== "Escape") return;
        event.preventDefault();
        field.value = "";
        field.dispatchEvent(new Event("input"));
        view.focusFirst();
      },
      browse(event) {
        if (event.detail !== "down") return;
        event.preventDefault();
        if (found?.length) view.visit(found[Math.max(0, at)], { focus: true });
        else view.focusFirst();
      },
    } });
    return { root: el("label", { class: "search" }, icon("lens"), field, count), focus: () => field.focus() };
  }

  function runSummary() {
    const { build } = session.world, { hero, stats, sources, items } = build;
    return [el("h3", {}, "This build"),
      el("dl", { class: "sums" }, STATS.map(([label, key]) => el("div", { class: stats[key] === hero[key] ? "" : "changed" },
        el("dt", {}, label), el("dd", {}, el("b", {}, number(stats[key])))))),
      el("p", { class: "aside" }, `${plural(sources.passives.length, "passive")} · ${plural(items.length, "item")} · ${session.metaTree().owned.length} permanent`)];
  }
  function metaSummary() {
    const { whole, returned } = session.metaTree();
    return [returned ? el("p", { class: "returned" }, icon("flame"), `The tree has been rebuilt. ${plural(returned, "ember")} came back to you.`) : null,
      el("h3", {}, "Every run from now on"),
      whole ? el("ul", { class: "whole" }, describeWhole(whole).map((line) => el("li", {}, worded(tidy(line)))))
        : el("p", { class: "aside" }, "Embers buy lasting changes here. Begin with any node near the middle, and grow outward from it. All of it can be given back for its full price.")].filter(Boolean);
  }

  return {
    showRunTree(back = resume) {
      open({ name: "passives", title: "Passive tree", currency: "point", back, read: session.runTree, balance: () => session.world.hero.points, summary: runSummary,
        reset: () => session.runTree().reset() });
    },
    showMetaTree(back) {
      open({ name: "meta", title: "Permanent tree", currency: "ember", back, read: session.metaTree, balance: () => session.meta.getCurrency("embers"), summary: metaSummary, web: true,
        reset: () => session.metaTree().reset() });
    },
    /** The embers in the purse, or 0 while they buy nothing. Nobody has to be reminded of a hardship. */
    unspent() {
      const { tree, available } = session.metaTree();
      return tree.some((node) => node.kind !== "hardship" && available(node)) ? session.meta.getCurrency("embers") : 0;
    },
  };
}
