import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Icon } from './Icon'

/**
 * A "back to top" button for every screen, mounted once at the root.
 *
 * Each surface scrolls something different: the console and platform scroll
 * their <main> panel, the member app and public pages scroll the window, and a
 * long dialog scrolls its own body. So rather than wire a button into each,
 * this listens for scrolling anywhere (scroll events do not bubble, but they
 * can be caught on the way down) and follows whichever large element the
 * person is actually scrolling.
 */

const SHOW_AFTER = 300 // px scrolled before the button appears

function isPageScroller(el: Element): boolean {
  // Skip small scrollers — a table, the sidebar nav, a code block — whose
  // "top" is not what someone reaching for this button means.
  return el.clientHeight >= window.innerHeight * 0.45
}

export function ScrollToTop() {
  const [visible, setVisible] = useState(false)
  const target = useRef<Element | null>(null)
  const { pathname } = useLocation()

  useEffect(() => {
    function onScroll(e: Event) {
      const el =
        e.target === document || e.target === window
          ? document.scrollingElement ?? document.documentElement
          : (e.target as Element)
      if (!(el instanceof Element) || !isPageScroller(el)) return
      target.current = el
      setVisible(el.scrollTop > SHOW_AFTER)
    }
    document.addEventListener('scroll', onScroll, { capture: true, passive: true })
    return () => document.removeEventListener('scroll', onScroll, { capture: true })
  }, [])

  // A new page starts at its own top; and a dialog that closed takes its
  // scroller with it.
  useEffect(() => {
    target.current = null
    setVisible(false)
  }, [pathname])

  useEffect(() => {
    if (!visible) return
    const id = window.setInterval(() => {
      const el = target.current
      if (!el || !el.isConnected) {
        target.current = null
        setVisible(false)
      }
    }, 500)
    return () => window.clearInterval(id)
  }, [visible])

  if (!visible) return null
  return (
    <button
      type="button"
      aria-label="Back to top"
      title="Back to top"
      onClick={() => target.current?.scrollTo({ top: 0, behavior: 'smooth' })}
      // Above dialogs (z-50); on phones it sits clear of the member app's
      // bottom tab bar.
      className="fixed bottom-24 right-4 z-[60] flex size-11 items-center justify-center rounded-full border border-line bg-card text-green shadow-float transition hover:bg-green-50 active:scale-95 md:bottom-6 md:right-6"
    >
      <Icon name="arrow_upward" size={22} />
    </button>
  )
}
