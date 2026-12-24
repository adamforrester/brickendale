import { beforeEach, describe, expect, it } from 'vitest'
import { BLOCKS, id, LAVA, SURPRISE } from '../src/blocks'
import { fit, raise, surprise, surpriseAt } from '../src/buildings'
import { Herd } from '../src/herd'
import { History } from '../src/history'
import { grown, landscape, meadow, THEMES } from '../src/land'
import { openWorld, pack, readChild, readWorld, writeWorld } from '../src/save'
import { OPEN, PLACED, seeded, World } from '../src/world'

const flat = () => {
  const w = new World()
  for (let x = 0; x < 24; x++) for (let z = 0; z < 24; z++) w.set(x, 0, z, id('Grass'))
  return w
}
/** Runs a herd for some pretend seconds. */
function live(h: Herd, from: number, seconds: number, each = () => {}) {
  for (let t = from; t < from + seconds * 1000; t += 50) { h.tick(t); each() }
  return from + seconds * 1000
}

describe('landscapes', () => {
  it('differ every time and always leave room to build', () => {
    const seen = new Set<string>()
    for (const theme of THEMES) for (let seed = 1; seed <= 40; seed++) {
      const w = landscape(new World(), theme, seed)
      seen.add(pack(w.cells))
      expect(w.highest()).toBeLessThan(w.h)
      expect(w.cells.includes(SURPRISE)).toBe(false)
      let open = 0
      for (let x = 0; x < 23; x++) for (let z = 0; z < 23; z++) if (w.surface(x, z) === w.surface(x + 1, z) && w.surface(x, z) === w.surface(x, z + 1)) open++
      expect(open).toBeGreaterThan(120)
    }
    expect(seen.size).toBe(160)
  })
  it('fill a big world with something on every side', () => {
    for (const theme of THEMES) for (let seed = 1; seed <= 8; seed++) {
      const w = landscape(new World(48), theme, seed)
      expect(w.highest()).toBeLessThan(w.h)
      for (const [x0, z0] of [[0, 0], [24, 0], [0, 24], [24, 24]]) {
        const heights = new Set<number>(), kinds = new Set<number>()
        for (let x = x0; x < x0 + 24; x++) for (let z = z0; z < z0 + 24; z++) { const y = w.surface(x, z); expect(y).toBeGreaterThan(1); heights.add(y); kinds.add(w.get(x, y, z)) }
        expect(heights.size + kinds.size, `${theme} ${seed}`).toBeGreaterThan(2)
      }
    }
  })
  it('grow round an old world without changing a block of it, and without a cliff', () => {
    for (const theme of THEMES) for (let seed = 1; seed <= 12; seed++) {
      const old = landscape(new World(), theme, seed)
      for (const [x, z] of [[0, 5], [23, 9], [12, 23]]) old.place({ x, y: old.surface(x, z) + 1, z }, id('Red'), 2)
      const w = grown(old, new World(48), theme, seed + 100)
      for (let x = 0; x < 24; x++) for (let y = 0; y < 16; y++) for (let z = 0; z < 24; z++) {
        if (w.get(x + 12, y, z + 12) !== old.get(x, y, z) || w.metaAt({ x: x + 12, y, z: z + 12 }) !== old.metaAt({ x, y, z })) throw Error(`${theme} ${seed} changed`)
      }
      for (let x = 0; x < 48; x++) for (let z = 0; z < 48; z++) expect(w.surface(x, z)).toBeGreaterThan(1)
      let steep = 0
      for (let i = 0; i < 24; i++) if (Math.abs(w.surface(11, 12 + i) - w.surface(10, 12 + i)) > 2) steep++
      expect(steep).toBeLessThan(6)
    }
  })
})

