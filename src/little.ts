import { BLOCKS, isCube } from './blocks'
import type { Bit, Cell, Hit, World } from './world'

/**
 * Little things for inside a house, on a grid of half blocks.
 * `small` things stand on the floor or on furniture, four to a block.
 * `wall` things hang on walls. A `rug` covers one block of floor.
 */
export interface LittleDef { name: string; sort: 'small' | 'wall' | 'rug'; looks?: number }
/** Append only: saves store the index. `looks` is how many versions tapping it goes through; without it, tapping turns it. */
export const LITTLE: LittleDef[] = [
  { name: 'Teddy', sort: 'small' },
  { name: 'Cake', sort: 'small', looks: 3 },
  { name: 'Picture', sort: 'wall', looks: 5 },
  { name: 'Rug', sort: 'rug', looks: 5 },
  { name: 'Plant', sort: 'small', looks: 3 },
  { name: 'Little lamp', sort: 'small', looks: 4 },
  { name: 'Books', sort: 'small' },
  { name: 'Teapot', sort: 'small' },
  { name: 'Fish bowl', sort: 'small', looks: 3 },
  { name: 'Clock', sort: 'wall', looks: 3 },
  { name: 'Fruit bowl', sort: 'small' },
  { name: 'Toy car', sort: 'small' },
  { name: 'Ball', sort: 'small', looks: 4 },
  { name: 'Toy bricks', sort: 'small' },
  { name: 'Duck', sort: 'small' },
  { name: 'Radio', sort: 'small' },
  { name: 'Flags', sort: 'wall', looks: 2 },
  { name: 'Mirror', sort: 'wall', looks: 3 },
]
export const LITTLE_FROM = 2000 // tray ids for little things
export const MOST = 500 // per world

/** Furniture with a flat top, and how high it is. */
const FLAT: Record<string, number> = { table: 0.665, chair: 0.48, bed: 0.47, sofa: 0.44, bookcase: 1, cooker: 0.9, drawers: 0.82 }
/** Quarter turn to the direction it faces. */
export const FACES = [[0, 1], [1, 0], [0, -1], [-1, 0]]
const shape = (w: World, x: number, y: number, z: number) => { const b = w.get(x, y, z); return b ? BLOCKS[b - 1].shape : undefined }

/** The wall a hanging thing is on. */
export function wallOf(b: Bit): Cell { return { x: b.x - FACES[b.t][0], y: b.y, z: b.z - FACES[b.t][1] } }

/** The middle of a little thing's bottom, or of its back if it hangs on a wall. */
export function place(w: World, b: Bit) {
  if (LITTLE[b.k].sort === 'rug') return { x: b.x + 0.5, y: b.y, z: b.z + 0.5 }
  if (LITTLE[b.k].sort === 'wall') {
    const [nx, nz] = FACES[b.t], along = b.a / 2 - 0.25
    return { x: b.x + 0.5 - nx / 2 + (nx ? 0 : along), y: b.y + 0.25 + b.b / 2, z: b.z + 0.5 - nz / 2 + (nz ? 0 : along) }
  }
  return { x: b.x + 0.25 + b.a / 2, y: b.y + (FLAT[shape(w, b.x, b.y, b.z) ?? ''] ?? 0), z: b.z + 0.25 + b.b / 2 }
}

/** Is there still something holding it up? */
function rests(w: World, b: Bit) {
  if (!w.inside(b.x, b.y, b.z) || isCube(w.get(b.x, b.y, b.z))) return false
  const on = shape(w, b.x, b.y, b.z), { sort } = LITTLE[b.k]
  if (sort === 'wall') { const c = wallOf(b); return isCube(w.get(c.x, c.y, c.z)) }
  if (sort === 'small' && on && on in FLAT) return true
  return isCube(w.get(b.x, b.y - 1, b.z)) && (sort === 'rug' || !on || !!BLOCKS[w.get(b.x, b.y, b.z) - 1].soft)
}
/** Two things that would be in the same place. */
function clash(a: Bit, b: Bit) {
  const sort = LITTLE[a.k].sort
  return a !== b && LITTLE[b.k].sort === sort && a.x === b.x && a.y === b.y && a.z === b.z
    && (sort === 'rug' || (a.a === b.a && a.b === b.b && (sort !== 'wall' || a.t === b.t)))
}
export const fits = (w: World, b: Bit, but: Bit | null = null) => rests(w, b) && !w.bits.some((o) => o !== but && clash(b, o))

