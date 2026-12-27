// Asks the GM to confirm where a fire spreads, showing the squares on the map.
import { parseKey, squareKey } from "./rules.js";
import { ID, burnedKeys, burningSquares, isInScene } from "./fire.js";

const LAYER = `${ID}.spread`;
const CATCHING = { color: 0xff6a00, border: 0xffd000, alpha: 0.5 };
const BURNED = { color: 0x222222, border: 0x000000, alpha: 0.4 };

/**
 * @param {Actor} fire
 * @param {Scene} scene
 * @param {object[]} proposed   Squares the dice picked.
 * @returns {Promise<object[]>} Squares the GM settled on. Empty if nothing spreads.
 */
export async function confirmSpread(fire, scene, proposed) {
  const chosen = new Map(proposed.map(p => [p.key, p]));
  const text = (key, data) => Handlebars.escapeExpression(game.i18n.localize(key, data));
  let dialog = null;

  const draw = () => {
    const counter = dialog?.element?.querySelector(".dynamic-hazards-count");
    if (counter) counter.textContent = game.i18n.localize("DYNAMIC_HAZARDS.Spread.Count", { count: chosen.size });
    if (!canvas.ready || canvas.scene !== scene) return;
    const { grid } = canvas.interface;
    grid.addHighlightLayer(LAYER);
    grid.clearHighlightLayer(LAYER);
    const paint = (offset, level, style) => {
      if (level === canvas.level.id) grid.highlightPosition(LAYER, { ...scene.grid.getTopLeftPoint(offset), ...style });
    };
    for (const key of Object.keys(burnedKeys(scene))) {
      if (chosen.has(key)) continue;
      const { offset, level } = parseKey(key);
      paint(offset, level, BURNED);
    }
    for (const { offset, level } of chosen.values()) paint(offset, level, CATCHING);
  };

  const onPointerDown = event => {
    if (event.button !== 0 || event.target !== canvas.app?.view || !canvas.ready || canvas.scene !== scene) return;
    // While the window is open, a left click picks a square instead of selecting what is on it.
    event.stopImmediatePropagation();
    const { i, j } = scene.grid.getOffset(canvas.canvasCoordinatesFromClient({ x: event.clientX, y: event.clientY }));
    const level = canvas.level.id;
    const key = squareKey({ i, j }, level);
    if (chosen.delete(key)) return draw();
    const burning = burningSquares(scene);
    // A fire stays on its own level.
    const source = burning.find(s => s.token.actorId === fire.id && s.level === level);
    if (!source || !isInScene(scene, { i, j }) || burning.some(s => s.key === key)) return;
    chosen.set(key, { key, offset: { i, j }, level, elevation: source.elevation });
    draw();
  };

  // On the window, so it runs before the map's own listeners.
  window.addEventListener("pointerdown", onPointerDown, { capture: true });
  const hook = Hooks.on("canvasReady", draw);
  try {
    const result = await foundry.applications.api.DialogV2.wait({
      window: { title: "DYNAMIC_HAZARDS.Spread.Title", icon: "fa-solid fa-fire" },
      position: { width: 360, top: 90, left: 130 },
      content: `
        <p><strong>${text("DYNAMIC_HAZARDS.Spread.Where", { fire: fire.name, scene: scene.name })}</strong></p>
        <p class="dynamic-hazards-count"></p>
        <p>${text("DYNAMIC_HAZARDS.Spread.Hint")}</p>`,
      buttons: [
        {
          action: "confirm", label: "DYNAMIC_HAZARDS.Spread.Confirm", icon: "fa-solid fa-fire", default: true,
          callback: () => ({ places: [...chosen.values()] })
        },
        {
          action: "none", label: "DYNAMIC_HAZARDS.Spread.None", icon: "fa-solid fa-ban",
          callback: () => ({ places: [] })
        }
      ],
      rejectClose: false,
      render: (_event, app) => {
        dialog = app;
        draw();
      }
    });
    return result?.places ?? [];
  } finally {
    window.removeEventListener("pointerdown", onPointerDown, { capture: true });
    Hooks.off("canvasReady", hook);
    if (canvas.ready) canvas.interface.grid.destroyHighlightLayer(LAYER);
  }
}
