/**
 * Stand-ins, in the shapes OVERHAUL.md agrees, for skills and offers this branch of Ember Vault does not have yet, so the
 * screens that show them can be seen and driven. They fill only what is missing: once the game has its own, nothing
 * here runs, and this file and `installFixtures` in `page.open` can go.
 */
export async function installFixtures() {
  const [{ SKILLS }, { contracts }] = await Promise.all(['./sim/skills.mjs', './ui/contracts.mjs'].map((file) => import(new URL(file, document.baseURI))));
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

  const entry = (id, name, rarity, lines, synergies = []) => ({ id, name, rarity, kind: 'item', icon: id, lines, synergies });
  const chest = { id: 'chest', kind: 'treasure', title: 'Treasure', mode: 'pick', choices: [
    entry('kindling-band', 'Kindling Band', 'common', ['Every fourth hit burns that enemy for 30% of your damage each second for 3 s.'], [{ text: 'With Cinder Heart, burning enemies burst when they fall.', active: true }]),
    entry('hollow-bell', 'Hollow Bell', 'rare', ['Dodging through an attack rings out: enemies within 4 m take 40 stagger.', 'At most once every 3 s.'], [{ text: 'Staggered enemies take 25% more from Shield Bash.', active: false }]),
    entry('thorn-mail', 'Thorn Mail', 'uncommon', ['When a blow strikes you, shards fly at the nearest three enemies.']),
  ].map((choice) => ({ id: choice.id, entry: choice, price: 0, affordable: true, taken: false })) };
  const trader = { id: 'trader', kind: 'shop', title: 'Trader', mode: 'buy', choices: [
    [entry('red-flask', 'Red Flask', 'common', ['Recover 30 health when you kill an enemy, at most once every 8 s.']), 8],
    [entry('split-string', 'Split String', 'uncommon', ['Up to 2 more shots fly from your target at the nearest enemies.'], [{ text: 'Shots from a marked enemy burn.', active: false }]), 14],
    [entry('last-ember', 'Last Ember', 'rare', ['A blow that would end you leaves you at 1 health and slows everything within 6 m.', 'Once in each zone.']), 30],
    [entry('grave-coin', 'Grave Coin', 'common', ['Deal 1% more damage for every 5 gold you carry.']), 6],
  ].map(([choice, price]) => ({ id: choice.id, entry: choice, price, taken: false })) };
  const real = contracts.offers.bind(contracts), describe = contracts.describe.bind(contracts), take = contracts.takeOffer.bind(contracts);
  let shown = null;
  contracts.describe = (thing, options) => thing.lines ? thing : describe(thing, options);
  contracts.offers = (session) => {
    if (session.offers || !shown) return real(session);
    return [{ ...shown, choices: shown.choices.map((choice) => ({ ...choice, affordable: session.world.hero.gold >= choice.price })) }];
  };
  contracts.takeOffer = (session, offerId, choiceId) => {
    if (session.offers || !shown) return take(session, offerId, choiceId);
    const choice = shown.choices.find(({ id }) => id === choiceId);
    session.world.hero.gold -= choice.price;
    choice.taken = true;
    if (shown.mode === 'pick') shown = null;
    return true;
  };
  /** The rules announce refusals once skills are in. Until then this says what they would. */
  const refuse = (slot, reason) => world?.skills.table[slot].cast === 0.2 && world.bus.emit('vault:skill:refused', { slot, skill: world.skills.table[slot].id, reason,
    cost: world.skills.table[slot].cost, focus: world.hero.focus, cooldown: world.skills.cooldowns[slot] ?? 0 });
  window.vaultFixtures = { refuse, offer(kind) { shown = structuredClone(kind === 'shop' ? trader : kind ? chest : null); } };
}
