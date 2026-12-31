import { SKILLS } from "../sim/skills.mjs";

/**
 * What the interface asks for that the classes do not all have yet. A class without skills simply shows none, and one
 * that brings its own needs nothing changed here.
 * `secondary` is on right click, where the Warden has the shield.
 */
export const SLOTS = ["secondary", "skill1", "skill2", "ultimate"];

/** A class's skills in slot order, before a run and without a world. */
export const skillsOf = (classId) => SLOTS.flatMap((slot) => SKILLS[classId]?.[slot]?.land ? [{ slot, ...SKILLS[classId][slot] }] : []);
