import { prepare } from './ember.mjs';

const fights = {
  'arrow-line': [['archer', -3, 7], ['husk', 2, 4], ['husk', -1, 4]],
  'shield-wall': [['acolyte', -2, 6], ['bulwark', 1, 3.2], ['husk', -3, 3]],
  block: [['bulwark', 0.6, 1.6]],
  pounce: [['stalker', 4.5, -2.5], ['acolyte', -2, 5]],
  basket: [['bearer', 1, 2.4], ['bulwark', -1, 3], ['stalker', -4, 4]],
  elite: [['elite', 0.9, 1.5]],
};

/** Screens before a run, then states of the interface during and after one. */
export const homeMoments = ['settings', 'sanctuary', 'permanent-tree'];
export const runMoments = ['lesson', 'trap-warning', 'trap', 'altar', 'shrine', 'sealed', 'ambush', 'opened', 'asleep', 'champion', 'pause', 'equipment', 'learnt', 'chest', 'offer', 'merchant', 'trader', 'spoils', 'cooldown', 'refused', 'ready', 'warded', 'silenced', 'low-health', 'death', 'victory'];

runMoments.push(...Object.keys(fights), 'second-phase');

/** A floor holds one or two of the three events. These need theirs. */
const EVENT_OF = { shrine: 'shrine', sealed: 'ambush', ambush: 'ambush', asleep: 'champion', champion: 'champion', altar: 'shrine', opened: 'ambush' };

/** Beside what stands there, on the side the camera looks from. */
const before = ({ x, z }) => ({ x: x - 1.2, z: z - 2.1 });

const nearest = ({ player, zone }) => zone.enemies.filter((e) => e.hp > 0)
  .sort((a, b) => Math.hypot(a.x - player.x, a.z - player.z) - Math.hypot(b.x - player.x, b.z - player.z))[0];

const besideEnemy = (data, rest) => {
  const { x, z } = nearest(data);
  Object.assign(data.player, { x, z: z - 1.4, ...rest });
};

/** Each changes a copy of the starting checkpoint. `spots` are points of the saved floor. */
const STAGES = {
  'second-phase'({ player, zone }, { arena }) {
    Object.assign(player, { x: arena.x, z: arena.z - 1.5 });
    Object.assign(zone.boss, { hp: zone.boss.maxHp / 2 + 1, timer: 1 });
    zone.arenaLocked = true;
  },
  /** Near enough for the first enemy to matter, and too far for its blow. */
  lesson(data) {
    const { x, z } = nearest(data);
    Object.assign(data.player, { x, z: z - 5 });
  },
  'trap-warning': ({ player }, { trap }) => Object.assign(player, trap),
  trap: ({ player }, { trap }) => Object.assign(player, trap),
  /** Three oaths, the wordiest among them. */
  shrine({ player, zone }, { events }) {
    Object.assign(player, before(events.shrine), { hp: player.hp * 0.7 });
    zone.offers.find(({ event }) => event).choices = ['oath:duel', 'oath:flesh', 'oath:glass'].map((id) => ({ id, price: 0, taken: false }));
  },
  sealed: ({ player }, { events }) => Object.assign(player, before(events.ambush)),
  ambush: ({ player }, { events }) => Object.assign(player, before(events.ambush)),
  /** Its guards dead, the chest stands open. */
  opened({ player, zone }, { events }) {
    Object.assign(player, before(events.ambush));
    Object.assign(zone.eventStates, Object.fromEntries(zone.offers.length ? [[events.ids.ambush, 'used']] : []));
    zone.offers.push({ id: `reward:${events.ids.ambush}`, kind: 'event', title: 'The sealed chest', ...events.ambush, closed: false, choices: [{ id: 'bell', price: 0, taken: false }] });
  },
  altar: ({ player }, { events }) => Object.assign(player, before(events.shrine)),
  asleep: ({ player }, { events: { champion } }) => Object.assign(player, { x: champion.x, z: champion.z - 7.6 }),
  champion: ({ player }, { events: { champion } }) => Object.assign(player, { x: champion.x, z: champion.z - 2.4 }),
  equipment({ player }) {
    player.equipment = { weapon: 'cinder', offhand: 'ward', chest: 'surcoat', boots: 'boots', amulet: 'coal' };
    player.items = [...Object.values(player.equipment), 'gallows'];
  },
  pause: ({ player }) => Object.assign(player, { gold: 26, points: 2, oaths: ['oath:duel'] }),
  /** A tree with something learnt, something within reach and something out of it. */
  learnt: ({ player }) => Object.assign(player, { points: 2, nodes: ['force', 'spark', 'fury', 'kindling'] }),
  /** The wordiest cards there are, one of them with a pairing at work: if these fit, all do. */
  offer({ player, zone }, { treasure }) {
    Object.assign(player, before(treasure), { items: ['coal'] });
    zone.offers.find(({ kind }) => kind === 'treasure').choices = ['heart', 'bloodstone', 'bell'].map((id) => ({ id, price: 0, taken: false }));
  },
  chest: ({ player }, { treasure }) => Object.assign(player, before(treasure)),
  merchant: ({ player }, { shop }) => Object.assign(player, before(shop), { gold: 60 }),
  trader: ({ player }, { shop }) => Object.assign(player, before(shop), { gold: 60 }),
  /** What an elite left, with nobody around it any more. */
  spoils({ player, zone }) {
    const elite = zone.enemies.find((enemy) => enemy.elite && !enemy.event), { x, z } = elite;
    zone.enemies = zone.enemies.filter((enemy) => Math.hypot(enemy.x - x, enemy.z - z) > 14);
    zone.offers.push({ id: `spoils:${elite.id}`, kind: 'elite', x, z, closed: false, choices: [{ id: 'bell', price: 0, taken: false }] });
    Object.assign(player, before({ x, z }));
  },
  cooldown: ({ player }) => Object.assign(player, { focus: 100 }),
  refused: ({ player }) => Object.assign(player, { focus: 100 }),
  ready: ({ player }) => Object.assign(player, { focus: 100 }),
  warded: (data) => besideEnemy(data, { gold: 60, items: ['ward', 'aegis', 'dagger', 'gallows'] }),
  silenced: (data) => besideEnemy(data, { items: ['gallows', 'surcoat', 'boots'] }),
  'low-health': ({ player }) => Object.assign(player, { hp: player.hp * 0.2, focus: 45 }),
  death(data) {
    const { x, z } = nearest(data);
    Object.assign(data.player, { hp: 1, x, z: z - 1.2 });
  },
  victory({ player, zone }, { arena }) {
    zone.boss.hp = 0;
    zone.bossDefeated = true;
    Object.assign(player, arena);
  },
};

