import { flushSync } from 'react-dom'

type ViewTransitionDocument = Document & {
  startViewTransition?: (callback: () => void) => { finished: Promise<void> }
}

interface MorphOptions {
  immediateScrollZone?: 'dapur' | 'meja'
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function scrollZoneNow(zone: 'dapur' | 'meja'): void {
  const target = document.querySelector<HTMLElement>(`[data-expanded-zone="${zone}"]`)
  if (!target) return

  target.scrollIntoView({
    behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    block: 'start',
  })
}

export function runMorphTransition(update: () => void, options?: MorphOptions): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    update()
    return
  }

  const scrollZone = options?.immediateScrollZone

  if (prefersReducedMotion()) {
    flushSync(update)
    if (scrollZone) scrollZoneNow(scrollZone)
    return
  }

  // Use View Transitions API only when no simultaneous viewport scroll is requested,
  // because ::view-transition freezes a fixed viewport overlay until the transition ends.
  const doc = document as ViewTransitionDocument
  if (!scrollZone && typeof doc.startViewTransition === 'function') {
    try {
      doc.startViewTransition(() => {
        flushSync(update)
      })
      return
    } catch {
      flushSync(update)
      return
    }
  }

  // Live-DOM FLIP morph so cards morph while the viewport scrolls immediately at t = 0ms
  const cardSelector = '[data-morph-id^="card-"]'
  const firstRects = new Map<string, DOMRect>()
  document.querySelectorAll<HTMLElement>(cardSelector).forEach((el) => {
    const id = el.dataset.morphId
    if (id) firstRects.set(id, el.getBoundingClientRect())
  })

  flushSync(update)

  const pendingTransforms: { el: HTMLElement; dx: number; dy: number; sx: number; sy: number }[] = []
  document.querySelectorAll<HTMLElement>(cardSelector).forEach((el) => {
    const id = el.dataset.morphId
    if (!id) return
    const first = firstRects.get(id)
    if (!first) return
    const last = el.getBoundingClientRect()
    if (last.width === 0 || last.height === 0) return

    const dx = first.left - last.left
    const dy = first.top - last.top
    const sx = first.width / last.width
    const sy = first.height / last.height

    if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && Math.abs(sx - 1) < 0.02 && Math.abs(sy - 1) < 0.02) {
      return
    }

    pendingTransforms.push({ el, dx, dy, sx, sy })
  })

  // Start scrolling immediately on the pure untransformed layout
  if (scrollZone) {
    scrollZoneNow(scrollZone)
  }

  for (const { el, dx, dy, sx, sy } of pendingTransforms) {
    el.animate(
      [
        {
          transformOrigin: 'top left',
          transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`,
        },
        {
          transformOrigin: 'top left',
          transform: 'none',
        },
      ],
      {
        duration: 300,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
    )
  }
}
