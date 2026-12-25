# RPG systems

Dependency-free, data-driven RPG helpers for ARPG and roguelite games. This role does not import core, gameplay, physics, balance, or other role modules; pass the core event bus as `bus` when creating a system. Call `dispose()` on systems to unsubscribe listeners. Geometry helpers are pure 2D top-down math and do not require the physics module.

## Public API

- `createStatsSystem(bus, { ownerId, base, derived })` exposes `get(stat)`, `snapshot()`, `setBase(stat, value)`, and `addModifier` / `removeModifier`. Modifiers are `{ id, stat, additive, multiplier }`, applied as `(base + all additive) * product of multipliers`. Derived stats are `{ base, terms: { sourceStat: coefficient } }`; derived references may chain but may not cycle.
- `calculateDamage({ amount, armor, resistance, critChance, critMultiplier, rng, armorConstant })` is a pure damage calculation. It rolls a critical hit, applies armor diminishing returns (`armor / (armor + armorConstant)`; default constant 100), then resistance clamped to -100%..100%. Armor affects physical damage; typed resistances apply to all damage types. `createCombatSystem(bus, { rng, armorConstant })` handles `rpg:damage:request`, then emits resolved damage and invokes registered `addOnHitHook` callbacks. Use `createHealthSystem(bus)` to register `{ id, maxHealth, health? }` targets and apply resolved damage or `heal()`.
- `createAbilitySystem(bus, { ownerId, abilities })` accepts ability data `{ id, cooldown?, castTime?, costs?: { resource: amount }, shape?, effect? }`. Set resources with `setResource`; `update(deltaSeconds)` advances casts and cooldowns. Shapes may use `projectile`, `melee-arc`, `area`, `cone`, or `circle`; the system emits the matching event but leaves execution and collision queries to its consumer.
- `pointInCircle`, `intersectsCircle2D`, `intersectsCone2D`, `intersectsArc2D`, and `intersectsProjectileCircle` perform 2D hit tests. Angles are radians; cone direction is a vector; arc `facing` is an angle and `arcAngle` is the full arc width. Projectiles may define `previous` and `position` points for a swept segment.
- `createStatusEffectSystem(bus, { ownerId })` accepts status data with `id`, `duration` (seconds; omitted means indefinite), `kind` (`buff` or `debuff`), `stacks`, `maxStacks`, `stacking`, and caller-defined effect data. Stacking policies are `refresh`, `stack`, `replace`, and `ignore`.
- `createItem(data)` validates and copies item data. Supported rarities are exported as `ITEM_RARITIES`; equipment slot names are `EQUIPMENT_SLOTS`. `createInventorySystem(bus, { ownerId, capacity, slots })` provides `add`, `remove`, `equip`, `unequip`, `items`, and `equipment`. An occupied slot swaps the prior item into inventory; rejected operations emit a reason event.
- `rollLootTable({ entries }, rng)` selects one weighted entry and returns a copy of its `drop` value. Weights must be non-negative with a positive total. Inject a seeded `rng()` returning a number in `[0, 1)`; the procgen role owns RNG creation.
- `xpForLevel(level, { baseXp, growth })` returns the XP threshold for the next level. `createProgressionSystem(bus, options)` accumulates XP and emits level-ups. `createMetaProgression(bus, { unlocks, currencies })` tracks unlocks/currencies and exposes JSON-compatible `serialize()` and `restore(data)` methods.

## Event contracts

All names are namespaced. Requests are bus inputs; emitted events are outputs. Payloads are plain data except the explicitly registered on-hit callback API.

