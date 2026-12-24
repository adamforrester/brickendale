import { fit, ruin, surprise, turned } from './buildings'
import { id } from './blocks'
import { GROUND, PLACED, seeded, World, type Random } from './world'

export const THEMES = ['meadow', 'snow', 'volcano', 'ocean'] as const
export type Theme = (typeof THEMES)[number]
/** The block that pictures each theme. */
export const FACE: Record<Theme, number> = { meadow: id('Grass'), snow: id('Snow'), volcano: id('Lava'), ocean: id('Pink coral') }

const [GRASS, DIRT, SAND, STONE, LOG, LEAVES, SNOW, ICE, PINE, ROCK, LAVA, PINK, PURPLE, WEED, SHELL, FLOWERS] =
  ['Grass', 'Dirt', 'Sand', 'Stone', 'Log', 'Leaves', 'Snow', 'Ice', 'Snowy pine', 'Dark rock', 'Lava', 'Pink coral', 'Purple coral', 'Seaweed', 'Shell', 'Flowers'].map(id)

interface Bump { x: number; z: number; r: number; h: number }
const lift = (list: Bump[], x: number, z: number) =>
  list.reduce((sum, b) => sum + b.h * Math.exp(-((x - b.x) ** 2 + (z - b.z) ** 2) / (b.r * b.r)), 0)

function clear(world: World) { world.cells.fill(0); world.meta.fill(0); world.cut = world.h - 1 }

function tree(world: World, x: number, z: number, trunk: number, leaves = LEAVES) {
  const base = world.surface(x, z), crown = base + trunk
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
    if (leaves === LEAVES || !dx || !dz) world.set(x + dx, crown, z + dz, leaves)
    if (!dx || !dz) world.set(x + dx, crown + 1, z + dz, leaves === LEAVES || (!dx && !dz) ? leaves : 0)
  }
  if (leaves === PINE) world.set(x, crown + 2, z, PINE)
  for (let y = base + 1; y < crown; y++) world.set(x, y, z, LOG)
}

/** A fixed meadow with nothing random in it, for tests. */
export function meadow(world = new World()) {
  clear(world)
  const hills = [{ x: 3, z: 3, r: 5.5, h: 4.4 }, { x: 20, z: 4, r: 4, h: 2.2 }], hole = [{ x: 17, z: 17, r: 3.6, h: 1 }]
  for (let x = 0; x < world.w; x++) for (let z = 0; z < world.d; z++) {
    const hollow = lift(hole, x, z), top = Math.round(6 + lift(hills, x, z) - 2 * hollow)
    for (let y = 0; y <= top; y++) world.set(x, y, z, y === top ? (hollow > 0.42 ? SAND : GRASS) : y > top - 3 ? DIRT : STONE)
  }
  tree(world, 4, 14, 3); tree(world, 8, 20, 2); tree(world, 20, 5, 2); tree(world, 12, 3, 3)
  for (const [x, z] of [[21, 12], [22, 12], [21, 11], [2, 20]]) world.set(x, world.surface(x, z) + 1, z, STONE)
  return world
}

/** A tiny scene that stands for each theme on its "new world" button. */
export function miniature(theme: Theme) {
  const size = theme === 'volcano' ? 7 : 5, world = new World(size, 9, size)
  const put = (block: number, ...at: number[][]) => at.forEach(([x, y, z]) => world.set(x, y, z, block))
  const heights = {
    meadow: [[2, 2, 1, 1, 1], [2, 1, 1, 1, 1], [1, 1, 1, 1, 1], [1, 1, 1, 1, 1], [1, 1, 1, 1, 1]],
    snow: [[4, 3, 2, 1, 1], [3, 3, 2, 1, 1], [2, 2, 1, 1, 1], [1, 1, 1, 1, 1], [1, 1, 1, 1, 1]],
volcano: [[2, 2, 3, 2, 2, 1, 1], [2, 4, 4, 4, 2, 1, 1], [3, 4, 6, 4, 3, 1, 1], [2, 4, 4, 4, 2, 1, 1], [2, 2, 3, 2, 2, 1, 1], [1, 1, 1, 1, 1, 1, 1], [1, 1, 1, 1, 1, 1, 1]],
    ocean: [[2, 1, 1, 1, 1], [1, 1, 1, 1, 1], [1, 1, 1, 1, 1], [1, 1, 1, 1, 1], [1, 1, 1, 1, 1]],
  }[theme]
  const top = { meadow: GRASS, snow: SNOW, volcano: ROCK, ocean: SAND }[theme]
  heights.forEach((row, x) => row.forEach((h, z) => {
    for (let y = 0; y <= h; y++) world.set(x, y, z, y === h ? (theme === 'volcano' && h === 1 ? (x > 5 || z > 5 ? SAND : GRASS) : top) : theme === 'ocean' ? SAND : theme === 'volcano' ? ROCK : DIRT)
  }))
  if (theme === 'meadow') { tree(world, 1, 2, 3); put(FLOWERS, [4, 2, 1], [3, 2, 4]) }
  if (theme === 'snow') { tree(world, 3, 1, 2, PINE); put(ICE, [2, 1, 4], [3, 1, 4], [3, 1, 3]) }
  if (theme === 'volcano') put(LAVA, [2, 6, 2], [3, 4, 2], [4, 3, 2], [5, 1, 2])
  if (theme === 'ocean') { put(PINK, [1, 2, 1], [1, 3, 1], [1, 4, 1], [2, 4, 1], [1, 3, 2]); put(PURPLE, [4, 2, 0], [4, 3, 0]); put(WEED, [0, 2, 3], [3, 2, 2], [2, 2, 4]); put(SHELL, [4, 2, 3]) }
  return world
}

