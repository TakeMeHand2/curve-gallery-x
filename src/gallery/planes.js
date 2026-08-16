// 画廊平面:逻辑平面透明代理 + InstancedMesh 实例渲染
// 设计要点:
//  - state.planes 保持为"逻辑平面对象"数组,与旧版 API 完全兼容
//    (position/scale/material.opacity/userData.setScale/backing 等),
//    下游代码(focus/zoom/visualizer-mode/redistribute/syncBackings)零改动。
//  - 渲染层按纹理分组:每组一个 InstancedMesh(主平面)+ 一个 backing InstancedMesh,
//    draw call 从 ~1000 降到 ~40;自定义 ShaderMaterial 提供 per-instance opacity,
//    渲染结果与旧版逐像素一致。
//  - syncPlaneInstances 每帧把逻辑状态同步到实例矩阵与 opacity attribute。

import * as THREE from 'three'
import { gsap } from 'gsap'
import { COLORS, GALLERY } from '../config.js'
import { getCurveFrame } from './curve.js'

function randomBetween(min, max) {
  return min + Math.random() * (max - min)
}

// 平面缩放动画器:GSAP quickTo 代理,tween 逻辑 scale 字段(同步器读取)
export function createScaleAnimator(logical) {
  const proxy = { value: 1 }
  return gsap.quickTo(proxy, 'value', {
    duration: 0.4,
    ease: 'power3.out',
    onUpdate: () => logical.scale.setScalar(proxy.value),
  })
}

// 主平面 ShaderMaterial:纹理 × per-instance opacity + 饱和度/对比度增强
// 注意:instanceMatrix 由 three 前缀在 USE_INSTANCING 时自动声明,无需(也不能)重复声明;
// 纹理 colorSpace 已在 textures.js 设为 SRGB,GPU 采样自动解码,
// 输出线性 → OutputPass 编码,与 MeshBasicMaterial 管线一致。
function createPlaneShaderMaterial(map) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: map },
      uSaturation: { value: 1.0 },
      uContrast: { value: 1.0 },
    },
    vertexShader: `
      attribute float aOpacity;
      attribute float aGlow;
      varying vec2 vUv;
      varying float vOpacity;
      varying float vGlow;
      void main() {
        vUv = uv;
        vOpacity = aOpacity;
        vGlow = aGlow;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform float uSaturation;
      uniform float uContrast;
      varying vec2 vUv;
      varying float vOpacity;
      varying float vGlow;
      void main() {
        vec4 tex = texture2D(uMap, vUv);
        vec3 rgb = tex.rgb;
        // 饱和度:向亮度方向混合(1.0 = 原始)
        float luma = dot(rgb, vec3(0.299, 0.587, 0.114));
        rgb = mix(vec3(luma), rgb, uSaturation);
        // 对比度:(1.0 = 原始)
        rgb = (rgb - 0.5) * uContrast + 0.5;
        // 悬停感应光晕(暖白微亮):强度克制 —— 0.22 线性 ≈ sRGB +130 亮度,
        // 会把图片明显推白(过曝);0.07 保持清晰的悬停反馈但不过曝。
        rgb += vGlow * 0.07 * vec3(1.0, 0.96, 0.86);
        gl_FragColor = vec4(rgb, tex.a * vOpacity);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
  })
}

// backing 阴影层 ShaderMaterial:纯色 × per-instance opacity
function createBackingShaderMaterial(color) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) } },
    vertexShader: `
      attribute float aOpacity;
      varying float vOpacity;
      void main() {
        vOpacity = aOpacity;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      varying float vOpacity;
      void main() {
        gl_FragColor = vec4(uColor, vOpacity);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
  })
}

// 共享 dummy(避免每帧分配)
const dummy = new THREE.Object3D()

// 共享平面几何(所有实例分组共用;重建分组时复用)
const planeGeo = new THREE.PlaneGeometry(1, 1)

// 逻辑平面 raycast 兼容层:模拟 Object3D 最小接口(layers/children/raycast),
// 使 raycaster.intersectObjects(state.planes) 可直接命中逻辑平面。
// 局部几何约定:z=0 平面,范围 ±0.5(PlaneGeometry 1×1)。
const _ray = new THREE.Ray()
const _invMatrix = new THREE.Matrix4()
const _euler = new THREE.Euler()
const _quat = new THREE.Quaternion()
const _worldMatrix = new THREE.Matrix4()
const _point = new THREE.Vector3()

