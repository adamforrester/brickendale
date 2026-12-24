import { BLOCKS, id, isCube, isTreasure, LAVA } from './blocks'

export interface Cell { x: number; y: number; z: number }
export interface Hit extends Cell { nx: number; ny: number; nz: number }
/** A little thing in a house (see little.ts): its kind, cell, which half each way, quarter turn and look. Never changed in place. */
export interface Bit extends Cell { k: number; a: number; b: number; t: number; v: number }
type Vec = { x: number; y: number; z: number }

const STONE = id('Stone')
/** What the land is made of, where treasure can hide. */
export const GROUND = ['Dirt', 'Sand', 'Stone', 'Dark rock'].map(id)
export const SIDES = [[0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]] as const

/** Per-cell details, packed in World.meta: bits 0-1 are quarter turns. */
export const OPEN = 4, PLACED = 8

/**
 * The block grid plus the "cut": the highest layer currently shown.
 * Layers above the cut still exist, but can't be seen, tapped or changed.
 */
/** The four cells around one, on the same level. */
export const besides = (c: Cell): Cell[] => [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, z]) => ({ x: c.x + x, y: c.y, z: c.z + z }))

export class World {
  readonly cells: Uint8Array
  readonly meta: Uint8Array
  cut: number
  bits: Bit[] = []
  /** While inside a room, the only cells that can be seen or touched. */
  view: Uint8Array | null = null

  constructor(readonly w = 24, readonly h = 16, readonly d = w) {
    this.cells = new Uint8Array(w * h * d)
    this.meta = new Uint8Array(w * h * d)
    this.cut = h - 1
  }

  index(x: number, y: number, z: number) { return x + this.w * (z + this.d * y) }
  inside(x: number, y: number, z: number) {
    return x >= 0 && y >= 0 && z >= 0 && x < this.w && y < this.h && z < this.d
  }
  get(x: number, y: number, z: number) { return this.inside(x, y, z) ? this.cells[this.index(x, y, z)] : 0 }
  set(x: number, y: number, z: number, block: number) {
    if (this.inside(x, y, z)) this.cells[this.index(x, y, z)] = block
  }
  metaAt(c: Cell) { return this.meta[this.index(c.x, c.y, c.z)] }
  setMeta(c: Cell, value: number) { this.meta[this.index(c.x, c.y, c.z)] = value }

  /** Treasure stays disguised as plain ground until something beside it is dug away. */
  exposed(x: number, y: number, z: number) {
    return SIDES.some(([dx, dy, dz]) => this.inside(x + dx, y + dy, z + dz) && !isCube(this.look(x + dx, y + dy, z + dz)))
  }
  private look(x: number, y: number, z: number) {
    const block = this.get(x, y, z)
    return isTreasure(block) ? STONE : block
  }
  /** What a cell looks like, which for buried treasure is not what it is. */
  shown(x: number, y: number, z: number) {
    const block = this.visible(x, y, z)
    return isTreasure(block) && !this.exposed(x, y, z) ? this.ground(x, y, z) : block
  }
  /** Plain ground matching a cell's surroundings. */
  ground(x: number, y: number, z: number) {
    for (const [dx, , dz] of SIDES) if ((dx || dz) && GROUND.includes(this.get(x + dx, y, z + dz))) return this.get(x + dx, y, z + dz)
    return STONE
  }

  /** Can a creature stand here? */
  free(x: number, y: number, z: number) {
    if (x < 0 || z < 0 || x >= this.w || z >= this.d || y < 0) return false
    const block = this.get(x, y, z)
    if (!block || BLOCKS[block - 1].soft) return true
    return BLOCKS[block - 1].shape === 'door' && !!(this.metaAt({ x, y, z }) & OPEN)
  }
  standable(x: number, y: number, z: number) { return y > 0 && this.free(x, y, z) && !this.free(x, y - 1, z) && this.get(x, y - 1, z) !== LAVA }

  visible(x: number, y: number, z: number) { return y <= this.cut && (!this.view || this.seen({ x, y, z })) ? this.get(x, y, z) : 0 }
  /** Is this place in view, whether or not anything is there? */
  seen(c: Cell) { return this.inside(c.x, c.y, c.z) && (this.view ? !!this.view[this.index(c.x, c.y, c.z)] : c.y <= this.cut) }

  /** Highest layer holding any block. */
  highest() {
    const layer = this.w * this.d
    for (let i = this.cells.length - 1; i >= 0; i--) if (this.cells[i]) return Math.floor(i / layer)
    return 0
  }

  /** The middle of the busiest place somebody has built, or null in an untouched world. */
  homestead(): Cell | null {
    const { w, d } = this, size = 4, across = Math.ceil(w / size), counts = new Map<number, number>()
    this.meta.forEach((m, i) => {
      if (!(m & PLACED) || !this.cells[i]) return
      const spot = Math.floor((i % w) / size) + across * Math.floor((Math.floor(i / w) % d) / size)
      counts.set(spot, (counts.get(spot) ?? 0) + 1)
    })
    let best = -1, most = 0
    for (const [spot] of counts) {
      let n = 0
      for (const dx of [-1, 0, 1]) for (const dz of [-1, 0, 1]) n += (dx || dz ? 0.6 : 1) * (counts.get(spot + dx + dz * across) ?? 0)
      if (n > most) { most = n; best = spot }
    }
    if (best < 0) return null
    const x = Math.min(w - 1, (best % across) * size + 2), z = Math.min(d - 1, Math.floor(best / across) * size + 2)
    return { x, y: Math.max(1, this.surface(x, z)), z }
  }

