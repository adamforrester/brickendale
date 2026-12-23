import type { World } from './world'

interface Change { index: number; block: number; meta: number; toBlock: number; toMeta: number }

/** Undo for building and digging. Each step is everything one tap changed. */
export class History {
  private steps: Change[][] = []
  constructor(private world: World, private limit = 80) {}
  clear() { this.steps = [] }
  get empty() { return !this.steps.length }

  /** Records what `act` changes among the given cells. */
  record(cells: { x: number; y: number; z: number }[], act: () => void) {
    const { cells: blocks, meta } = this.world
    const before = cells.map((c) => this.world.index(c.x, c.y, c.z)).map((index) => ({ index, block: blocks[index], meta: meta[index] }))
    act()
    const step = before.filter((b) => blocks[b.index] !== b.block || meta[b.index] !== b.meta)
      .map((b) => ({ ...b, toBlock: blocks[b.index], toMeta: meta[b.index] }))
    if (step.length) this.steps.push(step)
    if (this.steps.length > this.limit) this.steps.shift()
  }

  /** Takes back the last step, leaving alone any cell something else has changed since, such as a find. */
  undo(): number[] {
    const { cells: blocks, meta } = this.world
    while (this.steps.length) {
      const step = this.steps.pop()!.filter((c) => blocks[c.index] === c.toBlock && meta[c.index] === c.toMeta)
      for (const c of step) { blocks[c.index] = c.block; meta[c.index] = c.meta }
      if (step.length) return step.map((c) => c.index)
    }
    return []
  }
}
