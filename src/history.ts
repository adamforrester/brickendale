import { tidy } from './little'
import type { Bit, World } from './world'

interface Change { index: number; block: number; meta: number; toBlock: number; toMeta: number }
interface Step { changes: Change[]; gone: Bit[]; came: Bit[] }

/** Undo for building, digging and decorating. Each step is everything one tap changed. */
export class History {
  private steps: Step[] = []
  constructor(private world: World, private limit = 80) {}
  clear() { this.steps = [] }
  get empty() { return !this.steps.length }

  /** Records what `act` changes among the given cells, and any little things it moves, adds or leaves with nothing to stand on. */
  record(cells: { x: number; y: number; z: number }[], act: () => void) {
    const { cells: blocks, meta, bits } = this.world
    const before = cells.map((c) => this.world.index(c.x, c.y, c.z)).map((index) => ({ index, block: blocks[index], meta: meta[index] }))
    act()
    tidy(this.world)
    const changes = before.filter((b) => blocks[b.index] !== b.block || meta[b.index] !== b.meta)
      .map((b) => ({ ...b, toBlock: blocks[b.index], toMeta: meta[b.index] }))
    const now = this.world.bits
    const gone = now === bits ? [] : bits.filter((b) => !now.includes(b)), came = now === bits ? [] : now.filter((b) => !bits.includes(b))
    if (changes.length || gone.length || came.length) this.steps.push({ changes, gone, came })
    if (this.steps.length > this.limit) this.steps.shift()
  }

  /** Takes back the last step, leaving alone any cell something else has changed since, such as a find. Null if there was nothing to undo. */
  undo(): number[] | null {
    const { world } = this, { cells: blocks, meta } = world
    while (this.steps.length) {
      const { changes, gone, came } = this.steps.pop()!
      const step = changes.filter((c) => blocks[c.index] === c.toBlock && meta[c.index] === c.toMeta)
      for (const c of step) { blocks[c.index] = c.block; meta[c.index] = c.meta }
      const was = world.bits
      if (gone.length || came.length) world.bits = [...was.filter((b) => !came.includes(b)), ...gone]
      tidy(world)
      if (step.length || world.bits !== was) return step.map((c) => c.index)
    }
    return null
  }
}