/** Takes away anything whose table, wall or floor has gone. */
export function tidy(w: World) {
  const kept = w.bits.filter((b) => rests(w, b))
  if (kept.length < w.bits.length) w.bits = kept
}

type Vec = { x: number; y: number; z: number }
/** Where a little thing would go if a child points along this ray, or null. */
export function spotFor(w: World, k: number, h: Hit, o: Vec, d: Vec, turn = 0): Bit | null {
  const cut = (axis: 'x' | 'y' | 'z', at: number) => { const t = (at - o[axis]) / d[axis]; return { x: o.x + d.x * t, y: o.y + d.y * t, z: o.z + d.z * t } }
  const p = h.nx ? cut('x', h.x + (h.nx > 0 ? 1 : 0)) : h.nz ? cut('z', h.z + (h.nz > 0 ? 1 : 0)) : cut('y', h.y + (h.ny > 0 ? 1 : 0))
  const half = (v: number, cell: number) => (v - cell < 0.5 ? 0 : 1)
  const cube = isCube(w.get(h.x, h.y, h.z)), { sort } = LITTLE[k]
  const c = { x: h.x + h.nx, y: h.y + h.ny, z: h.z + h.nz }
  if (sort === 'wall') {
    if (!cube || h.ny) return null
    const t = FACES.findIndex(([x, z]) => x === h.nx && z === h.nz)
    return { k, ...c, a: half(h.nx ? p.z : p.x, h.nx ? c.z : c.x), b: half(p.y, c.y), t, v: 0 }
  }
  if (!cube) { // on or under a piece of furniture
    const top = FLAT[shape(w, h.x, h.y, h.z) ?? ''] ?? 0, q = cut('y', h.y + top)
    return { k, x: h.x, y: h.y, z: h.z, a: sort === 'rug' ? 0 : half(q.x, h.x), b: sort === 'rug' ? 0 : half(q.z, h.z), t: turn, v: 0 }
  }
  while (c.y > 1 && !w.get(c.x, c.y - 1, c.z)) c.y-- // pointing at a wall: on the floor below
  const near = { a: h.nx ? (h.nx > 0 ? 0 : 1) : half(p.x, c.x), b: h.nz ? (h.nz > 0 ? 0 : 1) : half(p.z, c.z) }
  return { k, ...c, ...(sort === 'rug' ? { a: 0, b: 0 } : near), t: turn, v: 0 }
}

/** The first free place in or on a cell, for the keyboard. */
export function anywhere(w: World, k: number, c: Cell, turn: number, seen: (c: Cell) => boolean): Bit | null {
  const { sort } = LITTLE[k], tries: Bit[] = []
  if (sort === 'wall') for (const b of [1, 0]) for (let t = 0; t < 4; t++) for (const a of [0, 1]) for (const y of [c.y, c.y + 1]) tries.push({ k, ...c, y, a, b, t, v: 0 })
  else for (const b of [1, 0]) for (const a of [0, 1]) tries.push({ k, ...c, a: sort === 'rug' ? 0 : a, b: sort === 'rug' ? 0 : b, t: turn, v: 0 })
  return tries.find((b) => fits(w, b) && (sort !== 'wall' || seen(wallOf(b)))) ?? null
}

/** The next version of a little thing: another look, or a quarter turn. */
export function changedBit(b: Bit): Bit {
  const { looks } = LITTLE[b.k]
  return looks ? { ...b, v: (b.v + 1) % looks } : { ...b, t: (b.t + 1) % 4 }
}

export const packBits = (bits: Bit[]) => bits.map((b) => [b.k, b.x, b.y, b.z, b.a, b.b, b.t, b.v])
export const unpackBits = (rows: unknown): Bit[] => (Array.isArray(rows) ? rows : [])
  .filter((r) => Array.isArray(r) && r.length === 8 && r.every((n) => Number.isInteger(n) && n >= 0) && r[0] < LITTLE.length && r[6] < 4)
  .map(([k, x, y, z, a, b, t, v]) => ({ k, x, y, z, a, b, t, v: v % (LITTLE[k].looks ?? 1) }))
