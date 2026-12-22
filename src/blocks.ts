/** Surface patterns are drawn in the block shader (see stage.ts). */
export const PATTERN = { plain: 0, grass: 1, speckle: 2, planks: 3, log: 4, leaves: 5, brick: 6 } as const

export interface BlockDef {
  name: string // for screen readers and developers; never shown on screen
  top: number
  body: number
  pattern: number
}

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
]

export const id = (name: string) => BLOCKS.findIndex((b) => b.name === name) + 1
