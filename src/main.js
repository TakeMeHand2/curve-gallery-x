// 引导入口：唯一职责是按序装配各模块。
// 所有共享状态集中在 state 单例，DOM 元素集中在 dom。
// boot() 异步装配：IndexedDB 图片引用(idb://)需先解析为 dataURL 再创建纹理。

import './style.css'
import * as THREE from 'three'
import { gsap } from 'gsap'

import { state } from './core/state.js'
import { initScene } from './core/scene.js'
import { initRenderer, applyQuality } from './core/renderer.js'
import { startAnimate } from './core/animate.js'

import { PATH_RAWS } from './gallery/pathData.js'
import { buildCurve } from './gallery/curve.js'
import { createPlanes } from './gallery/planes.js'
import { loadTextureVariants } from './gallery/textures.js'

import { createVisualizer } from './visualizer/index.js'

import { loadConfig } from './settings/store.js'
import { applyBranding } from './settings/branding.js'
import { initSettings } from './settings/panel.js'
import { initMusicPlayer } from './player/music-player.js'
import { initEasterEgg } from './player/easter-egg.js'
import { idbGet, isIdbRef } from './settings/idb.js'

import { initCursor } from './interactions/cursor.js'
import { initKeyboard } from './interactions/keyboard.js'
import { setupScrollControls } from './interactions/scroll.js'
import { setupZoomControls } from './interactions/zoom.js'
import { setupPointerHandlers, setupVisualizerControls } from './interactions/visualizer-mode.js'

import { initIntro } from './intro/intro.js'

import { CAMERA, DEFAULT_CONFIG } from './config.js'

// DOM 元素集合
const dom = {
  scrollToggleBtn: document.getElementById('scroll-toggle'),
  zoomCloseBtn: document.getElementById('zoom-close'),
  visualizerToggleBtn: document.getElementById('visualizer-toggle'),
  audioHint: document.getElementById('audio-hint'),
  progressFill: document.getElementById('progress-fill'),
  cursorDot: document.getElementById('cursor'),
  cursorTrail: document.getElementById('cursor-trail'),
}

// 异步解析图片列表:把 idb:// 引用从 IndexedDB 还原为 dataURL;
// 解析失败(存储被清理/隐私模式)时回退默认图,避免黑色平面。
async function prepareImages(images) {
  const resolved = []
  for (let i = 0; i < images.length; i++) {
    const src = images[i]
    if (isIdbRef(src)) {
      const dataUrl = await idbGet(src.slice('idb://'.length)).catch(() => null)
      resolved.push(dataUrl || DEFAULT_CONFIG.images[i % DEFAULT_CONFIG.images.length])
    } else {
      resolved.push(src)
    }
  }
  return resolved
}

