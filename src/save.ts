import type { Theme } from './land'
import { packBits, tidy, unpackBits } from './little'
import type { Finds } from './treasure'
import type { Look } from './wear'
import { World } from './world'

/**
 * Everything stays in this browser. Each child has a collection that follows
 * them everywhere, and a shelf of worlds. Nothing in the game deletes a world.
 */
/** `people` are the characters a child has made; `wear` is what each creature is dressed in. */
export interface Child { v: 2; finds: Finds; worlds: number[]; people?: Look[]; wear?: Record<number, Look> }
export interface SavedWorld { v: 2; theme: Theme; cells: string; meta: string; out: number[]; picture: string; bits?: number[][] }
export const SHELF = 24 // worlds per child; three full shelves fit easily in a browser's storage

const childKey = (child: number) => `brickendale.child.${child}`
const worldKey = (child: number, world: number) => `brickendale.child.${child}.world.${world}`

/** Run-length pairs as base64. A whole world is a few kilobytes. */
export function pack(data: Uint8Array) {
  let text = ''
  for (let i = 0; i < data.length;) {
    let n = 1
    while (n < 255 && data[i + n] === data[i] && i + n < data.length) n++
    text += String.fromCharCode(n, data[i])
    i += n
  }
  return btoa(text)
}
export function unpacked(packed: string) {
  const text = atob(packed), out: number[] = []
  for (let i = 0; i < text.length; i += 2) for (let n = text.charCodeAt(i); n > 0; n--) out.push(text.charCodeAt(i + 1))
  return Uint8Array.from(out)
}
export function unpack(packed: string, into: Uint8Array) {
  const text = atob(packed)
  let at = 0
  for (let i = 0; i < text.length; i += 2) {
    const n = text.charCodeAt(i)
    into.fill(text.charCodeAt(i + 1), at, at += n)
  }
  if (at !== into.length) throw new Error('save does not fit this world')
}

function get<T extends { v: number }>(key: string, v: number): T | null {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? 'null') as T | null
    return value?.v === v ? value : null
  } catch { return null }
}
function put(key: string, value: object) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true } catch { return false }
}

export function readChild(child: number): Child {
  return get<Child>(childKey(child), 2) ?? adopt(child) ?? { v: 2, finds: { creatures: [], items: [], dry: 0 }, worlds: [] }
}
export const writeChild = (child: number, value: Child) => put(childKey(child), value)
export const readWorld = (child: number, world: number) => get<SavedWorld>(worldKey(child, world), 2)
export function writeWorld(child: number, id: number, world: World, rest: Pick<SavedWorld, 'theme' | 'out' | 'picture'>) {
  const value: SavedWorld = { v: 2, cells: pack(world.cells), meta: pack(world.meta), bits: packBits(world.bits), ...rest }
  // If storage is full, the world matters more than its picture.
  return put(worldKey(child, id), value) || put(worldKey(child, id), { ...value, picture: '' })
}

/**
 * Reads a saved world. Worlds saved before the land grew come back at their old
 * size, for `grown` in land.ts to extend. Null if the save is damaged.
 */
export function openWorld(save: SavedWorld, size: number): World | null {
  try {
    const cells = unpacked(save.cells), meta = unpacked(save.meta)
    for (const side of [size, 24]) {
      const world = new World(side)
      if (cells.length !== world.cells.length || meta.length !== cells.length) continue
      world.cells.set(cells)
      world.meta.set(meta)
      world.bits = unpackBits(save.bits)
      tidy(world)
      return world
    }
  } catch { /* damaged */ }
  return null
}
/** Keeps a copy of a small world from before it grew, once. */
export function keepSmall(child: number, id: number, save: SavedWorld) {
  const key = worldKey(child, id) + '.small'
  if (!get(key, 2)) put(key, { ...save, picture: '' })
}

/** The first version kept one world per child. It becomes the first on their shelf; the original is left in place. */
function adopt(child: number): Child | null {
  const old = get<{ v: number; cells: string; meta: string; finds: Finds; out: number[]; picture: string }>(`brickendale.world.${child}`, 1)
  if (!old) return null
  const { finds, cells, meta, out, picture } = old
  const moved: Child = { v: 2, finds, worlds: [0] }
  put(worldKey(child, 0), { v: 2, theme: 'meadow', cells, meta, out, picture } satisfies SavedWorld)
  put(childKey(child), moved)
  return moved
}
