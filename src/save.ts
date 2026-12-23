import type { Finds } from './treasure'
import type { World } from './world'

/** One child's world, kept on this device only. */
export interface Save { v: 1; cells: string; meta: string; finds: Finds; out: number[]; picture: string }

const key = (slot: number) => `brickendale.world.${slot}`

/** Run-length pairs as base64. A whole world is a few kilobytes. */
export function pack(data: Uint8Array) {
  let text = ''
  for (let i = 0; i < data.length;) {
    let n = 1
    while (n < 255 && data[i + n] === data[i] && i + n < data.length) n++
    text += String.fromCharCode(n, data[i])
    i += n
  }
  return btoa(text)
}
export function unpack(packed: string, into: Uint8Array) {
  const text = atob(packed)
  let at = 0
  for (let i = 0; i < text.length; i += 2) {
    const n = text.charCodeAt(i)
    into.fill(text.charCodeAt(i + 1), at, at += n)
  }
  if (at !== into.length) throw new Error('save does not fit this world')
}

export function read(slot: number): Save | null {
  try {
    const save = JSON.parse(localStorage.getItem(key(slot)) ?? 'null') as Save | null
    return save?.v === 1 ? save : null
  } catch { return null }
}
export function write(slot: number, world: World, rest: Pick<Save, 'finds' | 'out' | 'picture'>) {
  try {
    localStorage.setItem(key(slot), JSON.stringify({ v: 1, cells: pack(world.cells), meta: pack(world.meta), ...rest } satisfies Save))
    return true
  } catch { return false }
}
