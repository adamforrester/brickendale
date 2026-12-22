import type { Stage } from './stage'

const SLOP = { mouse: 5, pen: 9, touch: 14 } as Record<string, number>

/**
 * One finger drags the world, two fingers pinch, a tap acts.
 * Small hands wobble and rest extra fingers, so taps allow some drift, have no
 * time limit, and never fire from a gesture that used more than one finger.
 */
export function listen(canvas: HTMLCanvasElement, stage: Stage, on: {
  tap(x: number, y: number, second: boolean): void
  hover(x: number, y: number): void
  leave(): void
}) {
  const fingers = new Map<number, { x: number; y: number }>()
  let start = { x: 0, y: 0 }
  let mode: 'idle' | 'press' | 'drag' | 'done' = 'idle'

  const at = (e: PointerEvent | WheelEvent) => {
    const r = canvas.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  const pair = () => {
    const [a, b] = [...fingers.values()]
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, gap: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)) }
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (fingers.size >= 2) return
    canvas.setPointerCapture(e.pointerId)
    fingers.set(e.pointerId, at(e))
    if (fingers.size === 1) { start = at(e); mode = 'press' } else mode = 'done'
    if (e.pointerType !== 'mouse') on.leave()
  })
  canvas.addEventListener('pointermove', (e) => {
    const p = at(e), old = fingers.get(e.pointerId)
    if (!old) { if (e.pointerType === 'mouse') on.hover(p.x, p.y); return }
    if (fingers.size === 2) {
      const a = pair()
      fingers.set(e.pointerId, p)
      const b = pair()
      stage.pan(b.x - a.x, b.y - a.y)
      stage.zoom(b.gap / a.gap, b.x, b.y)
      return
    }
    if (mode === 'press' && Math.hypot(p.x - start.x, p.y - start.y) > (SLOP[e.pointerType] ?? 9)) { mode = 'drag'; on.leave() }
    if (mode === 'press') return // keep the old point, so the drag starts without a jump
    stage.pan(p.x - old.x, p.y - old.y)
    fingers.set(e.pointerId, p)
  })
  const up = (e: PointerEvent) => {
    if (!fingers.delete(e.pointerId)) return
    if (mode === 'press' && e.type === 'pointerup') on.tap(start.x, start.y, e.button === 2)
    if (!fingers.size) mode = 'idle'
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
