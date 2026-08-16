// GIF 底部游走装饰:Visualize 模式底部 overlay
// GIF1 从左侧进入向右游走,到右边界原路返回;GIF2 从右侧进入向左游走,到左边界原路返回。
// 画廊模式完全隐藏(display none);游走由 rAF 驱动,退出即停止(零开销)。
// 数据来自 IndexedDB `gif:1` / `gif:2` = { dataUrl, size }(面板上传)。

import { idbGet } from '../settings/idb.js'

const GIF_BASE_WIDTH = 160  // 尺寸基准宽(px),与面板一致
const GIF_SPEED = 80        // 游走速度(px/s)
const GIF_BOTTOM = 24       // 距底部(px)

let overlayEl = null
let imgs = []
let rafId = 0
let lastTime = 0
let visible = false

function buildOverlay() {
  overlayEl = document.createElement('div')
  overlayEl.className = 'gif-overlay'
  overlayEl.style.display = 'none'
  document.body.appendChild(overlayEl)

  imgs = [1, 2].map((i) => {
    const img = document.createElement('img')
    img.className = `gif-overlay-img gif-overlay-${i}`
    img.alt = `GIF ${i}`
    overlayEl.appendChild(img)
    return img
  })
}

// 加载配置并初始化游走状态(每次进入重新读取,尺寸/数据即时生效)
async function loadAndSetup() {
  const viewW = window.innerWidth
  for (let i = 0; i < 2; i++) {
    const img = imgs[i]
    const cfg = await idbGet(`gif:${i + 1}`).catch(() => null)
    if (cfg?.dataUrl) {
      img.src = cfg.dataUrl
      img.style.display = 'block'
      const w = Math.round(GIF_BASE_WIDTH * ((cfg.size || 100) / 100))
      img.style.width = `${w}px`
      // 游走状态:起点在屏幕内边缘(GIF1 左缘、GIF2 右缘),往返区间始终完整可见
      img._x = i === 0 ? 0 : viewW - w
      img._dir = i === 0 ? 1 : -1
      img._w = w
    } else {
      img.src = ''
      img.style.display = 'none'
    }
  }
}

function tick(now) {
  if (!visible) return
  const dt = Math.min(0.1, (now - lastTime) / 1000)
  lastTime = now
  const viewW = window.innerWidth

  imgs.forEach((img, i) => {
    if (img.style.display === 'none') return
    img._x += img._dir * GIF_SPEED * dt
    // 边界检测:触碰到屏幕边缘即往回走(图片始终完整可见,不越出屏幕)
    const leftBound = 0
    const rightBound = viewW - img._w
    if (img._dir > 0 && img._x >= rightBound) img._dir = -1
    if (img._dir < 0 && img._x <= leftBound) img._dir = 1
    img.style.transform = `translateX(${img._x}px)`
  })

  rafId = requestAnimationFrame(tick)
}

/**
 * 显示/隐藏 GIF 游走层。
 * @param {boolean} on true = 进入 Visualize(加载配置并启动动画);false = 退出(停止并隐藏)
 */
export async function updateGifOverlay(on) {
  if (!overlayEl) buildOverlay()
  if (on) {
    visible = true
    overlayEl.style.display = 'block'
    await loadAndSetup()
    lastTime = performance.now()
    cancelAnimationFrame(rafId)
    rafId = requestAnimationFrame(tick)
  } else {
    visible = false
    cancelAnimationFrame(rafId)
    overlayEl.style.display = 'none'
  }
}
