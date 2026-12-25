import { onMounted, onUnmounted, ref } from 'vue'
export function usePages(more: () => boolean, append: () => void) {
  const current = ref(0)
  let pages: HTMLElement[] = []
  const update = () => {
    current.value = Math.round(window.scrollY / (pages[0]?.offsetHeight || window.innerHeight))
  }
  let lastWheel = 0,
    lockedUntil = 0,
    distance = 0
  function wheel(e: WheelEvent) {
    if (
      e.ctrlKey ||
      e.shiftKey ||
      e.defaultPrevented ||
      Math.abs(e.deltaX) >= Math.abs(e.deltaY) ||
      document.querySelector('dialog[open]')
    )
      return
    const now = performance.now(),
      fresh = now - lastWheel > 150
    lastWheel = now
    if (fresh) distance = 0
    if (now < lockedUntil || (lockedUntil && !fresh)) {
      e.preventDefault()
      return
    }
    lockedUntil = 0
    const page = pages[current.value],
      dir = Math.sign(e.deltaY)
    if (!page) return
    const remaining = dir > 0 ? page.scrollHeight - page.clientHeight - page.scrollTop : page.scrollTop
    if (remaining > 1) return
    e.preventDefault()
    if (page.id === 'mall' && dir > 0 && more()) {
      append()
      return
    }
    distance += e.deltaMode === 0 ? e.deltaY : dir * 40
    if (Math.abs(distance) < 24 || !pages[current.value + dir]) return
    lockedUntil = now + 700
    pages[current.value + dir].scrollIntoView()
  }
  onMounted(() => {
    pages = Array.from(document.querySelectorAll('main > section'))
    const start = pages.find((p) => '#' + p.id === location.hash)
    start?.scrollIntoView({ behavior: 'instant' })
    update()
    window.addEventListener('wheel', wheel, { passive: false })
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
  })
  onUnmounted(() => {
    window.removeEventListener('wheel', wheel)
    window.removeEventListener('scroll', update)
    window.removeEventListener('resize', update)
  })
  return current
}
