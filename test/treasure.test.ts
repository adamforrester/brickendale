import { describe, expect, it } from 'vitest'
import { BLOCKS, CHEST, EGG, id, isTreasure } from '../src/blocks'
import { CREATURES } from '../src/creatures'
import { pack, unpack } from '../src/save'
import { dug, HIDDEN, isNatural, open, PATIENCE, stock, warmth, type Finds } from '../src/treasure'
import { landscape, meadow, THEMES } from '../src/land'
import { RARE } from '../src/wear'
import { seeded, World } from '../src/world'

const none = (): Finds => ({ creatures: [], items: [], dry: 0 })
const count = (w: World) => w.cells.reduce((n, b) => n + (isTreasure(b) ? 1 : 0), 0)
const each = (w: World, f: (x: number, y: number, z: number) => void) => {
  for (let y = 0; y < w.h; y++) for (let z = 0; z < w.d; z++) for (let x = 0; x < w.w; x++) f(x, y, z)
}
const fresh = (seed: number) => { const w = landscape(new World(), THEMES[seed % 4], seed); stock(w, seeded(seed)); return w }

describe('hiding treasure', () => {
  it('every new world is full of it, and none of it shows', () => {
    for (let seed = 0; seed < 30; seed++) {
      const w = fresh(seed)
      expect(count(w)).toBe(HIDDEN)
      for (const cut of [15, 5, 3]) { w.cut = cut; let seen = 0; each(w, (x, y, z) => { if (isTreasure(w.shown(x, y, z))) seen++ }); expect(seen).toBe(0) }
    }
  })
  it('never hides under something a child built', () => {
    const w = meadow()
    each(w, (x, y, z) => { if (y === w.surface(x, z) + 1 && (x > 4 || z > 4)) w.place({ x, y, z }, id('Brick')) })
    stock(w, seeded(1))
    expect(count(w)).toBeGreaterThan(0)
    each(w, (x, y, z) => { if (isTreasure(w.get(x, y, z))) expect(x <= 4 && z <= 4).toBe(true) })
  })
})

describe('digging', () => {
  it('always uncovers something within a few digs, wherever a child starts', () => {
    let worst = 0
    for (let seed = 0; seed < 12; seed++) { const start = fresh(seed); for (let n = 0; n < 40; n++) {
      const w = new World(), random = seeded(seed * 100 + n), finds = none()
      w.cells.set(start.cells); w.meta.set(start.meta)
      let c = { x: Math.floor(random() * 24), y: 0, z: Math.floor(random() * 24) }
      let digs = 0, found = false
      while (!found && digs < 60) {
        c.y = w.surface(c.x, c.z)
        const natural = isNatural(w, c)
        if (!w.dig(c)) { c = { ...c, x: (c.x + 1) % 24 }; continue }
        if (natural) { digs++; dug(w, c, finds, random) }
        found = w.cells.some((b, i) => isTreasure(b) && w.exposed(i % 24, Math.floor(i / 576), Math.floor(i / 24) % 24))
        if (random() < 0.4) c = { ...c, x: Math.max(0, Math.min(23, c.x + (random() < 0.5 ? 1 : -1))) }
      }
      expect(found).toBe(true)
      worst = Math.max(worst, digs)
    } }
    expect(worst).toBeLessThanOrEqual(PATIENCE + 3)
  })
})

it('digging gets warmer as treasure gets closer', () => {
  const w = meadow()
  w.set(10, 3, 10, EGG)
  expect([2, 4, 9].map((far) => warmth(w, { x: 10 + far, y: 3, z: 10 }))).toEqual([2, 1, 0])
  expect(warmth(meadow(), { x: 5, y: 5, z: 5 })).toBe(0)
})

describe('opening', () => {
  it('gives something new until the whole set is found, then still something', () => {
    const finds = none(), random = seeded(4)
    for (let i = 0; i < CREATURES.length; i++) expect(open(EGG, finds, random).fresh).toBe(true)
    expect(new Set(finds.creatures).size).toBe(CREATURES.length)
    expect(open(EGG, finds, random).fresh).toBe(false)
    expect(finds.creatures.length).toBe(CREATURES.length)
    const items = BLOCKS.filter((b) => b.tab === 'treasure').length + RARE.length
    for (let i = 0; i < items; i++) expect(open(CHEST, finds, random).fresh).toBe(true)
  })
  it('rare really is rarer', () => {
    const seen = [0, 0, 0, 0], random = seeded(9)
    for (let i = 0; i < 3000; i++) seen[open(EGG, none(), random).stars]++
    expect(seen[1]).toBeGreaterThan(seen[2] * 2)
    expect(seen[2]).toBeGreaterThan(seen[3] * 2)
    expect(seen[3]).toBeGreaterThan(30)
  })
})

it('saves survive a round trip', () => {
  const w = fresh(3), back = new World()
  w.place({ x: 5, y: 14, z: 5 }, id('Door'), 3)
  unpack(pack(w.cells), back.cells); unpack(pack(w.meta), back.meta)
  expect(back.cells).toEqual(w.cells); expect(back.meta).toEqual(w.meta)
  expect(pack(w.cells).length).toBeLessThan(12000)
  expect(() => unpack(pack(new Uint8Array(5)), back.cells)).toThrow()
})