describe('surprise buildings', () => {
  it('fit in every world, never touch what a child made, and every bed can be reached', () => {
    let built = 0, beds = 0
    for (const theme of THEMES) for (let seed = 1; seed <= 25; seed++) {
      const w = landscape(new World(), theme, seed), random = seeded(seed)
      for (const [x, z] of [[4, 18], [15, 10], [19, 19]]) w.place({ x, y: w.surface(x, z) + 1, z }, id('Red'))
      const before = w.cells.slice(), mine = w.meta.slice()
      const parts = surpriseAt(w, theme, { x: 12, y: w.surface(12, 12) + 1, z: 12 }, seed % 4, random)
      if (!parts) continue
      built++
      raise(w, parts)
      before.forEach((b, i) => { if (b && mine[i] & PLACED && w.cells[i] !== b) throw Error('a placed block changed') })
      for (const p of parts) if (p.block) expect(w.get(p.x, p.y, p.z)).toBe(p.block)
      const bed = parts.find((p) => p.block === id('Bed')), door = parts.find((p) => p.block === id('Door'))
      if (!bed || !door) continue
      beds++
      const h = new Herd(w, random, () => false)
      const c = h.add(0, 0, { x: door.x, y: door.y, z: door.z })
      const path = h.route(c, 'bed', 12, true)
      expect(path?.length, `${theme} ${seed}`).toBeGreaterThan(0)
    }
    expect(built).toBeGreaterThanOrEqual(98)
    expect(beds).toBeGreaterThan(40)
  })
  it('refuse when there is no room', () => {
    const w = new World(); w.cells.fill(id('Stone'))
    expect(fit(w, surprise('meadow', seeded(1)), { x: 12, y: 5, z: 12 })).toBeNull()
  })
})

describe('creatures', () => {
  function house() {
    const w = flat()
    for (let x = 5; x < 10; x++) for (let z = 5; z < 10; z++) if (x === 5 || x === 9 || z === 5 || z === 9) for (let y = 1; y < 4; y++) w.place({ x, y, z }, id('Brick'))
    w.dig({ x: 7, y: 1, z: 9 }); w.place({ x: 7, y: 1, z: 9 }, id('Door'))
    w.place({ x: 6, y: 1, z: 6 }, id('Bed'), 1)
    return w
  }
  it('go indoors to a bed at night, shut the door, and get up in the morning', () => {
    const w = house(), h = new Herd(w, seeded(2), () => false), door = { x: 7, y: 1, z: 9 }
    let opened = 0
    h.onDoor = (at, open) => { if (open) opened++; w.setMeta(at, open ? w.metaAt(at) | OPEN : w.metaAt(at) & ~OPEN) }
    const a = h.add(0, 0, { x: 16, y: 1, z: 16 }), b = h.add(1, 0, { x: 18, y: 1, z: 12 })
    h.setNight(true, 1000)
    let t = live(h, 1000, 40)
    expect([a, b].every((c) => c.asleep)).toBe(true)
    expect([a, b].filter((c) => c.at.x === 6 && c.at.y === 2 && c.at.z === 6).length).toBe(1) // one bed, one sleeper
    expect(opened).toBeGreaterThan(0)
    expect(w.metaAt(door) & OPEN).toBe(0)
    h.setNight(false, t)
    t = live(h, t, 10)
    expect([a, b].some((c) => c.asleep)).toBe(false)
  })
  it('stay in a closed house by day', () => {
    const w = house(), h = new Herd(w, seeded(3), () => false), c = h.add(0, 0, { x: 7, y: 1, z: 7 })
    live(h, 0, 120, () => expect(c.at.x > 4 && c.at.x < 10 && c.at.z > 4 && c.at.z < 10).toBe(true))
  })
  it('sit on chairs, sooner or later', () => {
    const w = flat(), h = new Herd(w, seeded(5), () => false), c = h.add(0, 0, { x: 12, y: 1, z: 12 })
    for (const [x, z] of [[9, 9], [14, 12], [11, 15]]) w.place({ x, y: 1, z }, id('Chair'))
    let sat = false
    live(h, 0, 240, () => { if (c.at.y === 2) sat = true })
    expect(sat).toBe(true)
  })
  it('stay where a child puts them: sitting on a chair, napping on a bed, then up again', () => {
    const w = flat(), h = new Herd(w, seeded(5), () => false), c = h.add(0, 0, { x: 12, y: 1, z: 12 })
    w.place({ x: 5, y: 1, z: 5 }, id('Chair'), 1); w.place({ x: 8, y: 1, z: 5 }, id('Bed'), 2)
    h.lift(c, 100)
    live(h, 100, 5, () => expect(c.held).not.toBeNull())
    h.drop(c, h.landing(c, { x: 5, y: 6, z: 5 })!, 6000)
    live(h, 6000, 10, () => expect(h.seat(c)).toBe('chair'))
    expect(c.facing).toBeCloseTo(Math.PI / 2)
    h.lift(c, 17000); h.drop(c, h.landing(c, { x: 8, y: 2, z: 5 })!, 17000)
    live(h, 17000, 10, () => expect(c.asleep && h.seat(c) === 'bed').toBe(true))
    live(h, 27000, 20)
    expect(c.asleep).toBe(false)
    const other = h.add(1, 47000, { x: 15, y: 1, z: 15 })
    expect(h.landing(c, { x: 15, y: 1, z: 15 })).not.toEqual(other.at)
  })
  it('never stand on lava or inside walls, in any world, day or night', () => {
    for (const theme of THEMES) {
      const w = landscape(new World(), theme, 7), h = new Herd(w, seeded(7), () => false)
      h.onDoor = (at, open) => w.setMeta(at, open ? w.metaAt(at) | OPEN : w.metaAt(at) & ~OPEN)
      for (let k = 0; k < 12; k++) h.add(k, 0)
      const check = () => { for (const c of h.all) if (!w.free(c.at.x, c.at.y, c.at.z) || w.get(c.at.x, c.at.y - 1, c.at.z) === LAVA) throw Error(`${theme}: ${BLOCKS[w.get(c.at.x, c.at.y - 1, c.at.z) - 1]?.name}`) }
      const t = live(h, 0, 40, check)
      h.setNight(true, t)
      live(h, t, 40, check)
    }
  })
})

