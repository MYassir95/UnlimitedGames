/**
 * Stand-ins, in the shape OVERHAUL.md agrees, for class skills this branch of Ember Vault does not have yet, so the
 * screens that show them can be seen and driven. They fill only what is missing: once every class has its own, nothing
 * here runs, and this file and `standIns` in shot.mjs can go.
 */
export async function installFixtures() {
  const { SKILLS } = await import(new URL('./sim/skills.mjs', document.baseURI));
  let world;
  const skill = (id, name, cost, cooldown, description) => ({ id, name, cost, cooldown, description, icon: id, cast: 0.2, cancelOnDodge: true,
    land(current) { world = current; for (const { id: targetId } of world.enemies.filter((enemy) => Math.hypot(enemy.x - world.hero.x, enemy.z - world.hero.z) < 4)) world.hit({ targetId, attackerId: 'hero', amount: world.stats.damage * 2 }); } });
  const kits = {
    warden: {
      skill1: skill('shield-bash', 'Shield Bash', 20, 4, 'Rush forward and stagger whoever is in the way.'),
      skill2: skill('earthsplitter', 'Earthsplitter', 35, 8, 'Split the ground in a line. Whoever stands on it is slowed.'),
      ultimate: skill('last-bastion', 'Last Bastion', 100, 12, 'Plant the shield. Blows that would land on you strike back.'),
    },
    arcanist: {
      skill1: skill('ember-spear', 'Ember Spear', 25, 3, 'A lance of fire that passes through everyone in a line.'),
      skill2: skill('frost-ring', 'Frost Ring', 30, 7, 'Root everything close to you, then step away.'),
      ultimate: skill('starfall', 'Starfall', 100, 14, 'Call down fire where the pointer rests. Three strikes, wider each time.'),
    },
    ranger: {
      skill1: skill('piercing-shot', 'Piercing Shot', 20, 3, 'One heavy arrow. It gains damage with distance.'),
      skill2: skill('snare', 'Snare', 25, 6, 'Leave a trap that holds the first to step on it.'),
      ultimate: skill('arrow-storm', 'Arrow Storm', 100, 12, 'Arrows rain on the ground you mark for four seconds.'),
    },
  };
  for (const [classId, kit] of Object.entries(kits)) for (const [slot, entry] of Object.entries(kit)) if (!SKILLS[classId][slot]?.land) SKILLS[classId][slot] = entry;

  /** The rules announce refusals once skills are in. Until then this says what they would. */
  const refuse = (slot, reason) => world?.skills.table[slot].cast === 0.2 && world.bus.emit('vault:skill:refused', { slot, skill: world.skills.table[slot].id, reason,
    cost: world.skills.table[slot].cost, focus: world.hero.focus, cooldown: world.skills.cooldowns[slot] ?? 0 });
  window.vaultFixtures = { refuse };
}
