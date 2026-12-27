# CLAUDE.md

Dynamic Hazards (`dynamic-hazards`) is a Foundry VTT V14 module. Fires for D&D 5.5e that take their own turn in initiative, spread square by square and can be fought like any monster, so the GM does not have to track them by hand.

## Constraints

- Vanilla JS and Foundry APIs only, with no npm and no build step, so the module loads straight from the repo folder.
- Imports are relative (`./` or `../`), because there is no bundler to resolve package names.
- React to Foundry hooks and sockets instead of polling with timers, so every client stays in sync without extra load.
- Every visible string goes through `game.i18n` with a key in `lang/en.json`, so the module can be translated and no text is hard-coded.
- CSS classes, flags, settings and socket events are prefixed with the module id, so they cannot clash with anything else installed.
- Only the active GM client writes documents that players do not own, because Foundry rejects those writes from player clients.
- CSS that animates respects `prefers-reduced-motion`, so people who turn motion off are not shown any.
- D&D 5e is the only supported system, because the damage rules rely on its actors, resistances and hooks.
- Each burning square is an unlinked token of an NPC actor with its own HP, so players can target and damage it like any monster. Let the dnd5e system do attacks, saves, resistance and immunity instead of rebuilding them.
- A whole fire has one entry in the combat tracker, so the GM runs one turn however many squares burn.
- The GM confirms every spread before tokens are created, because only the GM knows what can burn.
- Fuel stays secret: its tokens are hidden, and messages about it go only to the GM.
- Do not build UI for features that do not exist yet, so users never meet a dead button or a "coming soon".

## Fire rules

These are the agreed design. Ask before changing a number.

- A square has up to 100 HP. New squares start at 25 HP.
- The DC to fight a square follows its current HP: `10 + 5 * log2(HP / 25)`, rounded, from 5 to 20.
- A success removes a third of the highest HP that square has reached. A really effective action removes two thirds.
- AC 10. Fails every save. Full damage from cold (water counts as cold), half from bludgeoning, force and thunder, none from fire, poison and psychic, a quarter from everything else.
- On the fire's turn: fuel heals the squares it is under, each square loses HP (1 by default), each square rolls a d20 and spreads to one random neighbor on 19 or 20 (diagonals count), then the GM confirms. Burn rate and spread number are set per fire.
- Squares that have burned do not relight unless the GM says so.
- Fuel is an NPC actor with its own HP. It heals a burning square by up to 50 HP a round, never past 100, until it is used up.
- Active fuel next to a burning square catches without a roll. If several are next to it, one random one catches, and a second only if that square's spread roll succeeds. Static fuel only burns if fire spreads into its square.
- A creature that enters a burning square, or starts its turn in one, becomes Burning: 1d4 fire damage at the start of each of its turns.

## How the code works

- `main.js` only connects hooks. `src/rules.js` holds the rules as plain functions with no Foundry in them, so they can be tested with node. `src/fire.js` has the actor and its squares, `src/combat.js` the tracker entry and the turn, `src/spread-window.js` the GM's confirm step, and `src/controls.js` the buttons and settings.
- A fire is a world NPC actor with the flag `fire: { burnRate, spreadOn }`. Its squares on a scene are the tokens of that actor.
- The combat entry has an actor and a scene but no token, so it outlives any one square. Adding a burning square to combat is turned into that entry. Its `lastRound` flag stops a fire acting twice in a round.
- The scene flag `burned` lists squares that have burned, as `<level>_<row>_<column>`. Removing a fire token by any means adds its square.
- "One random neighbor" means one that is free to burn: not burning, not burned, inside the scene. This matches the simulations behind the fire rules.
- The fire's tokens set the dnd5e flags `lockSize` and `lockScale`. Without them the system shrinks a Tiny creature's token to half a square.

## Working here

- Run `bash scripts/check.sh` before handing work back. CI runs the same checks on every push and pull request. Everything above "This repo's own checks" is shared with the user's other Foundry repos, so a change there has to go to all of them.
- Commit to a branch, push it by name (`git push -u origin <branch>`) and open a pull request, so the user can try each change before it reaches `main`.
- The user does all merges, tags and releases. `.claude/settings.json` blocks the usual commands for those and for pushing to `main`; a command it happens to miss is still off limits.
- It also blocks edits to `.claude/`, `.github/` and `scripts/check.sh`, so the guardrails stay as the user set them. If a check is wrong, say so instead of working around it.
- Docs stay in `README.md` (for people) and this file (how the code works, and its rules). Update these instead of adding new `.md` files, so nothing goes stale in a corner.
- A change is done only when it works in a running V14 world, as GM and as a player, with no console errors. Only the user can test that.

## Deploys

Deploys to the user's live Foundry server are automatic (`.github/workflows/deploy.yml`), so never ask the user to deploy or press **Run workflow** to test a PR:

- Opening or updating a PR puts its branch on the server once the checks pass. A PR with merge conflicts doesn't deploy until they're fixed.
- Merging deploys `main`. Closing without merging puts `main` back, unless the server is showing another open PR.
- The server shows one version at a time and the latest deploy wins, so say so if another PR is open.

After pushing, tell the user what to try in Foundry once the deploy finishes. They need to refresh Foundry, or restart the server if `module.json` changed.

## Releasing

- Bump `version` and the version inside the `download` URL together; CI fails if they differ.
- The user tags the GitHub release with exactly the version (for example `0.1.0`, no `v`) and attaches `module.json` and `module.zip`; CI fails the release otherwise.

## Reference

General Foundry V14 knowledge lives in the Foundry VTT Knowledgebase project. Check any API name against https://foundryvtt.com/api/ or the console before relying on it.
