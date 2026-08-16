// 视觉化模式：点击 Visualize 进入（取最聚焦平面作为种子，提取其调色板，
// 视觉化球体从该平面生长出来，相机转入轨道 + 音频驱动），再点退出回到画廊路径。

import * as THREE from 'three'
import { gsap } from 'gsap'
import { CAMERA, COLORS, GALLERY } from '../config.js'
import { extractPaletteFromTexture, applyVisualizerPalette } from '../visualizer/palette.js'
import { updateOrbitCameraPosition } from '../visualizer/update.js'
import { getMostFocusedPlane } from '../gallery/focus.js'
import { getCurveFrame } from '../gallery/curve.js'
import { initAudio, stopAudio } from '../audio/capture.js'
import { startAmbientPad, stopAmbientPad } from '../audio/synth.js'
import { setBackgroundRGB } from '../core/scene.js'
import { enterZoom } from './zoom.js'
import { spawnRipple } from './ripples.js'
import { updateGifOverlay } from '../visualizer/gif-overlay.js'

const raycaster = new THREE.Raycaster()
const pointer = new THREE.Vector2()

const FALLBACK_BG = new THREE.Color(0x101014)
const CONVERGENCE_RADIUS_SQ = 14 * 14
const ORBIT_DRAG_SENSITIVITY = 0.005
const ORBIT_MIN_RADIUS = 8
const ORBIT_MAX_RADIUS = 40

// 点击画廊平面 → 进入缩放；视觉化模式下 → 拖拽轨道
export function setupPointerHandlers(state, dom) {
  window.addEventListener('pointerdown', (event) => {
    // 过渡期（进入/退出视觉化）内忽略一切指针交互，避免打断相机飞行
    if (state.visualizerTransitioning) return
    if (state.zoomMode) return

    if (state.visualizerMode) {
      state.visualizer.drag.active = true
      state.visualizer.drag.lastX = event.clientX
      state.visualizer.drag.lastY = event.clientY
      state.visualizer.autoRotate = false
      return
    }

    // 触摸/笔：交给 Observer 做滚动拖拽，避免手指一落即误触 zoom
    if (event.pointerType === 'touch' || event.pointerType === 'pen') return

    // 仅当事件直接落在画布上才做 raycast；
    // 点在 UI 浮层（Settings 面板、按钮等 DOM 覆盖层）内的 pointerdown 会冒泡到 window，
    // 必须跳过，否则会误触发画廊平面的 zoom（如点击缩略图 × 删除按钮时）。
    if (event.target !== state.renderer.domElement) return

    pointer.x = (event.clientX / window.innerWidth) * 2 - 1
    pointer.y = -(event.clientY / window.innerHeight) * 2 + 1

    raycaster.setFromCamera(pointer, state.camera)
    const intersects = raycaster.intersectObjects(state.planes)

    if (intersects.length > 0) {
      enterZoom(state, dom, intersects[0].object)
    } else {
      // 点击画廊空白处:生成扩散金色光涟漪(相机前方固定距离处)
      spawnRipple(state, raycaster.ray.at(8, new THREE.Vector3()), state.camera.position)
    }
  })

  window.addEventListener('pointermove', (event) => {
    if (!state.visualizerMode || !state.visualizer.drag.active) return

    const dx = event.clientX - state.visualizer.drag.lastX
    const dy = event.clientY - state.visualizer.drag.lastY
    state.visualizer.drag.lastX = event.clientX
    state.visualizer.drag.lastY = event.clientY

    state.visualizer.orbit.theta -= dx * ORBIT_DRAG_SENSITIVITY
    state.visualizer.orbit.phi -= dy * ORBIT_DRAG_SENSITIVITY
    state.visualizer.orbit.phi = Math.max(
      -Math.PI / 2 + 0.1,
      Math.min(Math.PI / 2 - 0.1, state.visualizer.orbit.phi)
    )
  })

  window.addEventListener('pointerup', () => {
    if (!state.visualizerMode) return
    state.visualizer.drag.active = false
    setTimeout(() => {
      if (!state.visualizer.drag.active && state.visualizerMode) {
        state.visualizer.autoRotate = true
      }
    }, 2000)
  })

  window.addEventListener(
    'wheel',
    (event) => {
      if (!state.visualizerMode) return
      state.visualizer.orbit.targetRadius += event.deltaY * 0.02
      state.visualizer.orbit.targetRadius = Math.max(
        ORBIT_MIN_RADIUS,
        Math.min(ORBIT_MAX_RADIUS, state.visualizer.orbit.targetRadius)
      )
    },
    { passive: true }
  )
}

