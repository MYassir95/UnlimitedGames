import * as THREE from "../vendor/three/three.module.js";
import { mergeGeometries } from "../vendor/three/addons/utils/BufferGeometryUtils.js";
import { createRng } from "../../../template/src/procgen/index.js";
import { worldAt } from "../zone.mjs";
import { createDrift } from "./drift.mjs";
import { brazierGeometry, columnGeometry, createAbyss, createFlames, createHazard, createMist, createPortal, createRing, createShafts, pebbleGeometries } from "./props.mjs";
import { grassGeometries, planCliffs, planGrass, planRuins, planShafts, ruinGeometries, treeGeometries, wallGeometries } from "./ruins.mjs";
import { bakeTorchlight, layoutScenery, planAlcoves } from "./scenery.mjs";
import { createMerchant } from "./merchant.mjs";
import { createSite, createSpoils } from "./sites.mjs";
import { DROP, buildTerrain } from "./terrain.mjs";

const CHUNK = 16;

// Linear colours. Reapply the full palette when returning from another floor or an older save.
const LIGHT = {
  cave: { moon: "#ffe3c0", power: 5, fog: [0.088, 0.122, 0.146], sky: [0.33, 0.295, 0.23], stone: [1, 1, 1], torch: [9, 4.32, 1.62] },
  gate: { moon: "#ffe1aa", power: 4.2, fog: [0.04, 0.105, 0.108], sky: [0.26, 0.29, 0.2], stone: [0.84, 0.93, 0.76], torch: [9, 4, 1.45] },
  court: { moon: "#c5daff", power: 3.8, fog: [0.055, 0.083, 0.17], sky: [0.24, 0.32, 0.48], stone: [1.12, 1.07, 0.97], torch: [11, 5.3, 1.8] },
  vault: { moon: "#dfd4e4", power: 3.4, fog: [0.052, 0.031, 0.043], sky: [0.13, 0.08, 0.07], stone: [0.67, 0.56, 0.55], torch: [10, 2.8, 0.72] },
};

function lightZone(floor, shared, moon) {
  const light = LIGHT[floor.theme ?? "cave"];
  shared.uTheme.value = floor.theme ? floor.floor : 0;
  shared.uFog.value.setRGB(...light.fog);
  shared.uSunlit.value.setRGB(...light.sky);
  shared.uStone.value.setRGB(...light.stone);
  shared.uTorch.value.setRGB(...light.torch);
  shared.uBelow.value.setRGB(...(floor.theme === "vault" ? [0.29, 0.039, 0.006] : [0, 0, 0]));
  if (moon) {
    moon.color.set(light.moon);
    moon.intensity = light.power;
  }
}

function meshFrom(arrays, sizes, material) {
  const geometry = new THREE.BufferGeometry();
  for (const [name, array] of Object.entries(arrays)) geometry.setAttribute(name, new THREE.BufferAttribute(array instanceof Float32Array ? array : new Float32Array(array), sizes[name] ?? 3));
  if (!geometry.attributes.normal) {
    const up = new Float32Array(geometry.attributes.position.count * 3);
    for (let i = 1; i < up.length; i += 3) up[i] = 1;
    geometry.setAttribute("normal", new THREE.BufferAttribute(up, 3));
  }
  geometry.computeBoundingSphere();
  // Wall height is set in the vertex shader, so culling has to allow for it.
  geometry.boundingSphere.radius += geometry.attributes.depth ? DROP : 2.6;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  return mesh;
}

const SIZES = { top: 2, toward: 2, along: 1, rise: 1, depth: 1, way: 1 };

