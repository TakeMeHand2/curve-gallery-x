// 渲染器与后处理管线
import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { resizeGalaxy } from './galaxy.js'

export function initRenderer(state) {
  // alpha:true + clearAlpha 0:支持 CSS 星空背景透过 WebGL 显示(场景背景为 null 时)
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  renderer.setClearAlpha(0)
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.setSize(window.innerWidth, window.innerHeight)
  document.getElementById('canvas-container').appendChild(renderer.domElement)

  const renderScene = new RenderPass(state.scene, state.camera)
  // Bloom 以半分辨率渲染(标准做法,视觉几乎无损),降低填充率开销
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth / 2, window.innerHeight / 2),
    0.25, // strength（初始值，随后由 animate 循环 lerp 到 targetBloom）
    0.4,  // radius
    0.85  // threshold
  )
  const composer = new EffectComposer(renderer)
  composer.addPass(renderScene)
  composer.addPass(bloomPass)
  // 必须放在链路末尾：three r152+ 中 composer 内部全程在线性空间渲染，
  // 若缺少 OutputPass，最终画面不会做线性→sRGB 编码，叠加 Bloom 后
  // 明亮图片（如大面积浅色的插画）聚焦放大时会整体过曝发白。
  composer.addPass(new OutputPass())

  state.renderer = renderer
  state.composer = composer
  state.bloomPass = bloomPass

  // 窗口尺寸变化
  window.addEventListener('resize', () => {
    const w = window.innerWidth
    const h = window.innerHeight
    state.camera.aspect = w / h
    state.camera.updateProjectionMatrix()
    renderer.setSize(w, h)
    composer.setSize(w, h)
    bloomPass.setSize(w / 2, h / 2)
    resizeGalaxy(state)
  })

  return renderer
}

// 动态像素比应用(低帧率降级/恢复共用):同步 renderer/composer/bloom 尺寸
// 注意:setPixelRatio 后必须重新 setSize 才会重建 drawing buffer
export function applyPixelRatio(state, ratio) {
  const w = window.innerWidth
  const h = window.innerHeight
  state.renderer.setPixelRatio(ratio)
  state.renderer.setSize(w, h)
  state.composer.setSize(w, h)
  state.bloomPass.setSize(w / 2, h / 2)
}

// 画质档位应用:high | balanced | smooth
// high:DPR 上限 2.0 + Bloom 全分辨率 + 宽松降级阈值(30fps)
// balanced:DPR 上限 2.0 + Bloom 半分辨率 + 45fps 降级
// smooth:DPR 上限 1.25 + Bloom 半分辨率 + 粒子减半(创建时) + 25fps 才恢复
export function applyQuality(state) {
  const q = state.quality
  const w = window.innerWidth
  const h = window.innerHeight
  const dprCap = q === 'smooth' ? 1.25 : 2.0
  const bloomScale = q === 'high' ? 1 : 0.5
  state.renderer.setPixelRatio(Math.min(window.devicePixelRatio, dprCap))
  state.renderer.setSize(w, h)
  state.composer.setSize(w, h)
  state.bloomPass.setSize(w * bloomScale, h * bloomScale)
  state.qualityThreshold = {
    low: q === 'high' ? 30 : 45,
    high: q === 'smooth' ? 25 : 55,
  }
  state.perf.reduced = false
  resizeGalaxy(state)
}
