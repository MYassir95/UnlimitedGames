/** Draws the medallions of the passive tree. Every shape, colour and symbol of a node is here. */

/** Radius of each kind of node in tree units. The size is the first thing that tells a big choice from a small one. */
export const RADIUS = { small: 15, start: 21, notable: 25, hardship: 24, keystone: 38 };
export const KINDS = { small: "Passive", start: "Starting passive", notable: "Notable", hardship: "Hardship", keystone: "Keystone" };
export const kindOf = (node) => (RADIUS[node.kind] ? node.kind : node.start ? "start" : "small");

const ICONS = {
  damage: "M12 1.5l2.4 3.2V14H9.6V4.7zM6 14.6h12v2H6zM11 17h2v5.5h-2z",
  shield: "M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z",
  health: "M12 2c3.6 5 6.8 8.7 6.8 12.800a6.8 6.8 0 0 1-13.6 0C5.2 10.7 8.4 7 12 2z",
  sight: "M1.5 12C4.5 7.3 8 5 12 5s7.5 2.3 10.5 7c-3 4.7-6.5 7-10.5 7S4.5 16.7 1.5 12zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z",
  gold: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7l4 5-4 5-4-5z",
  range: "M21.5 2.5l-2 8.4-2.3-2.3L6.4 19.4V22H4L2 20l2.6-2.4L15.4 6.8 13.1 4.5z",
  speed: "M4 5l8 7-8 7v-4.2L7.2 12 4 9.2zM12 5l8 7-8 7v-4.2l3.2-2.8L12 9.2z",
  rewardMultiplier: "M12.5 2c.6 4.4 5.7 6.6 5.7 12a6.2 6.2 0 0 1-12.4 0c0-2.7 1.3-4.3 2.7-5.3 0 2.1.7 3.2 1.9 3.5C9.8 8.7 10.2 5 12.5 2z",
  enemyMultiplier: "M12 2a8 8 0 0 0-8 8c0 3 1.5 5 3.5 6v4.5h2V18h1.5v2.5h2V18h1.5v2.5h2V16c2-1 3.5-3 3.5-6a8 8 0 0 0-8-8zM8.7 9a2 2 0 1 1 0 4 2 2 0 0 1 0-4zm6.6 0a2 2 0 1 1 0 4 2 2 0 0 1 0-4z",
  other: "M12 3l3.2 9-3.2 9-3.2-9z",
};
const WEIGHT = { damage: 5, health: 20, range: 0.5, speed: 0.4, rewardMultiplier: 0.5, enemyMultiplier: 0.1 };
/** The symbol of every effect that does not have one of its own. */
const SYMBOLS = Object.fromEntries(Object.entries({
  damage: ["punish", "offTempo", "front", "still", "opener", "execute", "lastStand", "bigGame", "smallGame"],
  speed: ["riposte", "momentum", "momentumStacks", "flank", "moving"],
  health: ["riposteHeal", "killHeal", "zoneHeal", "guardianHeal", "lastEmber", "noHeal", "healCap"],
  shield: ["counterDamage", "counterArea", "openTime", "timedWindow", "timedRefund", "blockSpeed", "blockLeak"],
  sight: ["sight", "scout", "xpGain", "startPoints"], gold: ["goldDamage", "startGold", "startItem", "luck", "restock", "noShop"],
}).flatMap(([symbol, keys]) => keys.map((key) => [key, symbol])));

/** The symbol that says what a node is mostly about. A node can name one itself with `icon`. */
export function iconOf(node) {
  if (ICONS[node.icon]) return node.icon;
  if (node.kind === "hardship") return "enemyMultiplier";
  const special = Object.keys(node.effects ?? {}).find((key) => SYMBOLS[key]);
  if (special) return SYMBOLS[special];
  const [best] = Object.entries(node.effects ?? {}).filter(([key, value]) => WEIGHT[key] && value > 0).sort((a, b) => b[1] / WEIGHT[b[0]] - a[1] / WEIGHT[a[0]]);
  return best?.[0] ?? "other";
}

const ngon = (sides, turn, squash = 1) => Array.from({ length: sides }, (_, i) => {
  const angle = turn + i / sides * Math.PI * 2;
  return [Math.sin(angle), -Math.cos(angle) * squash];
});
const OUTLINES = { notable: ngon(8, Math.PI / 8), keystone: ngon(4, 0), hardship: [[0, 1.15], [-1.02, -0.32], [-0.72, -0.88], [0, -0.62], [0.72, -0.88], [1.02, -0.32]] };

function outline(ctx, kind, r) {
  ctx.beginPath();
  if (!OUTLINES[kind]) ctx.arc(0, 0, r, 0, Math.PI * 2);
  else OUTLINES[kind].forEach(([x, y], i) => ctx[i ? "lineTo" : "moveTo"](x * r, y * r));
  ctx.closePath();
}

