# Brickendale

A calm, kid-safe block-building sandbox for ages 4-10. Read this and `PROGRESS.md` before changing anything.

## The game
Build, dig, discover something exciting, build around it, feel it's yours, save, come back.
- **Discovery is the hook.** Every new world has guaranteed buried treasure (gems, dinosaur bones, creature eggs, secret rooms, magic seeds, chests). A child must never dig for long and find nothing.
- **Companions** hatch from found eggs and live in the world on their own. The player never controls them.
- **People** are made in the dress-up room and live in the world like the creatures. Children pick anyone up and put them down like a doll, but never steer them. The creator confirmed this.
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
- `src/land.ts` random landscapes for the four themes. `src/buildings.ts` surprise buildings and fitting them in. `src/history.ts` undo.
- `src/treasure.ts` burying, finding and opening treasure. `src/creatures.ts` who can hatch. `src/herd.ts` how they wander, sit and go to bed. `src/save.ts` saves.
- `src/rooms.ts` finding the room behind a door and what to show inside it. `src/little.ts` little things and where they can go (append only). `src/trinkets.ts` their models.
- `src/toys.ts` how toys move and carry riders. `src/album.ts` the photo album, and saving a picture to the device.
- `src/wear.ts` lists of looks and clothes (append only). `src/people.ts` people and clothing models. `src/maker.ts` the dress-up room.
- `src/models.ts` every creature and furniture model, built in code. `src/reveal.ts` the opening moment. `src/sound.ts` synthesised sound.
- `src/input.ts` mouse, touch and pinch. `src/main.ts` tools, layers, keyboard, wiring.

## Commands
`npm run dev`, `npm test` (rules), `npm run play` (plays it in a real browser), `npm run build` (one self-contained `dist/index.html`).

## Done means
`npm test`, `npm run play` and `npm run build` pass, you have looked at the pictures in `test/shots/`, and `PROGRESS.md` is current.

`npm run play 3` runs one scenario (0-12). Rendering is software-only and slow in a container.

## Decisions
- **Rarity without the slot machine.** Kids love seeing whether a find is rare, so finds have 1-3 stars. But every find is new until the set is complete, nothing can be bought or missed, and nothing is timed.
- **Treasure comes to the child.** 14 finds are always buried. After 6 empty digs one moves into the wall of the hole. Finds always end up where the camera can see them.
- **Decorations for houses are never locked.** Chests only add extras.
- **Three children, each with a shelf of worlds.** A new world never replaces an old one and nothing in the game deletes one, so there is nothing to guard. Creatures and chest finds belong to the child and follow them into every world. Worlds are saved in localStorage; keep old saves loading.
- **Closed doors keep pets in by day.** At night creatures may open one to reach a bed, and close it behind them.
- **Doors and windows line up with the wall they are put in**, or join the first wall to reach them. After that they stay as the child turns them. A turn button shows in the tray for any piece with a front; it turns the piece just placed.
- **The world has edges.** It is big enough to explore, but the pin button always flies back to what the child built, or shows everything. An endless world would lose a small child's house.
- **Old 24x24 worlds grow** new land on all sides when opened, and a copy of the small one is kept. `/?small` gives the play tests a small world.
- **Creatures and people drift towards wherever the child is looking**, so nobody gets lost in a big world.
- **A finger that starts on somebody picks them up**; anywhere else it drags the view.
- **Basic clothes are all free.** Five special ones come from chests, shown as shadows until found.
- **Inside is the real building**, not a separate place: the same cells, with the ceiling and near walls left undrawn (`World.view`). So what is built outside and inside always agree.
- **Tapping a door from outside goes in.** Inside, tapping it opens or closes it. A house needs no roof, and gaps one block wide are forgiven. A door that leads nowhere just opens.
- **Indoors, a block replaces the wall or floor it is tapped on**, looking past furniture, like wallpaper. Stacking blocks in a small room only got in the way.
- **Little things** sit on a half-block grid. Tapping one changes its look or turns it, dragging moves it, the shovel takes it away. They need something to rest on and vanish with it; undo brings both back.
- **Indoor and outdoor undo are separate**, so undo never changes something the child can't see.
- **Tapping a toy always plays with it**, whatever is in hand, except the shovel. It moves at once, and the nearest friend who can walk there comes to ride. After a ride they won't choose a toy again for a while, or they would do nothing else.
- **Eight creatures belong to one kind of world** and hatch there. Elsewhere they only hatch once everybody else has been met, so an egg is never a repeat until the book is full. The book shows where each one lives.
- **Photos live in IndexedDB**, 200 per child, because they are too big for localStorage. Inside Claude the page may not start a download itself, so it asks the host's `downloads` capability, which must stay declared on the artifact.
- **Every finger is its own tap**, so two children can build on one iPad. Only fingers that land together and move are a pinch.
- **No online play yet.** Two iPads in one world would change the rules on multiplayer and on-device saves. The creator has to decide that first.
- **Layers are behind a button.** Children didn't understand them in the main view.
- **Real 3D, locked isometric camera**, instead of flat tiles. Kenney's Isometric Blocks (CC0) was the earlier choice, but fixed-angle pictures can't be turned to see behind a hill, and every later creature would need matching art.
- **One instanced mesh, no chunks.** The world is a fixed 48x48x16 tabletop. `npm run play` checks the worst case. Revisit if worlds grow.
- **Layers above the cut are untouchable.** Building above it lifts the view so new blocks are never invisible.