// Visualize / Stop 切换
// 状态机 token 化：每次 toggle 生成自增令牌，所有复位回调（onComplete/兜底超时）
// 都校验令牌是否仍是最新，旧过渡的回调永不污染新过渡；兜底超时可清理，
// 避免提前复位导致快速操作时状态混乱。
export function setupVisualizerControls(state, dom) {
  dom.visualizerToggleBtn.addEventListener('click', async () => {
    if (state.zoomMode || state.visualizerTransitioning) return

    // 清理上一轮兜底定时器
    if (state.visualizer.transitionTimeout) {
      clearTimeout(state.visualizer.transitionTimeout)
      state.visualizer.transitionTimeout = null
    }
    const token = ++state.visualizer.toggleToken

    try {
      state.visualizerTransitioning = true

      state.visualizerMode = !state.visualizerMode
      dom.visualizerToggleBtn.classList.toggle('active', state.visualizerMode)
      dom.visualizerToggleBtn.textContent = state.visualizerMode ? 'Stop' : 'Visualize'

    if (state.visualizerMode) {
      const v = state.visualizer
      const { scene, camera } = state
      document.body.classList.add('visualizer-active')
      // 电影色调:ACES 仅在视觉化模式启用(压高光/提暗部/色彩醇厚),退出恢复
      state.renderer.toneMapping = THREE.ACESFilmicToneMapping
      v.timeScale = 1
      // 镜头光晕面片仅视觉化模式显示
      if (v.flare) v.flare.visible = true
      // GIF 底部游走装饰:进入 Visualize 显示(异步加载配置,失败不影响流程)
      updateGifOverlay(true).catch(() => {})

      v.savedCamProxyT = state.camProxy.t

      const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion)
      v.center.copy(camera.position).add(forward.multiplyScalar(22))

      const seedPlane = getMostFocusedPlane(state)
      const seedPos = seedPlane
        ? seedPlane.position.clone()
        : camera.position.clone().add(forward.clone().multiplyScalar(12))

      const seedTexture = seedPlane?.material?.map
      const seedPalette = extractPaletteFromTexture(seedTexture, 5)
      const paletteResult = applyVisualizerPalette(state, seedPalette) || {}
      // bgDark 分量为线性工作空间值（来自 palette adjustColor）；
      // setBackgroundRGB 约定按 sRGB 解释，故此处转成 sRGB 语义，
      // 与 setBackgroundRGB 的 SRGBColorSpace 写入配套（clone 避免污染 FALLBACK_BG）
      const bgDark = (paletteResult.bgDark || FALLBACK_BG).clone().convertLinearToSRGB()

      v.group.position.copy(seedPos)
      v.group.visible = true
      v.group.scale.setScalar(0.001)

      const offset = new THREE.Vector3().subVectors(camera.position, v.center)
      v.orbit.theta = Math.atan2(offset.z, offset.x)
      v.orbit.phi = Math.asin(Math.max(-1, Math.min(1, offset.y / offset.length())))
      v.orbit.radius = Math.max(offset.length(), 12)
      v.orbit.targetRadius = v.orbit.radius
      v.autoRotate = true

      const targetPos = new THREE.Vector3()
      updateOrbitCameraPosition(state, targetPos)
      gsap.killTweensOf(state.camPos)
      gsap.to(state.camPos, {
        x: targetPos.x,
        y: targetPos.y,
        z: targetPos.z,
        duration: 1.4,
        ease: 'power3.inOut',
      })

      gsap.to(v.group.position, {
        x: v.center.x,
        y: v.center.y,
        z: v.center.z,
        duration: 1.4,
        ease: 'power3.inOut',
      })

      gsap.to(v.group.scale, {
        x: 1,
        y: 1,
        z: 1,
        duration: 1,
        ease: 'back.out(1.2)',
        onComplete: () => {
          if (state.visualizer.toggleToken === token) {
            state.visualizerTransitioning = false
          }
        },
      })

      gsap.to(state.bgProxy, {
        r: bgDark.r,
        g: bgDark.g,
        b: bgDark.b,
        duration: 1.2,
        onUpdate: () => {
          setBackgroundRGB(state, state.bgProxy.r, state.bgProxy.g, state.bgProxy.b)
        },
      })
      gsap.to(scene.fog, {
        near: COLORS.VIS_FOG.near,
        far: COLORS.VIS_FOG.far,
        duration: 1.2,
      })

      // Gallery planes converge to the seed then dissolve
      state.planes.forEach((p) => {
        const backing = p.userData.backing
        if (p.position.distanceToSquared(seedPos) > CONVERGENCE_RADIUS_SQ) {
          gsap.to(p.material, { opacity: 0.25, transparent: true, duration: 0.8 })
          if (backing) gsap.to(backing.material, { opacity: 0, transparent: true, duration: 0.8 })
          return
        }
        gsap.to(p.position, {
          x: seedPos.x,
          y: seedPos.y,
          z: seedPos.z,
          duration: 0.85,
          ease: 'power2.in',
        })
        gsap.to(p.material, {
          opacity: 0,
          transparent: true,
          duration: 0.7,
          delay: 0.1,
        })
        if (backing) gsap.to(backing.material, { opacity: 0, transparent: true, duration: 0.6 })
      })

      // Start audio capture in the background (non-blocking)
      dom.audioHint.classList.remove('hidden')
      initAudio(state)
        .then(() => {
          dom.audioHint.classList.add('hidden')
          // 屏幕/麦克风均失败(无任何音频源)→ 启动内置圣咏音轨,视觉化永不静默
          if (!state.audio.stream) startAmbientPad()
        })
        .catch((e) => {
          console.warn('Audio init error:', e)
          dom.audioHint.classList.add('hidden')
          startAmbientPad()
        })
    } else {
      stopVisualizerMode(state, dom, () => {
        if (state.visualizer.toggleToken === token) {
          state.visualizerTransitioning = false
        }
      })
    }
    } catch (e) {
      // 进入/退出过程中任何异常（如调色板取色遇污染 canvas）都不允许
      // 让 visualizerTransitioning 永久卡死 —— 恢复一致性状态
      console.error('Visualizer toggle failed:', e)
      if (state.visualizer.toggleToken !== token) return // 旧过渡的异常，不恢复新状态
      state.visualizerMode = false
      state.visualizer.group.visible = false
      document.body.classList.remove('visualizer-active')
      state.renderer.toneMapping = THREE.NoToneMapping
      state.visualizer.timeScale = 1
      if (state.visualizer.flare) state.visualizer.flare.visible = false
      // GIF 底部游走装饰:异常兜底隐藏
      updateGifOverlay(false).catch(() => {})
      state.camera.fov = CAMERA.FOV
      state.camera.updateProjectionMatrix()
      dom.visualizerToggleBtn.classList.remove('active')
      dom.visualizerToggleBtn.textContent = 'Visualize'
      state.camera.up.set(0, 1, 0)
      // 终止可能已启动的半程动画，相机交回画廊主循环
      gsap.killTweensOf(state.camPos)
      gsap.killTweensOf(state.visualizer.group.position)
      gsap.killTweensOf(state.visualizer.group.scale)
      gsap.killTweensOf(state.bgProxy)
      state.bgProxy.r = COLORS.BACKGROUND_RGB.r
      state.bgProxy.g = COLORS.BACKGROUND_RGB.g
      state.bgProxy.b = COLORS.BACKGROUND_RGB.b
      setBackgroundRGB(state, state.bgProxy.r, state.bgProxy.g, state.bgProxy.b)
    } finally {
      // 兜底：过渡最迟 1.6s 后复位（token 校验，可被下一次 toggle 清理）
      state.visualizer.transitionTimeout = setTimeout(() => {
        if (state.visualizer.toggleToken === token) {
          state.visualizerTransitioning = false
        }
      }, 1600)
    }
  })
}

