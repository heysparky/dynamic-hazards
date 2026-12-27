// What the GM clicks: two buttons in the token controls, and the settings on a fire's sheet.
import {
  ID, baseActor, burnedKeys, burningSquares, createFire, fireSettings, isFire
} from "./fire.js";
import { addToCombat } from "./combat.js";

export function onGetSceneControlButtons(controls) {
  const { tools } = controls.tokens;
  const order = Object.keys(tools).length;
  tools[`${ID}-light`] = {
    name: `${ID}-light`, title: "DYNAMIC_HAZARDS.Controls.Light", icon: "fa-solid fa-fire",
    order, button: true, visible: game.user.isGM, onChange: () => lightFire()
  };
  tools[`${ID}-clear-burned`] = {
    name: `${ID}-clear-burned`, title: "DYNAMIC_HAZARDS.Controls.ClearBurned", icon: "fa-solid fa-broom",
    order: order + 1, button: true, visible: game.user.isGM, onChange: () => clearBurned()
  };
}

/** Place one burning square: of the selected fire if there is one, otherwise of the world's first fire. */
async function lightFire() {
  const { scene } = canvas;
  if (!scene) return;
  if (scene.grid.isGridless) {
    ui.notifications.warn("DYNAMIC_HAZARDS.Notify.NeedsGrid", { localize: true });
    return;
  }
  const selected = canvas.tokens.controlled.map(t => baseActor(t.actor)).find(isFire);
  const fire = selected ?? game.actors.find(isFire) ?? await createFire();
  if (!fire) return;
  const isNew = !burningSquares(scene, fire).length;
  const level = canvas.level;
  const token = await fire.getTokenDocument({ level: level.id, elevation: level.elevation.base }, { parent: scene });
  const placed = await canvas.tokens.placeTokens([token.toObject()]);
  if (placed.length && isNew) await addToCombat(fire, scene);
}

async function clearBurned() {
  const { scene } = canvas;
  if (!scene) return;
  if (!Object.keys(burnedKeys(scene)).length) {
    ui.notifications.info("DYNAMIC_HAZARDS.Notify.NothingBurned", { localize: true });
    return;
  }
  const yes = await foundry.applications.api.DialogV2.confirm({
    window: { title: "DYNAMIC_HAZARDS.Controls.ClearBurned" },
    content: `<p>${game.i18n.localize("DYNAMIC_HAZARDS.ClearBurned.Question")}</p>`,
    rejectClose: false
  });
  if (yes) await scene.unsetFlag(ID, "burned");
}

export function onGetHeaderControls(app, controls) {
  const fire = baseActor(app.document);
  if (!game.user.isGM || !isFire(fire)) return;
  controls.push({
    icon: "fa-solid fa-fire", label: "DYNAMIC_HAZARDS.Settings.Title", action: `${ID}-settings`,
    onClick: () => editSettings(fire)
  });
}

async function editSettings(fire) {
  const { burnRate, spreadOn } = fireSettings(fire);
  const text = key => game.i18n.localize(key);
  const data = await foundry.applications.api.DialogV2.input({
    window: { title: "DYNAMIC_HAZARDS.Settings.Title", icon: "fa-solid fa-fire" },
    position: { width: 420 },
    content: `
      <div class="form-group">
        <label for="${ID}-burn-rate">${text("DYNAMIC_HAZARDS.Settings.BurnRate")}</label>
        <div class="form-fields">
          <input type="number" id="${ID}-burn-rate" name="burnRate" value="${burnRate}" min="0" max="100" step="1" required>
        </div>
        <p class="hint">${text("DYNAMIC_HAZARDS.Settings.BurnRateHint")}</p>
      </div>
      <div class="form-group">
        <label for="${ID}-spread-on">${text("DYNAMIC_HAZARDS.Settings.SpreadOn")}</label>
        <div class="form-fields">
          <input type="number" id="${ID}-spread-on" name="spreadOn" value="${spreadOn}" min="1" max="20" step="1" required>
        </div>
        <p class="hint">${text("DYNAMIC_HAZARDS.Settings.SpreadOnHint")}</p>
      </div>`,
    ok: { label: "DYNAMIC_HAZARDS.Settings.Save", icon: "fa-solid fa-floppy-disk" },
    rejectClose: false
  });
  if (!data) return;
  const whole = (value, min, max, fallback) =>
    Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value))) : fallback;
  await fire.setFlag(ID, "fire", {
    burnRate: whole(data.burnRate, 0, 100, burnRate),
    spreadOn: whole(data.spreadOn, 1, 20, spreadOn)
  });
}
