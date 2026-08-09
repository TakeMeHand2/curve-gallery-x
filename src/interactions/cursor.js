// 自定义光标：快速跟随圆点 + 慢速拖尾环，hover/active 态切换
// 与原始 main.js 光标逻辑 (L1648-1669) 一致，DOM 元素由调用方注入。

import { gsap } from 'gsap'

const HOVER_TARGETS =
  'button, .path-btn, .pill, .zoom-close, .settings-file-label, .settings-thumb-remove, [role="button"]'

export function initCursor(state, dom) {
  const cursorDot = dom.cursorDot
  const cursorTrail = dom.cursorTrail
  if (!cursorDot || !cursorTrail) return

  const cursorState = { x: 0, y: 0, hover: false, active: false }
  const cursorQuick = {
    x: gsap.quickTo(cursorDot, 'x', { duration: 0.08, ease: 'power2.out' }),
    y: gsap.quickTo(cursorDot, 'y', { duration: 0.08, ease: 'power2.out' }),
  }
  const trailQuick = {
    x: gsap.quickTo(cursorTrail, 'x', { duration: 0.18, ease: 'power2.out' }),
    y: gsap.quickTo(cursorTrail, 'y', { duration: 0.18, ease: 'power2.out' }),
  }

  const updateCursorPosition = (x, y) => {
    cursorQuick.x(x)
    cursorQuick.y(y)
    trailQuick.x(x)
    trailQuick.y(y)
  }

  const setCursorHover = (isHover) => {
    cursorState.hover = isHover
    cursorDot.classList.toggle('hover', isHover)
    cursorTrail.classList.toggle('hover', isHover)
  }

  const setCursorActive = (isActive) => {
    cursorState.active = isActive
    cursorDot.classList.toggle('active', isActive)
  }

  window.addEventListener(
    'pointermove',
    (e) => updateCursorPosition(e.clientX, e.clientY),
    { passive: true }
  )
  window.addEventListener('pointerdown', () => setCursorActive(true))
  window.addEventListener('pointerup', () => setCursorActive(false))

  document.body.addEventListener('pointerover', (e) => {
    if (e.target.matches && e.target.matches(HOVER_TARGETS)) setCursorHover(true)
  })
  document.body.addEventListener('pointerout', (e) => {
    if (e.target.matches && e.target.matches(HOVER_TARGETS)) setCursorHover(false)
  })

  return { cursorState }
}
