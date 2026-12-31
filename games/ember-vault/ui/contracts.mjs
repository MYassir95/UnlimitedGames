import { CLASSES } from "../data.mjs";
import { SKILLS } from "../sim/skills.mjs";

/**
 * What the interface asks for that the classes do not all have yet. A class without skills simply shows none, and one
 * that brings its own needs nothing changed here.
 * `secondary` is on right click, where the Warden has the shield.
 */
export const SLOTS = ["secondary", "skill1", "skill2", "ultimate"];

/** A class's skills in slot order, before a run and without a world. */
export const skillsOf = (classId) => SLOTS.flatMap((slot) => SKILLS[classId]?.[slot]?.land ? [{ slot, ...SKILLS[classId][slot] }] : []);

const SHIELD = { slot: "block", name: "Shield", shape: "shield", description: "Hold it up to stop blows from the front. Raised just as one falls, it leaves the enemy open to a counter." };
/** Everything a class can do besides its attack and its dodge. The Warden's shield is no skill: it costs no Focus. */
export const abilitiesOf = (classId) => [...(CLASSES.find(({ id }) => id === classId)?.shield ? [SHIELD] : []), ...skillsOf(classId)];
