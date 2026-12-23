import { BLOCKS, CHEST, EGG, id, isTreasure } from './blocks'
import { CREATURES } from './creatures'
import { PLACED, SIDES, type Cell, type Random, type World } from './world'

export const HIDDEN = 14 // always this many buried, so a world never runs out
export const PATIENCE = 6 // digs without a find before treasure comes to the child

const GROUND = ['Dirt', 'Sand', 'Stone'].map(id)
const SURFACE = [...GROUND, id('Grass')]

/** What a child has collected in one world. */
export interface Finds { creatures: number[]; items: number[]; dry: number }
export type Prize = { creature: number; stars: number; fresh: boolean } | { item: number; stars: number; fresh: boolean }

const natural = (w: World, c: Cell, kinds: number[]) =>
  kinds.includes(w.get(c.x, c.y, c.z)) && !(w.metaAt(c) & PLACED)

function buried(world: World): Cell[] {
  const out: Cell[] = []
  world.cells.forEach((block, i) => {
    if (!isTreasure(block)) return
    const c = { x: i % world.w, y: Math.floor(i / (world.w * world.d)), z: Math.floor(i / world.w) % world.d }
    if (!world.exposed(c.x, c.y, c.z)) out.push(c)
  })
  return out
}

/** Buries treasure just under natural ground until there is enough: never under something a child built. */
export function stock(world: World, random: Random) {
  let missing = HIDDEN - world.cells.reduce((n, b) => n + (isTreasure(b) ? 1 : 0), 0)
  while (missing-- > 0) {
    const others = buried(world)
    const spots: Cell[] = []
    for (let x = 1; x < world.w - 1; x++) for (let z = 1; z < world.d - 1; z++) {
      let top = world.h - 1
      while (top > 0 && !world.get(x, top, z)) top--
      if (!natural(world, { x, y: top, z }, SURFACE)) continue
      if (others.some((o) => Math.abs(o.x - x) + Math.abs(o.z - z) < 3)) continue
      for (let y = Math.max(1, top - 4); y < top; y++) {
        const c = { x, y, z }
        if (natural(world, c, GROUND) && !world.exposed(x, y, z)) spots.push(c)
      }
    }
    if (!spots.length) return
    const c = spots[Math.floor(random() * spots.length)]
    // Two eggs for every chest: creatures are the favourite.
    world.set(c.x, c.y, c.z, random() < 0.67 ? EGG : CHEST)
  }
}

/**
 * Call after natural ground is dug. If the child has dug for a while without
 * uncovering anything, a buried treasure moves into the wall of the hole.
 */
export function dug(world: World, c: Cell, finds: Finds, random: Random) {
  const beside = SIDES.map(([x, y, z]) => ({ x: c.x + x, y: c.y + y, z: c.z + z }))
  if (beside.some((s) => isTreasure(world.get(s.x, s.y, s.z)))) { finds.dry = 0; return }
  if (++finds.dry < PATIENCE) return
  const spot = beside.find((s) => s.y > 0 && world.inside(s.x, s.y, s.z) && natural(world, s, GROUND))
  const from = buried(world)
  if (!spot || !from.length) return
  const old = from[Math.floor(random() * from.length)]
  const kind = world.get(old.x, old.y, old.z)
  world.set(old.x, old.y, old.z, world.ground(old.x, old.y, old.z))
  world.set(spot.x, spot.y, spot.z, kind)
  finds.dry = 0
}

export const isNatural = (world: World, c: Cell) => natural(world, c, SURFACE)

/** Something new every time until the set is complete, so there is no such thing as a bad egg. */
export function open(kind: number, finds: Finds, random: Random): Prize {
  const draw = (all: number[], have: number[], stars: (n: number) => number) => {
    const unseen = all.filter((n) => !have.includes(n))
    const pool = unseen.length ? unseen : all
    const weight = (n: number) => [0, 6, 3, 1][stars(n)]
    let roll = random() * pool.reduce((sum, n) => sum + weight(n), 0)
    const pick = pool.find((n) => (roll -= weight(n)) < 0) ?? pool[pool.length - 1]
    if (unseen.length) have.push(pick)
    return { pick, stars: stars(pick), fresh: unseen.length > 0 }
  }
  if (kind === EGG) {
    const { pick, ...rest } = draw(CREATURES.map((_, i) => i), finds.creatures, (n) => CREATURES[n].stars)
    return { creature: pick, ...rest }
  }
  const items = BLOCKS.flatMap((b, i) => (b.tab === 'treasure' ? [i + 1] : []))
  const { pick, ...rest } = draw(items, finds.items, (n) => BLOCKS[n - 1].stars!)
  return { item: pick, ...rest }
}

/** How close a dug cell is to buried treasure: 2 is hot, 1 is warm, 0 is neither. */
export function warmth(world: World, c: Cell) {
  const near = Math.min(...buried(world).map((t) => Math.hypot(t.x - c.x, t.y - c.y, t.z - c.z)))
  return near <= 2.3 ? 2 : near <= 4.2 ? 1 : 0
}

/** Somewhere worth sparkling: an unopened find if there is one, else the grass above a buried one. */
export function hint(world: World, random: Random): Cell | null {
  const shown: Cell[] = [], above: Cell[] = []
  world.cells.forEach((block, i) => {
    if (!isTreasure(block)) return
    const c = { x: i % world.w, y: Math.floor(i / (world.w * world.d)), z: Math.floor(i / world.w) % world.d }
    if (world.exposed(c.x, c.y, c.z)) { shown.push(c); return }
    let top = world.h - 1
    while (top > 0 && !world.get(c.x, top, c.z)) top--
    if (natural(world, { x: c.x, y: top, z: c.z }, SURFACE)) above.push({ x: c.x, y: top + 1, z: c.z })
  })
  const from = shown.length ? shown : above
  return from[Math.floor(random() * from.length)] ?? null
}
