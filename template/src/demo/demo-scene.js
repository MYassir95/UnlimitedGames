import { createCamera, drawProceduralBox } from "../graphics/index.js";
import { clampAABB3D, intersectsAABB3D } from "../physics/index.js";
import { createDemoLevel, updateHud } from "../design/index.js";
import { getPlayerMovement } from "../gameplay/index.js";

export function createDemoScene({ bus, input, renderer, score, rules, particles, screenShake, config, speed, hud }) {
  const camera = createCamera();
  const player = {
    x: -5,
    y: 0,
    z: -3,
    width: config.playerSize,
    height: config.playerSize * 1.6,
    depth: config.playerSize,
  };
  const bounds = { x: -9, y: -0.2, z: -9, width: 18, height: 3, depth: 18 };
  let target = createDemoLevel(config.targetSize).target;
  const targetSpawns = [[-3, 3], [3.5, 1.5], [5, -4], [-4, -5]];
  let targetSpawnIndex = 0;
  let touchingTarget = false;
  let won = false;

  const unbindWin = bus.on("game:win", () => { won = true; });

  return {
    enter() {
      camera.follow({ x: player.x, y: player.y + 0.55, z: player.z });
    },
    update(deltaSeconds) {
      camera.yaw += input.pointer.deltaX * 0.004;
      camera.pitch = Math.max(-0.05, Math.min(1.05, camera.pitch + input.pointer.deltaY * 0.003));

      const movement = getPlayerMovement(input, camera.yaw);
      const previousX = player.x;
      const previousZ = player.z;
      player.x += movement.x * speed * deltaSeconds;
      player.z += movement.z * speed * deltaSeconds;
      const bounded = clampAABB3D(player, bounds);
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

      const overlaps = intersectsAABB3D(player, target);
      if (overlaps && !touchingTarget) {
        bus.emit("game:collision", {
          x: player.x + player.width / 2,
          y: player.y + player.height / 2,
          z: player.z + player.depth / 2,
          source: "target",
          points: 1,
          color: config.targetColor,
        });
        bus.emit("vfx:shake", { magnitude: 0.12, duration: 0.16 });
        targetSpawnIndex = (targetSpawnIndex + 1) % targetSpawns.length;
        const [x, z] = targetSpawns[targetSpawnIndex];
        target = { ...target, x, z };
      }
      touchingTarget = overlaps;
      if (won && input.wasPressed(" ")) {
        won = false;
        score.reset();
        rules.reset();
      }

      screenShake.update(deltaSeconds);
      camera.follow({
        x: player.x + player.width / 2 + screenShake.offset.x,
        y: player.y + 0.55 + screenShake.offset.y,
        z: player.z + player.depth / 2 + screenShake.offset.z,
      });
      particles.update(deltaSeconds);
      input.endFrame();
    },
    render() {
      renderer.beginFrame(config.background, camera);
      drawProceduralBox(renderer, { x: 0, y: -0.2, z: 0, width: 18, height: 0.2, depth: 18 }, "#334155");
      drawProceduralBox(renderer, {
        x: target.x + target.width / 2,
        y: target.y + target.height / 2,
        z: target.z + target.depth / 2,
        width: target.width,
        height: target.height,
        depth: target.depth,
      }, config.targetColor);
      drawProceduralBox(renderer, {
        x: player.x + player.width / 2,
        y: player.y + player.height / 2,
        z: player.z + player.depth / 2,
        width: player.width,
        height: player.height,
        depth: player.depth,
      }, "#60a5fa");
      particles.render(renderer);
      updateHud(hud, {
        score: score.score,
        title: won ? "You win! Press Space to play again" : "Find the target",
      });
    },
    exit() {
      unbindWin();
    },
  };
}
