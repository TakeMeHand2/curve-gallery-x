// 缩放模式：点击聚焦画廊平面，相机飞近；点关闭按钮还原
// 与原始 main.js 的 enterZoom / exitZoom (L1421-1461) 逻辑一致，
// 全局变量迁移到 state，DOM 元素由调用方传入（便于测试注入）。

import * as THREE from 'three'
import { gsap } from 'gsap'
import { CAMERA, COLORS } from '../config.js'

export function setupZoomControls(state, dom) {
  dom.zoomCloseBtn.addEventListener('click', () => exitZoom(state, dom))
}

export function enterZoom(state, dom, mesh) {
  state.zoomMode = true
  state.zoomedMesh = mesh
  state.autoScroll = false
  dom.scrollToggleBtn.classList.remove('active')
  dom.scrollToggleBtn.textContent = 'Scroll'
  dom.zoomCloseBtn.classList.remove('hidden')

  // 聚焦信息层:显示当前照片序号
  const label = document.getElementById('zoom-label')
  if (label) {
    const idx = state.planes.indexOf(mesh)
    label.textContent = idx >= 0 ? `#${idx + 1}` : ''
    label.classList.remove('hidden')
  }

  mesh.userData.setScale(CAMERA.MAX_SCALE * 0.85)

  const meshPos = mesh.position.clone()
  const camDir = new THREE.Vector3(0, 0, -1).applyQuaternion(state.camera.quaternion)
  state.zoomTarget.copy(meshPos).add(camDir.multiplyScalar(-6))
  state.zoomLookAt.copy(meshPos)

  gsap.killTweensOf(state.camPos)
  gsap.to(state.camPos, {
    x: state.zoomTarget.x,
    y: state.zoomTarget.y,
    z: state.zoomTarget.z,
    duration: 1,
    ease: 'power3.inOut',
  })
  gsap.to(state.scene.fog, { near: 15, far: 60, duration: 1 })
}

export function exitZoom(state, dom) {
  if (!state.zoomMode) return
  state.zoomMode = false
  dom.zoomCloseBtn.classList.add('hidden')

  // 隐藏聚焦信息层
  const label = document.getElementById('zoom-label')
  if (label) label.classList.add('hidden')

  if (state.zoomedMesh) {
    state.zoomedMesh.userData.setScale(1)
    state.zoomedMesh = null
  }

  gsap.to(state.scene.fog, {
    near: COLORS.FOG.near,
    far: COLORS.FOG.far,
    duration: 0.8,
  })
}