function installRaycastCompat(logical) {
  logical.layers = { test: () => true }
  logical.children = []
  logical.raycast = function (raycaster, intersects) {
    _euler.set(this.rotation.x, this.rotation.y, 0)
    _quat.setFromEuler(_euler)
    _worldMatrix.compose(this.position, _quat, this.scale)
    _invMatrix.copy(_worldMatrix).invert()
    _ray.copy(raycaster.ray).applyMatrix4(_invMatrix)

    if (Math.abs(_ray.direction.z) < 1e-8) return
    const t = -_ray.origin.z / _ray.direction.z
    if (t < 0) return
    if (raycaster.near !== undefined && t < raycaster.near) return
    if (raycaster.far !== undefined && t > raycaster.far) return

    const px = _ray.origin.x + _ray.direction.x * t
    const py = _ray.origin.y + _ray.direction.y * t
    if (px < -0.5 || px > 0.5 || py < -0.5 || py > 0.5) return

    raycaster.ray.at(t, _point)
    intersects.push({ distance: t, point: _point.clone(), object: this })
  }
}

// 按当前纹理分配重建实例渲染层(createPlanes 与 applyImages 共用)
// 旧分组移除并释放材质;新建按 textureIndex 分组的 InstancedMesh;
// 重建后应用当前色彩增强设置并立即同步。
export function rebuildPlaneGroups(state) {
  const { scene, planes, textures } = state

  // 移除旧分组
  for (const g of state.planeGroups || []) {
    scene.remove(g.mesh)
    scene.remove(g.backingMesh)
    g.mesh.material.dispose()
    g.backingMesh.material.dispose()
  }

  // 统计每个纹理的平面数
  const groupCounts = new Map()
  planes.forEach((p) => {
    const ti = p.userData.textureIndex % textures.length
    groupCounts.set(ti, (groupCounts.get(ti) || 0) + 1)
  })

  const boost = state.colorBoost
  const groups = []
  for (const [texIdx, count] of groupCounts) {
    const mesh = new THREE.InstancedMesh(planeGeo, createPlaneShaderMaterial(textures[texIdx]), count)
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    const opacityAttr = new THREE.InstancedBufferAttribute(new Float32Array(count), 1)
    mesh.geometry.setAttribute('aOpacity', opacityAttr)
    const glowAttr = new THREE.InstancedBufferAttribute(new Float32Array(count), 1)
    mesh.geometry.setAttribute('aGlow', glowAttr)
    mesh.frustumCulled = false
    scene.add(mesh)

    const backingMesh = new THREE.InstancedMesh(
      planeGeo,
      createBackingShaderMaterial(COLORS.BACKING),
      count
    )
    backingMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    const backingOpacityAttr = new THREE.InstancedBufferAttribute(new Float32Array(count), 1)
    backingMesh.geometry.setAttribute('aOpacity', backingOpacityAttr)
    backingMesh.frustumCulled = false
    scene.add(backingMesh)

    // 应用当前色彩增强设置
    mesh.material.uniforms.uSaturation.value = boost ? 1.15 : 1.0
    mesh.material.uniforms.uContrast.value = boost ? 1.06 : 1.0

    groups.push({ mesh, backingMesh, opacityAttr, glowAttr, backingOpacityAttr, texIdx, indices: [] })
  }

  // 逻辑平面 → 实例索引映射
  planes.forEach((p, i) => {
    const group = groups.find((g) => g.texIdx === p.userData.textureIndex % textures.length)
    group.indices.push(i)
  })

  state.planeGroups = groups
  syncPlaneInstances(state)
}

