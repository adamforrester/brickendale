import { BLOCKS, isCube } from './blocks'
import type { Cell, World } from './world'

/**
 * Going inside. A room is not a separate place: it is the cells of the real
 * building, with the ceiling and the walls nearest the child left undrawn.
 */
const LARGEST = 220 // cells of floor; anything bigger is a garden, not a room
const WAYS = [[1, 0], [-1, 0], [0, 1], [0, -1]]

/** Walls, doors, windows and roofs keep the weather out. */
function barrier(w: World, x: number, y: number, z: number) {
  const block = w.get(x, y, z)
  return !!block && (isCube(block) || !!BLOCKS[block - 1].inWall || BLOCKS[block - 1].shape === 'roof')
}

export class Room {
  /** Free height above each floor cell, by column. Fixed on the way in, so whatever is built inside stays in view. */
  private high = new Map<number, number>()
  readonly tall: number
  readonly middle: Cell
  readonly size: { x: number; z: number }
  readonly roofed: boolean

  constructor(private w: World, readonly y: number, readonly floor: Set<number>) {
    this.takeInFurniture()
    const over = (x: number, z: number, from: number) => {
      let at = from
      while (at <= y + 7 && at < w.h && !barrier(w, x, at, z)) at++
      return at > y + 7 || at >= w.h ? Infinity : at - y
    }
    for (const c of this.columns()) {
      let from = y
      while (from < y + 3 && barrier(w, c.x, from, c.z)) from++ // a counter or step
      this.high.set(this.key(c.x, c.z), over(c.x, c.z, from))
    }
    // A block floating in the room, such as a cupboard, is not the ceiling: there is room above it too.
    for (let more = true; more;) {
      more = false
      for (const c of this.columns()) {
        const k = this.key(c.x, c.z), top = this.high.get(k)!
        if (top === Infinity || barrier(w, c.x, y + top + 1, c.z)) continue
        if (!WAYS.some(([dx, dz]) => (this.high.get(this.key(c.x + dx, c.z + dz)) ?? 0) > top + 1)) continue
        this.high.set(k, over(c.x, c.z, y + top + 1))
        more = true
      }
    }
    const tops = [...this.high.values()].filter((v) => v !== Infinity)
    this.roofed = tops.length * 2 > floor.size
    this.tall = tops.length ? Math.min(6, Math.max(2, ...tops)) : 3
    const xs = this.columns().map((c) => c.x), zs = this.columns().map((c) => c.z)
    const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]
    this.size = { x: x1 - x0 + 1, z: z1 - z0 + 1 }
    this.middle = { x: (x0 + x1 + 1) / 2, y, z: (z0 + z1 + 1) / 2 }
  }

  private key(x: number, z: number) { return x + this.w.w * z }
  columns() { return [...this.floor].map((k) => ({ x: k % this.w.w, y: this.y, z: Math.floor(k / this.w.w) })) }
  covers(x: number, z: number) { return x >= 0 && x < this.w.w && this.floor.has(this.key(x, z)) }
  /** Is somebody in this cell in the room? */
  has(c: Cell) { return this.covers(c.x, c.z) && c.y >= this.y - 2 && c.y <= this.y + this.tall }

  /** Low blocks used as counters or steps belong to the room, not to its walls. */
  private takeInFurniture() {
    const { w, y } = this
    for (let more = true; more;) {
      more = false
      for (const c of this.columns()) for (const [dx, dz] of WAYS) {
        const x = c.x + dx, z = c.z + dz
        if (this.covers(x, z) || !w.inside(x, y, z) || barrier(w, x, y + 1, z)) continue
        const block = w.get(x, y, z)
        if (!block || BLOCKS[block - 1].inWall) continue
        if (!WAYS.every(([ex, ez]) => this.covers(x + ex, z + ez) || barrier(w, x + ex, y, z + ez))) continue
        // Its neighbours must be room, or wall that goes on up: a low garden wall has open air beyond.
        if (!WAYS.every(([ex, ez]) => this.covers(x + ex, z + ez) || barrier(w, x + ex, y + 1, z + ez) || this.low(x + ex, z + ez))) continue
        this.floor.add(this.key(x, z))
        more = true
      }
    }
  }
  private low(x: number, z: number) { return barrier(this.w, x, this.y, z) && WAYS.some(([dx, dz]) => this.covers(x + dx, z + dz)) }

  /** Which cells of the world to show, looking from a given quarter turn. */
  view(quarter: number) {
    const { w, y } = this, show = new Uint8Array(w.cells.length)
    // Where the camera is: +x +z to begin with, then a quarter turn at a time.
    const [sx, sz] = [[1, 1], [1, -1], [-1, -1], [-1, 1]][quarter]
    let deep = 1 // show further down if the floor has been dug
    for (const c of this.columns()) { let d = 1; while (d < 6 && y - d > 0 && !w.get(c.x, y - d, c.z)) d++; deep = Math.max(deep, d) }
    const fill = (x: number, z: number, to: number) => { for (let at = Math.max(0, y - deep); at < Math.min(w.h, to); at++) show[w.index(x, at, z)] = 1 }
    for (const c of this.columns()) {
      fill(c.x, c.z, y + Math.min(this.tall, this.high.get(this.key(c.x, c.z)) ?? this.tall))
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        const x = c.x + dx, z = c.z + dz
        if (this.covers(x, z) || !w.inside(x, 0, z)) continue
        if (this.covers(x - sx, z) || this.covers(x, z - sz) || this.covers(x - sx, z - sz)) continue // in front
        if (dx && dz && !this.covers(x + sx, z + sz)) continue // only the far corner
        fill(x, z, y + this.tall)
      }
    }
    return show
  }
}

