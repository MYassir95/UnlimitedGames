import { button, el, placeFocus } from "./ui/elements.mjs";
import { icon } from "./ui/icons.mjs";
import { nextInDirection } from "./ui/navigation.mjs";
import { boundsOf, clampView, columnFor, costOf, fitView, isWeb, linkPath, linksOf, stateOf, waysTo } from "./ui/tree-model.mjs";

/** Size of one step of the tree's grid and of its nodes, in rem, so the tree grows with the rest of the interface. */
const COLUMN = 7.6, ROW = 6.7, MARGIN = 1.6, WIDEST = 9.4;
const LARGEST = 1.7, SMALLEST = 0.3, FARTHEST = 0.22;
/** Names keep their size on the screen, so below these there is no longer room for them. In rem, as seen. */
const NAMED_ROW = 3.3, NAMED_COLUMN = 5.4;
/**
 * A web is measured in its own units, this many rem each, with room around it for the names of its regions, which
 * stand at a fixed distance from its middle.
 */
const WEB = { unit: 0.07, column: 5.6, row: 5.2, beside: 17, above: 14.5, below: 16, rings: [96, 300, 806], label: 818, ground: 470 };
/** From this zoom on, the names in a web have room. */
const WEB_NAMES = 0.62;
/** Nodes of a web shrink more slowly than the distances between them, so they can be told apart from afar. */
const swellAt = (scale) => Math.min(1.7, Math.max(1, scale ** -0.5));
/** The outline says what kind of node it is; the state is drawn on top of it and never by colour alone. */
const OUTLINES = {
  passive: "M20 3A17 17 0 1 0 20 37A17 17 0 1 0 20 3Z",
  notable: "M20 1L36.5 10.5V29.5L20 39L3.5 29.5V10.5Z",
  keystone: "M12 0H28L40 12V28L28 40H12L0 28V12Z",
  skill: "M20 -2L42 20L20 42L-2 20Z",
  hardship: "M1 4H39L20 40Z",
};
const METALS = { cold: ["#3b342c", "#1b1714", "#0d0b0a"], lit: ["#8a4a20", "#3d1d0c", "#1a0d06"], gold: ["#fff3d6", "#e9c68b", "#9a6a33"] };
const STATE_WORDS = { owned: "Learned", available: "Available", expensive: "Too expensive", locked: "Locked", excluded: "Excluded" };
const BADGES = { owned: "check", locked: "lock", excluded: "cross" };
const svg = (tag, attributes) => {
  const element = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  return element;
};
const outlineOf = (node) => (node.skill ? "skill" : OUTLINES[node.kind] ? node.kind : "passive");

/** A small drawing of a state, for the legend. */
export const stateMark = (state) => el("span", { class: `node-mark ${state}`, "aria-hidden": "true" }, outline("passive"), BADGES[state] ? icon(BADGES[state]) : null);
function outline(kind) {
  const shape = svg("svg", { viewBox: "-3 -3 46 46", class: "outline", "aria-hidden": "true" });
  shape.append(svg("path", { d: OUTLINES[kind], class: "rim" }), svg("path", { d: OUTLINES[kind], class: "face" }));
  return shape;
}

/**
 * Any tree of nodes in a window that is dragged and zoomed instead of scrolled. It keeps its view between redraws:
 * call `update(state)` after a purchase. `inspect(node, state)` is called for the node under the pointer or in focus,
 * and with null when there is none; `choose(node, state, again)` when one is pressed. A web also has `regions`, and `first` says
 * which of its nodes suit the player to begin with.
 */
