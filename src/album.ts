/**
 * The photo album. Pictures are too big for localStorage, so they live in the
 * browser's own database: still only on this device.
 */
export interface Photo { id: number; small: string }
const MOST = 200 // per child; after that the oldest makes room

let opening: Promise<IDBDatabase> | null = null
function database() {
  return opening ??= new Promise((done, fail) => {
    const ask = indexedDB.open('brickendale', 1)
    ask.onupgradeneeded = () => {
      ask.result.createObjectStore('small', { keyPath: 'id', autoIncrement: true }).createIndex('child', 'child')
      ask.result.createObjectStore('full')
    }
    ask.onsuccess = () => done(ask.result)
    ask.onerror = ask.onblocked = () => fail(ask.error)
  })
}
const result = <T>(ask: IDBRequest<T>) => new Promise<T>((done, fail) => { ask.onsuccess = () => done(ask.result); ask.onerror = () => fail(ask.error) })
const finished = (t: IDBTransaction) => new Promise<void>((done, fail) => { t.oncomplete = () => done(); t.onerror = t.onabort = () => fail(t.error) })

/** Keeps a picture. Null if this browser won't store it. */
export async function keepPhoto(child: number, small: string, full: string): Promise<number | null> {
  try {
    const t = (await database()).transaction(['small', 'full'], 'readwrite'), done = finished(t)
    const id = await result(t.objectStore('small').add({ child, small })) as number
    t.objectStore('full').put(full, id)
    const all = await result(t.objectStore('small').index('child').getAllKeys(child)) as number[]
    for (const old of all.slice(0, Math.max(0, all.length - MOST))) { t.objectStore('small').delete(old); t.objectStore('full').delete(old) }
    await done
    return id
  } catch { return null }
}
/** A child's pictures, newest first. */
export async function photosOf(child: number): Promise<Photo[]> {
  try { return (await result((await database()).transaction('small').objectStore('small').index('child').getAll(child)) as Photo[]).reverse() } catch { return [] }
}
export async function fullPhoto(id: number): Promise<string | null> {
  try { return await result((await database()).transaction('full').objectStore('full').get(id)) as string ?? null } catch { return null }
}

type Saver = (name: string, picture: Blob) => Promise<void>
interface Host { use(name: 'downloads'): Promise<{ save(file: { filename: string; data: Blob }): Promise<unknown> } | null> }
/** How a picture can leave the game for the device's own photos, if it can. A page shown inside Claude has to ask its host. */
export async function saver(): Promise<Saver | null> {
  const host = (window as { claude?: Host }).claude
  if (host?.use) {
    const downloads = await host.use('downloads').catch(() => null)
    return downloads && (async (filename, data) => { await downloads.save({ filename, data }) })
  }
  if (window.top !== window) return null // another site's frame would silently ignore it
  return async (name, picture) => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(picture)
    a.download = name
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 10000)
  }
}
export function blobOf(url: string) {
  const text = atob(url.slice(url.indexOf(',') + 1)), bytes = new Uint8Array(text.length)
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i)
  return new Blob([bytes], { type: 'image/jpeg' })
}
