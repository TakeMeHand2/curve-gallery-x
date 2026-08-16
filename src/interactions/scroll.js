// 滚动控制：滚轮/触摸 → 曲线进度；自动滚动开关；路径切换按钮

import { gsap } from 'gsap'
import { Observer } from 'gsap/Observer'
import { CAMERA, SCROLL } from '../config.js'
import { buildCurve } from '../gallery/curve.js'
import { PATH_RAWS } from '../gallery/pathData.js'
import { redistributePlanes } from '../gallery/planes.js'

gsap.registerPlugin(Observer)

export const SENSITIVITY = 0.8 / (window.innerHeight * SCROLL.SENSITIVITY_DIVISOR)

export function setupScrollControls(state, dom) {
  // 自动滚动开关
  dom.scrollToggleBtn.addEventListener('click', () => {
    if (state.zoomMode || state.visualizerMode || state.visualizerTransitioning) return
    state.autoScroll = !state.autoScroll
    dom.scrollToggleBtn.classList.toggle('active', state.autoScroll)
    dom.scrollToggleBtn.textContent = state.autoScroll ? 'Auto' : 'Scroll'
  })

  // 路径切换：重建曲线并重排画廊平面
  document.querySelectorAll('.path-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (state.zoomMode || state.visualizerMode || state.visualizerTransitioning) return
      const idx = parseInt(btn.dataset.path)
      if (idx === state.currentPathIndex) return

      state.currentPathIndex = idx
      document.querySelectorAll('.path-btn').forEach((b) => b.classList.remove('active'))
      btn.classList.add('active')

      const newCurve = buildCurve(PATH_RAWS[idx])
      redistributePlanes(state, newCurve)
      state.curve = newCurve
      state.focusTGate = (CAMERA.FOCUS_DIST * 1.5) / newCurve.getLength()

      const t = ((1 - state.camProxy.t) % 1 + 1) % 1
      const target = newCurve.getPoint(t)

      gsap.killTweensOf(state.camPos)
      gsap.to(state.camPos, {
        x: target.x,
        y: target.y,
        z: target.z + CAMERA.CAM_Z,
        duration: 1.4,
        ease: 'power3.inOut',
      })
    })
  })

  // 滚轮/触摸/指针拖动 → 曲线进度
  Observer.create({
    target: window,
    type: 'wheel,touch,pointer',
    onChange: (self) => {
      if (state.autoScroll || state.zoomMode || state.visualizerMode || state.visualizerTransitioning) return
      state.targetT += self.deltaY * SENSITIVITY
      state.setCamT(state.targetT)
    },
  })
}