// 沿当前曲线创建 TOTAL 个逻辑平面 + 实例渲染层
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
    const texIdx = Math.floor(Math.random() * textures.length)

    // 逻辑平面(透明代理:position/scale/rotation/material.opacity 均可被 gsap tween)
    const logical = {
      position: new THREE.Vector3(
        pos.x + nx * lateralOffset,
        pos.y + ny * lateralOffset,
        pos.z + depthOffset
      ),
      scale: new THREE.Vector3(1, 1, 1),
      rotation: new THREE.Vector3(0, 0, 0),
      material: { opacity: 0, transparent: true },
    }
    logical.userData = {
      t,
      lateralOffset,
      depthOffset,
      baseScale: size,
      textureIndex: texIdx,
      targetOpacity: 1,
      floatPhase: Math.random() * Math.PI * 2,
      backing: null,
    }
    logical.userData.setScale = createScaleAnimator(logical)
    // 射线检测兼容层(供 raycaster.intersectObjects(state.planes) 使用)
    installRaycastCompat(logical)

    // 逻辑 backing 阴影层
    const backing = {
      position: new THREE.Vector3(
        logical.position.x,
        logical.position.y,
        logical.position.z + BACKING_Z_OFFSET
      ),
      scale: new THREE.Vector3(1, 1, 1),
      material: { opacity: 0 },
    }
    logical.userData.backing = backing

    planes.push(logical)

    // Gentle fade-in on load with stagger based on curve position
    const delay = 0.15 + t * 1.2
    gsap.to(logical.material, { opacity: 1, duration: 0.8, delay, ease: 'power2.out' })
    gsap.to(backing.material, { opacity: 0.22, duration: 0.8, delay: delay + 0.05, ease: 'power2.out' })
  }

  // ---- 实例渲染层:按纹理分组(复用重建函数) ----
  state.planes = planes
  rebuildPlaneGroups(state)
  return planes
}

// 每帧把逻辑平面状态同步到实例矩阵与 per-instance opacity
// time: 用于渲染层微浮动(照片呼吸);pointerNdc: 鼠标视差倾斜(近焦平面随鼠标微倾)
export function syncPlaneInstances(state, time = 0) {
  const { planes, planeGroups, pointerNdc } = state
  if (!planeGroups || planeGroups.length === 0) return
  const px = pointerNdc?.x || 0
  const py = pointerNdc?.y || 0
  const camPos = state.camera?.position

  for (const group of planeGroups) {
    const { mesh, backingMesh, opacityAttr, glowAttr, backingOpacityAttr, indices } = group
    const isHoverGroup = group === state.hoverGlowGroup
    const hoverIdx = state.hoverGlowIndex
    for (let k = 0; k < indices.length; k++) {
      const p = planes[indices[k]]

      // 悬停感应光晕:命中平面逼近 1,其余逼近 0
      const targetGlow = isHoverGroup && k === hoverIdx ? 1 : 0
      glowAttr.array[k] += (targetGlow - glowAttr.array[k]) * 0.15

      // 微浮动(纯渲染层,不动逻辑位置):照片独立呼吸
      const phase = p.userData.floatPhase
      const fx = Math.sin(time * 0.5 + phase) * 0.015
      const fy = Math.sin(time * 0.7 + phase * 1.3) * 0.02

      // 鼠标视差:近焦平面随鼠标微倾,距离衰减
      let rx = 0
      let ry = 0
      if (camPos) {
        const d2 = p.position.distanceToSquared(camPos)
        const near = Math.max(0, 1 - d2 / 900) // 30 单位内生效
        const f = near * near
        ry = px * 0.02 * f
        rx = py * 0.02 * f
      }

      dummy.position.set(p.position.x + fx, p.position.y + fy, p.position.z)
      dummy.rotation.set(p.rotation.x + rx, p.rotation.y + ry, 0)
      dummy.scale.copy(p.scale)
      dummy.updateMatrix()
      mesh.setMatrixAt(k, dummy.matrix)
      opacityAttr.array[k] = p.material.opacity

      const b = p.userData.backing
      dummy.position.set(b.position.x + fx, b.position.y + fy, b.position.z)
      dummy.rotation.set(0, 0, 0)
      dummy.scale.copy(b.scale)
      dummy.updateMatrix()
      backingMesh.setMatrixAt(k, dummy.matrix)
      backingOpacityAttr.array[k] = b.material.opacity
    }
    mesh.instanceMatrix.needsUpdate = true
    backingMesh.instanceMatrix.needsUpdate = true
    opacityAttr.needsUpdate = true
    glowAttr.needsUpdate = true
    backingOpacityAttr.needsUpdate = true
  }
}

// 切换路径时把全部平面波纹式地重排到新曲线上(逻辑层,gsap tween)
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

// 每帧把 backing 对齐到主平面(逻辑层;实例同步由 syncPlaneInstances 完成)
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
