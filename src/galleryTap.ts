// Distances are in CSS pixels. Android may send click at the original down
// position even when the finger moved, so check the whole pointer path.
const dragDistance = 6
const settleMs = 150

export function galleryTapGuard() {
  let lastScroll = -Infinity
  let touch: { id: number; x: number; y: number; blocked: boolean } | undefined

  function down(e: PointerEvent) {
    if (e.pointerType !== 'touch') {
      touch = undefined
      return
    }
    if (!e.isPrimary) {
      if (touch) touch.blocked = true
      return
    }
    touch = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      blocked: e.timeStamp - lastScroll < settleMs,
    }
  }

  function track(e: PointerEvent) {
    if (!touch || touch.blocked || touch.id !== e.pointerId) return
    const dx = e.clientX - touch.x
    const dy = e.clientY - touch.y
    if (dx * dx + dy * dy >= dragDistance * dragDistance) touch.blocked = true
  }

  function cancel() {
    if (touch) touch.blocked = true
  }

  function scroll(e: Event) {
    lastScroll = e.timeStamp
    cancel()
  }

  function click(e: MouseEvent) {
    // Keyboard, accessibility and programmatic activation have no tap count.
    if (!e.detail || !touch) return
    if ('pointerType' in e && e.pointerType && e.pointerType !== 'touch') return
    const blocked = touch.blocked
    touch = undefined
    if (blocked) {
      e.preventDefault()
      e.stopPropagation()
    }
  }

  return {
    scroll,
    reset() {
      lastScroll = -Infinity
      touch = undefined
    },
    // Delegate once per section. Native scrolling stays passive, and only
    // the resulting click can be intercepted before a child button handles it.
    listeners: {
      onPointerdownPassive: down,
      onPointermovePassive: track,
      onPointerupPassive: track,
      onPointercancelPassive: cancel,
      onClickCapture: click,
    },
  }
}
