// 渲染器与后处理管线
import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'

export function initRenderer(state) {
  const renderer = new THREE.WebGLRenderer({ antialias: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.setSize(window.innerWidth, window.innerHeight)
  document.getElementById('canvas-container').appendChild(renderer.domElement)

  const renderScene = new RenderPass(state.scene, state.camera)
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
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
    bloomPass.setSize(w, h)
  })

  return renderer
}
