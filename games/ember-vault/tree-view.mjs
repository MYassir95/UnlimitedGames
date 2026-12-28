import { el, fill } from "./dom.mjs";
import { KINDS, RADIUS, createNodeSprites, drawNode, iconOf, kindOf } from "./tree-art.mjs";
import { layoutTree, neighbours, playLine, routes, searchTree, stepTo } from "./tree-layout.mjs";

const ARROWS = { ArrowUp: { dx: 0, dy: -1 }, ArrowDown: { dx: 0, dy: 1 }, ArrowLeft: { dx: -1, dy: 0 }, ArrowRight: { dx: 1, dy: 0 } };
const STATE_TEXT = { owned: "Owned", ready: "Can be taken now", near: "Within reach, but not affordable yet", locked: "Not within reach yet" };
/** Above this many nodes the names of small passives wait until you zoom in, and search appears. */
const MANY = 40;
const FONT = 'Alegreya, Georgia, serif', TITLE_FONT = '"IM Fell Double Pica SC", Georgia, serif';
const LINK_LOOK = { locked: ["#8b8982", 1.7], open: ["#b3965a", 2.1], owned: ["#f0a04f", 3], route: ["#f6e3b4", 2.6] };

/**
 * A full-screen passive tree on a canvas, with a hidden list behind it for the keyboard and screen readers.
 * It knows nothing about the buying rules: `owned()`, `canTake(id)`, `points()` and `take(id)` come from the game.
 * `tree` may be a small tree with `requires` or a web with `links`; see `tree-layout.mjs`.
 */
