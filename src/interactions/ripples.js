// 点击光涟漪:画廊空白处点击生成扩散金色光环(纯渲染层,低风险)
// 上限并发 MAX_RIPPLES 个,超限移除最旧;动画完成自动移除并释放。
// scale 参数化:画廊点击 12,视觉化节拍光波 16。

import * as THREE from 'three'
import { gsap } from 'gsap'

const MAX_RIPPLES = 8
const RIPPLE_DURATION = 0.7

export function spawnRipple(state, point, lookTarget, scale = 12) {
  const ripples = state.ripples

  // 超限:移除最旧
  while (ripples.length >= MAX_RIPPLES) {
    const old = ripples.shift()
    gsap.killTweensOf(old.mesh.scale)
    gsap.killTweensOf(old.mesh.material)
    state.scene.remove(old.mesh)
    old.mesh.geometry.dispose()
    old.mesh.material.dispose()
  }

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.09, 0.11, 48),
    new THREE.MeshBasicMaterial({
      // 亮金 + 叠加混合:暗背景上发光醒目(深灰画廊背景)
      color: 0xffd98a,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  )
  ring.position.copy(point)
  ring.lookAt(lookTarget)
  state.scene.add(ring)

  const entry = { mesh: ring, material: ring.material }
  ripples.push(entry)

  gsap.to(ring.scale, {
    x: scale,
    y: scale,
    z: scale,
    duration: RIPPLE_DURATION,
    ease: 'power2.out',
  })
  gsap.to(ring.material, {
    opacity: 0,
    duration: RIPPLE_DURATION,
    ease: 'power2.out',
    onComplete: () => {
      const idx = state.ripples.indexOf(entry)
      if (idx >= 0) state.ripples.splice(idx, 1)
      state.scene.remove(ring)
      ring.geometry.dispose()
      ring.material.dispose()
    },
  })
}
