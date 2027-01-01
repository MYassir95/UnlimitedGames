/** Compare the shortest specialization paths in isolation, without gear or permanent upgrades. */
import { BOSSES, CLASSES } from "../data.mjs";
import { runTreeFor } from "../rules.mjs";
import { careless, fight, isLegal, plain } from "./builds.mjs";

const patterns = [() => false, ...careless(2), () => true];
console.log("Class / subclass / guardian / wins out of four / mean guardian health removed");
for (const hero of CLASSES) {
  for (const subclass of [true, "alternate"]) {
    const tree = runTreeFor(hero.id, subclass);
    const keystone = tree.find((node) => node.subclass === subclass);
    const nodes = [];
    function learn(node) {
      if (nodes.includes(node.id)) return;
      for (const id of node.requires) learn(tree.find((entry) => entry.id === id));
      nodes.push(node.id);
    }
    learn(keystone);
    const build = { ...plain(hero.id), subclass, nodes };
    const name = subclass === true ? hero.subclass : hero.alternate.name;
    for (const [index, boss] of BOSSES.entries()) {
      const floor = index + 1;
      if (!isLegal(build, floor)) throw new Error(`Invalid ${name} build on floor ${floor}`);
      const trials = patterns.map((answers) => fight(build, floor, { answers }));
      const wins = trials.filter(({ won }) => won).length;
      const damage = trials.reduce((sum, trial) => sum + trial.dealt, 0) / trials.length;
      console.log(hero.name, name, boss.name, wins, Math.round(damage * 100) + "%");
    }
  }
}
