import type { Stage } from './stage'
import { anyone, locked, PAGES, PERSON, STYLES, type Look } from './wear'

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!
const ICONS: Record<string, string> = {
  skin: '<circle cx="16" cy="16" r="12"/><path d="M11.500 14v.5M20.500 14v.5M11 20c3 3 7 3 10 0" stroke="#fff6e2" stroke-width="3" stroke-linecap="round" fill="none"/>',
  hair: '<path d="M4 25C2 11 8 4 16 4s14 7 12 21c-1 3-5 3-6 0l-.5-10c-4 0-8-1-10-3-1 3-1 8-1.500 13-1 3-5 3-6 0z"/>',
  outfit: '<path d="M11 4c2 4 8 4 10 0l9 6-4 6-3-1.500V28H9V14.500L6 16l-4-6z"/>',
  hat: '<path d="M9 5h14l1 15H8z"/><rect x="2" y="20" width="28" height="6" rx="3"/>',
  eyes: '<g fill="none" stroke="currentColor" stroke-width="4"><circle cx="8.500" cy="17" r="6"/><circle cx="23.500" cy="17" r="6"/><path d="M13 15c2-2 4-2 6 0"/></g>',
  neck: '<path d="M3 8l10 5h6l10-5v17l-10-5h-6L3 25z"/><rect x="12.500" y="12.500" width="7" height="8" rx="2"/>',
  back: '<path d="M10 9V7a6 6 0 0 1 12 0v2" fill="none" stroke="currentColor" stroke-width="3.500"/><rect x="5" y="9" width="22" height="20" rx="6"/><rect x="10" y="18" width="12" height="7" rx="2.500" fill="#fff6e2"/>',
}

/** The dress-up room, for making people and dressing creatures. Every choice shows on the character straight away. */
export class Maker {
  kind = 0
  look: Look = {}
  private page = PAGES[0]
  private turn = 0
  constructor(private stage: Stage, private on: { items(): number[]; tap(): void; turn(): void; magic(): void; changed(): void }) {
    $('#model').addEventListener('click', () => { this.turn = (this.turn + 1) % 4; on.turn(); this.draw(false) })
    $('#dice').addEventListener('click', () => {
      const { skin, ...rest } = anyone(Math.random, on.items(), this.person)
      this.look = this.person ? { skin, ...rest } : rest
      this.turn = 0
      on.magic()
      this.draw()
      on.changed()
    })
  }
  private get person() { return this.kind >= PERSON }

  open(kind: number, look: Look) {
    this.kind = kind
    this.look = { ...look }
    this.turn = 0
    this.show(PAGES.find((p) => this.person || !p.person)!)
  }

  private show(page: (typeof PAGES)[number]) {
    this.page = page
    $('#racks').replaceChildren(...PAGES.filter((p) => this.person || !p.person).map((p) => {
      const b = this.button(p.label, p === page)
      b.innerHTML = `<svg viewBox="0 0 32 32" class="fill">${ICONS[p.id]}</svg>`
      b.addEventListener('click', () => { this.on.tap(); this.show(p); $<HTMLButtonElement>('#racks [aria-pressed=true]').focus({ preventScroll: true }) })
      return b
    }))
    $('#styles').scrollTop = 0
    this.draw()
  }
  private button(label: string, pressed: boolean) {
    const b = document.createElement('button')
    b.type = 'button'
    b.ariaLabel = label
    b.setAttribute('aria-pressed', String(pressed))
    return b
  }

  private set(change: Look) {
    this.look = { ...this.look, ...change }
    if (this.page.id !== 'back') this.turn = 0
    this.on.tap()
    this.draw()
    this.on.changed()
  }

  /** Redraws the character, and the choices too unless only the character turned. */
  private draw(choices = true) {
    const { kind, look, page } = this, style = page.style
    // Things on the back are shown from behind.
    const turn = this.turn + (page.id === 'back' ? 2 : 0), close = ['skin', 'hair', 'eyes', 'hat'].includes(page.id)
    const [model] = this.stage.portraits([{ kind, look, turn }], 420)
    const img = $<HTMLImageElement>('#model img')
    img.src = model
    if (!choices) return
    const had = document.activeElement?.closest('#styles, #colors') ? document.activeElement.ariaLabel : null

    const names = style ? STYLES[style] : []
    const looks = names.map((_, n) => ({ kind, look: { ...look, [style!]: n }, close, turn: page.id === 'back' ? 2 : 0 }))
    const pictures = this.stage.portraits(looks, 150)
    $('#styles').hidden = !style
    $('#styles').replaceChildren(...names.map((name, n) => {
      const shut = locked(style!, n, this.on.items())
      const b = this.button(shut ? 'Not found yet' : name, (look[style!] ?? (style === 'hair' ? 1 : 0)) === n)
      const picture = new Image()
      picture.src = pictures[n]
      picture.alt = ''
      b.append(picture)
      b.disabled = shut
      b.className = shut ? 'unknown' : ''
      b.addEventListener('click', () => this.set({ [style!]: n }))
      return b
    }))
    const bare = !!style && !look[style] && (style !== 'outfit' && style !== 'hair')
    $('#colors').replaceChildren(...page.colors.map(({ slot, from }) => {
      const row = document.createElement('div')
      row.append(...from.map((color, n) => {
        const b = this.button(`${page.label} colour ${n + 1}`, look[slot] === n)
        b.style.setProperty('--c', '#' + color.toString(16).padStart(6, '0'))
        b.addEventListener('click', () => this.set({ [slot]: n }))
        return b
      }))
      return row
    }))
    $('#colors').hidden = bare
    if (had) [...document.querySelectorAll<HTMLElement>('#styles button, #colors button')].find((b) => b.ariaLabel === had)?.focus({ preventScroll: true })
  }
}
