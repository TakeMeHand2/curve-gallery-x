// 场景与相机
import * as THREE from 'three'
import { COLORS, CAMERA } from '../config.js'
import { attachGalaxyBackground } from './galaxy.js'

export function initScene(state) {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(COLORS.BACKGROUND)
  scene.fog = new THREE.Fog(COLORS.BACKGROUND, COLORS.FOG.near, COLORS.FOG.far)

  const camera = new THREE.PerspectiveCamera(
    CAMERA.FOV,
    window.innerWidth / window.innerHeight,
    CAMERA.NEAR,
    CAMERA.FAR
  )

  state.scene = scene
  state.camera = camera

  // 浩瀚星空银河背景(react-bits Galaxy 全屏 shader,renderOrder=-1 最远层)
  attachGalaxyBackground(state)

  return { scene, camera }
}

// 视觉模式进出时对背景/雾做淡入淡出（复用，收敛原 bgProxy onUpdate 的重复代码）
// 约定：入参 r/g/b 为 sRGB 分量（0-1），显式按 SRGBColorSpace 解释，
// 避免 three r152+ 默认按线性空间写入导致背景过亮（越过 Bloom 阈值泛光）。
export function setBackgroundRGB(state, r, g, b) {
  state.scene.background.setRGB(r, g, b, THREE.SRGBColorSpace)
  state.scene.fog.color.setRGB(r, g, b, THREE.SRGBColorSpace)
}
