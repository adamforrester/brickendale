/** All sound is made on the spot: soft, short, and never startling. */
let ctx: AudioContext | null = null
let out: GainNode
export const sound = { muted: false }

/** Browsers stay silent until a tap, so this runs on every one. */
export function wake() {
  try {
    if (!ctx) {
      ctx = new AudioContext()
      out = ctx.createGain()
      out.gain.value = 0.5
      const soft = ctx.createDynamicsCompressor()
      out.connect(soft).connect(ctx.destination)
    }
    if (ctx.state !== 'running') void ctx.resume()
  } catch { /* the game is fine without sound */ }
}

function note(freq: number, at = 0, length = 0.16, level = 0.3, type: OscillatorType = 'triangle', slide = 1) {
  if (!ctx || sound.muted || ctx.state !== 'running') return
  const t = ctx.currentTime + at, osc = ctx.createOscillator(), gain = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, t)
  osc.frequency.exponentialRampToValueAtTime(freq * slide, t + length)
  gain.gain.setValueAtTime(0.0001, t)
  gain.gain.exponentialRampToValueAtTime(level, t + 0.012)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length)
  osc.connect(gain).connect(out)
  osc.start(t)
  osc.stop(t + length + 0.02)
}

function crumble(length: number, pitch: number, level: number) {
  if (!ctx || sound.muted || ctx.state !== 'running') return
  const n = Math.floor(ctx.sampleRate * length), buffer = ctx.createBuffer(1, n, ctx.sampleRate), data = buffer.getChannelData(0)
  for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2
  const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain()
  src.buffer = buffer
  filter.type = 'lowpass'
  filter.frequency.value = pitch
  gain.gain.value = level
  src.connect(filter).connect(gain).connect(out)
  src.start()
}

const SCALE = [523, 587, 659, 784, 880, 1047, 1175, 1319]
export const play = {
  place: (block: number) => { note(SCALE[block % 5] / 2, 0, 0.14, 0.4, 'sine', 0.8); crumble(0.05, 900, 0.3) },
  dig: () => { crumble(0.16, 700, 0.8); note(150, 0, 0.1, 0.3, 'sine', 0.6) },
  no: () => note(220, 0, 0.14, 0.2, 'sine', 0.85),
  tap: () => note(660, 0, 0.07, 0.15, 'sine', 1.1),
  turn: () => { note(440, 0, 0.07, 0.2); note(550, 0.06, 0.08, 0.2) },
  undo: () => { note(520, 0, 0.08, 0.2, 'sine', 0.7); note(390, 0.07, 0.1, 0.2, 'sine', 0.7) },
  build: () => [0, 1, 2, 3, 4, 5].forEach((i) => { note(SCALE[i] / 2, i * 0.16, 0.12, 0.25, 'triangle', 0.85) }),
  sunset: () => [5, 3, 2, 0].forEach((n, i) => note(SCALE[n] / 2, i * 0.22, 0.5, 0.16, 'sine')),
  sunrise: () => [0, 2, 3, 5].forEach((n, i) => note(SCALE[n], i * 0.14, 0.35, 0.14, 'sine')),
  snore: (voice: number) => note(voice / 2, 0, 0.5, 0.14, 'sine', 0.7),
  door: (open: boolean) => { note(open ? 330 : 440, 0, 0.12, 0.25); note(open ? 440 : 330, 0.09, 0.14, 0.25) },
  enter: () => [0, 2, 4, 5].forEach((n, i) => note(SCALE[n] / 2, i * 0.09, 0.2, 0.22, 'sine')),
  leave: () => [5, 4, 2, 0].forEach((n, i) => note(SCALE[n] / 2, i * 0.09, 0.2, 0.2, 'sine')),
  /** Getting warmer: one soft note, or three quick bright ones when very close. */
  warm: (level: number) => { for (let i = 0; i < (level === 2 ? 3 : 1); i++) note(level === 2 ? SCALE[3 + i * 2] : SCALE[1], 0.12 + i * 0.07, 0.22, 0.16, 'sine') },
  spotted: () => [0, 1, 2].forEach((i) => note(SCALE[i * 2 + 1], i * 0.08, 0.3, 0.18, 'sine')),
  knock: (n: number) => { note(300 + n * 90, 0, 0.1, 0.35, 'triangle', 1.3); crumble(0.05, 1600, 0.3) },
  /** Rarer finds get a longer, higher fanfare. */
  prize: (stars: number) => {
    const tune = [[0, 2, 3, 5], [0, 2, 3, 5, 7], [0, 2, 3, 5, 3, 5, 6, 7]][stars - 1]
    tune.forEach((n, i) => { note(SCALE[n], i * 0.1, 0.32, 0.28); note(SCALE[n] / 2, i * 0.1, 0.32, 0.14, 'sine') })
    if (stars === 3) [0, 3, 5, 7].forEach((n) => note(SCALE[n], 0.85, 1.1, 0.14, 'sine'))
  },
  star: (n: number) => note(SCALE[n * 2 + 1] * 1.5, 0, 0.25, 0.2, 'sine'),
  chirp: (voice: number) => { note(voice, 0, 0.1, 0.25, 'sine', 1.35); note(voice * 1.2, 0.12, 0.13, 0.25, 'sine', 1.3) },
}
