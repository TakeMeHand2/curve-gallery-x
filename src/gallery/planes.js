// 画廊平面：创建 / 重新分布 / 每帧同步 backing
import * as THREE from 'three'
import { gsap } from 'gsap'
import { COLORS, GALLERY } from '../config.js'
import { getCurveFrame } from './curve.js'

function randomBetween(min, max) {
  return min + Math.random() * (max - min)
}

// 平面缩放动画器：GSAP quickTo 代理，供 focus/zoom 复用同一 tween
export function createScaleAnimator(mesh) {
  const proxy = { value: 1 }
  return gsap.quickTo(proxy, 'value', {
    duration: 0.4,
    ease: 'power3.out',
    onUpdate: () => mesh.scale.setScalar(proxy.value),
  })
}

// 沿当前曲线创建 TOTAL 个图片平面 + 背后的 backing 阴影层
export function createPlanes(state) {
  const { scene, textures, curve } = state
  const {
    TOTAL, LATERAL_OFFSET_RANGE, DEPTH_OFFSET_RANGE, SIZE_RANGE, BACKING_Z_OFFSET,
  } = GALLERY
  const planes = []

  for (let i = 0; i < TOTAL; i++) {
    const t = i / TOTAL
    const { pos, nx, ny } = getCurveFrame(curve, t)

    const lateralOffset = randomBetween(...LATERAL_OFFSET_RANGE)
    const depthOffset = randomBetween(...DEPTH_OFFSET_RANGE)
    const size = randomBetween(...SIZE_RANGE)

    const texture = textures[Math.floor(Math.random() * textures.length)]

    // Subtle backing shadow / lift layer behind each image
    const backing = new THREE.Mesh(
      new THREE.PlaneGeometry(size * 1.08, size * 1.08),
      new THREE.MeshBasicMaterial({
        color: COLORS.BACKING,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    )
    backing.position.set(
      pos.x + nx * lateralOffset,
      pos.y + ny * lateralOffset,
      pos.z + depthOffset + BACKING_Z_OFFSET
    )
    backing.userData.isBacking = true
    backing.userData.parentPlane = null

    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(size, size),
      new THREE.MeshBasicMaterial({
        map: texture,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
      })
    )

    mesh.position.set(
      pos.x + nx * lateralOffset,
      pos.y + ny * lateralOffset,
      pos.z + depthOffset
    )

    mesh.userData.t = t
    mesh.userData.lateralOffset = lateralOffset
    mesh.userData.depthOffset = depthOffset
    mesh.userData.baseScale = size
    mesh.userData.setScale = createScaleAnimator(mesh)
    mesh.userData.backing = backing
    mesh.userData.targetOpacity = 1
    backing.userData.parentPlane = mesh

    planes.push(mesh)
    scene.add(mesh)
    scene.add(backing)

    // Gentle fade-in on load with stagger based on curve position
    const delay = 0.15 + t * 1.2
    gsap.to(mesh.material, {
      opacity: 1,
      duration: 0.8,
      delay,
      ease: 'power2.out',
    })
    gsap.to(backing.material, {
      opacity: 0.22,
      duration: 0.8,
      delay: delay + 0.05,
      ease: 'power2.out',
    })
  }

  state.planes = planes
  return planes
}

// 切换路径时把全部平面波纹式地重排到新曲线上
export function redistributePlanes(state, newCurve) {
  const { planes } = state
  planes.forEach((mesh) => {
    const t = mesh.userData.t
    const { pos, nx, ny } = getCurveFrame(newCurve, t)

    // Stagger the transition based on curve position for a wave-like motion
    const delay = t * 0.35

    gsap.to(mesh.position, {
      x: pos.x + nx * mesh.userData.lateralOffset,
      y: pos.y + ny * mesh.userData.lateralOffset,
      z: pos.z + mesh.userData.depthOffset,
      duration: 1.2,
      delay,
      ease: 'power3.inOut',
    })

    const backing = mesh.userData.backing
    if (backing) {
      gsap.to(backing.position, {
        x: pos.x + nx * mesh.userData.lateralOffset,
        y: pos.y + ny * mesh.userData.lateralOffset,
        z: pos.z + mesh.userData.depthOffset + GALLERY.BACKING_Z_OFFSET,
        duration: 1.2,
        delay,
        ease: 'power3.inOut',
      })
    }
  })
}

// 每帧把 backing 对齐到主平面（gallery / zoom 模式）。
// 原实现在循环内 `new THREE.Vector3(0, 0, -0.08)`，500 平面 = 每帧 500 次分配，
// 这里改用共享 scratch.backingOffset 消除 GC 压力（视觉结果完全一致）。
export function syncBackings(state) {
  const { planes, scratch, zoomMode, zoomedMesh } = state
  const offset = scratch.backingOffset
  for (const plane of planes) {
    const backing = plane.userData.backing
    if (!backing) continue
    backing.position.copy(plane.position).add(offset)
    backing.scale.copy(plane.scale)
    const targetBackingOpacity = zoomMode && plane === zoomedMesh
      ? 0.18
      : Math.min(0.22, plane.material.opacity * 0.28)
    backing.material.opacity += (targetBackingOpacity - backing.material.opacity) * 0.12
  }
}
