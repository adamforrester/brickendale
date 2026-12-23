# Brickendale

A calm, kid-safe block-building sandbox for ages 4-10. Read this and `PROGRESS.md` before changing anything.

## The game
Build, dig, discover something exciting, build around it, feel it's yours, save, come back.
- **Discovery is the hook.** Every new world has guaranteed buried treasure (gems, dinosaur bones, creature eggs, secret rooms, magic seeds, chests). A child must never dig for long and find nothing.
- **Companions** hatch from found eggs and live in the world on their own. The player never controls them.
- **Avatar** is a poseable figurine placed in the world like a doll, not a character you steer.
- **Four worlds:** Meadow, Ocean Floor, Volcano Island, Snow Mountains.
- **Day and night:** slow and automatic, plus a sun/moon button.

## Hard rules
- No chat, multiplayer, accounts, ads, purchases, timers, dark patterns, violence or scary imagery.
- Playable without reading: no words on screen. Icons, animation and sound only (`aria-label`s are still required).
- Touch first (iPad). Targets at least 50px. Everything also works by keyboard alone.
- Always honour `prefers-reduced-motion`.
- Original art and names. Nothing from Minecraft or Roblox.
- No network requests while playing. Saves stay on the device.
- Build only the current milestone in `PROGRESS.md`. The creator signs off before the next.
- The creator wants candid pushback, and expects the agent to own technical decisions.

## Layout
- `src/world.ts` block grid, layers, digging/placing rules, raycast, world generation. No graphics code.
- `src/blocks.ts` block types. Append only: saves will store ids.
- `src/stage.ts` three.js rendering and camera. Block patterns are drawn in the shader; there are no textures.
- `src/treasure.ts` burying, finding and opening treasure. `src/creatures.ts` who can hatch. `src/herd.ts` how they wander. `src/save.ts` saves.
- `src/models.ts` every creature and furniture model, built in code. `src/reveal.ts` the opening moment. `src/sound.ts` synthesised sound.
- `src/input.ts` mouse, touch and pinch. `src/main.ts` tools, layers, keyboard, wiring.

## Commands
`npm run dev`, `npm test` (rules), `npm run play` (plays it in a real browser), `npm run build` (one self-contained `dist/index.html`).

## Done means
`npm test`, `npm run play` and `npm run build` pass, you have looked at the pictures in `test/shots/`, and `PROGRESS.md` is current.

`npm run play 3` runs one scenario (0-5). Rendering is software-only and slow in a container.

## Decisions
- **Rarity without the slot machine.** Kids love seeing whether a find is rare, so finds have 1-3 stars. But every find is new until the set is complete, nothing can be bought or missed, and nothing is timed.
- **Treasure comes to the child.** 14 finds are always buried. After 6 empty digs one moves into the wall of the hole. Finds always end up where the camera can see them.
- **Decorations for houses are never locked.** Chests only add extras.
- **Three separate worlds**, so siblings can't undo each other's work. Saves are in localStorage; keep old saves loading.
- **Layers are behind a button.** Children didn't understand them in the main view.
- **Real 3D, locked isometric camera**, instead of flat tiles. Kenney's Isometric Blocks (CC0) was the earlier choice, but fixed-angle pictures can't be turned to see behind a hill, and every later creature would need matching art.
- **One instanced mesh, no chunks.** The world is a fixed 24x24x16 tabletop. `npm run play` checks the worst case. Revisit if worlds grow.
- **Layers above the cut are untouchable.** Building above it lifts the view so new blocks are never invisible.
