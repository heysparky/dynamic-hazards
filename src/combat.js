// The fire's single entry in the combat tracker, and what happens on its turn.
import { burnDown, proposeSpread } from "./rules.js";
import {
  ID, burnedKeys, burningSquares, fireSettings, igniteSquares, isFire, neighborsOf
} from "./fire.js";
import { confirmSpread } from "./spread-window.js";

/* ---------------------------------- Entry ---------------------------------- */

const entriesFor = (combat, fireId, sceneId) =>
  combat.combatants.filter(c => c.actorId === fireId && !c.tokenId && c.sceneId === sceneId);

/** Adding any burning square to combat adds the whole fire instead, once. */
export function onPreCreateCombatant(combatant) {
  const token = game.scenes.get(combatant.sceneId)?.tokens.get(combatant.tokenId);
  const fire = game.actors.get(token?.actorId ?? combatant.actorId);
  if (!isFire(fire)) return;
  const sceneId = combatant.sceneId ?? canvas.scene?.id;
  if (entriesFor(combatant.parent, fire.id, sceneId).length) return false;
  // Without a token, the entry outlives any one square.
  combatant.updateSource({ tokenId: null, actorId: fire.id, sceneId, hidden: false });
}

/** Adding several squares at once gets past the check above, so remove the extra entries. */
export function onCreateCombatant(combatant) {
  if (!game.user.isActiveGM || combatant.tokenId || !isFire(combatant.actor)) return;
  const [first] = entriesFor(combatant.parent, combatant.actorId, combatant.sceneId);
  if (first && first.id !== combatant.id) return combatant.delete();
}

export async function addToCombat(fire, scene) {
  const combat = game.combats.viewed;
  if (!combat || entriesFor(combat, fire.id, scene.id).length) return;
  const [entry] = await combat.createEmbeddedDocuments("Combatant", [{ actorId: fire.id, sceneId: scene.id }]);
  // Before combat starts, the GM rolls for it along with everyone else.
  if (entry && combat.started) await combat.rollInitiative([entry.id]);
}

async function markDefeated(fire, scene, defeated) {
  for (const combat of game.combats) {
    for (const entry of entriesFor(combat, fire.id, scene.id)) {
      if (entry.defeated !== defeated) await entry.update({ defeated });
    }
  }
}

export async function onFireOut(fire, scene) {
  ui.notifications.info("DYNAMIC_HAZARDS.Notify.FireOut", { localize: true, format: { fire: fire.name } });
  await markDefeated(fire, scene, true);
}

export function onCreateToken(token) {
  const fire = game.actors.get(token.actorId);
  if (game.user.isActiveGM && isFire(fire)) return markDefeated(fire, token.parent, false);
}

/* ----------------------------------- Turn ---------------------------------- */

const lastRound = new Map();
let queue = Promise.resolve();

/**
 * Start the fire's turn if it is due. Several hooks lead here, and the GM can step back a turn,
 * so the round of the last turn is saved and each fire acts once a round.
 */
export function checkTurn(combat) {
  if (!game.user.isActiveGM || !combat.started) return;
  const entry = combat.combatant;
  if (!entry || entry.tokenId || !isFire(entry.actor)) return;
  const { round } = combat;
  if (round <= Math.max(lastRound.get(entry.id) ?? 0, entry.getFlag(ID, "lastRound") ?? 0)) return;
  lastRound.set(entry.id, round);
  // One at a time, so two fires never ask about their spread together.
  queue = queue.then(async () => {
    await entry.setFlag(ID, "lastRound", round);
    await takeTurn(entry.actor, game.scenes.get(entry.sceneId));
  }).catch(err => {
    console.error(`${ID} |`, err);
    ui.notifications.error("DYNAMIC_HAZARDS.Notify.TurnFailed", { localize: true });
  });
}

/** A combat set back to before round 1 starts over, and so do its fires. */
export async function onUpdateCombat(combat, changed) {
  if (changed.round === 0 && game.user.isActiveGM) {
    for (const entry of combat.combatants) {
      lastRound.delete(entry.id);
      if (entry.getFlag(ID, "lastRound")) await entry.setFlag(ID, "lastRound", 0);
    }
  } else if ("round" in changed || "turn" in changed) checkTurn(combat);
}

async function takeTurn(fire, scene) {
  const squares = scene ? burningSquares(scene, fire) : [];
  if (!squares.length) return;
  const { burnRate, spreadOn } = fireSettings(fire);

  const { burning, out } = burnDown(squares, burnRate);
  if (out.length) await scene.deleteEmbeddedDocuments("Token", out.map(s => s.token.id));
  if (burnRate) {
    await Promise.all(burning.map(s => s.token.actor.update({ "system.attributes.hp.value": s.hp })));
  }
  if (!burning.length) return;

  const roll = await new Roll(`${burning.length}d20`).evaluate();
  const rolls = roll.dice[0].results.map(r => r.result);
  const blocked = new Set([
    ...Object.keys(burnedKeys(scene)), ...out.map(s => s.key), ...burningSquares(scene).map(s => s.key)
  ]);
  const proposed = proposeSpread(burning, rolls, spreadOn, s => neighborsOf(scene, s), key => !blocked.has(key));
  if (!proposed.length) {
    ui.notifications.info("DYNAMIC_HAZARDS.Notify.NoSpread", { localize: true, format: { fire: fire.name } });
    return;
  }

  const places = await confirmSpread(fire, scene, proposed);
  if (places.length) await igniteSquares(fire, scene, places);
}
