import {
  BALANCE_SCHEMA,
  BALANCE_TABLES,
  createBalanceConfig,
  validateBalanceConfig,
} from "./data.js";

const clone = (value) => {
  if (Array.isArray(value)) return value.map(clone);
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, clone(child)]));
};

const titleCase = (value) => value.replaceAll(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, (letter) => letter.toUpperCase());

function schemaAtPath(path) {
  return path.split(".").reduce((schema, key) => schema.properties[key], BALANCE_SCHEMA);
}

function isEditableTarget(target) {
  if (!target) return false;
  const tagName = target.tagName?.toLowerCase();
  return target.isContentEditable || ["input", "textarea", "select"].includes(tagName);
}

export function createBalanceTuningOverlay({
  parent = globalThis.document?.body,
  values = BALANCE_TABLES,
  toggleKey = "b",
  onChange = () => {},
} = {}) {
  if (!parent?.ownerDocument?.createElement) throw new TypeError("A DOM parent element is required");
  if (typeof onChange !== "function") throw new TypeError("onChange must be a function");
  if (typeof toggleKey !== "string" || toggleKey.length !== 1) throw new TypeError("toggleKey must be a single character");

  const document = parent.ownerDocument;
  const keyboardTarget = document.defaultView ?? document;
  if (typeof keyboardTarget.addEventListener !== "function") {
    throw new TypeError("The parent document must support keyboard events");
  }

  let current = createBalanceConfig(values);
  const panel = document.createElement("section");
  panel.hidden = true;
  panel.setAttribute("aria-label", "Balance tuning");
  panel.dataset.balanceTuningOverlay = "";
  Object.assign(panel.style, {
    position: "fixed",
    top: "1rem",
    right: "1rem",
    zIndex: "10000",
    maxHeight: "85vh",
    overflowY: "auto",
    boxSizing: "border-box",
    padding: "1rem",
    color: "#fff",
    background: "rgba(12, 18, 28, 0.96)",
    border: "1px solid #526174",
    borderRadius: "0.5rem",
    font: "14px/1.4 sans-serif",
  });

  const heading = document.createElement("h2");
  heading.textContent = "Balance tuning";
  panel.appendChild(heading);

  const status = document.createElement("p");
  status.setAttribute("role", "status");
  panel.appendChild(status);

  const inputs = new Map();
  const listeners = new Map();

  function update(path, rawValue) {
    const numericValue = rawValue.trim() === "" ? Number.NaN : Number(rawValue);
    const next = clone(current);
    const segments = path.split(".");
    const field = segments.pop();
    const container = segments.reduce((value, key) => value[key], next);
    container[field] = numericValue;

    const result = validateBalanceConfig(next);
    if (!result.valid) {
      status.textContent = result.errors.map(({ path: errorPath, message }) => `${errorPath}: ${message}`).join("; ");
      return;
    }

    current = next;
    status.textContent = `Updated ${path}`;
    onChange(clone(current), path);
  }

  function addFields(container, valuesNode, path = "") {
    for (const [key, value] of Object.entries(valuesNode)) {
      const fieldPath = path ? `${path}.${key}` : key;
      if (value !== null && typeof value === "object") {
        const group = document.createElement("fieldset");
        const legend = document.createElement("legend");
        legend.textContent = titleCase(key);
        group.appendChild(legend);
        addFields(group, value, fieldPath);
        container.appendChild(group);
        continue;
      }

      const label = document.createElement("label");
      label.textContent = `${titleCase(key)} `;
      const input = document.createElement("input");
      const fieldSchema = schemaAtPath(fieldPath);
      input.type = "number";
      input.min = String(fieldSchema.minimum);
      input.step = fieldSchema.integer ? "1" : "any";
      input.value = String(value);
      input.dataset.balancePath = fieldPath;
      input.setAttribute("aria-label", fieldPath);
      const handleInput = () => update(fieldPath, input.value);
      input.addEventListener("input", handleInput);
      inputs.set(fieldPath, input);
      listeners.set(fieldPath, handleInput);
      label.appendChild(input);
      container.appendChild(label);
    }
  }

  addFields(panel, current);
  parent.appendChild(panel);

  const handleKeyDown = (event) => {
    if (event.defaultPrevented || event.repeat || event.altKey || event.ctrlKey || event.metaKey
      || event.key?.toLowerCase() !== toggleKey.toLowerCase() || isEditableTarget(event.target)) return;
    event.preventDefault();
    panel.hidden = !panel.hidden;
  };
  keyboardTarget.addEventListener("keydown", handleKeyDown);

  return {
    element: panel,
    get visible() {
      return !panel.hidden;
    },
    getValues() {
      return clone(current);
    },
    setValues(nextValues) {
      current = createBalanceConfig(nextValues);
      for (const [path, input] of inputs) {
        input.value = String(path.split(".").reduce((value, key) => value[key], current));
      }
      status.textContent = "Balance values updated";
      onChange(clone(current), null);
      return clone(current);
    },
    dispose() {
      keyboardTarget.removeEventListener("keydown", handleKeyDown);
      for (const [path, input] of inputs) input.removeEventListener("input", listeners.get(path));
      inputs.clear();
      listeners.clear();
      panel.hidden = true;
      if (panel.parentNode) panel.parentNode.removeChild(panel);
    },
  };
}
