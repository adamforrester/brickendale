/** Surface patterns are drawn in the block shader (see stage.ts). */
export const PATTERN = { plain: 0, grass: 1, speckle: 2, planks: 3, log: 4, leaves: 5, brick: 6, gem: 7, rainbow: 8 } as const

export interface BlockDef {
  name: string // for screen readers and developers; never shown on screen
  top: number
  body: number
  pattern: number
  shape?: string // a model from models.ts instead of a cube
  tab?: 'house' | 'toys' | 'treasure' // which tray tab; plain blocks have none
  stars?: 1 | 2 | 3 // treasure only: common, rare, very rare
  turns?: boolean // has a front
  inWall?: boolean // belongs in a wall, and lines up with it
  soft?: boolean // creatures can walk through it
  hidden?: boolean // never in the tray
  toy?: boolean // does something when tapped, whatever tool is in hand
  first?: boolean // leads its tray tab
}

const model = (name: string, shape: string, tint: number, more: Partial<BlockDef> = {}): BlockDef =>
  ({ name, shape, top: tint, body: tint, pattern: 0, tab: 'house', ...more })

/** A block's id in the world is its index here + 1 (0 is air). Append only: saved worlds will store ids. */
export const BLOCKS: BlockDef[] = [
  { name: 'Grass', top: 0x86c844, body: 0xb5794a, pattern: PATTERN.grass },
  { name: 'Dirt', top: 0xb5794a, body: 0xb5794a, pattern: PATTERN.speckle },
  { name: 'Sand', top: 0xf6dc9c, body: 0xf6dc9c, pattern: PATTERN.speckle },
  { name: 'Stone', top: 0xa9adb8, body: 0xa9adb8, pattern: PATTERN.speckle },
  { name: 'Wood planks', top: 0xe0a45c, body: 0xe0a45c, pattern: PATTERN.planks },
  { name: 'Log', top: 0xeec48b, body: 0x8f5b3a, pattern: PATTERN.log },
  { name: 'Leaves', top: 0x3f9d57, body: 0x3f9d57, pattern: PATTERN.leaves },
  { name: 'Brick', top: 0xd9694f, body: 0xd9694f, pattern: PATTERN.brick },
  { name: 'Red', top: 0xf0504a, body: 0xf0504a, pattern: PATTERN.plain },
  { name: 'Yellow', top: 0xffcb2e, body: 0xffcb2e, pattern: PATTERN.plain },
  { name: 'Blue', top: 0x3c9be8, body: 0x3c9be8, pattern: PATTERN.plain },
  { name: 'White', top: 0xfffaf0, body: 0xfffaf0, pattern: PATTERN.plain },

  model('Roof', 'roof', 0xd9574a, { turns: true }),
  model('Door', 'door', 0x3c9be8, { turns: true, inWall: true }),
  model('Window', 'window', 0x9fdcf5, { turns: true, inWall: true }),
  model('Fence', 'fence', 0xfff3dd),
  model('Lamp', 'lamp', 0xffd95a),
  model('Flowers', 'flowers', 0xff8fb4, { soft: true }),
  model('Table', 'table', 0xc98645),
  model('Chair', 'chair', 0xc98645, { turns: true }),
  model('Bed', 'bed', 0x7cc7e8, { turns: true }),

  { name: 'Pink crystal', top: 0xff7fc0, body: 0xff7fc0, pattern: PATTERN.gem, tab: 'treasure', stars: 1 },
  { name: 'Green crystal', top: 0x3fd9a0, body: 0x3fd9a0, pattern: PATTERN.gem, tab: 'treasure', stars: 1 },
  model('Toadstool', 'toadstool', 0xf0504a, { tab: 'treasure', stars: 1 }),
  { name: 'Gold', top: 0xffc021, body: 0xffc021, pattern: PATTERN.gem, tab: 'treasure', stars: 2 },
  model('Dinosaur bones', 'bones', 0xfff1d6, { tab: 'treasure', stars: 2, turns: true }),
  model('Magic flower', 'magic', 0xb784f0, { tab: 'treasure', stars: 2, soft: true }),
  { name: 'Rainbow', top: 0xffffff, body: 0xffffff, pattern: PATTERN.rainbow, tab: 'treasure', stars: 3 },
  model('Star lamp', 'star', 0xffd43b, { tab: 'treasure', stars: 3 }),

  model('Egg', 'egg', 0xfff1d6, { hidden: true, tab: undefined }),
  model('Chest', 'chest', 0xc98645, { hidden: true, tab: undefined }),

  { name: 'Snow', top: 0xffffff, body: 0xb5794a, pattern: PATTERN.grass },
  { name: 'Ice', top: 0xa9e4f7, body: 0xa9e4f7, pattern: PATTERN.gem },
  { name: 'Snowy pine', top: 0xffffff, body: 0x2f7d5b, pattern: PATTERN.grass },
  { name: 'Dark rock', top: 0x6b5f6e, body: 0x6b5f6e, pattern: PATTERN.speckle },
  { name: 'Lava', top: 0xff8a1f, body: 0xff8a1f, pattern: PATTERN.leaves },
  { name: 'Pink coral', top: 0xff8f9f, body: 0xff8f9f, pattern: PATTERN.leaves },
  { name: 'Purple coral', top: 0xa884ec, body: 0xa884ec, pattern: PATTERN.leaves },
  model('Seaweed', 'seaweed', 0x3aa88a, { soft: true }),
  model('Shell', 'shell', 0xffc9b8, { soft: true, turns: true }),
  // A tool, not a block: it builds a whole surprise building and is never stored in a world.
  model('Surprise building', 'cottage', 0xd9574a, { first: true }),
  model('Sofa', 'sofa', 0x7a6cf0, { turns: true }),
  model('Bookcase', 'bookcase', 0xc98645, { turns: true }),
  model('Drawers', 'drawers', 0xc98645, { turns: true }),
  model('Cooker', 'cooker', 0xfffaf0, { turns: true }),
  model('Bath', 'bath', 0xffffff, { turns: true }),
  model('Toilet', 'toilet', 0xffffff, { turns: true }),
  model('Trampoline', 'trampoline', 0x3c9be8, { tab: 'toys', toy: true }),
  model('Slide', 'slide', 0xf0504a, { tab: 'toys', toy: true, turns: true }),
  model('Swing', 'swing', 0xffcb2e, { tab: 'toys', toy: true, turns: true }),
  model('Music box', 'musicbox', 0xb784f0, { tab: 'toys', toy: true, turns: true }),
]

export const id = (name: string) => BLOCKS.findIndex((b) => b.name === name) + 1

export const EGG = id('Egg'), CHEST = id('Chest')
export const SURPRISE = id('Surprise building'), LAVA = id('Lava')
export const isTreasure = (block: number) => block === EGG || block === CHEST
/** Fills its whole cell, so it hides what is behind it. */
export const isCube = (block: number) => block > 0 && !BLOCKS[block - 1].shape