/** Natural ground height in a column, ignoring trees and anything built. */
function groundAt(world: World, x: number, z: number) {
  for (let y = world.h - 1; y > 0; y--) {
    if (!(world.metaAt({ x, y, z }) & PLACED) && (GROUND.includes(world.get(x, y, z)) || [GRASS, SNOW, ICE].includes(world.get(x, y, z)))) return y
  }
  return 3
}

/** A small world with new land of the same kind all round it. Everything in the old one is kept, block for block. */
export const grown = (old: World, world: World, theme: Theme, seed: number) => landscape(world, theme, seed, old)

/** A different landscape for every seed, always with open ground to build on. */
export function landscape(world: World, theme: Theme, seed: number, old?: World) {
  const random = seeded(seed), between = (a: number, b: number) => a + random() * (b - a)
  const S = world.w, K = S / 24, many = K > 1 ? K * 1.6 : 1
  const edge = old ? (S - old.w) / 2 : 0
  /** How far a column is outside the old world: 0 when inside it. */
  const beyond = (x: number, z: number) => old ? Math.max(0, edge - x, x - (S - 1 - edge), edge - z, z - (S - 1 - edge)) : 99
  clear(world)
  const bumps: Bump[] = [], dips: Bump[] = []
  const cone = { x: between(6, 9) * (K > 1 ? K * 0.85 : 1), z: between(6, 9) * (K > 1 ? K * 0.85 : 1), r: K > 1 ? 8 : 5.6, h: 6.4 }
  const erupts = theme === 'volcano' && !old
  if (erupts) bumps.push(cone)
  // Tall hills stand at the back, where they don't hide the building space.
  if (!erupts || K > 1) for (let i = 0, n = Math.round((1 + Math.floor(random() * 3)) * many); i < n; i++) {
    const x = between(0, S - 1), z = between(0, S - 1), back = 1 - (x + z) / (2 * S - 2)
    if (erupts && Math.hypot(x - cone.x, z - cone.z) < 17) continue
    bumps.push({ x, z, r: between(3, 6) * (K > 1 ? 1.25 : 1), h: 1 + back * between(2, theme === 'snow' ? 5.5 : 4) })
  }
  for (let i = 0, n = Math.floor(random() * 2.6 * many); i < n; i++) dips.push({ x: between(5, S - 5), z: between(8, S - 5), r: between(2.4, 4), h: between(1.4, 2.6) })

  for (let x = 0; x < world.w; x++) for (let z = 0; z < world.d; z++) {
    const far = beyond(x, z)
    if (!far) continue
    const dip = lift(dips, x, z), up = lift(bumps, x, z)
    const shore = theme === 'volcano' ? Math.min(1, Math.min(x, z, S - 1 - x, S - 1 - z) / 3) * 2 - 2 : 0
    const crater = erupts && Math.hypot(x - cone.x, z - cone.z) < (K > 1 ? 2.6 : 1.9)
    let top = Math.max(3, Math.min(12, Math.round(6 + shore + (crater ? 4 : up) - dip)))
    if (old) { // slope away from the old edge, so there is no cliff
      const inside = (v: number) => Math.min(old.w - 1, Math.max(0, v - edge)), k = Math.min(1, far / 7), ease = k * k * (3 - 2 * k)
      top = Math.round(Math.min(12, Math.max(3, groundAt(old, inside(x), inside(z)))) * (1 - ease) + top * ease)
    }
    const cap = theme === 'meadow' ? (dip > 1 ? SAND : GRASS)
      : theme === 'snow' ? (dip > 1 ? ICE : SNOW)
      : theme === 'ocean' ? SAND
      : crater ? LAVA : up > 2 ? ROCK : top <= 5 ? SAND : GRASS
    const under = theme === 'ocean' || cap === SAND ? SAND : theme === 'volcano' && up > 1.5 ? ROCK : DIRT
    for (let y = 0; y <= top; y++) world.set(x, y, z, y === top ? cap : y > top - 3 ? under : theme === 'volcano' ? ROCK : STONE)
  }

  if (old) for (let x = 0; x < old.w; x++) for (let y = 0; y < old.h; y++) for (let z = 0; z < old.d; z++) {
    world.set(x + edge, y, z + edge, old.get(x, y, z))
    world.setMeta({ x: x + edge, y, z: z + edge }, old.metaAt({ x, y, z }))
  }

  const build = (plan: ReturnType<typeof ruin>) => {
    const at = { x: Math.floor(between(6, S - 5)), z: Math.floor(between(6, S - 5)) }
    if (old) at[random() < 0.5 ? 'x' : 'z'] = random() < 0.5 ? 5 : S - 6 // on the new land only
    fit(world, turned(plan, 0), { ...at, y: world.surface(at.x, at.z) + 1 }, old ? 2 : 6)?.forEach((p) => {
      world.set(p.x, p.y, p.z, p.block)
      world.setMeta(p, p.turn | PLACED)
    })
  }
  // Something somebody left behind: a ruin to fix up, a cottage to move into, or neither.
  for (let i = 0; i < (K > 1 ? 3 : 1); i++) {
    const roll = random()
    if (roll < 0.45) build(ruin(theme, random))
    else if (roll < 0.8) build(surprise(theme, random))
  }

  const land = [GRASS, SNOW, SAND]
  const scatter = (count: number, margin: number, room: number, put: (x: number, y: number, z: number) => void) => {
    for (let i = 0, tries = 0; i < count * K * K && tries < 80 * K * K; tries++) {
      const x = Math.floor(between(margin, S - margin)), z = Math.floor(between(margin, S - margin)), y = world.surface(x, z)
      let open = land.includes(world.get(x, y, z)) && y < 10 && beyond(x, z) > room + 1
      for (let dx = -room; dx <= room && open; dx++) for (let dz = -room; dz <= room; dz++) {
        const s = world.surface(x + dx, z + dz)
        if (Math.abs(s - y) > 1 || !land.includes(world.get(x + dx, s, z + dz))) open = false
      }
      if (open) { put(x, y, z); i++ }
    }
  }
  const some = (a: number, b: number, r: Random = random) => a + Math.floor(r() * (b - a + 1))
  if (theme === 'ocean') {
    scatter(some(4, 7), 1, 1, (x, y, z) => {
      const coral = random() < 0.5 ? PINK : PURPLE, tall = some(1, 3)
      for (let i = 1; i <= tall; i++) world.set(x, y + i, z, coral)
      if (tall > 1) { const s = random() < 0.5 ? 1 : -1; world.set(x + s, y + tall, z, coral); if (random() < 0.5) world.set(x, y + tall - 1, z + s, coral) }
    })
    scatter(some(10, 18), 0, 0, (x, y, z) => world.set(x, y + 1, z, WEED))
    scatter(some(3, 6), 0, 0, (x, y, z) => { world.set(x, y + 1, z, SHELL); world.setMeta({ x, y: y + 1, z }, some(0, 3)) })
  } else {
    scatter(theme === 'volcano' ? some(2, 4) : some(3, 7), 2, 1, (x, _, z) => tree(world, x, z, some(2, 3), theme === 'snow' ? PINE : LEAVES))
    scatter(some(1, 4), 0, 0, (x, y, z) => world.set(x, y + 1, z, theme === 'volcano' ? ROCK : STONE))
    if (theme !== 'snow') scatter(some(2, 7), 0, 0, (x, y, z) => world.set(x, y + 1, z, FLOWERS))
  }
  return world
}
