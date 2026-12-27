// The fire rules as plain functions. Nothing here touches Foundry, so they can be tested with node alone.

export const DEFAULTS = { burnRate: 1, spreadOn: 19 };
export const START_HP = 25;
export const MAX_HP = 100;
export const HALF_DAMAGE = ["bludgeoning", "force", "thunder"];
export const NO_DAMAGE = ["fire", "poison", "psychic"];

/** Names one grid square on one level. Contains no dots, so it is safe as a key inside a flag. */
export const squareKey = ({ i, j }, level) => `${level}_${i}_${j}`;

/** The inverse of squareKey. */
export function parseKey(key) {
  const [level, i, j] = key.split("_");
  return { level, offset: { i: Number(i), j: Number(j) } };
}

/** The eight squares around one, whatever diagonal rule the world uses for movement. */
export function squareNeighbors({ i, j }) {
  const found = [];
  for (let di = -1; di <= 1; di++) {
    for (let dj = -1; dj <= 1; dj++) if (di || dj) found.push({ i: i + di, j: j + dj });
  }
  return found;
}

/** Every square loses HP. Returns the squares still burning, with their new HP, and those that went out. */
export function burnDown(squares, burnRate) {
  const after = squares.map(s => ({ ...s, hp: s.hp - burnRate }));
  return { burning: after.filter(s => s.hp > 0), out: after.filter(s => s.hp <= 0) };
}

/**
 * Each square that rolled high enough spreads to one random neighbor that is free to burn.
 * @param {object[]} squares        The burning squares.
 * @param {number[]} rolls          One d20 result per square.
 * @param {number} spreadOn         The lowest roll that spreads.
 * @param {Function} neighborsOf    Returns the neighbors of a square, each with a `key`.
 * @param {(key: string) => boolean} isFree  Can this square catch fire?
 * @param {() => number} random     A number from 0 up to, but not including, 1.
 */
export function proposeSpread(squares, rolls, spreadOn, neighborsOf, isFree, random = Math.random) {
  const proposed = new Map();
  squares.forEach((square, n) => {
    if (rolls[n] < spreadOn) return;
    const options = neighborsOf(square).filter(o => isFree(o.key) && !proposed.has(o.key));
    if (!options.length) return;
    const pick = options[Math.floor(random() * options.length)];
    proposed.set(pick.key, pick);
  });
  return [...proposed.values()];
}

/**
 * Cut damage to a quarter unless it is cold, healing, or a type the fire resists or is immune to.
 * D&D 5e handles those itself, but has no trait for a quarter.
 * @param {object[]} damages        The system's damage descriptions, changed in place.
 * @param {(type: string) => boolean} isExempt  Does the system already handle this type?
 */
export function quarterDamage(damages, isExempt) {
  for (const d of damages) {
    if (d.type === "cold" || isExempt(d.type)) continue;
    d.value = Math.trunc(d.value / 4);
    // The damage card shows this number next to the total.
    d.active = { ...d.active, multiplier: (d.active?.multiplier ?? 1) / 4 };
  }
}
