import { id, isTreasure } from './blocks'
import type { Theme } from './land'
import { PLACED, type Cell, type Random, type World } from './world'

/** One block of a plan. The front of every building faces +z until it is turned. */
export interface Part extends Cell { block: number; turn: number }

const pick = <T>(list: T[], random: Random) => list[Math.floor(random() * list.length)]
const B = Object.fromEntries(['Wood planks', 'Log', 'Brick', 'Stone', 'White', 'Red', 'Yellow', 'Blue', 'Sand', 'Ice', 'Dark rock', 'Pink coral', 'Purple coral',
  'Roof', 'Door', 'Window', 'Fence', 'Lamp', 'Flowers', 'Table', 'Chair', 'Bed', 'Seaweed', 'Shell'].map((n) => [n, id(n)]))

const WALLS: Record<Theme, number[]> = {
  meadow: [B['Wood planks'], B.Brick, B.White, B.Yellow, B.Blue],
  snow: [B['Wood planks'], B.Log, B.Red, B.Stone],
  volcano: [B['Wood planks'], B['Dark rock'], B.Sand, B.Yellow],
  ocean: [B['Pink coral'], B['Purple coral'], B.Sand, B.White],
}

class Plan {
  parts: Part[] = []
  put(x: number, y: number, z: number, block: number, turn = 0) {
    this.parts = this.parts.filter((p) => p.x !== x || p.y !== y || p.z !== z)
    if (block) this.parts.push({ x, y, z, block, turn })
    return this
  }
}

function cottage(theme: Theme, random: Random) {
  const p = new Plan(), wide = random() < 0.5 ? 5 : 6, wall = pick(WALLS[theme], random)
  const corner = random() < 0.6 ? B.Log : wall, way = 2 + Math.floor(random() * (wide - 4))
  for (let y = 0; y < 2; y++) for (let x = 0; x < wide; x++) for (let z = 0; z < 4; z++) {
    const side = x === 0 || x === wide - 1, end = z === 0 || z === 3
    if (side || end) p.put(x, y, z, side && end ? corner : wall)
  }
  p.put(way, 0, 3, B.Door)
  for (let x = 1; x < wide - 1; x++) if (x !== way && random() < 0.75) p.put(x, x === way ? 1 : 0, 3, B.Window)
  p.put(0, 1, 1 + Math.floor(random() * 2), B.Window, 1).put(wide - 1, 1, 1 + Math.floor(random() * 2), B.Window, 1)
  for (let x = 0; x < wide; x++) {
    p.put(x, 2, 3, B.Roof).put(x, 2, 0, B.Roof, 2).put(x, 3, 2, B.Roof).put(x, 3, 1, B.Roof, 2)
    if (x === 0 || x === wide - 1) p.put(x, 2, 1, wall).put(x, 2, 2, wall)
  }
  p.put(1, 0, 1, B.Bed)
  p.put(wide - 2, 0, 1, random() < 0.5 ? B.Table : B.Lamp)
  return p.parts
}

function tower(theme: Theme, random: Random) {
  const p = new Plan(), wall = pick([B.Stone, ...WALLS[theme]], random), tall = 4 + Math.floor(random() * 2)
  for (let x = 0; x < 4; x++) for (let z = 0; z < 4; z++) {
    const edge = x % 3 === 0 || z % 3 === 0
    for (let y = 0; y < tall; y++) if (edge) p.put(x, y, z, wall)
    p.put(x, tall, z, wall)
    if (edge) p.put(x, tall + 1, z, B.Fence)
  }
  p.put(1, 0, 3, B.Door).put(2, 2, 3, B.Window).put(1, tall - 1, 3, B.Window).put(3, 2, 1, B.Window, 1)
  return p.put(1, tall + 1, 1, B.Lamp).put(2, 0, 1, B.Bed).parts
}

function garden(theme: Theme, random: Random) {
  const p = new Plan(), plants = theme === 'ocean' ? [B.Seaweed, B.Shell] : [B.Flowers]
  for (let x = 0; x < 5; x++) for (let z = 0; z < 5; z++) {
    if (x % 4 === 0 || z % 4 === 0) p.put(x, 0, z, x === 2 && z === 4 ? 0 : B.Fence)
    else if (random() < 0.35) p.put(x, 0, z, pick(plants, random))
  }
  return p.put(2, 0, 2, B.Table).put(1, 0, 2, B.Chair, 1).put(3, 0, 2, B.Chair, 3).put(3, 0, 1, B.Lamp).put(2, 0, 3, 0).parts
}

function igloo(theme: Theme) {
  const p = new Plan(), shell = theme === 'snow' ? B.White : theme === 'ocean' ? B['Pink coral'] : B.Sand
  for (let x = 0; x < 5; x++) for (let z = 0; z < 5; z++) for (let y = 0; y < 3; y++) {
    const r = Math.hypot(x - 2, y * 1.05, z - 2)
    if (r > 1.6 && r < 2.6) p.put(x, y, z, (x + y + z) % 3 || theme !== 'snow' ? shell : B.Ice)
  }
  return p.put(2, 0, 4, B.Door).put(2, 0, 1, B.Bed).parts
}

