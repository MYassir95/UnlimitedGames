export const overlay = document.querySelector("#overlay");
export const hud = document.querySelector("#hud");

export function resume() {
  overlay.replaceChildren();
  overlay.dataset.screen = "play";
  hud.hidden = false;
}

export function panel(title, screen) {
  overlay.dataset.screen = screen;
  overlay.replaceChildren();
  const section = document.createElement("section");
  section.className = "panel";
  const heading = document.createElement("h2");
  heading.textContent = title;
  section.append(heading);
  overlay.append(section);
  return section;
}

export function button(parent, label, action, disabled = false) {
  const element = document.createElement("button");
  element.type = "button";
  element.textContent = label;
  element.disabled = disabled;
  element.addEventListener("click", action);
  parent.append(element);
  return element;
}

export function paragraph(parent, text) {
  const element = document.createElement("p");
  element.textContent = text;
  parent.append(element);
}

export function showFailure(text) {
  paragraph(panel("The vault cannot open", "error"), text);
}

export function showLoading(title) {
  const section = panel(title, "loading");
  section.classList.add("title-panel");
  paragraph(section, "Loading the vault…");
  const bar = document.createElement("progress");
  bar.max = 1;
  bar.value = 0;
  section.append(bar);
}
