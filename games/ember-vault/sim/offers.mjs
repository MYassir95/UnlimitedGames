import { ITEMS } from "../data.mjs";
import { ECONOMY } from "../loot-data.mjs";
import { pickItem, suitsBuild } from "../rules.mjs";
import { worldAt } from "../zone.mjs";

/** What the shop asked before prices followed rarity. Runs saved then keep the price they were shown. */
const OLD_SHOP_PRICE = 5, RESTOCKED_PRICE = 20;

export function priceOf(item, floor, factor = 1) {
  return Math.round(ECONOMY.prices[item.rarity] * (1 + ECONOMY.deeper * (floor - 1)) * factor);
}

const pairs = (item, other) => [[item, other], [other, item]].some(([{ synergies = [] }, { id }]) => synergies.some((synergy) => synergy.with === id));
/** Whether an item builds on what is owned: its family has been begun, or it has a synergy with something. */
export const buildsOn = (item, { items, entries }) => items.some(({ family }) => family === item.family) || entries.some((entry) => pairs(item, entry));

/**
 * What the next choice of an offer is drawn from. No family fills an offer, and its last choice sees to it that there is
 * something to go on with and something to start: otherwise the offer is no decision.
 */
function worthOffering(pool, choices, build, left) {
  const chosen = choices.map(({ id }) => ITEMS.find((item) => item.id === id));
  const varied = pool.filter(({ family }) => chosen.filter((item) => item.family === family).length < 2), from = varied.length ? varied : pool;
  if (left > 1 || !choices.length || !build.items.length) return from;
  const going = chosen.filter((item) => buildsOn(item, build)).length;
  const missing = going === 0 ? from.filter((item) => buildsOn(item, build)) : going === chosen.length ? from.filter((item) => !buildsOn(item, build)) : [];
  return missing.length ? missing : from;
}

/**
 * Rolls an offer once, for good: it belongs to the saved zone, so opening the game again cannot change it. It leaves out
 * everything owned, everything already on offer in the zone, and everything this class or build has no use for.
 * `rarer` counts as that many floors further down, and `sure` is a rarity the first choice has while any is left.
 * Returns null when nothing is left to offer.
 */
export function createOffer({ data, build, floor, rng, offers = [], id, kind, point, title, rarer = 0, sure }) {
  const { player, itemPool, classId } = data;
  const gone = new Set([...player.items, ...offers.flatMap(({ choices }) => choices.map((choice) => choice.id))]);
  const pool = ITEMS.filter((item) => itemPool.includes(item.id) && !gone.has(item.id) && suitsBuild(item, { classId, entries: build.entries }));
  const families = build.items.map(({ family }) => family), choices = [];
  const count = build.stats.choices + (kind === "shop" ? build.stats.restock : 0);
  while (pool.length && choices.length < count) {
    const certain = choices.length ? [] : pool.filter(({ rarity }) => rarity === sure);
    const item = pickItem(certain.length ? certain : worthOffering(pool, choices, build, count - choices.length), rng, { floor: floor + rarer, families, luck: build.stats.luck });
    pool.splice(pool.indexOf(item), 1);
    choices.push({ id: item.id, price: kind === "shop" ? priceOf(item, floor, build.stats.prices) : 0, taken: false });
  }
  return choices.length ? { id, kind, ...(title && { title }), x: point.x, z: point.z, closed: false, choices } : null;
}

/** The treasure and the shop of a new zone. */
export function openingOffers(data, floor, build, rng) {
  const offers = [];
  for (const kind of build.stats.noShop ? ["treasure"] : ["treasure", "shop"]) {
    const offer = createOffer({ data, build, floor: floor.floor, rng, offers, id: kind, kind, point: worldAt(floor[kind]) });
    if (offer) offers.push(offer);
  }
  return offers;
}

/** Turns the single treasure and shop item of an older save into offers of one, taken or not as they were left. */
export function adoptOffers(zone, floor, owned) {
  zone.offers ??= [];
  for (const kind of ["treasure", "shop"]) {
    if (!zone[kind]) continue;
    const { item, claimed, restocked } = zone[kind], taken = Boolean(claimed || owned.includes(item));
    delete zone[kind];
    zone.offers = zone.offers.filter(({ id }) => id !== kind);
    if (!ITEMS.some(({ id }) => id === item)) continue;
    zone.offers.push({ id: kind, kind, ...worldAt(floor[kind]), closed: taken, choices: [{ id: item, price: kind !== "shop" ? 0 : restocked ? RESTOCKED_PRICE : OLD_SHOP_PRICE, taken }] });
  }
}
