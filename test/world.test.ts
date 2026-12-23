import { describe, expect, it } from 'vitest'
import { meadow } from '../src/land'
import { id } from '../src/blocks'
import { World } from '../src/world'

const down = { x: 0, y: -1, z: 0 }
function slab(height: number) {
  const w = new World(6, 8, 6)
  for (let x = 0; x < 6; x++) for (let z = 0; z < 6; z++) for (let y = 0; y < height; y++) w.set(x, y, z, 1)
  return w
}

/** How far a ray travels inside a cell. */
function chord(o: number[], d: number[], c: number[]) {
  let a = -Infinity, b = Infinity
  for (let i = 0; i < 3; i++) {
    const t = [(c[i] - o[i]) / d[i], (c[i] + 1 - o[i]) / d[i]]
    a = Math.max(a, Math.min(...t)); b = Math.min(b, Math.max(...t))
  }
  return b - a
}

describe('raycast', () => {
  it('hits the top face from above', () => {
    expect(slab(3).raycast({ x: 2.5, y: 50, z: 3.5 }, down)).toEqual({ x: 2, y: 2, z: 3, nx: 0, ny: 1, nz: 0 })
  })
  it('hits a side face', () => {
    expect(slab(3).raycast({ x: 50, y: 1.5, z: 3.5 }, { x: -1, y: 0, z: 0 }))
      .toEqual({ x: 5, y: 1, z: 3, nx: 1, ny: 0, nz: 0 })
  })
  it('ignores blocks above the cut', () => {
    const w = slab(5); w.setCut(1)
    expect(w.raycast({ x: 2.5, y: 50, z: 3.5 }, down)).toMatchObject({ y: 1, ny: 1 })
  })
  it('misses beside the world', () => {
    expect(slab(3).raycast({ x: -2, y: 50, z: 3 }, down)).toBeNull()
  })
  it('agrees with brute-force marching from all four camera corners', () => {
    const w = meadow()
    let hits = 0, clipped = 0
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) for (let i = 0; i < 100; i++) {
      const dir = { x: -sx * 0.577, y: -0.577, z: -sz * 0.577 }
      const p = { x: (i * 7.31) % 24, y: 6, z: (i * 3.77) % 24 }
      const o = { x: p.x - dir.x * 60, y: p.y - dir.y * 60, z: p.z - dir.z * 60 }
      let slow = null
      for (let t = 0; t < 90 && !slow; t += 0.002) {
        const c = [o.x + dir.x * t, o.y + dir.y * t, o.z + dir.z * t].map(Math.floor)
        if (w.get(c[0], c[1], c[2])) slow = { x: c[0], y: c[1], z: c[2] }
      }
      const fast = w.raycast(o, dir)
      const through = fast ? chord([o.x, o.y, o.z], [dir.x, dir.y, dir.z], [fast.x, fast.y, fast.z]) : 1
      expect(through).toBeGreaterThan(-1e-6)
      if (through < 0.002) { clipped++; continue } // a corner sliver thinner than the marching step
      if (slow) { hits++; expect(fast).toMatchObject(slow) } else expect(fast).toBeNull()
      if (fast) expect(w.get(fast.x + fast.nx, fast.y + fast.ny, fast.z + fast.nz)).toBe(0)
    }
    expect(hits).toBeGreaterThan(200)
    expect(clipped).toBeLessThan(5)
  })
})

describe('building', () => {
  it('places only in empty cells inside the world', () => {
    const w = slab(3)
    expect(w.place({ x: 1, y: 3, z: 1 }, 2)).toBe(true)
    expect(w.place({ x: 1, y: 3, z: 1 }, 2)).toBe(false)
    expect(w.place({ x: -1, y: 1, z: 1 }, 2)).toBe(false)
    expect(w.place({ x: 1, y: 8, z: 1 }, 2)).toBe(false)
  })
  it('never digs through the bottom', () => {
    const w = slab(1)
    expect(w.dig({ x: 1, y: 0, z: 1 })).toBe(0)
    expect(w.get(1, 0, 1)).toBe(1)
  })
})

describe('layers', () => {
  it('first step down skips empty sky', () => {
    const w = slab(3); w.layerDown()
    expect(w.cut).toBe(1)
  })
  it('stops at the bottom and returns to showing everything', () => {
    const w = slab(3)
    for (let i = 0; i < 9; i++) w.layerDown()
    expect(w.cut).toBe(0)
    w.layerUp(); w.layerUp()
    expect(w.cut).toBe(7)
  })
  it('never overwrites or digs hidden blocks', () => {
    const w = slab(4); w.setCut(1)
    expect(w.place({ x: 1, y: 2, z: 1 }, 5)).toBe(false)
    expect(w.dig({ x: 1, y: 2, z: 1 })).toBe(0)
  })
  it('lifts the view when building above the cut', () => {
    const w = slab(4); w.set(1, 2, 1, 0); w.setCut(1)
    expect(w.place({ x: 1, y: 2, z: 1 }, 5)).toBe(true)
    expect(w.cut).toBe(2)
  })
})

describe('doors and windows', () => {
  const door = id('Door'), pane = id('Window'), brick = id('Brick')
  const at = (x: number, z: number, y = 8) => ({ x, y, z })
  const put = (w: World, c: { x: number; y: number; z: number }, block: number, wish = 0) => { w.place(c, block, w.wallTurn(c, wish)); w.joinWall(c) }
  const side = (w: World, c: { x: number; y: number; z: number }) => (w.metaAt(c) & 1 ? 'z' : 'x')

  it('line up with the wall on all four sides of a house, whichever way the child is looking', () => {
    for (let wish = 0; wish < 4; wish++) {
      const w = new World(), gaps = [[8, 4], [8, 12], [4, 8], [12, 8]]
      for (let x = 4; x <= 12; x++) for (let z = 4; z <= 12; z++) {
        if ((x === 4 || x === 12 || z === 4 || z === 12) && !gaps.some(([a, b]) => a === x && b === z)) w.place(at(x, z), brick)
      }
      gaps.forEach(([x, z], i) => put(w, at(x, z), i % 2 ? door : pane, wish))
      expect(gaps.map(([x, z]) => side(w, at(x, z)))).toEqual(['x', 'x', 'z', 'z'])
    }
  })
  it('placed first, line up when a wall reaches them, then stay how the child turns them', () => {
    const w = new World()
    put(w, at(5, 5), door)
    expect(side(w, at(5, 5))).toBe('x')
    put(w, at(5, 6), brick)
    expect(side(w, at(5, 5))).toBe('z')
    w.setMeta(at(5, 5), 0)
    put(w, at(5, 4), brick)
    expect(side(w, at(5, 5))).toBe('x')
  })
  it('match the window below, and otherwise face as asked', () => {
    const w = new World()
    put(w, at(5, 5), pane, 1)
    put(w, at(5, 5, 9), pane, 0)
    expect(side(w, at(5, 5, 9))).toBe('z')
    put(w, at(9, 9), pane, 3)
    expect(w.metaAt(at(9, 9)) & 3).toBe(3)
  })
})
