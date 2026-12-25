import { createCamera, drawProceduralBox } from "../graphics/index.js";
import { clampAABB3D, intersectsAABB3D } from "../physics/index.js";
import { createLevelLoader, updateHud } from "../design/index.js";
import { createHazard, createPickup, getPlayerMovement } from "../gameplay/index.js";

const HAZARD_ID = "demo-hazard";

export function createDemoScene({
  bus,
  input,
  renderer,
  score,
  lives,
  screenShake,
  config,
  getSpeed,
  hud,
  levelLoader = createLevelLoader(),
  onPause = () => {},
  onRoundStart = () => {},
  onLevelChange = () => {},
  rendererMode = "3d",
}) {
  const camera = createCamera({ distance: 13, yaw: rendererMode === "2d" ? Math.PI : undefined });
  const player = { x: 0, y: 0, z: 0, width: config.playerSize, height: config.playerSize * 1.6, depth: config.playerSize };
  let level = levelLoader.load(levelLoader.list()[0].id);
  let target = { ...level.target };
  let hazard = null;
  let pickup = null;
  let pickupId = 0;
  let currentPickupId = null;
  let targetSpawnIndex = 0;
  let touchingTarget = false;
  let touchingHazard = false;

  function setTarget(nextTarget) {
    pickup?.dispose();
    target = { ...nextTarget };
    currentPickupId = `target-${pickupId++}`;
    pickup = createPickup(bus, { id: currentPickupId, points: 1 });
  }

  function resetLevel(levelId) {
    level = levelLoader.load(levelId);
    renderer.setWorldBounds?.(level.bounds);
    Object.assign(player, level.playerSpawn, {
      width: config.playerSize,
      height: config.playerSize * 1.6,
      depth: config.playerSize,
    });
    targetSpawnIndex = 0;
    touchingTarget = false;
    touchingHazard = false;
    setTarget(level.target);
    hazard = {
      x: level.bounds.x + level.bounds.width / 2 - 0.6,
      y: 0,
      z: level.bounds.z + level.bounds.depth / 2 - 0.6,
      width: 1.2,
      height: 1.2,
      depth: 1.2,
    };
    camera.follow({ x: player.x + player.width / 2, y: player.y + 0.55, z: player.z + player.depth / 2 });
    onRoundStart();
    onLevelChange(levelLoader.list().findIndex(({ id }) => id === levelId));
  }

  const hazardSystem = createHazard(bus, { id: HAZARD_ID, damage: 1 });

  return {
    enter(context = {}) {
      if (context.levelId && context.reset) resetLevel(context.levelId);
      else if (!pickup) resetLevel(context.levelId ?? level.id);
      if (context.reset) bus.emit("vfx:fade", { from: 1, to: 0, duration: 0.3, color: "#0f172a" });
    },
    update(deltaSeconds) {
      if (input.wasActionPressed("pause") || input.wasPressed("Escape") || input.wasPressed("p")) {
        onPause();
        input.endFrame();
        return;
      }

      if (rendererMode === "3d") {
        camera.yaw += input.pointer.deltaX * 0.004;
        camera.pitch = Math.max(-0.05, Math.min(1.05, camera.pitch + input.pointer.deltaY * 0.003));
      }

      const movement = getPlayerMovement(input, camera.yaw);
      const previousX = player.x;
      const previousZ = player.z;
      const speed = getSpeed();
      player.x += movement.x * speed * deltaSeconds;
      player.z += movement.z * speed * deltaSeconds;
      const bounded = clampAABB3D(player, level.bounds);
      Object.assign(player, bounded.box);
      if ((bounded.hitX && player.x !== previousX) || (bounded.hitZ && player.z !== previousZ)) {
        bus.emit("game:collision", {
          x: player.x + player.width / 2,
          y: player.y + player.height / 2,
          z: player.z + player.depth / 2,
          source: "wall",
          points: 0,
          color: "#60a5fa",
        });
      }

      const targetOverlaps = intersectsAABB3D(player, target);
      if (targetOverlaps && !touchingTarget) {
        bus.emit("game:collision", {
          x: player.x + player.width / 2,
          y: player.y + player.height / 2,
          z: player.z + player.depth / 2,
          source: "target",
          entityId: currentPickupId,
          points: 0,
          color: config.targetColor,
        });
        bus.emit("vfx:shake", { magnitude: 0.12, duration: 0.16 });
        if (level.targetSpawns.length > 0) {
          const spawn = level.targetSpawns[targetSpawnIndex % level.targetSpawns.length];
          targetSpawnIndex += 1;
          setTarget({
            ...target,
            x: spawn.x,
            z: spawn.z,
          });
          touchingTarget = false;
        } else {
          touchingTarget = true;
        }
      } else {
        touchingTarget = targetOverlaps;
      }

      const hazardOverlaps = intersectsAABB3D(player, hazard);
      if (hazardOverlaps && !touchingHazard) {
        bus.emit("game:collision", {
          x: player.x + player.width / 2,
          y: player.y + player.height / 2,
          z: player.z + player.depth / 2,
          source: "hazard",
          entityId: HAZARD_ID,
          points: 0,
          color: "#fb7185",
        });
      }
      touchingHazard = hazardOverlaps;

      screenShake.update(deltaSeconds);
      camera.follow({
        x: player.x + player.width / 2 + screenShake.offset.x,
        y: player.y + 0.55 + screenShake.offset.y,
        z: player.z + player.depth / 2 + screenShake.offset.z,
      });
      input.endFrame();
    },
    render() {
      renderer.beginFrame(config.background, camera);
      drawProceduralBox(renderer, {
        x: level.bounds.x + level.bounds.width / 2,
        y: level.bounds.y,
        z: level.bounds.z + level.bounds.depth / 2,
        width: level.bounds.width,
        height: 0.2,
        depth: level.bounds.depth,
      }, "#334155");
      drawProceduralBox(renderer, {
        x: target.x + target.width / 2,
        y: target.y + target.height / 2,
        z: target.z + target.depth / 2,
        width: target.width,
        height: target.height,
        depth: target.depth,
      }, config.targetColor);
      drawProceduralBox(renderer, {
        x: hazard.x + hazard.width / 2,
        y: hazard.y + hazard.height / 2,
        z: hazard.z + hazard.depth / 2,
        width: hazard.width,
        height: hazard.height,
        depth: hazard.depth,
      }, "#fb7185");
      drawProceduralBox(renderer, {
        x: player.x + player.width / 2,
        y: player.y + player.height / 2,
        z: player.z + player.depth / 2,
        width: player.width,
        height: player.height,
        depth: player.depth,
      }, "#60a5fa");
      updateHud(hud, {
        score: score.score,
        lives: lives?.lives,
        title: level.title,
        message: rendererMode === "3d"
          ? "WASD / arrows to move · mouse to orbit · Escape to pause"
          : "WASD / arrows to move · Escape to pause",
        overlay: "Avoid the red hazard · collect the green target",
      });
    },
    dispose() {
      pickup?.dispose();
      hazardSystem.dispose();
    },
  };
}