export function createTreeView({ tree, label, inspect, choose, regions = [], first = () => true }) {
  const web = isWeb(tree), { left, top, columns, rows } = boundsOf(tree);
  const root = el("div", { class: `tree ${web ? "web" : ""}`, role: "group", "aria-label": label }), surface = el("div", { class: "tree-surface" });
  const links = svg("svg", { class: "tree-links", "aria-hidden": "true" });
  const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize);
  const at = web ? ({ x, y }) => ({ x: (x - left) * WEB.unit + WEB.beside, y: (y - top) * WEB.unit + WEB.above })
    : (node) => ({ x: (node.x - left + 0.5) * column + MARGIN, y: (node.y - top + 0.5) * ROW + MARGIN });
  const size = web ? { width: columns * WEB.unit + WEB.beside * 2, height: rows * WEB.unit + WEB.above + WEB.below } : { width: 0, height: rows * ROW + MARGIN * 2 };
  const nodes = new Map(), edges = [];
  let settling = 0, column = 0, view = null, unit = rem(), drag = null, moved = 0, shown = null, states = new Map(), hovered = null, free = false;

  if (web) for (const r of WEB.rings) {
    const { x, y } = at({ x: 0, y: 0 });
    links.append(svg("circle", { cx: x, cy: y, r: r * WEB.unit, class: "ring" }));
  }
  for (const ends of linksOf(tree)) {
    const path = svg("path", {});
    links.append(path);
    edges.push({ from: ends[0].id, to: ends[1].id, path, ends });
  }
  // Metal for the faces of the nodes: lit from above, as everything here is.
  const metals = svg("defs", {});
  for (const [name, stops] of Object.entries(METALS)) {
    const gradient = svg("radialGradient", { id: `node-${name}`, cx: "50%", cy: "22%", r: "85%" });
    gradient.append(...stops.map((colour, index) => svg("stop", { offset: index / (stops.length - 1), "stop-color": colour })));
    metals.append(gradient);
  }
  links.prepend(metals);
  // A region's own light lies on the stone, and its name stands beyond its last node.
  const tallies = regions.map((region) => {
    const angle = Math.atan2(region.y, region.x), along = { x: Math.cos(angle), y: Math.sin(angle) }, spot = (distance) => at({ x: along.x * distance, y: along.y * distance });
    const members = tree.filter((node) => node.region === region.id), tally = el("small"), ground = spot(WEB.ground), place = spot(WEB.label);
    surface.append(el("i", { class: "ground", "aria-hidden": "true", style: { left: `${ground.x}rem`, top: `${ground.y}rem`, "--region": region.color } }),
      button(region.name, () => { if (moved < 6) frame(members); }, { class: "region", key: `region:${region.id}`,
        style: { left: `${place.x}rem`, top: `${place.y}rem`, "--region": region.color, "--out-x": along.x.toFixed(3), "--out-y": along.y.toFixed(3) } }, el("b", {}, region.name), tally));
    return { members, tally };
  });
  surface.append(links);

  const names = new Map();
  for (const { name } of tree) names.set(name, (names.get(name) ?? 0) + 1);
  for (const node of tree) {
    // In a web a name that many share says little, so it is only shown for the node in question.
    const kind = `${outlineOf(node)} ${web && names.get(node.name) > 1 ? "minor" : ""}`;
    const badge = el("span", { class: "badge", "aria-hidden": "true" });
    const element = button(node.name, ({ detail }) => { if (moved < 6) press(node, detail > 1); }, { class: `node ${kind}`, key: node.id,
      on: { focus: () => { show(node); reveal(node); }, pointerenter: () => { hovered = node; if (!drag) show(node); }, pointerleave: () => { hovered = null; if (!drag) show(focusedNode()); } } },
    el("span", { class: "node-face" }, outline(outlineOf(node)), icon(node), badge), el("span", { class: "node-name" }, node.name));
    nodes.set(node.id, { node, element, badge });
    surface.append(element);
  }
  root.append(surface);
  // Where the tree grows from. The seal cut into the stone behind it has its middle there.
  const roots = web ? [{ x: 0, y: 0 }] : tree.filter(({ requires }) => !requires.length);

  function layOut(width) {
    if (Math.abs(width - column) < 0.01) return;
    column = width;
    if (!web) size.width = columns * column + MARGIN * 2;
    links.setAttribute("viewBox", `0 0 ${size.width} ${size.height}`);
    Object.assign(surface.style, { width: `${size.width}rem`, height: `${size.height}rem` });
    surface.style.setProperty("--column", `${column}rem`);
    for (const axis of ["x", "y"]) surface.style.setProperty(`--root-${axis}`, `${roots.reduce((sum, node) => sum + at(node)[axis], 0) / Math.max(1, roots.length)}rem`);
    for (const { node, element } of nodes.values()) {
      const { x, y } = at(node);
      Object.assign(element.style, { left: `${x}rem`, top: `${y}rem` });
    }
    // A web is laid out so that no link passes under a node.
    for (const { path, ends: [from, to] } of edges) path.setAttribute("d", linkPath(at(from), at(to), web ? [] : tree.filter((entry) => entry !== from && entry !== to).map(at), 1.7));
  }
  layOut(web ? WEB.column : COLUMN);

  const focusedNode = () => nodes.get(document.activeElement?.dataset?.key)?.node ?? null;
  const window = () => ({ width: root.clientWidth, height: root.clientHeight });
  const box = () => ({ width: size.width * unit, height: size.height * unit });

  function place(next) {
    const before = view?.scale;
    view = clampView(next, box(), window());
    surface.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.scale})`;
    // Every node is styled by these, so a drag must not touch them.
    if (view.scale === before) return;
    // Once the zoom rests, the drawing gets a layer of its own that a drag only moves. While it zooms, a layer would blur it.
    root.classList.remove("settled");
    clearTimeout(settling);
    if (web) settling = setTimeout(() => root.classList.add("settled"), 180);
    surface.style.setProperty("--zoom", view.scale.toFixed(3));
    if (web) surface.style.setProperty("--swell", swellAt(view.scale).toFixed(3));
    root.classList.toggle("far", web ? view.scale < WEB_NAMES : view.scale * ROW < NAMED_ROW || view.scale * column < NAMED_COLUMN);
  }
  function fit() {
    unit = rem();
    free = false;
    const { width, height } = window();
    if (!web) layOut(columnFor({ columns, rows }, { width: width / unit, height: height / unit }, { column: COLUMN, row: ROW, margin: MARGIN, widest: WIDEST }));
    view = null;
    place(fitView(box(), window(), { least: web ? FARTHEST : SMALLEST }));
  }
  /** Shows some nodes as large as they fit. */
  function frame(members) {
    const spots = members.map(at), xs = spots.map(({ x }) => x), ys = spots.map(({ y }) => y), room = WEB.row, { width, height } = window();
    const area = { x: Math.min(...xs) - room, y: Math.min(...ys) - room, width: Math.max(...xs) - Math.min(...xs) + room * 2, height: Math.max(...ys) - Math.min(...ys) + room * 2 };
    const scale = Math.min(LARGEST, width / (area.width * unit), height / (area.height * unit));
    free = true;
    place({ scale, x: width / 2 - (area.x + area.width / 2) * unit * scale, y: height / 2 - (area.y + area.height / 2) * unit * scale });
  }
  /** Zooms about a point of the window, which stays where it is. */
  function zoom(factor, point = { x: root.clientWidth / 2, y: root.clientHeight / 2 }) {
    const scale = Math.max(web ? FARTHEST : SMALLEST, Math.min(LARGEST, view.scale * factor)), ratio = scale / view.scale;
    free = true;
    place({ scale, x: point.x - (point.x - view.x) * ratio, y: point.y - (point.y - view.y) * ratio });
  }
  function pan(dx, dy) {
    free = true;
    place({ ...view, x: view.x + dx, y: view.y + dy });
  }
  /** Brings a node reached by keyboard or controller into the window. */
  function reveal(node) {
    if (!view || drag) return;
    // The room each node has in the whole tree at this zoom, so a tree that is all in view does not move.
    const { x, y } = at(node), { width, height } = window(), across = (column / 2 + MARGIN) * unit * view.scale, down = ((web ? WEB.row : ROW) / 2 + MARGIN) * unit * view.scale;
    const px = view.x + x * unit * view.scale, py = view.y + y * unit * view.scale;
    const dx = px < across ? across - px : px > width - across ? width - across - px : 0, dy = py < down ? down - py : py > height - down ? height - down - py : 0;
    if (Math.abs(dx) > 1 || Math.abs(dy) > 1) place({ ...view, x: view.x + dx, y: view.y + dy });
  }

  function show(node) {
    shown = node;
    const state = node && states.get(node.id), way = state && state.state !== "available" ? state.path.map(({ id }) => id) : [], steps = new Set(way);
    // The way through a web runs from node to node, and starts at one that is owned.
    const from = web && way.length ? tree.find(({ id }) => id === way[0]).links.find((id) => states.get(id).state === "owned") : null, line = [from, ...way];
    const onWay = web ? (a, b) => { const i = line.indexOf(a), j = line.indexOf(b); return i >= 0 && j >= 0 && Math.abs(i - j) === 1; } : (a, b) => steps.has(b);
    for (const { node: { id, exclusive }, element } of nodes.values()) {
      element.classList.toggle("on-path", steps.has(id));
      // Only one of a group can be learnt, so looking at one shows what it would cost.
      element.classList.toggle("rival", Boolean(node?.exclusive) && exclusive === node.exclusive && id !== node.id);
    }
    for (const { from: a, to, path } of edges) path.classList.toggle("on-path", onWay(a, to));
    root.classList.toggle("tracing", steps.size > 0);
    inspect(node, state ?? null);
  }
  /** `again` marks the second half of a double click, which confirms nothing. */
  function press(node, again) { choose(node, states.get(node.id), again); }

  function update({ owned, available, returnable = () => false, places, currency }) {
    const way = waysTo(tree, owned, places && places.most - places.used);
    states = new Map(tree.map((node) => [node.id, stateOf(tree, owned, node, available, way)]));
    for (const { members, tally } of tallies) tally.textContent = `${members.filter(({ id }) => owned.includes(id)).length} of ${members.length}`;
    for (const { node, element, badge } of nodes.values()) {
      const { state } = states.get(node.id), cost = costOf(node);
      for (const name of Object.keys(STATE_WORDS)) element.classList.toggle(name, name === state);
      badge.replaceChildren(BADGES[state] ? icon(BADGES[state]) : String(cost));
      const kind = outlineOf(node) === "passive" ? "" : `, ${outlineOf(node)}`;
      element.setAttribute("aria-label", `${node.name}${kind}. ${STATE_WORDS[state]}${state === "owned" ? "" : `, ${cost} ${currency}${cost === 1 ? "" : "s"}`}`);
      element.setAttribute("aria-disabled", String(state !== "available" && !(state === "owned" && returnable(node))));
    }
    for (const { from, to, path } of edges) {
      path.classList.toggle("owned", owned.includes(from) && owned.includes(to));
      path.classList.toggle("open", (owned.includes(from) && states.get(to).state === "available") || (web && owned.includes(to) && states.get(from).state === "available"));
    }
    show(shown ?? null);
  }

  root.addEventListener("pointerdown", (event) => {
    if (event.button > 1) return;
    drag = { x: event.clientX, y: event.clientY };
    moved = 0;
  });
  root.addEventListener("pointermove", (event) => {
    if (!drag) return;
    if (!event.buttons) { drag = null; return; }
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    moved += Math.hypot(dx, dy);
    // A press that hardly moves is a click on a node, not a drag.
    if (moved < 6) return;
    if (!root.hasPointerCapture(event.pointerId)) root.setPointerCapture(event.pointerId);
    root.classList.add("dragging");
    drag = { x: event.clientX, y: event.clientY };
    pan(dx, dy);
  });
  for (const name of ["pointerup", "pointercancel", "lostpointercapture"]) root.addEventListener(name, () => {
    drag = null;
    root.classList.remove("dragging");
    if (!hovered) show(focusedNode());
    // The click of this release comes after it, so forget the distance only then.
    setTimeout(() => { moved = 0; });
  });
  root.addEventListener("wheel", (event) => {
    event.preventDefault();
    const { left: x, top: y } = root.getBoundingClientRect();
    zoom(Math.exp(-Math.max(-120, Math.min(120, event.deltaY)) * 0.0014), { x: event.clientX - x, y: event.clientY - y });
  }, { passive: false });
  // Arrow keys and the controller step from node to node, and leave the tree only where it ends.
  const reach = (node) => { const { x, y } = at(node); return { left: x * 16 - 16, right: x * 16 + 16, top: y * 16 - 16, bottom: y * 16 + 16 }; };
  root.addEventListener("browse", (event) => {
    const from = focusedNode();
    if (!from) return;
    const others = tree.filter((node) => node !== from), next = others[nextInDirection(reach(from), others.map(reach), event.detail)];
    if (!next) return;
    event.preventDefault();
    nodes.get(next.id).element.focus({ preventScroll: true });
  });
  const observer = new ResizeObserver(() => {
    if (!root.isConnected) { observer.disconnect(); return; }
    if (!root.clientWidth) return;
    unit = rem();
    if (view && free) place(view);
    else fit();
  });
  observer.observe(root);

  return {
    root, update, fit, zoom, pan,
    /** Starts the keyboard on the node most worth looking at: the first that can be learnt. */
    focusFirst() {
      const open = tree.filter((node) => states.get(node.id).state === "available");
      const wanted = open.find(first) ?? open[0] ?? tree.find((node) => states.get(node.id).state !== "owned") ?? tree[0];
      placeFocus(nodes.get(wanted.id).element);
    },
    /** Lifts the nodes a search found out of the others, or none with null. */
    mark(found) {
      const ids = new Set(found?.map(({ id }) => id));
      for (const { node, element } of nodes.values()) {
        element.classList.toggle("found", ids.has(node.id));
        element.classList.remove("sought");
      }
      root.classList.toggle("searching", Boolean(found));
    },
    /** Goes to a node and shows it, near enough to read what is around it. Focus stays where it is unless it is asked for. */
    visit({ id }, { focus = false } = {}) {
      const { node, element } = nodes.get(id), { x, y } = at(node), { width, height } = window(), scale = Math.max(view.scale, WEB_NAMES);
      free = true;
      place({ scale, x: width / 2 - x * unit * scale, y: height / 2 - y * unit * scale });
      for (const other of nodes.values()) other.element.classList.toggle("sought", !focus && other.element === element);
      if (focus) element.focus({ preventScroll: true });
      else show(node);
    },
    /** The moment a node is learnt. */
    celebrate({ id }) {
      const { classList } = nodes.get(id).element;
      classList.remove("learnt");
      void root.offsetWidth;
      classList.add("learnt");
    },
  };
}
