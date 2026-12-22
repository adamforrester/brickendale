import { id } from './blocks'

export interface Cell { x: number; y: number; z: number }
export interface Hit extends Cell { nx: number; ny: number; nz: number }
type Vec = { x: number; y: number; z: number }

/**
 * The block grid plus the "cut": the highest layer currently shown.
 * Layers above the cut still exist, but can't be seen, tapped or changed.
 */
export class World {
  readonly cells: Uint8Array
  cut: number

  constructor(readonly w = 24, readonly h = 16, readonly d = 24) {
    this.cells = new Uint8Array(w * h * d)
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
  visible(x: number, y: number, z: number) { return y <= this.cut ? this.get(x, y, z) : 0 }

  /** Highest layer holding any block. */
  highest() {
    const layer = this.w * this.d
    for (let i = this.cells.length - 1; i >= 0; i--) if (this.cells[i]) return Math.floor(i / layer)
    return 0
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
  place(c: Cell, block: number) {
    if (!this.inside(c.x, c.y, c.z) || this.get(c.x, c.y, c.z)) return false
    this.set(c.x, c.y, c.z, block)
    // Building up out of a cut-away view lifts the view, so a new block is never invisible.
    if (c.y > this.cut) this.setCut(c.y)
    return true
  }

  /** The bottom layer can't be dug, so there is never a hole through the world. */
  dig(c: Cell) {
    const block = this.visible(c.x, c.y, c.z)
    if (!block || c.y === 0) return 0
    this.set(c.x, c.y, c.z, 0)
    return block
  }

  /** Highest visible block in a column, or -1. */
  surface(x: number, z: number) {
    for (let y = this.cut; y >= 0; y--) if (this.get(x, y, z)) return y
    return -1
  }

  /** First visible block along a ray, and which face it entered through. */
  raycast(o: Vec, dir: Vec): Hit | null {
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
      if (this.get(cell[0], cell[1], cell[2])) {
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

/** The Meadow: rolling grass, a sandy hollow, a few trees and boulders, and open space to build. */
export function meadow() {
  const world = new World()
  const [grass, dirt, sand, stone, log, leaves] =
    ['Grass', 'Dirt', 'Sand', 'Stone', 'Log', 'Leaves'].map(id)
  const bump = (x: number, z: number, cx: number, cz: number, r: number) =>
    Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (r * r))

  for (let x = 0; x < world.w; x++) for (let z = 0; z < world.d; z++) {
    const hollow = bump(x, z, 17, 17, 3.6)
    const top = Math.round(6 + 4.4 * bump(x, z, 3, 3, 5.5) + 2.2 * bump(x, z, 20, 4, 4) - 2 * hollow)
    for (let y = 0; y <= top; y++) {
      world.set(x, y, z, y === top ? (hollow > 0.42 ? sand : grass) : y > top - 3 ? dirt : stone)
    }
  }

  const tree = (x: number, z: number, trunk: number) => {
    const base = world.surface(x, z)
    const crown = base + trunk
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      world.set(x + dx, crown, z + dz, leaves)
      if (!dx || !dz) world.set(x + dx, crown + 1, z + dz, leaves)
    }
    for (let y = base + 1; y < crown; y++) world.set(x, y, z, log)
  }
  tree(4, 14, 3); tree(8, 20, 2); tree(20, 5, 2); tree(12, 3, 3)
  for (const [x, z] of [[21, 12], [22, 12], [21, 11], [2, 20]]) world.set(x, world.surface(x, z) + 1, z, stone)
  return world
}
