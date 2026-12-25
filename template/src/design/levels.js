export function createDemoLevel(targetSize = 0.9) {
  return {
    target: {
      x: -3.5 - targetSize / 2,
      y: 0,
      z: 1.5 - targetSize / 2,
      width: targetSize,
      height: targetSize,
      depth: targetSize,
    },
  };
}
