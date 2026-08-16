// 键盘快捷键：空格=自动滚动、V=视觉化、Esc=关闭浮层/退出模式、1-5=路径、方向键=切换路径
// 与原始 main.js 的 initKeyboard (L1670-1721) 逐字一致，仅将全局变量改为 state/dom 注入。

import { exitZoom } from './zoom.js'

export function initKeyboard(state, dom) {
  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return

    // 开场 intro 期间：键盘只由 intro 自己响应（点击/按键启动序列），
    // 忽略画廊快捷键，避免 V/Space 在 overlay 之下误触进入视觉化/自动滚动
    if (document.querySelector('.intro')) return

    const key = e.key

    if (key === ' ' || key === 'Spacebar') {
      e.preventDefault()
      if (!state.zoomMode && !state.visualizerMode && !state.visualizerTransitioning) {
        dom.scrollToggleBtn.click()
      }
      return
    }

    if (key === 'v' || key === 'V') {
      e.preventDefault()
      dom.visualizerToggleBtn.click()
      return
    }

    if (key === 'Escape') {
      const settingsRoot = document.getElementById('settings-root')
      if (settingsRoot && !settingsRoot.classList.contains('hidden')) {
        settingsRoot.classList.add('hidden')
        const fileInput = document.getElementById('settings-images')
        if (fileInput) fileInput.value = ''
        return
      }
      if (state.zoomMode) {
        exitZoom(state, dom)
      } else if (state.visualizerMode) {
        dom.visualizerToggleBtn.click()
      }
      return
    }

    if (key >= '1' && key <= '5') {
      const idx = parseInt(key) - 1
      const btn = document.querySelector(`.path-btn[data-path="${idx}"]`)
      if (btn && !state.zoomMode && !state.visualizerMode && !state.visualizerTransitioning) btn.click()
      return
    }

    if (key === 'ArrowRight' || key === 'ArrowLeft') {
      if (state.zoomMode || state.visualizerMode || state.visualizerTransitioning) return
      const delta = key === 'ArrowRight' ? 1 : -1
      const next = ((state.currentPathIndex + delta) % 5 + 5) % 5
      const btn = document.querySelector(`.path-btn[data-path="${next}"]`)
      if (btn) btn.click()
    }
  })
}