async function boot() {
  // 渲染管线
  initScene(state)
  initRenderer(state)

  // 减弱动态(prefers-reduced-motion):粒子减半/音符残影关闭在创建时读取
  state.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  // 恢复持久化设置:画质档位 / 色彩增强(在 createVisualizer 之前,粒子数按档位创建)
  try {
    const savedQuality = localStorage.getItem('curve-gallery-quality')
    if (savedQuality === 'high' || savedQuality === 'balanced' || savedQuality === 'smooth') {
      state.quality = savedQuality
    }
    const savedBoost = localStorage.getItem('curve-gallery-colorboost')
    if (savedBoost === '1') state.colorBoost = true
  } catch (e) { /* ignore */ }
  applyQuality(state)

  // 相机沿曲线的缓动器
  state.setCamT = gsap.quickTo(state.camProxy, 't', { duration: 1, ease: 'power3.out' })

  // 用户自定义配置(localStorage 优先)+ 异步解析 IndexedDB 图片引用
  state.config = loadConfig()
  const images = await prepareImages(state.config.images)
  state.textureLoader = new THREE.TextureLoader()
  // 传入最大各向异性级别，提升斜视角下图片的清晰度
  state.textures = loadTextureVariants(
    images,
    state.textureLoader,
    state.renderer.capabilities.getMaxAnisotropy()
  )

  // 路径数据 → 首条曲线 → 画廊平面
  state.curve = buildCurve(PATH_RAWS[0])
  state.focusTGate = (CAMERA.FOCUS_DIST * 1.5) / state.curve.getLength()
  createPlanes(state)

  // 视觉化器(初始隐藏)
  createVisualizer(state)

  // 品牌标题
  applyBranding(state)

  // 交互装配
  setupZoomControls(state, dom)
  setupScrollControls(state, dom)
  setupPointerHandlers(state, dom)
  setupVisualizerControls(state, dom)
  initCursor(state, dom)
  initKeyboard(state, dom)
  initSettings(state)
  initMusicPlayer(state)
  initEasterEgg(state)

  // 开场文本动画：覆盖在已就绪的画廊之上，动画结束后移除 overlay 即进入画廊
  // 首次访问:引导提示条
  initIntro(() => {
    try {
      if (!localStorage.getItem('curve-gallery-guided')) {
        localStorage.setItem('curve-gallery-guided', '1')
        const guide = document.getElementById('guide-hint')
        if (guide) {
          guide.classList.remove('hidden')
          setTimeout(() => guide.classList.add('hidden'), 4000)
        }
      }
    } catch (e) { /* ignore */ }
  })

  // Galaxy 星空背景开关(on/off,持久化)
  const galaxyToggle = document.getElementById('galaxy-toggle')
  if (galaxyToggle) {
    function applyGalaxyEnabled(enabled) {
      state.galaxyEnabled = enabled
      if (state.galaxy) state.galaxy.mesh.visible = enabled
      galaxyToggle.textContent = enabled ? 'Galaxy' : 'Galaxy Off'
      galaxyToggle.classList.toggle('active', enabled)
    }
    galaxyToggle.addEventListener('click', () => {
      applyGalaxyEnabled(!state.galaxyEnabled)
      try {
        localStorage.setItem('curve-gallery-galaxy', state.galaxyEnabled ? '1' : '0')
      } catch (e) { /* ignore */ }
    })
    let savedGalaxy = '1'
    try {
      savedGalaxy = localStorage.getItem('curve-gallery-galaxy') || '1'
    } catch (e) { /* ignore */ }
    applyGalaxyEnabled(savedGalaxy !== '0')
  }

  // 色彩增强模式切换(原始 ↔ 增强饱和度/对比度)
  const colorToggle = document.getElementById('color-toggle')
  if (colorToggle) {
    const BOOST_SATURATION = 1.15
    const BOOST_CONTRAST = 1.06
    function applyColorBoost(boost) {
      state.colorBoost = boost
      for (const g of state.planeGroups || []) {
        g.mesh.material.uniforms.uSaturation.value = boost ? BOOST_SATURATION : 1.0
        g.mesh.material.uniforms.uContrast.value = boost ? BOOST_CONTRAST : 1.0
      }
      colorToggle.textContent = boost ? 'Original' : 'Boost'
      colorToggle.classList.toggle('active', boost)
    }
    colorToggle.addEventListener('click', () => {
      applyColorBoost(!state.colorBoost)
      try {
        localStorage.setItem('curve-gallery-colorboost', state.colorBoost ? '1' : '0')
      } catch (e) { /* ignore */ }
    })
    applyColorBoost(state.colorBoost)
  }

  // URL 分享参数:?path=0-4 直达路径 &title=自定义标题
  try {
    const params = new URLSearchParams(location.search)
    const pathParam = params.get('path')
    if (pathParam !== null) {
      const idx = parseInt(pathParam, 10)
      if (idx >= 0 && idx < 5) {
        const btn = document.querySelector(`.path-btn[data-path="${idx}"]`)
        if (btn) btn.click()
      }
    }
    const titleParam = params.get('title')
    if (titleParam) {
      const titleEl = document.getElementById('brand-title')
      if (titleEl) titleEl.textContent = titleParam
      document.title = titleParam
    }
  } catch (e) { /* ignore */ }

  // 鼠标归一化坐标(照片视差倾斜 + Galaxy 星空交互驱动)+ 悬停光晕(节流射线检测)
  const hoverRay = new THREE.Raycaster()
  const hoverNdc = new THREE.Vector2()
  let lastHover = 0
  function updateHoverIndex() {
    state.hoverGlowIndex = -1
    const p = state.hoverGlowPlane
    if (!p) return
    const idx = state.planes.indexOf(p)
    if (idx < 0) return
    for (const g of state.planeGroups) {
      const gi = g.indices.indexOf(idx)
      if (gi >= 0) {
        state.hoverGlowGroup = g
        state.hoverGlowIndex = gi
        return
      }
    }
  }
  window.addEventListener('pointermove', (e) => {
    state.pointerNdc.x = (e.clientX / window.innerWidth) * 2 - 1
    state.pointerNdc.y = -((e.clientY / window.innerHeight) * 2 - 1)
    if (state.galaxy) {
      state.galaxy.lastMove = performance.now() / 1000
    }
    // 悬停感应:节流 120ms,仅在画廊模式
    const now = performance.now()
    if (now - lastHover > 120 && !state.visualizerMode && !state.zoomMode && state.planes.length) {
      lastHover = now
      hoverNdc.set(state.pointerNdc.x, state.pointerNdc.y)
      hoverRay.setFromCamera(hoverNdc, state.camera)
      const hits = hoverRay.intersectObjects(state.planes)
      const next = hits.length ? hits[0].object : null
      if (next !== state.hoverGlowPlane) {
        state.hoverGlowPlane = next
        updateHoverIndex()
      }
    }
  }, { passive: true })

  // 鼠标离开页面:清除悬停状态,防止光晕常驻(幽灵悬停导致个别图片持续变亮)
  window.addEventListener('mouseleave', () => {
    if (state.hoverGlowPlane) {
      state.hoverGlowPlane = null
      state.hoverGlowGroup = null
      state.hoverGlowIndex = -1
    }
  })

  // 主渲染循环
  startAnimate(state, dom)
}

boot().catch((e) => console.error('Boot failed:', e))