/** Builds everything that stays put in one zone. It is complete before the first frame and never changes as the player moves. */
export function buildEnvironment({ floor, seed, assets, materials, shared, high, moon }) {
  lightZone(floor, shared, moon);
  const group = new THREE.Group(), owned = [];
  const own = (resource) => { owned.push(resource); return resource; };
  const alcoves = planAlcoves(floor, seed), terrain = buildTerrain(floor, { seed, niches: alcoves });
  for (const chunk of terrain.chunks.values()) {
    for (const [kind, material] of [["floor", materials.floor], ["rock", materials.rock], ["wall", materials.wall]]) {
      if (!chunk[kind]?.position.length) continue;
      const mesh = meshFrom(chunk[kind], SIZES, material);
      own(mesh.geometry);
      if (kind !== "floor") {
        mesh.castShadow = true;
        mesh.customDepthMaterial = kind === "wall" ? materials.wallDepth : materials.rockDepth;
      }
      group.add(mesh);
    }
  }

  const items = layoutScenery(floor, terrain, alcoves, seed);
  const { textures } = assets;
  const rockMaterial = own(materials.prop({ map: assets.rocks.material.map, normalMap: assets.rocks.material.normalMap,
    roughnessMap: assets.rocks.material.roughnessMap, roughness: 1, metalness: 0, color: new THREE.Color("#b4b4b8").multiplyScalar(3) }, "rubble",
    "diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))), diffuseColor.rgb, 0.35);"));
  const statueMaterial = own(materials.prop({ map: assets.statue.material.map, normalMap: assets.statue.material.normalMap,
    roughnessMap: assets.statue.material.roughnessMap, roughness: 1, metalness: 0, color: "#b4b8c0" }, "statue"));
  const stoneMaterial = own(materials.prop({ map: textures.stone_color, normalMap: textures.stone_normal, roughnessMap: textures.stone_arh,
    aoMap: textures.stone_arh, roughness: 1, metalness: 0, color: "#a8a9ae", side: THREE.DoubleSide }, "stone",
    "diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))), diffuseColor.rgb, 0.4);"));
  const pebbleMaterial = own(materials.prop({ roughness: 0.95, metalness: 0, color: "#66656a", flatShading: true }, "pebble"));
  const ironMaterial = own(materials.prop({ vertexColors: true, roughness: 0.5, metalness: 0.75 }, "iron"));

  const matrix = new THREE.Matrix4(), at = new THREE.Vector3(), turn = new THREE.Quaternion(), size = new THREE.Vector3(), euler = new THREE.Euler();
  /** Instances are grouped by map area so whole groups can be skipped when they are off screen. */
  const scatter = (list, geometries, material, { shadow, scaleOf }) => {
    const groups = new Map();
    for (const item of list) {
      const variant = item.variant % geometries.length, key = `${variant}:${Math.floor(item.x / CHUNK)}:${Math.floor(item.z / CHUNK)}`;
      if (!groups.has(key)) groups.set(key, { variant, entries: [] });
      groups.get(key).entries.push(item);
    }
    for (const { variant, entries } of groups.values()) {
      const mesh = own(new THREE.InstancedMesh(geometries[variant], material, entries.length));
      entries.forEach((item, i) => {
        euler.set(item.tilt ?? 0, item.yaw, item.roll ?? (item.tilt ?? 0) * 0.5);
        mesh.setMatrixAt(i, matrix.compose(at.set(item.x, item.y, item.z), turn.setFromEuler(euler), scaleOf(item, size)));
      });
      mesh.computeBoundingSphere();
      mesh.castShadow = shadow;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
  };
  const of = (kind) => items.filter((item) => item.kind === kind);
  scatter(of("rock"), assets.rocks.geometries, rockMaterial, { shadow: true, scaleOf: (item, out) => out.setScalar(item.scale) });
  scatter(of("slab"), assets.rocks.geometries, rockMaterial, { shadow: high, scaleOf: (item, out) => out.set(item.scale, item.height, item.scale) });
  scatter(of("pebble"), pebbleGeometries().map(own), pebbleMaterial, { shadow: false, scaleOf: (item, out) => out.set(item.scale, item.height, item.scale) });
  scatter(of("statue").map((item) => ({ ...item, variant: 0 })), [assets.statue.geometry], statueMaterial, { shadow: true, scaleOf: (_item, out) => out.setScalar(2.35) });
  const braziers = of("brazier");
  scatter(braziers.map((item) => ({ ...item, variant: 0 })), [own(brazierGeometry())], ironMaterial, { shadow: true, scaleOf: (item, out) => out.setScalar(item.scale) });
  const columns = of("column").map((item) => columnGeometry(item, seed));
  if (columns.length) {
    const mesh = new THREE.Mesh(own(mergeGeometries(columns)), stoneMaterial);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    for (const column of columns) column.dispose();
  }

  const ruins = planRuins(floor, seed), standing = ruinGeometries(ruins, seed);
  for (const [list, casts] of [[standing.near, true], [standing.far, false], [wallGeometries(floor, terrain, seed), high]]) for (const geometry of list) {
    const mesh = new THREE.Mesh(own(geometry), materials.masonry);
    mesh.castShadow = casts;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  const { cliff, statue } = assets;
  const cliffMaterial = own(materials.prop({ map: cliff.material.map, normalMap: cliff.material.normalMap, roughnessMap: cliff.material.roughnessMap, roughness: 1, metalness: 0, side: THREE.DoubleSide, color: "#b9b7b0" }, "cliff",
    "diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))), diffuseColor.rgb, 0.35);"));
  // Shards stand taller than the floor, so unlike the cliffs below they have to make way for the view.
  const shardMaterial = ruins.shards.length ? own(materials.prop({ map: cliff.material.map, normalMap: cliff.material.normalMap, roughnessMap: cliff.material.roughnessMap, roughness: 1, metalness: 0, side: THREE.DoubleSide, color: "#d8d3c6", emissive: "#3b4048", emissiveMap: cliff.material.map }, "shard",
    // They stand against the light, so pale stone with darker beds keeps them from turning into black cut-outs.
    "float bare = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); diffuseColor.rgb = vec3(1.0, 0.97, 0.9) * (0.13 + 0.4 * smoothstep(0.0, 0.5, bare)) * mix(0.6, 1.2, noise2(vec2(vWorld.x + vWorld.z, vWorld.y * 3.2) * 0.7));", { veil: true })) : null;
  const colossusMaterial = own(materials.prop({ map: statue.material.map, normalMap: statue.material.normalMap, roughnessMap: statue.material.roughnessMap, roughness: 1, metalness: 0, color: "#e4dfd2", emissive: "#3b4048", emissiveMap: statue.material.map }, "colossus",
    // The scan is dark bronze. Weathered to pale stone, its shaded side still reads as a figure.
    "float bronze = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); diffuseColor.rgb = vec3(1.0, 0.97, 0.9) * (0.11 + 0.3 * smoothstep(0.0, 0.55, bronze)) * (0.75 + 0.5 * noise2(vWorld.xy * 0.8 + vWorld.z));", { veil: true }));
  const barkMaterial = own(materials.prop({ map: textures.rock_color, normalMap: textures.rock_normal, roughness: 0.92, metalness: 0, color: "#5d5148" }, "bark", "", { veil: true }));
  const evenly = (item, out) => out.setScalar(item.scale);
  if (shardMaterial) scatter(ruins.shards, [cliff.geometry], shardMaterial, { shadow: high, scaleOf: evenly });
  scatter(ruins.stacks, [cliff.geometry], cliffMaterial, { shadow: false, scaleOf: evenly });
  if (floor.theme !== "vault") scatter(planCliffs(terrain, seed), [cliff.geometry], cliffMaterial, { shadow: false, scaleOf: evenly });
  scatter(ruins.statues.map((item) => ({ ...item, variant: 0 })), [statue.geometry], colossusMaterial, { shadow: high, scaleOf: (item, out) => out.setScalar(item.height) });
  if (ruins.trees.length) scatter(ruins.trees.map((item) => ({ ...item, y: 0 })), treeGeometries().map(own), barkMaterial, { shadow: high, scaleOf: evenly });
  scatter(planGrass(floor, seed, { density: high ? 1 : 0.4 }), grassGeometries().map(own), materials.grass, { shadow: false, scaleOf: evenly });

  const bake = bakeTorchlight(terrain, braziers.map(({ x, z }) => ({ x, z, strength: 1 })));
  const light = own(new THREE.DataTexture(bake.data, bake.width, bake.height, THREE.RGBAFormat, THREE.FloatType));
  const half = new Uint16Array(bake.data.length);
  for (let i = 0; i < half.length; i++) half[i] = THREE.DataUtils.toHalfFloat(bake.data[i]);
  // Half floats can be smoothly filtered on every WebGL 2 device; full floats cannot.
  light.image.data = half;
  light.type = THREE.HalfFloatType;
  light.minFilter = light.magFilter = THREE.LinearFilter;
  light.needsUpdate = true;
  shared.uBake.value = light;
  shared.uBakeRect.value.set(bake.x0 - bake.step / 2, bake.z0 - bake.step / 2, 1 / (bake.width * bake.step), 1 / (bake.height * bake.step));

  const flames = createFlames(braziers.map(({ x, z }) => ({ x, y: 1.13, z })), shared, { high });
  group.add(flames);
  let mist = null;
  const drift = high ? createDrift(shared, createRng(`${seed}:drift`).next) : null;
  if (high) group.add(mist = createMist(shared), drift);
  const abyss = createAbyss(shared, { high }), shafts = high ? createShafts(planShafts(ruins, seed), shared) : null;
  group.add(abyss);
  if (shafts) group.add(shafts);
  const center = worldAt(floor.arena.center), portal = createPortal(shared);
  const hazards = (floor.hazards ?? []).map((h) => createHazard(h, textures, shared, materials));
  const crafted = {
    wood: own(materials.prop({ vertexColors: true, roughness: 0.82, metalness: 0 }, "wood",
      "float grain = noise2(vec2(vWorld.x * 2.6 + vWorld.z * 1.7, vWorld.y * 34.0 + vWorld.z * 21.0)); diffuseColor.rgb *= 0.55 + 0.75 * grain;")),
    wax: own(materials.prop({ vertexColors: true, roughness: 0.55, metalness: 0 }, "wax")),
    cloth: own(materials.prop({ vertexColors: true, roughness: 0.94, metalness: 0, side: THREE.DoubleSide }, "cloth",
      "float weave = noise2(vec2(vWorld.x * 60.0 + vWorld.z * 9.0, vWorld.y * 46.0 + vWorld.z * 52.0)), dirt = noise2(vWorld.xz * 2.3 + vWorld.y * 1.7); diffuseColor.rgb *= (0.72 + 0.4 * weave) * (0.62 + 0.55 * dirt);")),
  };
  const places = [...(floor.events ?? []), ...["treasure", "shop"].map((kind) => ({ id: kind, kind, cell: floor[kind] }))];
  const sites = places.map((where) => createSite(where, seed, { shared, assets, high, stone: stoneMaterial, statue: statueMaterial, iron: ironMaterial, ...crafted }));
  // An elite leaves its spoils where it fell. Of several, the nearest is drawn.
  const spoils = createSpoils({ shared, iron: ironMaterial, cloth: crafted.cloth, ring: createRing("#f0a93c", shared) });
  group.add(...sites, spoils);
  for (const hazard of hazards) group.add(hazard);
  portal.position.set(center.x, 0, center.z);
  group.add(portal);
  shared.uArena.value.set(center.x, center.z, (floor.arena.radius ?? 4) * 2, 1);
  const aisle = ruins.throne ?? { x: center.x, z: center.z + 1 }, reach = Math.hypot(aisle.x - center.x, aisle.z - center.z);
  shared.uHall.value.set({ throne: 1, dome: 2 }[ruins.hall] ?? 0, (aisle.x - center.x) / reach, (aisle.z - center.z) / reach);
  for (const item of [flames, spoils, portal, abyss, ...hazards, ...sites, ...(mist ? [mist, drift] : []), ...(shafts ? [shafts] : [])]) {
    item.traverse((node) => { if (node.geometry && !node.userData.shared) own(node.geometry); if (node.material) own(node.material); });
  }

  const merchant = createMerchant(sites[places.findIndex(place => place.kind === "shop")], assets, materials);
  let opened = null, begun = false;
  return {
    group, center,
    update({ zone, hero = null, staged, time, yaw, focus, pixels, hazardTime = time, eventStates = zone?.eventStates }) {
      merchant.update(time, hero, zone);
      for (const hazard of hazards) hazard.userData.update(hazardTime);
      abyss.position.set(focus.x, 0, focus.z);
      if (mist) mist.position.set(focus.x, 0.55, focus.z);
      if (drift) drift.userData.pixels.value = pixels * 0.5;
      if (flames.userData.scale) flames.userData.scale.value = pixels;
      let lit = null;
      const away = ({ x, z }) => Math.hypot(x - focus.x, z - focus.z), left = (zone?.offers ?? []).filter(({ closed }) => !closed);
      const light = (distance, position, color) => { if (distance < (lit?.distance ?? 26)) lit = { distance, position, color }; };
      sites.forEach((site, i) => {
        const { id, kind } = places[i], distance = away(site.position), full = left.some((offer) => offer.id === (kind === "treasure" ? id : `reward:${id}`));
        const state = kind === "treasure" ? (zone && !full ? "used" : undefined) : eventStates?.[id];
        site.userData.update(time, { state, full, trial: zone?.trials?.[id], away: zone ? distance : Infinity });
        for (const { userData } of site.userData.flames) if (userData.scale) userData.scale.value = pixels;
        if (state !== "used" || full) light(distance, site.userData.lamp, site.userData.color);
      });
      // What a chest holds is drawn in it.
      const [dropped] = left.filter(({ kind, event, x, z }) => (kind === "elite" || kind === "event") && !event && !sites.some(({ position }, i) => places[i].kind === "ambush" && position.x === x && position.z === z)).sort((a, b) => away(a) - away(b));
      spoils.visible = Boolean(dropped);
      if (dropped) {
        spoils.position.set(dropped.x, 0, dropped.z);
        light(away(dropped), spoils.position, "#ffb347");
      }
      // The portal waits until the guardian has fallen on screen, then opens from the ground up.
      const open = Boolean(zone?.bossDefeated) && !staged;
      opened = !open ? null : opened ?? (begun ? time : -Infinity);
      begun = true;
      portal.visible = open;
      if (portal.visible) {
        const grown = 1 - (1 - Math.min(1, (time - opened) / 0.9)) ** 3;
        portal.scale.set(0.3 + 0.7 * grown, Math.max(0.01, grown), 0.3 + 0.7 * grown);
        portal.userData.update(yaw, hero ?? focus);
        if (Math.hypot(center.x - focus.x, center.z - focus.z) < 26) lit = { position: portal.position, color: "#8db4bd" };
      }
      return lit;
    },
    dispose() {
      merchant.dispose();
      group.removeFromParent();
      for (const resource of owned) resource.dispose();
    },
  };
}