| Event | Direction | Payload |
| --- | --- | --- |
| `rpg:stats:modifier:add` | Input | `{ ownerId?, id, stat, additive?, multiplier? }` |
| `rpg:stats:modifier:remove` | Input | `{ ownerId?, id }` |
| `rpg:stats:changed` | Output | `{ ownerId?, stat, value, source }` |
| `rpg:damage:request` | Input | `{ targetId, attackerId?, amount, target?: { armor?, resistances? }, damageType?, critChance?, critMultiplier?, source? }` |
| `rpg:damage:resolved` | Output | Request data plus `{ amount, critical, armorMitigation, resistance, damageType }` |
| `rpg:combat:on-hit` | Output | Same payload as `rpg:damage:resolved` |
| `rpg:health:heal` | Input | `{ targetId, amount, source? }` |
| `rpg:health:changed` | Output | `{ targetId, health, maxHealth, amount, source }` |
| `rpg:health:depleted` | Output | `{ targetId, source }` |
| `rpg:ability:cast-request` | Input | `{ ownerId?, abilityId, target?, context? }` |
| `rpg:resource:set` | Input | `{ ownerId?, resource, amount }` |
| `rpg:resource:changed` | Output | `{ ownerId?, resource, amount, delta }` |
| `rpg:ability:failed` | Output | `{ ownerId?, abilityId, reason, remaining? or resource? }` |
| `rpg:ability:cast-start` | Output | `{ ownerId?, abilityId, target?, castTime }` |
| `rpg:ability:cast` | Output | `{ ownerId?, abilityId, target?, context?, effect? }` |
| `rpg:ability:projectile`, `rpg:ability:melee-arc`, `rpg:ability:area`, `rpg:ability:cone`, `rpg:ability:circle` | Output | Cast payload plus `{ shape }` |
| `rpg:status:apply` | Input | Status data plus optional `ownerId` |
| `rpg:status:remove` | Input | `{ ownerId?, id, reason? }` |
| `rpg:status:applied` | Output | `{ ownerId?, id, duration, remaining, stacks, kind }` |
| `rpg:status:removed` | Output | `{ ownerId?, id, reason, stacks, kind }` |
| `rpg:inventory:add` | Input | `{ ownerId?, item }` |
| `rpg:inventory:remove` | Input | `{ ownerId?, itemId }` |
| `rpg:equipment:equip` | Input | `{ ownerId?, itemId, slot? }` |
| `rpg:equipment:unequip` | Input | `{ ownerId?, slot }` |
| `rpg:inventory:item-added`, `rpg:inventory:item-removed` | Output | `{ ownerId?, item }` |
| `rpg:inventory:changed` | Output | `{ ownerId?, items, capacity }` |
| `rpg:inventory:rejected` | Output | `{ ownerId?, item, reason: "capacity" }` |
| `rpg:equipment:changed` | Output | `{ ownerId?, slot, item, previous }` |
| `rpg:equipment:rejected` | Output | `{ ownerId?, itemId?, slot?, reason }` |
| `rpg:xp:gain` | Input | `{ ownerId?, amount, source? }` |
| `rpg:xp:changed` | Output | `{ ownerId?, level, xp, amount, source? }` |
| `rpg:level:up` | Output | `{ ownerId?, level, xp, source? }` |
| `rpg:meta:unlock` | Input | `{ id, ...details }` |
| `rpg:meta:currency:grant`, `rpg:meta:currency:spend` | Input | `{ currency, amount, source? }` |
| `rpg:meta:unlocked` | Output | `{ id, ...details }` |
| `rpg:meta:currency-changed` | Output | `{ currency, balance, delta, source? }` |

Systems with `ownerId` ignore input events targeted at another owner; untargeted events are accepted. An omitted system `ownerId` accepts all matching inputs.

## Requests to other roles

- **Procgen** should provide or compose seeded `rng()` functions and data-driven loot tables; RPG accepts the RNG but does not own random generation.
- **Physics** may pass entity positions and radii into the exported 2D hit-test helpers. These helpers intentionally remain independent and do not replace broadphase or collision resolution.
- **Gameplay** can translate RPG health, damage, XP, and ability events into actor/enemy behavior and round rules; RPG does not modify gameplay archetypes.
- **Balance** can own tuned stat, armor, resistance, XP, ability, and rarity data; the RPG module only consumes supplied values.
- **Design** can present the documented RPG event payloads in HUDs and menus; no demo wiring is changed here.