describe('undo', () => {
  it('takes back a whole tap at a time, back to the start', () => {
    const w = meadow(), log = new History(w), start = w.cells.slice()
    log.record([{ x: 5, y: 12, z: 5 }], () => w.place({ x: 5, y: 12, z: 5 }, 9))
    const many = [1, 2, 3].map((x) => ({ x: 8 + x, y: 13, z: 9 }))
    log.record(many, () => many.forEach((c) => w.place(c, 8)))
    log.record([{ x: 12, y: 6, z: 12 }], () => w.dig({ x: 12, y: 6, z: 12 }))
    expect([log.undo().length, log.undo().length, log.undo().length, log.undo().length]).toEqual([1, 3, 1, 0])
    expect(w.cells).toEqual(start)
  })
  it('never swallows treasure that has moved into the hole', () => {
    const w = meadow(), log = new History(w), c = { x: 12, y: 6, z: 12 }
    log.record([c], () => w.dig(c))
    w.set(c.x, c.y, c.z, id('Egg'))
    expect(log.undo()).toEqual([])
    expect(w.get(c.x, c.y, c.z)).toBe(id('Egg'))
  })
})

describe('saves', () => {
  const store = new Map<string, string>()
  beforeEach(() => {
    store.clear()
    Object.assign(globalThis, { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) } })
  })
  it('keep the world and creatures from the first version', () => {
    const w = meadow()
    store.set('brickendale.world.1', JSON.stringify({ v: 1, cells: pack(w.cells), meta: pack(w.meta), finds: { creatures: [3, 10], items: [22], dry: 2 }, out: [10], picture: 'p' }))
    expect(readChild(1)).toEqual({ v: 2, finds: { creatures: [3, 10], items: [22], dry: 2 }, worlds: [0] })
    expect(readWorld(1, 0)).toMatchObject({ theme: 'meadow', out: [10], cells: pack(w.cells) })
    expect(store.has('brickendale.world.1')).toBe(true)
    expect(readChild(0).worlds).toEqual([])
  })
  it('open at the size they were saved, and refuse damage', () => {
    for (const size of [24, 48]) {
      const w = landscape(new World(size), 'ocean', 5)
      writeWorld(0, 1, w, { theme: 'ocean', out: [], picture: '' })
      const back = openWorld(readWorld(0, 1)!, 48)!
      expect(back.w).toBe(size); expect(back.cells).toEqual(w.cells); expect(back.meta).toEqual(w.meta)
    }
    expect(openWorld({ ...readWorld(0, 1)!, cells: '!!' }, 48)).toBeNull()
    expect(openWorld({ ...readWorld(0, 1)!, cells: pack(new Uint8Array(9)) }, 48)).toBeNull()
  })
  it('a full shelf for three children fits in a browser', () => {
    const w = landscape(new World(48), 'snow', 3)
    writeWorld(0, 0, w, { theme: 'snow', out: [], picture: 'x'.repeat(22000) })
    const bytes = [...store.values()].join('').length
    expect(bytes * 24 * 3).toBeLessThan(5_000_000)
  })
})
