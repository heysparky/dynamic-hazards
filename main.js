// Entry point: connects Foundry's hooks to the rest of the module.
import {
  ID, isFire, onDeleteToken, onPreCreateActiveEffect, onPreCreateToken, onUpdateActor
} from "./src/fire.js";
import {
  checkTurn, onCreateCombatant, onCreateToken, onFireOut, onPreCreateCombatant, onUpdateCombat
} from "./src/combat.js";
import { onGetHeaderControls, onGetSceneControlButtons } from "./src/controls.js";
import { quarterDamage } from "./src/rules.js";

Hooks.on("getSceneControlButtons", onGetSceneControlButtons);
Hooks.on("getHeaderControlsActorSheetV2", onGetHeaderControls);

Hooks.on("preCreateToken", onPreCreateToken);
Hooks.on("createToken", onCreateToken);
Hooks.on("deleteToken", onDeleteToken);
Hooks.on("updateActor", onUpdateActor);
Hooks.on("preCreateActiveEffect", onPreCreateActiveEffect);
Hooks.on(`${ID}.fireOut`, onFireOut);

Hooks.on("preCreateCombatant", onPreCreateCombatant);
Hooks.on("createCombatant", onCreateCombatant);
Hooks.on("updateCombat", onUpdateCombat);
// Also covers the turn moving to the fire because another entry was removed.
Hooks.on("combatTurnChange", checkTurn);

Hooks.on("dnd5e.preCalculateDamage", (actor, damages, options) => {
  if (!isFire(actor) || options.ignore === true) return;
  const { dr, di } = actor.system.traits;
  quarterDamage(damages, type =>
    type in CONFIG.DND5E.healingTypes || dr.value.has(type) || di.value.has(type));
});