export function stageInterface(saved, moment, spots) {
  const run = structuredClone(saved);
  if (fights[moment]) {
    // Isolate a formation on level ground. Keep its saved stats, poses and real attacks.
    const { zone, player } = run.data;
    Object.assign(player, { x: spots.arena.x + 4, z: spots.arena.z - 3 });
    zone.bossDefeated = true;
    zone.boss.hp = 0;
    const pool = zone.enemies.filter((enemy) => !enemy.event);
    zone.enemies = fights[moment].map(([kind, dx, dz], i) => {
      const at = pool.findIndex((e) => e.kind === kind);
      if (at < 0) throw new Error(`No ${kind} on this floor. Try --floor ${{ archer: 1, husk: 1, acolyte: 2, bulwark: 2, stalker: 3, bearer: 3 }[kind]}.`);
      return { ...pool.splice(at, 1)[0], x: player.x + dx, z: player.z + dz, timer: i ? 4 : 0.7 };
    });
  } else STAGES[moment](run.data, spots);
  // One floor is enough to see how a finished run is told.
  if (moment === 'victory') run.maxFloors = run.floor;
  if (['warded', 'silenced', 'offer'].includes(moment)) delete run.data.player.equipment;
  return run;
}

/** Runs in the page, which builds the saved floor with the game's own generator. */
export async function floorSpots({ seed, floor, data }) {
  const load = (file) => import(new URL(file, document.baseURI));
  const [{ floorForRun }, { blocked, worldAt }] = await Promise.all([load('./session.mjs'), load('./zone.mjs')]);
  const built = floorForRun({ seed: `${seed}:floor:${floor}`, floor }, data);
  // Beside the first trap, close enough to see it well.
  const [cell] = built.hazards ?? [], beside = cell && [[0, 2], [0, -2], [2, 0], [-2, 0]].map(([x, y]) => ({ x: cell.cells[0].x + x, y: cell.cells[0].y + y }))
    .find(({ x, y }) => !blocked(built, x, y));
  const events = Object.fromEntries((built.events ?? []).map(({ kind, cell: at }) => [kind, worldAt(at)]));
  events.ids = Object.fromEntries((built.events ?? []).map(({ kind, id }) => [kind, id]));
  return { events, trap: beside && worldAt(beside), treasure: worldAt(built.treasure), shop: worldAt(built.shop), arena: worldAt(built.arena.center) };
}

const screen = (page, name) => page.wait(`the ${name} screen`, () => page.evaluate((want) => document.querySelector('#overlay').dataset.screen === want, name));
/** The veil over an arrival takes no keys, so this presses until the offer opens. */
const openOffer = (page) => page.wait('the offer screen', async () => {
  if (await page.evaluate(() => document.querySelector('#overlay').dataset.screen === 'offer')) return true;
  await page.press('KeyG');
  return false;
});
/** Casts through the hook, then lets `after` seconds pass, so the picture is the same on any machine. */
const cast = (page, skill, after) => page.evaluate((slot, seconds) => {
  window.vaultTest.advance(1 / 60, { skill: slot });
  window.vaultTest.advance(seconds);
}, skill, after);

