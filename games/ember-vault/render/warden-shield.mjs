import { Matrix4, Quaternion, Vector3 } from "../vendor/three/three.module.js";

/**
 * The grip socket follows the palm, which turns inward to take the sword
 * in both hands. The shield is strapped further up the arm. Fit it after
 * blending so the old sword, roll and fall clips stay usable.
 */
export function createShieldFit({ named, place, facing, aim, turn }) {
  const centre = new Vector3(), wrist = new Vector3(), chest = new Vector3(), left = new Vector3();
  const arm = new Vector3(), outward = new Vector3();
  const normal = new Vector3(), up = new Vector3(), across = new Vector3(), q = new Quaternion(), basis = new Matrix4();
  return () => {
    place(named.lowerarm_l, centre).lerp(place(named.hand_l, wrist), 0.62);
    place(named.spine_03, chest);
    place(named.upperarm_l, left).sub(place(named.upperarm_r, across)).normalize();
    // Open the left elbow when it sweeps back against the cloak, or
    // drops beside a bent knee during the recovery.
    const gap = centre.x - chest.x + Math.max(0, centre.z - chest.z - 0.14);
    const free = Math.max(0, Math.min(1, (wrist.distanceTo(place(named.weapon, outward)) - 0.16) * 7));
    const ready = Math.max(0, Math.min(1, (chest.y - centre.y) * 6, (chest.y - 1) * 6));
    if ((gap < 0.38 || ready > 0) && free > 0) {
      place(named.upperarm_l, outward);
      arm.subVectors(centre, outward).normalize();
      outward.copy(arm);
      outward.x += free * Math.max(0, Math.min(1.25, (0.38 - gap) * 4));
      outward.z += ready * free * 0.68;
      turn(named.upperarm_l, q.setFromUnitVectors(arm, outward.normalize()));
      place(named.lowerarm_l, centre).lerp(place(named.hand_l, wrist), 0.62);
    }
    centre.lerp(wrist, -0.95 * (1 - free));
    arm.subVectors(wrist, centre).normalize();
    normal.subVectors(centre, chest);
    const driving = Math.max(0, Math.min(1, (normal.z - 0.45) * 5));
    normal.y *= 0.08;
    normal.addScaledVector(left, 0.36);
    normal.x += 0.36 - 0.34 * driving + 1.1 * (1 - free);
    normal.z += 0.24 + 0.54 * ready;
    normal.normalize();
    // Tip the top edge back slightly. Keep the point above the ground
    // through the roll and let the shield settle flat on the fallen arm.
    normal.y += 0.12 + 1.5 * (1 - Math.min(1, centre.y / 0.48)) ** 2;
    normal.addScaledVector(arm, -(0.75 - driving * 0.65) * normal.dot(arm)).normalize();
    centre.addScaledVector(normal, 0.063 + driving * 0.045);
    // The blade can sweep across the guard in a blend into a fall or
    // out of a bash. Roll the wrist to pass the near edge of the shield.
    const blade = arm.set(0, 1, 0).applyQuaternion(facing(named.weapon, q));
    outward.copy(centre).addScaledVector(normal, 0.17).sub(place(named.weapon, across));
    const along = Math.max(0, Math.min(1, outward.dot(blade)));
    const clearance = left.copy(outward).addScaledVector(blade, -along).length();
    if (clearance < 0.51 && blade.x > 0 && free > 0) {
      const turnAway = Math.min(0.65, (0.51 - clearance) * 2.8) * Math.min(1, blade.x * 3) * free;
      turn(named.hand_r, q.setFromAxisAngle(up.set(0, 1, 0), -turnAway));
    }
    across.set(0, 1, 0).cross(normal).normalize();
    up.crossVectors(normal, across);
    named.bow.position.subVectors(centre, wrist).applyQuaternion(facing(named.hand_l, q).invert());
    aim(named.bow, q.setFromRotationMatrix(basis.makeBasis(normal.negate(), up, across)));
  };
}
