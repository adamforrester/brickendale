import type { Stage } from './stage'

const SLOP = { mouse: 5, pen: 9, touch: 14 } as Record<string, number>
const TOGETHER = 220 // ms: fingers landing this close are one child's pinch, not two children

interface Finger { x: number; y: number; startX: number; startY: number; born: number; kind: 'press' | 'drag' | 'pinch' | 'hold' | 'done' }

/**
 * A tap acts, one finger drags the world, two fingers pinch.
 * Two children can tap at the same time: every finger that lands and lifts
 * without travelling is its own tap. Only fingers that land together, and
 * move, are a pinch. A finger that starts on a creature or person picks them up. Taps allow some wobble and have no time limit.
 */
export function listen(canvas: HTMLCanvasElement, stage: Stage, on: {
  tap(x: number, y: number, second: boolean): void
  hover(x: number, y: number): void
  leave(): void
  /** Try to pick somebody up. True if the finger is now holding them. */
  grab(finger: number, x: number, y: number): boolean
  carry(finger: number, x: number, y: number): void
  drop(finger: number): void
}) {
  const fingers = new Map<number, Finger>()
  const at = (e: PointerEvent | WheelEvent) => {
    const r = canvas.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  const all = () => [...fingers.values()]
  const span = ([a, b]: Finger[]) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, gap: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)) })

  canvas.addEventListener('pointerdown', (e) => {
    if (fingers.size >= 5) return
    canvas.setPointerCapture(e.pointerId)
    const p = at(e)
    fingers.set(e.pointerId, { ...p, startX: p.x, startY: p.y, born: e.timeStamp, kind: 'press' })
    if (e.pointerType !== 'mouse') on.leave()
  })
  canvas.addEventListener('pointermove', (e) => {
    const p = at(e), f = fingers.get(e.pointerId)
    if (!f) { if (e.pointerType === 'mouse') on.hover(p.x, p.y); return }
    if (f.kind === 'press') {
      if (Math.hypot(p.x - f.startX, p.y - f.startY) <= (SLOP[e.pointerType] ?? 9)) return
      on.leave()
      const partner = all().find((o) => o !== f && ((o.kind === 'press' && Math.abs(o.born - f.born) < TOGETHER) || o.kind === 'drag'))
      if (partner) partner.kind = f.kind = 'pinch'
      else f.kind = all().some((o) => o.kind === 'pinch') ? 'done' : on.grab(e.pointerId, f.startX, f.startY) ? 'hold' : 'drag'
      // Carry on with this same move, so the world stays exactly under the finger.
    }
    if (f.kind === 'hold') on.carry(e.pointerId, p.x, p.y)
    const pinch = all().filter((o) => o.kind === 'pinch')
    if (f.kind === 'pinch' && pinch.length === 2) {
      const a = span(pinch)
      f.x = p.x; f.y = p.y
      const b = span(pinch)
      stage.pan(b.x - a.x, b.y - a.y)
      stage.zoom(b.gap / a.gap, b.x, b.y)
      return
    }
    if (f.kind === 'drag') stage.pan(p.x - f.x, p.y - f.y)
    f.x = p.x; f.y = p.y
  })
  const up = (e: PointerEvent) => {
    const f = fingers.get(e.pointerId)
    if (!f) return
    fingers.delete(e.pointerId)
    if (f.kind === 'press' && e.type === 'pointerup') on.tap(f.startX, f.startY, e.button === 2)
    if (f.kind === 'hold') on.drop(e.pointerId)
    // Whoever is left from a pinch carries on dragging.
    if (f.kind === 'pinch') for (const o of all()) if (o.kind === 'pinch') o.kind = 'drag'
  }
  canvas.addEventListener('pointerup', up)
  canvas.addEventListener('pointercancel', up)
  canvas.addEventListener('pointerleave', () => { if (!fingers.size) on.leave() })
  canvas.addEventListener('contextmenu', (e) => e.preventDefault())
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault()
    const p = at(e)
    const lines = e.deltaMode === 1 ? 16 : 1
    stage.zoom(Math.exp(-Math.max(-120, Math.min(120, e.deltaY * lines)) * (e.ctrlKey ? 0.01 : 0.002)), p.x, p.y)
  }, { passive: false })
  // Safari's own page pinch would fight ours.
  for (const type of ['gesturestart', 'gesturechange']) document.addEventListener(type, (e) => e.preventDefault())
}
