import { CREATURES } from './creatures'
import type { Cell, Random, World } from './world'

interface Vec { x: number; y: number; z: number }
export interface Critter {
  kind: number
  at: Cell
  from: Vec // where the current hop began
  start: number // when it began
  length: number // how long it takes, 0 when resting
  height: number
  next: number // when to do something else
  facing: number
}

const WAYS = [[1, 0], [-1, 0], [0, 1], [0, -1]]
export const middle = (c: Cell): Vec => ({ x: c.x + 0.5, y: c.y, z: c.z + 0.5 })

/** The creatures living in the world. They wander by themselves; a child can only befriend them. */
export class Herd {
  all: Critter[] = []
  constructor(private world: World, private random: Random, private calm: () => boolean) {}

  /** Highest place to stand in a column. */
  top(x: number, z: number) {
    for (let y = this.world.h; y > 0; y--) if (this.world.standable(x, y, z)) return y
    return 1
  }
  somewhere(): Cell {
    const x = 3 + Math.floor(this.random() * (this.world.w - 6)), z = 3 + Math.floor(this.random() * (this.world.d - 6))
    return { x, y: this.top(x, z), z }
  }

  add(kind: number, now: number, at = this.somewhere()) {
    this.remove(kind)
    const c: Critter = { kind, at, from: middle(at), start: now, length: 0, height: 0, next: now + 1200, facing: Math.PI / 4 }
    this.all.push(c)
    this.cheer(c, now)
    return c
  }
  remove(kind: number) { this.all = this.all.filter((c) => c.kind !== kind) }

  private go(c: Critter, to: Cell, now: number, height: number, length: number) {
    c.from = this.where(c, now)
    if (to.x !== c.at.x || to.z !== c.at.z) c.facing = Math.atan2(to.x + 0.5 - c.from.x, to.z + 0.5 - c.from.z)
    Object.assign(c, { at: to, start: now, height, length })
    c.next = now + length + (this.random() < 0.55 ? 90 : 900 + this.random() * 3200)
  }
  cheer(c: Critter, now: number) { if (!this.calm()) this.go(c, c.at, now, 0.7, 420) }

  /** Building beside a creature makes it hop for joy. */
  near(at: Cell, now: number) {
    for (const c of this.all) if (Math.abs(c.at.x - at.x) + Math.abs(c.at.z - at.z) <= 3 && !c.length) this.cheer(c, now + 120)
  }

  where(c: Critter, now: number): Vec {
    const to = middle(c.at)
    if (!c.length) return to
    const k = Math.min(1, Math.max(0, (now - c.start) / c.length))
    const arc = this.calm() ? 0 : c.height * 4 * k * (1 - k)
    return { x: c.from.x + (to.x - c.from.x) * k, y: c.from.y + (to.y - c.from.y) * k + arc, z: c.from.z + (to.z - c.from.z) * k }
  }

  /** Moves everyone along. Returns true while anything is mid-hop. */
  tick(now: number) {
    let busy = false
    for (const c of this.all) {
      if (c.length && now - c.start >= c.length) c.length = 0
      if (!c.length) this.think(c, now)
      busy ||= c.length > 0
    }
    return busy
  }

  private think(c: Critter, now: number) {
    const { world: w } = this
    if (!w.standable(c.at.x, c.at.y, c.at.z)) { // built on, or dug out from under
      let y = c.at.y
      if (w.free(c.at.x, y, c.at.z)) while (y > 1 && w.free(c.at.x, y - 1, c.at.z)) y--
      else while (!w.free(c.at.x, y, c.at.z)) y++
      return this.go(c, { ...c.at, y }, now, 0.2, 300)
    }
    if (now < c.next) return
    const steps: Cell[] = [], escapes: Cell[] = []
    for (const [dx, dz] of WAYS) {
      const x = c.at.x + dx, z = c.at.z + dz
      if (x < 0 || z < 0 || x >= w.w || z >= w.d) continue
      for (const dy of [0, 1, -1]) {
        if (!w.standable(x, c.at.y + dy, z)) continue
        if (!w.free(dy > 0 ? c.at.x : x, c.at.y + Math.max(dy, 0), dy > 0 ? c.at.z : z)) continue
        if (this.all.some((o) => o !== c && o.at.x === x && o.at.z === z && o.at.y === c.at.y + dy)) continue
        steps.push({ x, y: c.at.y + dy, z })
        break
      }
      // Never trapped: with open sky above, a big leap gets it out of any hole.
      if (this.top(c.at.x, c.at.z) === c.at.y) escapes.push({ x, y: this.top(x, z), z })
    }
    const pool = steps.length ? steps : escapes
    if (!pool.length) { c.next = now + 2500; return }
    const to = pool[Math.floor(this.random() * pool.length)]
    const rise = Math.abs(to.y - c.at.y)
    this.go(c, to, now, 0.28 + rise * 0.3, 380 + rise * 90)
  }

  /** The creature a ray points at, if it is nearer than `limit`. */
  pick(o: Vec, d: Vec, limit: number, now: number) {
    let best: Critter | null = null
    for (const c of this.all) {
      const p = this.where(c, now)
      if (c.at.y > this.world.cut + 1) continue
      const v = [p.x - o.x, p.y + 0.38 - o.y, p.z - o.z]
      const t = v[0] * d.x + v[1] * d.y + v[2] * d.z
      const off = Math.hypot(v[0] - d.x * t, v[1] - d.y * t, v[2] - d.z * t)
      if (off < 0.5 && t - 0.5 < limit) { best = c; limit = t - 0.5 }
    }
    return best && { critter: best, name: CREATURES[best.kind].name }
  }
}