const LOOKS = {
  owned: { rim: ["#ffdf9e", "#a8642a"], bowl: ["#7c3712", "#22100a"], icon: "#ffe6b8", glow: 0.75 },
  ready: { rim: ["#f0dfb6", "#8f7646"], bowl: ["#2f2a21", "#0f0e0c"], icon: "#ecd9ab", glow: 0.16 },
  near: { rim: ["#a99870", "#5b5038"], bowl: ["#201d18", "#0d0c0b"], icon: "#a3926c", glow: 0 },
  locked: { rim: ["#6c6a65", "#35332f"], bowl: ["#1a1a1a", "#0b0b0b"], icon: "#77736a", glow: 0 },
};
const HARSH = { owned: { rim: ["#ffb08c", "#97301c"], bowl: ["#76180f", "#200807"], icon: "#ffd0b4" }, ready: { rim: ["#e2a48d", "#8a3a28"], icon: "#e8b39c" },
  near: { rim: ["#a06a5b", "#54261c"], icon: "#a5705f" }, locked: { rim: ["#6e5650", "#38221d"], icon: "#7a605a" } };

/** Draws one node around the origin. `state` is owned, ready, near (reachable, but not affordable) or locked. */
export function drawNode(ctx, { kind, state, icon, bound }, r) {
  const look = { ...LOOKS[state], ...(kind === "hardship" ? HARSH[state] : null) };
  const vertical = (colors, size) => {
    const paint = ctx.createLinearGradient(0, -size, 0, size);
    colors.forEach((color, i) => paint.addColorStop(i, color));
    return paint;
  };
  if (look.glow) {
    const glow = ctx.createRadialGradient(0, 0, r * 0.6, 0, 0, r * 1.95), color = kind === "hardship" ? "214,70,36" : "240,138,52";
    glow.addColorStop(0, `rgba(${color},${look.glow})`);
    glow.addColorStop(1, `rgba(${color},0)`);
    ctx.fillStyle = glow;
    ctx.fillRect(-r * 2, -r * 2, r * 4, r * 4);
  }
  ctx.save();
  ctx.shadowColor = "#000c";
  ctx.shadowBlur = r * 0.35;
  outline(ctx, kind, r);
  ctx.fillStyle = vertical(look.rim, r);
  ctx.fill();
  ctx.restore();
  outline(ctx, kind, r * (kind === "small" ? 0.8 : 0.86));
  ctx.fillStyle = "#070606";
  ctx.fill();
  const bowl = ctx.createRadialGradient(0, r * 0.25, 0, 0, 0, r * 0.85);
  look.bowl.forEach((color, i) => bowl.addColorStop(i, color));
  outline(ctx, kind, r * 0.76);
  ctx.fillStyle = bowl;
  ctx.fill();
  if (kind === "keystone" || kind === "notable") {
    outline(ctx, kind, r * 0.68);
    ctx.strokeStyle = look.rim[1];
    ctx.lineWidth = Math.max(0.6, r * 0.035);
    ctx.stroke();
  }
  // Something you can take now also carries a second ring, so the difference does not depend on colour.
  if (state === "ready") {
    outline(ctx, kind, r * 1.24);
    ctx.strokeStyle = `${look.rim[0]}b0`;
    ctx.lineWidth = Math.max(0.8, r * 0.06);
    ctx.stroke();
  }
  const size = r * (kind === "small" ? 1.02 : kind === "keystone" ? 0.78 : 0.9);
  ctx.save();
  ctx.scale(size / 24, size / 24);
  ctx.translate(-12, kind === "hardship" ? -13 : -12);
  ctx.fillStyle = look.icon;
  ctx.fill(new Path2D(ICONS[icon]), "evenodd");
  ctx.restore();
  // Works for one class only: a small steel shield on the rim.
  if (bound) {
    const at = r * (kind === "keystone" ? 0.52 : 0.72);
    ctx.save();
    ctx.translate(at, at);
    ctx.scale(Math.max(5, r * 0.42) / 12, Math.max(5, r * 0.42) / 12);
    ctx.translate(-12, -12);
    ctx.fillStyle = state === "locked" ? "#8b99a3" : "#d5e2ea";
    ctx.strokeStyle = "#060505";
    ctx.lineWidth = 5;
    ctx.stroke(new Path2D(ICONS.shield));
    ctx.fill(new Path2D(ICONS.shield));
    ctx.restore();
  }
}

/** Keeps finished drawings, so that hundreds of nodes cost one image copy each. */
export function createNodeSprites() {
  const cache = new Map();
  return function sprite(look, r) {
    // A few fixed sizes serve every zoom level.
    const size = 8 * 1.3 ** Math.ceil(Math.log(Math.max(8, r) / 8) / Math.log(1.3)), key = `${look.kind}|${look.state}|${look.icon}|${look.bound}|${size}`;
    if (!cache.has(key)) {
      if (cache.size > 300) cache.clear();
      const image = document.createElement("canvas"), ctx = image.getContext("2d");
      image.width = image.height = Math.ceil(size * 4);
      ctx.translate(image.width / 2, image.height / 2);
      drawNode(ctx, look, size);
      cache.set(key, image);
    }
    return cache.get(key);
  };
}