// 退出视觉化：相机飞回画廊路径，视觉化组缩放隐藏，平面位置还原
export function stopVisualizerMode(state, dom, onComplete) {
  const v = state.visualizer
  const { scene } = state
  document.body.classList.remove('visualizer-active')
  // GIF 底部游走装饰:退出隐藏
  updateGifOverlay(false).catch(() => {})
  // 恢复画廊色调与镜头/时间状态
  state.renderer.toneMapping = THREE.NoToneMapping
  v.timeScale = 1
  if (v.flare) v.flare.visible = false
  state.camera.fov = CAMERA.FOV
  state.camera.updateProjectionMatrix()
  stopAudio(state)
  stopAmbientPad()
  dom.audioHint.classList.add('hidden')
  dom.visualizerToggleBtn.classList.remove('active')
  dom.visualizerToggleBtn.textContent = 'Visualize'
  state.camera.up.set(0, 1, 0)

  // Fly camera back to the saved gallery path position
  const returnT = ((1 - v.savedCamProxyT) % 1 + 1) % 1
  const returnPos = state.curve.getPoint(returnT)
  gsap.killTweensOf(state.camPos)
  gsap.to(state.camPos, {
    x: returnPos.x,
    y: returnPos.y,
    z: returnPos.z + CAMERA.CAM_Z,
    duration: 1.2,
    ease: 'power3.inOut',
    onComplete: () => {
      if (onComplete) onComplete()
    },
  })

  gsap.to(v.group.scale, {
    x: 0.01,
    y: 0.01,
    z: 0.01,
    duration: 0.6,
    ease: 'power2.in',
    onComplete: () => {
      v.group.visible = false
    },
  })

  gsap.to(state.bgProxy, {
    r: COLORS.BACKGROUND_RGB.r,
    g: COLORS.BACKGROUND_RGB.g,
    b: COLORS.BACKGROUND_RGB.b,
    duration: 1,
    onUpdate: () => {
      setBackgroundRGB(state, state.bgProxy.r, state.bgProxy.g, state.bgProxy.b)
    },
  })
  gsap.to(scene.fog, { near: COLORS.FOG.near, far: COLORS.FOG.far, duration: 1 })

  // Kill all pending opacity/position tweens from visualizer entry,
  // then restore each plane to its original curve position.
  // The animate loop's per-frame lerp takes over opacity from here.
  state.planes.forEach((p) => {
    gsap.killTweensOf(p.material)
    gsap.killTweensOf(p.position)

    // Restore position to the original curve frame
    const { pos, nx, ny } = getCurveFrame(state.curve, p.userData.t)
    p.position.set(
      pos.x + nx * p.userData.lateralOffset,
      pos.y + ny * p.userData.lateralOffset,
      pos.z + p.userData.depthOffset
    )

    // Reset opacity — animate loop will lerp to the correct value
    p.material.opacity = 1

    const backing = p.userData.backing
    if (backing) {
      gsap.killTweensOf(backing.material)
      gsap.killTweensOf(backing.position)
      backing.position.set(
        pos.x + nx * p.userData.lateralOffset,
        pos.y + ny * p.userData.lateralOffset,
        pos.z + p.userData.depthOffset + GALLERY.BACKING_Z_OFFSET
      )
      backing.material.opacity = 0.22
    }
  })
}