  /** Most common block in each layer, for the layer picker. */
  layerBlocks() {
    const size = this.w * this.d
    return Array.from({ length: this.h }, (_, y) => {
      const counts = new Map<number, number>()
      for (let i = y * size; i < (y + 1) * size; i++) {
        const b = this.cells[i]
        if (b) counts.set(b, (counts.get(b) ?? 0) + 1)
      }
      return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0
    })
  }

  /** Every step visibly changes something: empty sky layers are skipped. */
  setCut(layer: number) { this.cut = layer >= this.highest() ? this.h - 1 : Math.max(0, layer) }
  layerDown() { this.setCut(Math.min(this.cut, this.highest()) - 1) }
  layerUp() { this.setCut(this.cut + 1) }

  /** Returns false when the spot is off the edge or already full (possibly by a hidden block). */
  place(c: Cell, block: number, turn = 0) {
    if (!this.inside(c.x, c.y, c.z) || this.get(c.x, c.y, c.z)) return false
    this.set(c.x, c.y, c.z, block)
    this.setMeta(c, turn | PLACED)
    // Building up out of a cut-away view lifts the view, so a new block is never invisible.
    if (c.y > this.cut) this.setCut(c.y)
    return true
  }

  private isWall(x: number, y: number, z: number) {
    const block = this.get(x, y, z)
    return !!block && (isCube(block) || !!BLOCKS[block - 1].inWall)
  }
  private walls({ x, y, z }: Cell) {
    const on = (dx: number, dz: number) => Number(this.isWall(x + dx, y, z + dz))
    return { x: on(1, 0) + on(-1, 0), z: on(0, 1) + on(0, -1) }
  }

  /** The turn that lines a door or window up with the wall it is in, or `wish` when the wall doesn't say. */
  wallTurn(c: Cell, wish: number) {
    const { x, z } = this.walls(c)
    let odd = z > x
    if (x === z) { // a corner or open ground: match a door or window directly above or below
      const mate = [-1, 1].map((dy) => ({ ...c, y: c.y + dy })).find((m) => { const b = this.get(m.x, m.y, m.z); return b && BLOCKS[b - 1].inWall })
      if (!mate) return wish
      odd = this.metaAt(mate) % 2 === 1
    }
    return (wish % 2 === 1) === odd ? wish : (wish + 1) % 4
  }

  /** Doors and windows beside `c` that were standing alone line up with it, now that it starts a wall. */
  joinWall(c: Cell) {
    if (!this.isWall(c.x, c.y, c.z)) return
    for (const n of besides(c)) {
      const block = this.get(n.x, n.y, n.z)
      if (!block || !BLOCKS[block - 1].inWall) continue
      const { x, z } = this.walls(n)
      if (x + z > 1) continue // already part of a wall: leave it how the child has it
      const meta = this.metaAt(n)
      this.setMeta(n, (meta & ~3) | this.wallTurn(n, meta & 3))
    }
  }

  /** The bottom layer can't be dug, so there is never a hole through the world. */
  dig(c: Cell) {
    const block = this.visible(c.x, c.y, c.z)
    if (!block || c.y === 0) return 0
    this.set(c.x, c.y, c.z, 0)
    this.setMeta(c, 0)
    return block
  }

  /** Highest visible block in a column, or -1. */
  surface(x: number, z: number) {
    for (let y = this.cut; y >= 0; y--) if (this.visible(x, y, z)) return y
    return -1
  }

  /** First visible block along a ray, and which face it entered through. `through` looks past furniture to whole blocks. */
  raycast(o: Vec, dir: Vec, through = false): Hit | null {
    const O = [o.x, o.y, o.z], D = [dir.x, dir.y, dir.z]
    const size = [this.w, Math.min(this.cut + 1, this.h), this.d]
    let near = 0, far = Infinity, axis = 1
    for (let a = 0; a < 3; a++) {
      if (Math.abs(D[a]) < 1e-9) {
        if (O[a] < 0 || O[a] >= size[a]) return null
        continue
      }
      const t1 = (0 - O[a]) / D[a], t2 = (size[a] - O[a]) / D[a]
      if (Math.min(t1, t2) > near) { near = Math.min(t1, t2); axis = a }
      far = Math.min(far, Math.max(t1, t2))
    }
    if (near >= far) return null

    const step = D.map(Math.sign)
    const cell = [0, 1, 2].map((a) =>
      Math.min(size[a] - 1, Math.max(0, Math.floor(O[a] + D[a] * (near + 1e-7)))))
    const next = [0, 1, 2].map((a) =>
      step[a] ? (cell[a] + (step[a] > 0 ? 1 : 0) - O[a]) / D[a] : Infinity)

    while (cell.every((c, a) => c >= 0 && c < size[a])) {
      const block = this.visible(cell[0], cell[1], cell[2])
      if (block && (!through || isCube(block))) {
        const n = [0, 0, 0]
        n[axis] = -step[axis]
        return { x: cell[0], y: cell[1], z: cell[2], nx: n[0], ny: n[1], nz: n[2] }
      }
      axis = next.indexOf(Math.min(...next))
      cell[axis] += step[axis]
      next[axis] += Math.abs(1 / D[axis])
    }
    return null
  }
}

export type Random = () => number
/** Small seeded random generator (mulberry32). */
export function seeded(seed: number): Random {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
