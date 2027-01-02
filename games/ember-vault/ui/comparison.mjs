import { CLASSES, ITEMS, RELICS, RUN_TREE } from "../data.mjs";
import { describeWhole } from "../describe.mjs";

const sources = [...ITEMS, ...RUN_TREE, ...RELICS];
const names = new Map([...sources, ...CLASSES].map(({ id, name }) => [id, name]));
const pairings = sources.flatMap((source) =>
  (source.synergies ?? []).map((synergy) => ({ source, synergy })));

export function synergyChanges(before, after) {
  const gained = [], lost = [];
  for (const { source, synergy } of pairings) {
    const had = before.entries.includes(synergy), has = after.entries.includes(synergy);
    if (had === has) continue;
    const descriptions = describeWhole({ classes: source.classes, ...synergy });
    const target = has ? gained : lost;
    target.push(`${source.name} + ${names.get(synergy.with) ?? synergy.with}: ${descriptions.join(" ")}`);
  }
  return { gained, lost };
}
