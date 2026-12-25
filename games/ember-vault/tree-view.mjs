export function treeView(parent, { tree, owned, available, buy, currency }) {
  const controls = document.createElement("div");
  controls.className = "row";
  const viewport = document.createElement("div");
  viewport.tabIndex = 0;
  viewport.setAttribute("aria-label", "Passive tree; drag or scroll to pan, use zoom buttons to zoom");
  Object.assign(viewport.style, { overflow: "auto", height: "320px", border: "1px solid", position: "relative" });
  const content = document.createElement("div");
  const surface = document.createElement("div");
  surface.className = "tree-graph";
  const minX = Math.min(...tree.map((node) => node.x));
  const maxX = Math.max(...tree.map((node) => node.x));
  const minY = Math.min(...tree.map((node) => node.y));
  const maxY = Math.max(...tree.map((node) => node.y));
  const width = (maxX - minX + 1) * 160;
  const height = (maxY - minY + 1) * 92;
  Object.assign(surface.style, { position: "relative", width: `${width}px`, height: `${height}px`, transformOrigin: "top left" });
  const links = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  links.setAttribute("width", width);
  links.setAttribute("height", height);
  links.setAttribute("aria-hidden", "true");
  Object.assign(links.style, { position: "absolute", inset: "0", pointerEvents: "none" });
  const point = (node) => ({ x: (node.x - minX) * 160 + 80, y: (node.y - minY) * 92 + 46 });
  for (const node of tree) {
    for (const id of node.requires) {
      const source = tree.find((entry) => entry.id === id);
      if (!source) continue;
      const a = point(source);
      const b = point(node);
      const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
      for (const [key, value] of Object.entries({ x1: a.x, y1: a.y, x2: b.x, y2: b.y })) line.setAttribute(key, value);
      line.setAttribute("stroke", owned.includes(id) && owned.includes(node.id) ? "#e5b35d" : "#b19a79");
      line.setAttribute("stroke-width", "2");
      links.append(line);
    }
  }
  surface.append(links);
  const preview = document.createElement("p");
  preview.setAttribute("aria-live", "polite");
  preview.textContent = "Select or focus a node to preview its effects and requirements.";
  for (const node of tree) {
    const element = document.createElement("button");
    const position = point(node);
    const state = owned.includes(node.id) ? "Allocated" : available(node) ? "Available" : "Unavailable";
    const requirement = node.requires.map((id) => tree.find((entry) => entry.id === id)?.name ?? id).join(", ");
    const detail = `${node.name} (${node.kind ?? "passive"}) · ${node.description} · ${node.cost ?? 1} ${currency}${requirement ? ` · Requires ${requirement}` : ""} · ${state}`;
    element.type = "button";
    element.textContent = node.name;
    element.title = detail;
    element.setAttribute("aria-label", detail);
    element.setAttribute("aria-disabled", String(state !== "Available"));
    if (state === "Allocated") {
      element.classList.add("owned");
      element.style.outline = "2px solid #e5b35d";
    } else if (state === "Unavailable") element.style.opacity = "0.55";
    Object.assign(element.style, { position: "absolute", left: `${position.x - 68}px`, top: `${position.y - 22}px`, width: "136px", minHeight: "44px" });
    element.addEventListener("focus", () => { preview.textContent = detail; });
    element.addEventListener("mouseenter", () => { preview.textContent = detail; });
    element.addEventListener("click", () => { preview.textContent = detail; if (available(node)) buy(node); });
    surface.append(element);
  }
  let scale = 1;
  function zoom(next) {
    scale = Math.max(0.5, Math.min(1.5, next));
    surface.style.transform = `scale(${scale})`;
    content.style.width = `${width * scale}px`;
    content.style.height = `${height * scale}px`;
  }
  for (const [label, delta] of [["Zoom out", -0.2], ["Zoom in", 0.2]]) {
    const control = document.createElement("button");
    control.type = "button";
    control.textContent = label;
    control.addEventListener("click", () => zoom(scale + delta));
    controls.append(control);
  }
  let drag;
  viewport.addEventListener("pointerdown", (event) => {
    if (event.target.closest("button")) return;
    drag = { x: event.clientX, y: event.clientY, left: viewport.scrollLeft, top: viewport.scrollTop };
    viewport.setPointerCapture(event.pointerId);
  });
  viewport.addEventListener("pointermove", (event) => {
    if (!drag) return;
    viewport.scrollLeft = drag.left - (event.clientX - drag.x);
    viewport.scrollTop = drag.top - (event.clientY - drag.y);
  });
  viewport.addEventListener("pointerup", () => { drag = undefined; });
  viewport.addEventListener("pointercancel", () => { drag = undefined; });
  content.append(surface);
  viewport.append(content);
  zoom(1);
  parent.append(controls, viewport, preview);
}