export function createTreeView({ title, note, tree, regions = [], unit, units, owned, points, canTake, take, reset = null, refund = null, slots = null, rule = "", classNames = {}, summary, lines = null, close, closeLabel = "Close" }) {
  const layout = layoutTree(tree), near = neighbours(tree), byId = new Map(tree.map((node) => [node.id, node])), many = tree.length > MANY;
  const art = new Map(tree.map((node) => [node.id, { kind: kindOf(node), icon: iconOf(node), bound: Boolean(node.classId && classNames[node.classId]) }])), sprite = createNodeSprites();
  const linkPaths = layout.links.map((link) => ({ ...link, path: new Path2D(link.d) })), big = layout.nodes.size && !many ? 1.3 : 1;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches, price = (node) => node.cost ?? 1;
  const amount = (count) => `${count} ${count === 1 ? unit : units}`;
  const regionOf = new Map(regions.map((region) => {
    const members = tree.filter((node) => node.region === region.id), x = region.x * layout.scale, y = region.y * layout.scale;
    const reach = members.reduce((sum, { id }) => sum + Math.hypot(layout.nodes.get(id).x - x, layout.nodes.get(id).y - y), 0) / (members.length || 1);
    return [region.id, { ...region, x, y, reach: Math.max(220, reach * 1.9), members }];
  }));

  let states = new Map(), pathTo = () => [], mine = new Set(), hovered = null, selected = null, matches = null, match = -1;
  let view = { x: 0, y: 0, zoom: 1 }, goal = null, fitted = true, ui = 1, size = { width: 1, height: 1, dpr: 1 }, frame = 0, flares = [], drag = null, route = { ids: new Set(), cost: 0, links: new Set() };

  const canvas = el("canvas", { "aria-hidden": "true" }), live = el("p", { class: "visually-hidden", role: "status" });
  const options = new Map(tree.map(({ id }) => [id, el("div", { id: `passive-${id}`, role: "option" })]));
  const groups = regions.length ? [...regionOf.values()].map(({ name, members }) => el("div", { role: "group", "aria-label": name }, ...members.map(({ id }) => options.get(id)))) : [];
  const loose = tree.filter((node) => !regionOf.has(node.region)).map(({ id }) => options.get(id));
  const stage = el("div", { class: "tree-stage", tabIndex: 0, role: "listbox", "aria-label": `${title}. Arrow keys move between passives, Enter takes one, Page Down goes to the next one you can take.` },
    canvas, el("div", { class: "visually-hidden", role: "presentation" }, ...groups, ...loose));
  const card = el("aside", { class: "tree-card", hidden: true, "aria-label": "Selected passive" });
  const purse = el("p", { class: "tree-points" }), build = el("dl", { class: "tree-build" }), sums = el("ul"), found = el("span", { class: "tree-found", "aria-live": "polite" });
  const search = el("input", { type: "search", placeholder: "Search", "aria-label": "Search passives by name, effect or region", autocomplete: "off", spellcheck: false });
  const press = (label, action, extra = {}) => el("button", { type: "button", onclick: action, ...extra }, label);
  const regionButtons = [...regionOf.values()].map((region) => {
    const count = el("span");
    return { region, count, element: press("", () => { select((region.members.find(({ id }) => states.get(id) === "ready") ?? region.members[0]).id); fit(region.members.map(({ id }) => id), 1.1); stage.focus({ preventScroll: true }); }, { class: "tree-region" }) };
  });
  for (const { region, count, element } of regionButtons) {
    element.style.setProperty("--region", region.color);
    element.append(region.name, count);
    if (region.theme) element.append(el("small", {}, region.theme));
  }
  const resetLabel = refund ? "Refund all" : "Reset all (free)", resetButton = reset && press(resetLabel, () => {
    // Undoing a large build by accident would hurt, so it takes a second press.
    if (mine.size > 5 && !resetButton.armed) { arm(true); return; }
    arm(false);
    reset();
    refresh();
    // The button is now disabled, which would leave the keyboard nowhere.
    stage.focus({ preventScroll: true });
    live.textContent = `All passives returned. ${amount(points())} to spend.`;
  }, { onblur: () => arm(false) });
  function arm(on) {
    resetButton.armed = on;
    resetButton.textContent = on ? `Return all ${mine.size}? Press again` : resetLabel;
  }
  const legend = el("ul", { class: "tree-legend" }, ...["ready", "owned"].map((state) => swatch({ kind: "small", state, icon: "other" }, state === "owned" ? "Owned" : "Can take now")),
    ...["notable", "keystone", "hardship"].filter((kind) => tree.some((node) => node.kind === kind)).map((kind) => swatch({ kind, state: "near", icon: kind === "hardship" ? "enemyMultiplier" : "other" }, KINDS[kind])),
    ...[...new Set(tree.map((node) => classNames[node.classId]).filter(Boolean))].map((name) => swatch({ kind: "small", state: "near", icon: "other", bound: true }, `${name} only`)));
  const element = el("section", { class: many ? "tree-screen" : "tree-screen small-tree", "aria-label": title }, stage,
    el("header", { class: "tree-head" }, el("div", {}, el("h2", {}, title), note && el("p", { class: "tree-note" }, note)), purse),
    many && el("div", { class: "tree-search" }, search, found),
    el("div", { class: "tree-side" }, regionButtons.length > 0 && el("nav", { "aria-label": "Regions" }, ...regionButtons.map((entry) => entry.element)),
      many && build, el("details", { open: !many }, el("summary", {}, "What it adds up to"), many ? sums : build, rule && el("p", {}, rule))),
    card,
    el("footer", { class: "tree-foot" }, legend, el("div", { class: "tree-buttons" },
      press("−", () => zoomBy(1 / 1.35), { "aria-label": "Zoom out" }), press("+", () => zoomBy(1.35), { "aria-label": "Zoom in" }), press("Whole tree", () => fit()),
      resetButton, press(closeLabel, close, { class: "tree-close" }))), live);

  function swatch(look, label) {
    const image = el("canvas", { width: 60, height: 60, "aria-hidden": "true" }), ctx = image.getContext("2d");
    ctx.translate(30, 30);
    drawNode(ctx, look, look.kind === "small" ? 17 : 21);
    return el("li", {}, image, label);
  }

  // --- State

  function refresh() {
    mine = new Set(owned());
    pathTo = routes(tree, [...mine]);
    states = new Map(tree.map((node) => {
      const state = mine.has(node.id) ? "owned" : canTake(node.id) ? "ready" : pathTo(node.id).length === 1 ? "near" : "locked";
      return [node.id, state];
    }));
    for (const node of tree) {
      const option = options.get(node.id), state = states.get(node.id), path = pathTo(node.id);
      option.textContent = [node.name, KINDS[art.get(node.id).kind], state === "locked" && path.length > 1 ? `${path.length} passives away, ${amount(total(path))} in all` : STATE_TEXT[state],
        state !== "owned" && amount(price(node)), node.description].filter(Boolean).join(". ");
      option.setAttribute("aria-selected", String(state === "owned"));
      option.setAttribute("aria-disabled", String(state !== "ready"));
    }
    fill(purse, el("b", {}, String(points())), ` ${points() === 1 ? unit : units} to spend`, slots && el("span", { class: "tree-slots" }, `${slots.used()} of ${slots.most} passives held`));
    if (lines) fill(sums, ...(lines().length ? lines() : ["Nothing yet"]).map((line) => el("li", {}, line)));
    build.replaceChildren(...summary().flatMap(([name, value, change]) => [el("dt", {}, name), el("dd", {}, value, change ? el("small", {}, change) : null)]));
    if (resetButton) resetButton.disabled = mine.size === 0;
    for (const { region, count } of regionButtons) count.textContent = `${region.members.filter(({ id }) => mine.has(id)).length} / ${region.members.length}`;
    point();
  }

  const total = (path) => path.reduce((sum, node) => sum + price(node), 0);

  /** Updates the marked route and the card after the hovered or selected node changed. */
  function point() {
    const id = hovered ?? selected, path = id ? pathTo(id) : [], ids = new Set(path.map((node) => node.id));
    // The route starts at something already owned. In a web one neighbour of the first step is enough.
    const roots = path.length ? [...near.get(path[0].id)].filter((other) => mine.has(other)).slice(0, path[0].links ? 1 : Infinity) : [];
    route = { ids, cost: total(path), links: new Set(linkPaths.filter(({ from, to }) => {
      if (path[0]?.links) {
        const line = [...roots, ...path.map((node) => node.id)], at = line.indexOf(from);
        return at >= 0 && (line[at + 1] === to || line[at - 1] === to);
      }
      return ids.has(to) && (ids.has(from) || mine.has(from));
    })) };
    for (const { region, element } of regionButtons) element.classList.toggle("here", region.id === byId.get(id)?.region);
    fillCard(id && byId.get(id));
    draw();
  }

  function select(id, { move = false } = {}) {
    selected = id;
    hovered = null;
    if (id) stage.setAttribute("aria-activedescendant", `passive-${id}`);
    else stage.removeAttribute("aria-activedescendant");
    if (id && move) show(id);
    point();
  }

  function giveBack(id) {
    if (!refund || !mine.has(id) || !refund.allowed(id)) return;
    refund.give(id);
    refresh();
    live.textContent = `${byId.get(id).name} returned. ${amount(points())} to spend.`;
    stage.focus({ preventScroll: true });
  }

  function takeNode(id) {
    if (states.get(id) !== "ready") return;
    take(id);
    selected = id;
    if (!calm) flares.push({ id, start: performance.now() });
    refresh();
    live.textContent = mine.has(id) ? `${byId.get(id).name} taken. ${amount(points())} left.` : "";
    stage.focus({ preventScroll: true });
  }

  // --- The card beside the node

  function fillCard(node) {
    card.hidden = !node;
    if (!node) return;
    const state = states.get(node.id), path = pathTo(node.id), { kind } = art.get(node.id), region = regionOf.get(node.region), short = route.cost - points();
    const places = slots && state !== "owned" ? path.filter(slots.takes).length - (slots.most - slots.used()) : 0, bound = classNames[node.classId];
    const opens = [...near.get(node.id)].map((id) => byId.get(id)).filter((other) => !mine.has(other.id) && (node.links ? !route.ids.has(other.id) : other.requires.includes(node.id)));
    const play = playLine(node);
    card.dataset.kind = kind;
    card.classList.toggle("glance", node.id !== selected);
    fill(card,
      el("p", { class: "card-kind" }, [KINDS[kind], region?.name, bound && !region?.name.includes(bound) && `${bound} only`].filter(Boolean).join(" · ")),
      el("h3", {}, node.name),
      play && el("p", { class: "card-play" }, play),
      el("p", { class: play ? "card-effect" : "card-play" }, ...(bound ? node.description.replace(`${bound} only: `, "") : node.description).split("; ").map((line) => el("span", {}, line))),
      opens.length > 0 && el("p", { class: "card-leads" }, el("span", {}, "Leads to "), opens.slice(0, 4).map(({ name }) => name).join(", ") + (opens.length > 4 ? ` and ${opens.length - 4} more` : "")),
      el("p", { class: `card-cost ${state}` }, state === "owned" ? "Owned" : path.length > 1 ? `${path.length} passives, ${amount(route.cost)} to get here` : `Costs ${amount(price(node))}`,
        state !== "owned" && short > 0 && el("small", {}, `You need ${short} more`),
        places > 0 && el("small", {}, `No room: return ${places} ${places === 1 ? "passive" : "passives"} first`),
        state === "owned" && refund && !refund.allowed(node.id) && el("small", {}, "Others you hold are reached through it")),
      state === "ready" && node.id === selected && press(`Take for ${amount(price(node))}`, () => takeNode(node.id), { class: "primary" }),
      state === "owned" && node.id === selected && refund?.allowed(node.id) && press(`Return for ${amount(price(node))}`, () => giveBack(node.id)));
  }

  function placeCard() {
    const id = hovered ?? selected;
    if (!id) return;
    const spot = toScreen(layout.nodes.get(id)), gap = radius(id) * 1.25 + 14, box = { width: card.offsetWidth, height: card.offsetHeight };
    // Beside the node, and never over the bars at the top and bottom.
    // The side away from the middle comes first, because the way back to the start usually runs through the middle.
    const right = spot.x + gap, left = right - gap * 2 - box.width, edge = size.width > 900 ? 225 * ui : 12;
    const fitsRight = right + box.width < size.width - 12, fitsLeft = left > edge;
    const x = fitsLeft && (spot.x < size.width / 2 || !fitsRight) ? left : fitsRight ? right : left;
    const y = Math.max(84 * ui, Math.min(size.height - 76 * ui - box.height, spot.y - box.height * 0.4));
    card.style.transform = `translate(${Math.round(Math.max(12, x))}px, ${Math.round(y)}px)`;
  }

  // --- The camera over the tree

  const toScreen = ({ x, y }) => ({ x: (x - view.x) * view.zoom + size.width / 2, y: (y - view.y) * view.zoom + size.height / 2 });
  // Nodes shrink more slowly than the distances between them, so the overview stays readable.
  const radius = (id) => RADIUS[art.get(id).kind] * big * view.zoom ** 0.78;
  const limits = () => ({ least: Math.min(0.5, frameOf().zoom * 0.85), most: 2 * ui });

  function frameOf(ids = null, most = (many ? 1.1 : 1.25) * ui) {
    const points = ids?.length ? ids.map((id) => layout.nodes.get(id)) : null;
    const { left, right, top, bottom } = points ? { left: Math.min(...points.map((p) => p.x)), right: Math.max(...points.map((p) => p.x)), top: Math.min(...points.map((p) => p.y)), bottom: Math.max(...points.map((p) => p.y)) } : layout.bounds;
    const inset = { left: (size.width > 900 ? (many ? 230 : 310) : 70) * ui, right: 70 * ui, top: (regions.length ? 142 : 100) * ui, bottom: (regions.length ? 128 : 112) * ui }, width = Math.max(120, size.width - inset.left - inset.right), height = Math.max(120, size.height - inset.top - inset.bottom);
    const zoom = Math.min(most, width / (right - left + 90), height / (bottom - top + 60));
    return { zoom, x: (left + right) / 2 - (inset.left - inset.right) / 2 / zoom, y: (top + bottom) / 2 - (inset.top - inset.bottom) / 2 / zoom };
  }

  function go(to) {
    const { least, most } = limits(), { left, right, top, bottom } = layout.bounds;
    goal = { zoom: Math.max(least, Math.min(most, to.zoom)), x: Math.max(left - 200, Math.min(right + 200, to.x)), y: Math.max(top - 200, Math.min(bottom + 200, to.y)) };
    if (calm) { view = goal; goal = null; }
    draw();
  }
  const settle = (to) => { go(to); view = goal ?? view; goal = null; draw(); };
  function fit(ids = null, most) { fitted = !ids; go(frameOf(ids, most)); }

  function zoomBy(factor, at = { x: size.width / 2, y: size.height / 2 }, now = false) {
    fitted = false;
    const from = goal ?? view, { least, most } = limits(), zoom = Math.max(least, Math.min(most, from.zoom * factor));
    const dx = at.x - size.width / 2, dy = at.y - size.height / 2, to = { zoom, x: from.x + dx / from.zoom - dx / zoom, y: from.y + dy / from.zoom - dy / zoom };
    if (now) settle(to); else go(to);
  }

  /** Brings a node into the clear middle of the screen, moving only when it is not there already. */
  function show(id) {
    const spot = toScreen(layout.nodes.get(id)), { x, y } = layout.nodes.get(id), zoom = many ? Math.max(view.zoom, 0.7) : view.zoom;
    if (zoom === view.zoom && spot.x > 240 && spot.x < size.width - 340 && spot.y > 130 && spot.y < size.height - 150) return;
    if (!many && fitted) return;
    fitted = false;
    go({ x, y, zoom });
  }

  // --- Drawing. Nothing is drawn while nothing changes.

  function draw() { frame ||= requestAnimationFrame(paint); }

  function paint(now) {
    frame = 0;
    if (!element.isConnected) return;
    if (goal) {
      for (const key of ["x", "y", "zoom"]) view[key] += (goal[key] - view[key]) * 0.2;
      if (Math.abs(goal.zoom - view.zoom) < 0.002 && Math.hypot(goal.x - view.x, goal.y - view.y) * view.zoom < 0.5) { view = goal; goal = null; }
      else draw();
    }
    const ctx = canvas.getContext("2d"), { width, height, dpr } = size, { zoom } = view, focus = hovered ?? selected;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    paintRegions(ctx, zoom);
    ctx.setTransform(dpr * zoom, 0, 0, dpr * zoom, (width / 2 - view.x * zoom) * dpr, (height / 2 - view.y * zoom) * dpr);
    paintRings(ctx, zoom);
    paintLinks(ctx, zoom);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const shown = [];
    for (const [id, at] of layout.nodes) {
      const { x, y } = toScreen(at), r = radius(id);
      if (x < -r * 2 || y < -r * 2 - 30 || x > width + r * 2 || y > height + r * 2) continue;
      shown.push({ id, x, y, r });
      const faded = matches && !matches.has(id) && id !== focus;
      // A solid backing, so that links never show through a dimmed node.
      ctx.beginPath();
      ctx.arc(x, y, r * 0.72, 0, Math.PI * 2);
      ctx.fillStyle = "#0c0b0a";
      ctx.fill();
      ctx.globalAlpha = faded ? 0.22 : route.ids.size && !route.ids.has(id) && states.get(id) === "locked" ? 0.85 : 1;
      ctx.drawImage(sprite({ ...art.get(id), state: states.get(id) }, r * dpr), x - r * 2, y - r * 2, r * 4, r * 4);
      if (matches?.has(id) || route.ids.has(id)) ring(ctx, x, y, r * 1.36, matches?.has(id) ? "#ffe9b0" : "#f6e3b490", 1.5);
      ctx.globalAlpha = 1;
      if (id === focus) paintFocus(ctx, x, y, r * 1.52);
    }
    flares = flares.filter(({ id, start }) => {
      const t = (now - start) / 650, at = layout.nodes.get(id), { x, y } = toScreen(at);
      if (t >= 1) return false;
      ctx.globalAlpha = (1 - t) ** 2;
      ring(ctx, x, y, radius(id) * (1.1 + t * 2.2), "#ffc777", 4 * (1 - t) + 1);
      ctx.globalAlpha = 1;
      draw();
      return true;
    });
    for (const entry of shown) paintName(ctx, entry, zoom, focus);
    placeCard();
  }

  function ring(ctx, x, y, r, color, width) {
    ctx.beginPath();
    ctx.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  function paintFocus(ctx, x, y, r) {
    ring(ctx, x, y, r, "#fff3d6", 1.6);
    ctx.fillStyle = "#fff3d6";
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(i * Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(-4, -r - 1);
      ctx.lineTo(0, -r - 8);
      ctx.lineTo(4, -r - 1);
      ctx.fill();
      ctx.restore();
    }
  }

  function paintRegions(ctx, zoom) {
    for (const { x, y, reach, color, name } of regionOf.values()) {
      const at = toScreen({ x, y }), r = reach * zoom, tint = ctx.createRadialGradient(at.x, at.y, 0, at.x, at.y, r);
      tint.addColorStop(0, `${color}38`);
      tint.addColorStop(0.6, `${color}16`);
      tint.addColorStop(1, `${color}00`);
      ctx.fillStyle = tint;
      ctx.fillRect(at.x - r, at.y - r, r * 2, r * 2);
      // Region names belong to the overview and give way to the passives as you come closer.
      ctx.globalAlpha = Math.max(0.5, Math.min(1, 1.6 - zoom * 1.1));
      ctx.font = `400 ${Math.round(Math.max(18, Math.min(46, 35 * zoom ** 0.6)))}px ${TITLE_FONT}`;
      ctx.letterSpacing = "0.08em";
      ctx.textAlign = "center";
      // With the whole tree in view, every name stays between the bars.
      write(ctx, name.replace(/ \(.*\)$/, ""), at.x, fitted ? Math.max(118 * ui, Math.min(size.height - 98 * ui, at.y)) : at.y, "#f3e8d0", 6);
      ctx.letterSpacing = "0px";
      ctx.globalAlpha = 1;
    }
  }

  function paintRings(ctx, zoom) {
    // Cut into the stone: a dark groove with a lit lower lip, and short strokes between each pair of lines.
    for (const r of layout.rings) for (const [offset, color, width] of [[0, "#000000a0", 2.4], [1.6, "#e2c48a3d", 1], [15, "#00000090", 1.8], [16.4, "#e2c48a2b", 1]]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width / zoom ** 0.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, (r + offset) * layout.stretch, r + offset, 0, Math.PI, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = "#e2c48a26";
    ctx.beginPath();
    for (const r of layout.rings) for (let i = 1, count = Math.round(r / 9); i < count; i++) {
      const angle = Math.PI * (1 + i / count), x = Math.cos(angle) * layout.stretch, y = Math.sin(angle), long = i % 6 ? 4.5 : 0;
      ctx.moveTo(x * (r + 1.6 + long), y * (r + 1.6 + long));
      ctx.lineTo(x * (r + 15 - long), y * (r + 15 - long));
    }
    ctx.stroke();
  }

  function paintLinks(ctx, zoom) {
    const sets = { locked: new Path2D(), open: new Path2D(), owned: new Path2D(), route: new Path2D() };
    for (const link of linkPaths) {
      const a = mine.has(link.from), b = mine.has(link.to);
      sets[a && b ? "owned" : route.links.has(link) ? "route" : a || b ? "open" : "locked"].addPath(link.path);
    }
    ctx.lineCap = "round";
    const thin = Math.min(1, zoom ** 0.5) * (many ? 1 : 1.35) / zoom;
    for (const [state, path] of Object.entries(sets)) {
      const [color, width] = LINK_LOOK[state];
      ctx.globalAlpha = matches ? 0.35 : 1;
      if (state === "owned") { ctx.strokeStyle = "#e0702c40"; ctx.lineWidth = 11 * thin; ctx.stroke(path); }
      ctx.strokeStyle = "#050505b0";
      ctx.lineWidth = (width + 3) * thin;
      ctx.stroke(path);
      ctx.strokeStyle = color;
      ctx.lineWidth = width * thin;
      ctx.stroke(path);
    }
    ctx.globalAlpha = 1;
  }

  function write(ctx, text, x, y, color, halo = 4) {
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#060505d8";
    ctx.lineWidth = halo;
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }

  function paintName(ctx, { id, x, y, r }, zoom, focus) {
    const { kind } = art.get(id), state = states.get(id), least = { keystone: 0.42, start: 0.6, notable: 0.62, hardship: 0.62 }[kind] ?? 1.05;
    if (many && zoom < least && id !== focus && !(matches?.has(id) && matches.size < 12)) return;
    ctx.globalAlpha = matches && !matches.has(id) && id !== focus ? 0.25 : 1;
    ctx.textAlign = "center";
    const px = (kind === "keystone" ? 16 : kind === "small" ? 13 : 14.5) * (many ? Math.min(1, 0.72 + zoom * 0.3) : Math.max(0.86, Math.min(1.15, zoom))) * ui;
    ctx.font = `${kind === "small" ? 500 : 700} ${px.toFixed(1)}px ${FONT}`;
    const color = state === "owned" ? "#ffdcae" : state === "ready" ? "#f1e6cd" : state === "near" ? "#c5b795" : "#bdb9b0";
    write(ctx, byId.get(id).name, x, y + r * (kind === "keystone" ? 1.05 : 1.25) + px * 1.05, color);
    ctx.globalAlpha = 1;
  }

  // --- Mouse, keyboard and search

  function nodeAt(event) {
    const box = stage.getBoundingClientRect(), x = event.clientX - box.left, y = event.clientY - box.top;
    let found = null, least = Infinity;
    for (const [id, at] of layout.nodes) {
      const spot = toScreen(at), distance = Math.hypot(spot.x - x, spot.y - y) - radius(id);
      if (distance < Math.min(8, least)) { least = distance; found = id; }
    }
    return found;
  }
  function hover(id) {
    if (id === hovered) return;
    hovered = id;
    stage.style.cursor = id ? "pointer" : "";
    point();
  }
  stage.addEventListener("pointerdown", (event) => {
    if (event.button) return;
    drag = { x: event.clientX, y: event.clientY, from: { ...view }, moved: false };
    stage.setPointerCapture(event.pointerId);
  });
  stage.addEventListener("pointermove", (event) => {
    if (!drag) { hover(nodeAt(event)); return; }
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    drag.moved = true;
    fitted = false;
    stage.classList.add("dragging");
    settle({ zoom: view.zoom, x: drag.from.x - dx / view.zoom, y: drag.from.y - dy / view.zoom });
  });
  const drop = (event) => {
    if (drag && !drag.moved && event.type === "pointerup") select(nodeAt(event));
    drag = null;
    stage.classList.remove("dragging");
  };
  stage.addEventListener("pointerup", drop);
  stage.addEventListener("pointercancel", drop);
  stage.addEventListener("pointerleave", () => { if (!drag) hover(null); });
  stage.addEventListener("wheel", (event) => {
    event.preventDefault();
    const box = stage.getBoundingClientRect(), pixels = event.deltaY * (event.deltaMode ? 16 : 1);
    // A pinch on a trackpad arrives as a wheel event with Ctrl held, in much smaller steps.
    zoomBy(Math.exp(-Math.max(-120, Math.min(120, pixels)) * (event.ctrlKey ? 0.012 : 0.0022)), { x: event.clientX - box.left, y: event.clientY - box.top }, true);
  }, { passive: false });
  const first = () => selected ?? tree.find((node) => states.get(node.id) === "ready")?.id ?? tree.find((node) => node.start)?.id ?? tree[0].id;
  stage.addEventListener("focus", () => { if (!selected && stage.matches(":focus-visible")) select(first(), { move: true }); });
  stage.addEventListener("keydown", (event) => {
    const { key } = event;
    if (ARROWS[key]) select(selected ? stepTo(layout.nodes, selected, ARROWS[key], near.get(selected)) ?? selected : first(), { move: true });
    else if (key === "PageDown" || key === "PageUp") {
      const ready = tree.filter((node) => states.get(node.id) === "ready").map(({ id }) => id), step = key === "PageDown" ? 1 : -1, at = ready.indexOf(selected);
      if (ready.length) select(ready[at < 0 ? 0 : (at + step + ready.length) % ready.length], { move: true });
    } else if (key === "Home") select(tree.find((node) => node.start)?.id ?? tree[0].id, { move: true });
    else if (key === "Enter" || key === " ") { if (selected && !event.repeat) takeNode(selected); }
    else if (key === "Delete" || key === "Backspace") { if (selected && !event.repeat) giveBack(selected); }
    else if (key === "+" || key === "=") zoomBy(1.25);
    else if (key === "-") zoomBy(0.8);
    else if (key === "0") fit();
    else if (key === "/" && many) search.focus();
    else return;
    event.preventDefault();
  });
  function find() {
    const ids = searchTree(tree, regions, search.value);
    matches = search.value.trim() ? new Set(ids) : null;
    match = -1;
    found.textContent = matches ? `${ids.length} found` : "";
    draw();
  }
  search.addEventListener("input", find);
  search.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && matches?.size) {
      match = (match + (event.shiftKey ? matches.size - 1 : 1)) % matches.size;
      select([...matches].at(match), { move: true });
      found.textContent = `${match + 1} of ${matches.size}: ${byId.get(selected).name}`;
    } else if (event.key === "Escape" && search.value) {
      search.value = "";
      find();
      event.stopPropagation();
      event.preventDefault();
    }
  });

  const resize = new ResizeObserver(() => {
    if (!element.isConnected) { resize.disconnect(); return; }
    ui = parseFloat(getComputedStyle(document.documentElement).fontSize) / 16;
    size = { width: stage.clientWidth, height: stage.clientHeight, dpr: Math.min(2, devicePixelRatio) };
    canvas.width = Math.round(size.width * size.dpr);
    canvas.height = Math.round(size.height * size.dpr);
    if (fitted) settle(frameOf());
    paint(performance.now());
  });
  resize.observe(stage);
  refresh();
  return { element, refresh, focus: () => stage.focus({ preventScroll: true }) };
}