/** Runs in the page. Fights by the real rules, one step at a time, until a dodge or a blow has brought the state about. */
function fightUntil(state) {
  const hook = window.vaultTest;
  for (let n = 0; n < 1200; n++) {
    const { hero, enemies } = hook.snapshot();
    if (hero.bonuses[state]) { hook.advance(0.25); return true; }
    const due = state === 'ward' && enemies.some(({ attack }) => attack?.windup > 0 && attack.windup <= 0.1);
    hook.advance(1 / 60, { dodge: due });
  }
  return false;
}
/** Runs in the page, until the first trap is in this phase and well under way. */
function awaitTrap(phase) {
  const hook = window.vaultTest;
  for (let n = 0; n < 1200; n++) {
    const [trap] = hook.snapshot().hazards;
    if (trap?.phase === phase && trap.progress > (phase === 'warn' ? 0.7 : 0.12)) return true;
    hook.advance(1 / 60);
  }
  return false;
}
const trap = async (page, phase) => { if (!await page.evaluate(awaitTrap, phase)) throw new Error(`No trap was ever in its "${phase}" phase`); };
const fight = async (page, state) => { if (!await page.evaluate(fightUntil, state)) throw new Error(`The fight never brought about "${state}"`); };

/** What is done once the staged run goes on. The rest need nothing. */
const ACTIONS = {
  'second-phase': (page) => page.evaluate(() => window.vaultTest.advance(0.7, { aim: { x: 0, z: 1 }, attack: true })),
  block: (page) => page.evaluate(() => window.vaultTest.advance(0.25, { aim: { x: 0.35, z: 0.94 }, attack: true })),
  'trap-warning': (page) => trap(page, 'warn'),
  trap: (page) => trap(page, 'active'),
  async shrine(page) { await page.button(/shrine/i); await openOffer(page); },
  sealed: (page) => page.button(/break the seal/i),
  async ambush(page) {
    await page.button(/break the seal/i);
    await page.press('KeyG');
    await page.wait('the ambush', () => page.evaluate(() => window.vaultTest.snapshot().events.some(({ state }) => state === 'active')));
    await page.evaluate(() => window.vaultTest.advance(0.42));
  },
  champion: (page) => page.evaluate(() => window.vaultTest.advance(0.6)),
  lesson: (page) => page.wait('the lesson', () => page.evaluate(() => Boolean(document.querySelector('.lesson:not([hidden])')))),
  async equipment(page) {
    await page.press('Escape');
    await page.click(/^equipment$/i);
    await page.button(/equip gallows knife/i);
  },
  async pause(page) { await page.press('Escape'); await screen(page, 'menu'); },
  async learnt(page) { await page.press('KeyT'); await screen(page, 'passives'); },
  async offer(page) { await page.button(/treasure|chest/i); await openOffer(page); },
  async trader(page) { await page.button(/trader|merchant|shop/i); await openOffer(page); },
  async cooldown(page) { await cast(page, 'skill1', 0.9); await cast(page, 'skill2', 1.4); },
  async refused(page) {
    await cast(page, 'skill1', 0.9);
    await cast(page, 'skill1', 0.1);
    await page.evaluate(() => window.vaultTest.advance(0.05));
  },
  warded: (page) => fight(page, 'ward'),
  silenced: (page) => fight(page, 'shaken'),
  death: (page) => screen(page, 'recovery'),
  async victory(page) { await page.button(/leave the vault/i); await page.press('KeyG'); await screen(page, 'victory'); },
};

export async function shootHome(page, config, capture) {
  if (config.moments.includes('settings')) {
    await page.click(/\bsettings\b/i);
    await capture(page, config, 'settings');
    await page.click(/\bback\b/i);
  }
  if (config.moments.includes('sanctuary')) {
    await page.click(/enter sanctuary/i);
    await capture(page, config, 'sanctuary');
    await page.click(/^title$/i);
  }
  if (!config.moments.includes('permanent-tree')) return;
  await prepare(page, config.classId);
  await page.click(/permanent tree/i);
  await capture(page, config, 'permanent-tree');
  await page.click(/\bclose\b/i);
  await page.click(/^sanctuary$/i);
  await page.click(/^title$/i);
}

export async function shootRun(page, saved, config, { restore, capture }) {
  const wanted = runMoments.filter((moment) => config.moments.includes(moment));
  if (!wanted.length) return;
  const spots = await page.evaluate(floorSpots, saved);
  for (const moment of wanted) {
    if (EVENT_OF[moment] && !spots.events[EVENT_OF[moment]]) {
      console.log(`  ${moment}: this floor has none, so there is no picture`);
      continue;
    }
    await restore(stageInterface(saved, moment, spots), { hints: moment === 'lesson' });
    if (fights[moment] && moment !== 'block') await page.evaluate(() => {
      const hook = window.vaultTest;
      for (let i = 0; i < 360; i++) {
        const foe = hook.snapshot().enemies[0];
        if (foe.attack?.windup > 0 && foe.attack.windup <= 0.4) return;
        hook.advance(1 / 60, { aim: { x: 0, z: 1 } });
      }
      throw new Error('No warning from the first fighter');
    });
    await ACTIONS[moment]?.(page);
    await capture(page, config, moment);
  }
}