/** Old walls to discover and fix up. */
export function ruin(theme: Theme, random: Random) {
  const p = new Plan(), wall = theme === 'ocean' ? B.White : B.Stone
  for (let x = 0; x < 5; x++) for (let z = 0; z < 5; z++) {
    if (x % 4 && z % 4) { if (random() < 0.15) p.put(x, 0, z, theme === 'ocean' ? B.Seaweed : B.Flowers); continue }
    if (x === 2 && z === 4) continue
    const tall = Math.floor(random() * 3.4)
    for (let y = 0; y < tall; y++) p.put(x, y, z, wall)
  }
  return p.parts
}

export function surprise(theme: Theme, random: Random) {
  const round = theme === 'snow' ? 0.35 : 0.15, roll = random()
  if (roll < round) return igloo(theme)
  if (roll < round + 0.17) return tower(theme, random)
  if (roll < round + 0.32) return garden(theme, random)
  return cottage(theme, random)
}

export function turned(parts: Part[], quarters: number) {
  for (let i = 0; i < quarters % 4; i++) parts = parts.map((p) => ({ ...p, x: p.z, z: -p.x, turn: (p.turn + 1) % 4 }))
  return parts
}

/**
 * Fits a plan as near as it can to a spot: only into empty space, on ground
 * level enough to stand on, with small gaps filled in. Returns null if there is no room.
 * With `trim`, wild trees and hillside may be cut back (as parts with block 0), but
 * never treasure or anything a child or an earlier builder placed.
 */
export function fit(world: World, plan: Part[], near: Cell, reach = 10, trim = false): Part[] | null {
  const xs = plan.map((p) => p.x), zs = plan.map((p) => p.z)
  const x0 = Math.min(...xs), z0 = Math.min(...zs), w = Math.max(...xs) - x0 + 1, d = Math.max(...zs) - z0 + 1
  const tries: Cell[] = []
  for (let dx = -reach; dx <= reach; dx++) for (let dz = -reach; dz <= reach; dz++) for (const dy of [0, 1, -1, 2, -2]) {
    tries.push({ x: near.x + dx - Math.floor(w / 2), y: near.y + dy, z: near.z + dz - Math.floor(d / 2) })
  }
  const off = (c: Cell) => Math.hypot(c.x + Math.floor(w / 2) - near.x, c.z + Math.floor(d / 2) - near.z) + Math.abs(c.y - near.y) * 1.5
  tries.sort((a, b) => off(a) - off(b))
  next: for (const t of tries) {
    if (t.x < 0 || t.z < 0 || t.x + w > world.w || t.z + d > world.d || t.y < 1) continue
    const props: Part[] = []
    const cut = new Map<number, Part>()
    let floating = 0
    /** Can this cell be used, by trimming it if need be? */
    const room = (x: number, y: number, z: number) => {
      const block = world.get(x, y, z)
      if (!block) return true
      if (!trim || isTreasure(block) || world.metaAt({ x, y, z }) & PLACED) return false
      cut.set(world.index(x, y, z), { x, y, z, block: 0, turn: 0 })
      return true
    }
    for (let x = t.x; x < t.x + w; x++) for (let z = t.z; z < t.z + d; z++) {
      for (let y = t.y; y < t.y + 3; y++) if (!room(x, y, z)) continue next
      for (let y = t.y - 1; y >= 0 && !world.get(x, y, z); y--) {
        if (t.y - y > 2) continue next
        props.push({ x, y, z, block: B.Stone, turn: 0 })
        if (y === t.y - 1) floating++
      }
    }
    if (floating > (w * d) / 6) continue
    const parts = plan.map((p) => ({ ...p, x: p.x - x0 + t.x, y: p.y + t.y, z: p.z - z0 + t.z }))
    if (parts.some((p) => p.y >= world.h || !room(p.x, p.y, p.z)) || cut.size > 130) continue
    return [...cut.values(), ...props, ...parts]
  }
  return null
}

/** A surprise building placed near a spot, trying other designs if one doesn't fit. Null only when there is truly no room. */
export function surpriseAt(world: World, theme: Theme, near: Cell, quarters: number, random: Random) {
  for (let i = 0; i < 16; i++) {
    const parts = fit(world, turned(surprise(theme, random), quarters), near, i < 8 ? 10 : 16, i >= 8)
    if (parts) return parts
  }
  return null
}

export function raise(world: World, parts: Part[]) {
  for (const p of parts) {
    if (p.block) world.place(p, p.block, p.turn)
    else { world.set(p.x, p.y, p.z, 0); world.setMeta(p, 0) }
  }
}
