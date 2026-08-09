// 引导入口：唯一职责是按序装配各模块。
// 所有共享状态集中在 state 单例，DOM 元素集中在 dom。

import './style.css'
import * as THREE from 'three'
import { gsap } from 'gsap'

import { state } from './core/state.js'
import { initScene } from './core/scene.js'
import { initRenderer } from './core/renderer.js'
import { startAnimate } from './core/animate.js'

import { PATH_RAWS } from './gallery/pathData.js'
import { buildCurve } from './gallery/curve.js'
import { createPlanes } from './gallery/planes.js'
import { loadTextureVariants } from './gallery/textures.js'

import { createVisualizer } from './visualizer/index.js'

import { loadConfig } from './settings/store.js'
import { applyBranding } from './settings/branding.js'
import { initSettings } from './settings/panel.js'

import { initCursor } from './interactions/cursor.js'
import { initKeyboard } from './interactions/keyboard.js'
import { setupScrollControls } from './interactions/scroll.js'
import { setupZoomControls } from './interactions/zoom.js'
import { setupPointerHandlers, setupVisualizerControls } from './interactions/visualizer-mode.js'

import { CAMERA } from './config.js'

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

// 渲染管线
initScene(state)
initRenderer(state)

// 相机沿曲线的缓动器
state.setCamT = gsap.quickTo(state.camProxy, 't', { duration: 1, ease: 'power3.out' })

// 用户自定义配置（localStorage 优先）
state.config = loadConfig()
state.textureLoader = new THREE.TextureLoader()
// 传入最大各向异性级别，提升斜视角下图片的清晰度
state.textures = loadTextureVariants(
  state.config.images,
  state.textureLoader,
  state.renderer.capabilities.getMaxAnisotropy()
)

// 路径数据 → 首条曲线 → 画廊平面（同步导入，无 fetch 依赖）
state.curve = buildCurve(PATH_RAWS[0])
state.focusTGate = (CAMERA.FOCUS_DIST * 1.5) / state.curve.getLength()
createPlanes(state)

// 视觉化器（初始隐藏）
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

// 主渲染循环
startAnimate(state, dom)