/** The enclosed floor around a cell, or null if it runs outdoors. `mend` treats gaps one block wide as if they were shut. */
function flood(w: World, start: Cell, mend: boolean): Set<number> | null {
  const { y } = start, seen = new Set([start.x + w.w * start.z]), queue = [start]
  for (const c of queue) {
    if (!c.x || !c.z || c.x === w.w - 1 || c.z === w.d - 1 || seen.size > LARGEST) return null
    for (const [dx, dz] of WAYS) {
      const x = c.x + dx, z = c.z + dz, k = x + w.w * z
      if (seen.has(k) || barrier(w, x, y, z)) continue
      if (mend && ((barrier(w, x - 1, y, z) && barrier(w, x + 1, y, z)) || (barrier(w, x, y, z - 1) && barrier(w, x, y, z + 1)))) continue
      seen.add(k)
      queue.push({ x, y, z })
    }
  }
  return mend && seen.size < 3 ? null : seen
}
export function roomAt(w: World, c: Cell): Room | null {
  let { y } = c
  if (barrier(w, c.x, y, c.z)) return null
  while (y > c.y - 2 && y > 1 && !w.get(c.x, y - 1, c.z)) y--
  if (!w.get(c.x, y - 1, c.z)) return null
  const start = { ...c, y }, floor = flood(w, start, false) ?? flood(w, start, true)
  return floor && new Room(w, y, floor)
}

/** The room a door leads into. If there is one on both sides, the one with a roof, then the smaller. */
export function roomBehind(w: World, door: Cell): Room | null {
  const [dx, dz] = w.metaAt(door) % 2 ? [1, 0] : [0, 1]
  const rooms = [1, -1].flatMap((s) => roomAt(w, { x: door.x + s * dx, y: door.y, z: door.z + s * dz }) ?? [])
  return rooms.sort((a, b) => Number(b.roofed) - Number(a.roofed) || a.floor.size - b.floor.size)[0] ?? null
}

/** The next room up or down in the same building. */
export function storey(w: World, room: Room, way: 1 | -1): Room | null {
  for (let y = room.y + way * 2; y > 0 && y < w.h - 1 && Math.abs(y - room.y) < 9; y += way) {
    for (const c of room.columns()) {
      if (barrier(w, c.x, y, c.z) || !barrier(w, c.x, y - 1, c.z)) continue
      const next = roomAt(w, { ...c, y })
      if (next?.roofed && next.y === y && (way < 0 || y > room.y + room.tall)) return next
    }
  }
  return null
}
