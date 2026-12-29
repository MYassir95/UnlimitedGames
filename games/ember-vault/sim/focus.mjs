export const FOCUS = { max: 100, basic: 6, kill: 4, evade: 20 };

export function addFocus(hero, amount) {
  hero.focus = Math.max(0, Math.min(FOCUS.max, hero.focus + amount));
  return hero.focus;
}
