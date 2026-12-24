/**
 * What people look like, and what people and creatures can wear.
 * Append only: saves store positions in these lists. In each clothes list 0 means "nothing".
 */
export type Slot = 'skin' | 'hair' | 'hairC' | 'outfit' | 'outfitC' | 'legsC' | 'hat' | 'hatC' | 'eyes' | 'eyesC' | 'neck' | 'neckC' | 'back' | 'backC'
export type Look = Partial<Record<Slot, number>>

export const SKINS = [0xffe0c7, 0xf8cba6, 0xe9ae80, 0xcf8c5c, 0xa9683f, 0x7d4a2d, 0x56321f, 0x9bdc8c, 0x9cc8ff]
export const HAIRS = [0x2e2320, 0x5b3826, 0x96592f, 0xd08b3c, 0xf4cf6b, 0xc9502c, 0xb9bec8, 0xff7fb5, 0x7a6cf0, 0x39b6c9]
export const COLORS = [0xf0504a, 0xff9632, 0xffcb2e, 0x5cb838, 0x2fb3a0, 0x3c9be8, 0x7a6cf0, 0xff7fb5, 0xffffff, 0x4a4f63]

export const STYLES = {
  hair: ['No hair', 'Short hair', 'Bob', 'Long hair', 'Bunches', 'Bun', 'Curls', 'Spikes', 'Ponytail'],
  outfit: ['T-shirt', 'Dress', 'Dungarees', 'Stripes', 'Star shirt', 'Tutu'],
  hat: ['No hat', 'Cap', 'Crown', 'Top hat', 'Woolly hat', 'Bow', 'Party hat', 'Flower crown', 'Cat ears', 'Chef hat', 'Wizard hat', 'Propeller hat'],
  eyes: ['No glasses', 'Round glasses', 'Sunglasses', 'Star glasses'],
  neck: ['Nothing round the neck', 'Scarf', 'Bow tie', 'Beads', 'Rainbow scarf'],
  back: ['Nothing on the back', 'Cape', 'Backpack', 'Balloon', 'Butterfly wings'],
}
export type Styled = keyof typeof STYLES

/** Clothes that come out of treasure chests. A collection stores them as RARE_FROM + position. */
export const RARE_FROM = 1000
export const RARE: { slot: Styled; n: number; stars: 1 | 2 | 3 }[] = [
  { slot: 'eyes', n: 3, stars: 1 },
  { slot: 'hat', n: 11, stars: 2 },
  { slot: 'neck', n: 4, stars: 2 },
  { slot: 'hat', n: 10, stars: 3 },
  { slot: 'back', n: 4, stars: 3 },
]
export const locked = (slot: Styled, n: number, items: number[]) => {
  const i = RARE.findIndex((r) => r.slot === slot && r.n === n)
  return i >= 0 && !items.includes(RARE_FROM + i)
}

/** The maker's pages: a list of styles, then the colours that go with it. */
export const PAGES: { id: string; label: string; style?: Styled; colors: { slot: Slot; from: number[] }[]; person?: true }[] = [
  { id: 'skin', label: 'Skin', colors: [{ slot: 'skin', from: SKINS }], person: true },
  { id: 'hair', label: 'Hair', style: 'hair', colors: [{ slot: 'hairC', from: HAIRS }], person: true },
  { id: 'outfit', label: 'Clothes', style: 'outfit', colors: [{ slot: 'outfitC', from: COLORS }, { slot: 'legsC', from: COLORS }], person: true },
  { id: 'hat', label: 'Hats', style: 'hat', colors: [{ slot: 'hatC', from: COLORS }] },
  { id: 'eyes', label: 'Glasses', style: 'eyes', colors: [{ slot: 'eyesC', from: COLORS }] },
  { id: 'neck', label: 'Scarves', style: 'neck', colors: [{ slot: 'neckC', from: COLORS }] },
  { id: 'back', label: 'Capes and bags', style: 'back', colors: [{ slot: 'backC', from: COLORS }] },
]

/** A character in the world is a number: creatures count from 0, people from here. */
export const PERSON = 100
export const CROWD = 12 // people per child

export function anyone(random: () => number, items: number[], person: boolean): Look {
  const look: Look = {}, below = (n: number) => Math.floor(random() * n)
  for (const page of PAGES) {
    if (page.person && !person) continue
    if (page.style) {
      const open = STYLES[page.style].map((_, n) => n).filter((n) => !locked(page.style!, n, items))
      const plain = !page.person && random() < 0.5 // not everything at once
      look[page.style] = plain ? 0 : open[below(open.length)]
    }
    for (const c of page.colors) look[c.slot] = below(c.slot === 'skin' ? 7 : c.from.length)
  }
  return look
}
