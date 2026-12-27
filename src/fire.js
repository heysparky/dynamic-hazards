// The fire itself: its actor, its burning squares, and what is saved about them.
import {
  DEFAULTS, HALF_DAMAGE, MAX_HP, NO_DAMAGE, START_HP, squareKey, squareNeighbors
} from "./rules.js";

export const ID = "dynamic-hazards";
const WARN_AT = 60;

/* ---------------------------------- Actor ---------------------------------- */

/** The world actor behind a token or a token's own copy of the actor. */
export function baseActor(actor) {
  return actor?.isToken ? actor.token.baseActor : actor ?? null;
}

export const isFire = actor => !!actor?.getFlag(ID, "fire");

export const isFireToken = token => isFire(game.actors.get(token?.actorId));

/** Burn rate and spread number, which are set per fire. */
export const fireSettings = fire => ({ ...DEFAULTS, ...fire.getFlag(ID, "fire") });

export function createFire() {
  return Actor.implementation.create({
    name: game.i18n.localize("DYNAMIC_HAZARDS.Fire.Name"),
    type: "npc",
    img: "icons/magic/fire/flame-burning-yellow-orange.webp",
    system: {
      attributes: {
        ac: { override: 10 },
        hp: { value: START_HP, max: MAX_HP },
        movement: { speeds: { walk: "0" } }
      },
      details: { cr: null, type: { value: "elemental" } },
      // Tiny creatures never block or slow movement under the 2024 rules.
      traits: { size: "tiny", dr: { value: HALF_DAMAGE }, di: { value: NO_DAMAGE } }
    },
    prototypeToken: {
      actorLink: false,
      width: 1,
      height: 1,
      lockRotation: true,
      disposition: CONST.TOKEN_DISPOSITIONS.HOSTILE,
      displayName: CONST.TOKEN_DISPLAY_MODES.HOVER,
      displayBars: CONST.TOKEN_DISPLAY_MODES.OWNER,
      bar1: { attribute: "attributes.hp" },
      sight: { enabled: false },
      // Otherwise the system shrinks the token to half a square, because the fire is Tiny.
      flags: { dnd5e: { lockSize: true, lockScale: true } }
    },
    flags: { [ID]: { fire: { ...DEFAULTS } } }
  });
}

/* --------------------------------- Squares --------------------------------- */

function offsetOf(token) {
  const { x, y } = token.getCenterPoint();
  return token.parent.grid.getOffset({ x, y });
}

const keyOf = token => squareKey(offsetOf(token), token.level);

function describe(token) {
  return {
    token, offset: offsetOf(token), level: token.level, elevation: token.elevation,
    key: keyOf(token),
    hp: token.actor?.system.attributes.hp.value ?? 0
  };
}

/** The burning squares of one fire on a scene, or of every fire there if none is given. */
export function burningSquares(scene, fire = null) {
  return scene.tokens.filter(t => isFireToken(t) && (!fire || t.actorId === fire.id)).map(describe);
}

export const burnedKeys = scene => scene.getFlag(ID, "burned") ?? {};

export function isInScene(scene, offset) {
  const { x, y } = scene.grid.getCenterPoint(offset);
  return scene.dimensions.sceneRect.contains(x, y);
}

/** The squares next to a burning one, on the same level and inside the scene. */
export function neighborsOf(scene, { offset, level, elevation }) {
  const around = scene.grid.isSquare ? squareNeighbors(offset) : scene.grid.getAdjacentOffsets(offset);
  return around.filter(o => isInScene(scene, o))
    .map(({ i, j }) => ({ offset: { i, j }, level, elevation, key: squareKey({ i, j }, level) }));
}

/** Set squares alight. Any that caught fire in the meantime are left alone. */
export async function igniteSquares(fire, scene, places) {
  const before = burningSquares(scene);
  const taken = new Set(before.map(s => s.key));
  const data = [];
  for (const { key, offset, level, elevation } of places) {
    if (taken.has(key)) continue;
    const { x, y } = scene.grid.getTopLeftPoint(offset);
    const token = await fire.getTokenDocument({ x, y, elevation, level }, { parent: scene });
    data.push(token.toObject());
  }
  if (!data.length) return;
  await scene.createEmbeddedDocuments("Token", data);
  if (before.length < WARN_AT && before.length + data.length >= WARN_AT) {
    ui.notifications.warn("DYNAMIC_HAZARDS.Notify.ManySquares", { localize: true, format: { count: WARN_AT } });
  }
}

/** Runs while a fire token is being created, on the client creating it. */
export function onPreCreateToken(token) {
  if (!isFireToken(token)) return;
  const key = keyOf(token);
  if (burningSquares(token.parent).some(s => s.key === key)) {
    ui.notifications.warn("DYNAMIC_HAZARDS.Notify.AlreadyBurning", { localize: true });
    return false;
  }
  // Each square has its own HP, and lies under any character standing in it.
  token.updateSource({ actorLink: false, sort: -1000 });
}

/* -------------------------------- Going out -------------------------------- */

const goingOut = new Set();

/** An attack, or anything else, brought a square to 0 HP. */
export async function onUpdateActor(actor) {
  if (!game.user.isActiveGM || !actor.isToken || !isFire(actor)) return;
  const { token } = actor;
  if (actor.system.attributes.hp.value > 0 || goingOut.has(token.uuid)) return;
  goingOut.add(token.uuid);
  try {
    if (token.parent.tokens.has(token.id)) await token.delete();
  } finally {
    goingOut.delete(token.uuid);
  }
}

const justBurned = new Map();

/** However a square goes, remember that it burned. Squares removed together are saved together. */
export function onDeleteToken(token) {
  if (!game.user.isActiveGM || !isFireToken(token)) return;
  const scene = token.parent;
  if (!justBurned.has(scene)) {
    justBurned.set(scene, { keys: new Set(), fires: new Set() });
    queueMicrotask(() => saveBurned(scene));
  }
  const { keys, fires } = justBurned.get(scene);
  keys.add(keyOf(token));
  fires.add(token.actorId);
}

async function saveBurned(scene) {
  const { keys, fires } = justBurned.get(scene);
  justBurned.delete(scene);
  await scene.update({ flags: { [ID]: { burned: Object.fromEntries([...keys].map(k => [k, true])) } } });
  for (const id of fires) {
    const fire = game.actors.get(id);
    if (fire && !burningSquares(scene, fire).length) Hooks.callAll(`${ID}.fireOut`, fire, scene);
  }
}

/** Bloodied means nothing on a fire, and new squares would all show it. */
export function onPreCreateActiveEffect(effect) {
  if (effect.parent instanceof Actor && isFire(effect.parent) && effect.statuses.has("bloodied")) return false;
}
