// 主渲染循环：自动滚动推进 / 画廊路径漫游 / 缩放模式 / 视觉化模式 / bloom 渐变
// 与原始 main.js 的 animate (L2071-2187) 逐字一致，仅将全局变量迁移到 state。

import { gsap } from 'gsap'
import { CAMERA, BLOOM, SCROLL, SPHERE_HEART } from '../config.js'
import { computeFocusScale } from '../gallery/focus.js'
import { syncBackings, syncPlaneInstances } from '../gallery/planes.js'
import { applyPixelRatio } from './renderer.js'
import { updateGalaxy } from './galaxy.js'
import { updateOrbitCameraPosition, updateVisualizer } from '../visualizer/update.js'
import { getAudioLevels } from '../audio/analysis.js'
import { spawnRipple } from '../interactions/ripples.js'

const AUTO_T_PER_SEC = 1 / SCROLL.AUTO_DURATION

// 冲击光墙:从池中取一个空闲墙,重置为初始状态
function spawnShockWall(state) {
  const walls = state.visualizer.shockWalls
  if (!walls) return
  for (const w of walls) {
    if (w.age >= 1) {
      w.age = 0
      w.mesh.visible = true
      w.mesh.scale.setScalar(3.5)
      w.mesh.material.opacity = 0.8
      return
    }
  }
}

// 圣光裂痕闪电:从球心生成 4 条分形折线(中点为随机偏移)
function generateLightning(state) {
  const ln = state.visualizer.lightning
  if (!ln) return
  const { positions } = ln
  for (let b = 0; b < 4; b++) {
    const theta = Math.random() * Math.PI * 2
    const phi = (Math.random() - 0.5) * 1.2
    const dir = new THREE.Vector3(
      Math.cos(theta) * Math.cos(phi),
      Math.sin(phi),
      Math.sin(theta) * Math.cos(phi)
    )
    const end = dir.clone().multiplyScalar(6 + Math.random() * 5)
    const mid = dir.clone().multiplyScalar(3 + Math.random() * 2)
    mid.add(new THREE.Vector3(
      (Math.random() - 0.5) * 2.5,
      (Math.random() - 0.5) * 2.5,
      (Math.random() - 0.5) * 2.5
    ))
    const o = b * 12
    positions[o] = 0; positions[o + 1] = 0; positions[o + 2] = 0
    positions[o + 3] = mid.x; positions[o + 4] = mid.y; positions[o + 5] = mid.z
    positions[o + 6] = mid.x; positions[o + 7] = mid.y; positions[o + 8] = mid.z
    positions[o + 9] = end.x; positions[o + 10] = end.y; positions[o + 11] = end.z
  }
  ln.line.geometry.attributes.position.needsUpdate = true
  ln.age = 0
}

export function startAnimate(state, dom) {
  let lastTime = performance.now()

  function animate() {
    requestAnimationFrame(animate)

    const now = performance.now()
    const delta = (now - lastTime) / 1000
    lastTime = now

    if (state.autoScroll && !state.zoomMode && !state.visualizerMode) {
      state.targetT += AUTO_T_PER_SEC * delta
      state.setCamT(state.targetT)
    }

    const t = ((1 - state.camProxy.t) % 1 + 1) % 1

    if (state.visualizerMode) {
      const time = now / 1000
      let levels = null
      try {
        levels = getAudioLevels(state, time)
      } catch (e) {
        if (!state.visualizer.renderErrorLogged) {
          state.visualizer.renderErrorLogged = true
          console.error('Visualizer levels error:', e)
        }
      }
      if (!levels) {
        levels = { bass: 0, mid: 0, treble: 0, overall: 0, beat: 0 }
      }

      // ---- 拍点爆发链:时间定格 → 冲击波/光波 → 回弹 ----
      const v = state.visualizer
      const beat = levels.beat
      // 全局能量包络(attack 快 release 慢):所有元素统一呼吸
      const envTarget = Math.max(levels.overall, levels.bass * 0.7)
      v.energyEnv += (envTarget - v.energyEnv) * (envTarget > v.energyEnv ? 0.3 : 0.06)
      // Bloom 节拍调制系数
      v.bloomBeat += (beat - v.bloomBeat) * 0.3

      // 节拍触发(300ms 节流):时间定格 + 圣核冲击波 + 空间光波
      if (beat > 0.5 && now - v.lastBeatPulse > 300) {
        v.lastBeatPulse = now
        v.waveAge = 0
        if (!state.reducedMotion) v.timeScale = 0.4
        try {
          spawnRipple(state, v.center, state.camera.position, 16)
        } catch (e) { /* ignore */ }
        // 冲击扩展:光晕闪爆 + 冲击光墙 + 圣光闪电 + 色相扫掠
        if (v.flare) v.flare.material.uniforms.uBeat.value = 1
        try { spawnShockWall(state) } catch (e) { /* ignore */ }
        try { generateLightning(state) } catch (e) { /* ignore */ }
        if (v.coreSphere) v.coreSphere.material.uniforms.uHueShift.value = 0.5
        if (v.rings) {
          v.rings.forEach((r) => {
            if (r.material.uniforms.uHueShift) r.material.uniforms.uHueShift.value = 0.5
          })
        }
        // 圣咏纪元:球体能量裂缝裂开(圣核外溢)
        if (v.coreSphere) v.coreSphere.material.uniforms.uCrackAge.value = 0
        // 圣心经文:心跳触发(beat=心跳)+ 符纹生长加速
        if (v.coreSphere) v.coreSphere.material.uniforms.uHeartBeat.value = 1
        if (v.coreSphere) v.coreSphere.material.uniforms.uGrowAge.value = Math.min(1, v.coreSphere.material.uniforms.uGrowAge.value + delta * SPHERE_HEART.growth.rate * SPHERE_HEART.growth.boost)
        if (v.haloMesh) v.haloMesh.material.uniforms.uBurnAge.value = 0
      }
      // 冲击波年龄衰减(0.6s 消散)
      v.waveAge = Math.min(1, v.waveAge + delta * 1.6)
      // 时间脉冲回弹(指数恢复 1.0)
      v.timeScale += (1 - v.timeScale) * (1 - Math.exp(-4 * delta))
      // 回弹:光晕/色相指数衰减
      if (v.flare) {
        const fu = v.flare.material.uniforms.uBeat
        fu.value += (0 - fu.value) * (1 - Math.exp(-6 * delta))
      }
      if (v.coreSphere) {
        const hu = v.coreSphere.material.uniforms.uHueShift
        hu.value += (0 - hu.value) * (1 - Math.exp(-4 * delta))
        // 裂缝回弹(0.5s 闭合)
        const cu = v.coreSphere.material.uniforms.uCrackAge
        cu.value += (1 - cu.value) * (1 - Math.exp(-5 * delta))
        // 圣心经文:心跳回弹(0.35s 快速衰减,beat=心跳)
        const hbu = v.coreSphere.material.uniforms.uHeartBeat
        hbu.value += (0 - hbu.value) * (1 - Math.exp(-8 * delta))
        // 活体经文持续推进生长(0→1)
        const gwu = v.coreSphere.material.uniforms.uGrowAge
        gwu.value = Math.min(1, gwu.value + delta * SPHERE_HEART.growth.rate)
      }
      // 燃烧扩散推进(0→1,约 1.4s 填满球体)
      if (v.haloMesh) {
        const bu = v.haloMesh.material.uniforms.uBurnAge
        bu.value = Math.min(1, bu.value + delta * 0.7)
      }
      if (v.rings) {
        v.rings.forEach((r) => {
          const hu = r.material.uniforms.uHueShift
          if (hu) hu.value += (0 - hu.value) * (1 - Math.exp(-4 * delta))
        })
      }

      // 视觉动画时间(时间脉冲驱动;音频分析用真实 time)
      const animTime = time * v.timeScale
      try {
        updateVisualizer(state, animTime, levels)
      } catch (e) {
        if (!state.visualizer.renderErrorLogged) {
          state.visualizer.renderErrorLogged = true
          console.error('Visualizer update error:', e)
        }
      }

      // FOV 脉冲:beat 时镜头急推,指数回弹
      const targetFov = CAMERA.FOV + beat * 3.5
      state.camera.fov += (targetFov - state.camera.fov) * (1 - Math.exp(-4 * delta))
      state.camera.updateProjectionMatrix()

      // 相机轨道运动（纯数学，独立于视觉化组件——即使元素更新异常，相机仍运动，画面不冻结）

      // Smooth emotional curve interpolation
      const moodLerp = 1 - Math.exp(-5 * delta)
      v.cameraMood.thetaSpeed += (v.cameraMoodTarget.thetaSpeed - v.cameraMood.thetaSpeed) * moodLerp
      v.cameraMood.phiSwing += (v.cameraMoodTarget.phiSwing - v.cameraMood.phiSwing) * moodLerp
      v.cameraMood.radiusPulse += (v.cameraMoodTarget.radiusPulse - v.cameraMood.radiusPulse) * moodLerp
      v.cameraMood.roll += (v.cameraMoodTarget.roll - v.cameraMood.roll) * moodLerp

      // Smooth radius zoom (base + emotional pulse + beat kick)
      const beatKick = beat * 2.2
      const targetRadius = v.orbit.targetRadius - v.cameraMood.radiusPulse - beatKick
      v.orbit.radius += (targetRadius - v.orbit.radius) * 0.08

      // Auto orbit when not dragging
      if (v.autoRotate && !v.drag.active) {
        v.orbit.theta += v.cameraMood.thetaSpeed * delta
      }

      // Vertical emotional sway
      v.orbit.phi += Math.sin(time * 0.55) * v.cameraMood.phiSwing * delta + levels.bass * 0.06 * delta
      v.orbit.phi = Math.max(-Math.PI / 2 + 0.15, Math.min(Math.PI / 2 - 0.15, v.orbit.phi))

      const targetPos = updateOrbitCameraPosition(state)
      state.camPos.x += (targetPos.x - state.camPos.x) * 0.06
      state.camPos.y += (targetPos.y - state.camPos.y) * 0.06
      state.camPos.z += (targetPos.z - state.camPos.z) * 0.06

      state.camera.position.set(state.camPos.x, state.camPos.y, state.camPos.z)
      state.camera.lookAt(v.center)

      // Roll dutch angle driven by treble/beats
      const upX = Math.sin(v.cameraMood.roll)
      const upY = Math.cos(v.cameraMood.roll)
      state.camera.up.set(upX, upY, 0).normalize()
    } else if (state.zoomMode) {
      state.camera.position.set(state.camPos.x, state.camPos.y, state.camPos.z)
      state.camera.lookAt(state.zoomLookAt)
    } else {
      const pathPos = state.curve.getPoint(t)
      if (!gsap.isTweening(state.camPos)) {
        state.camPos.x = pathPos.x
        state.camPos.y = pathPos.y
        state.camPos.z = pathPos.z + CAMERA.CAM_Z
      }
      state.camera.position.set(state.camPos.x, state.camPos.y, state.camPos.z)
      state.camera.lookAt(pathPos)

      // Update top progress bar
      if (dom.progressFill) {
        dom.progressFill.style.width = `${(t * 100).toFixed(1)}%`
      }

      for (const plane of state.planes) {
        const dx = state.camera.position.x - plane.position.x
        const dy = state.camera.position.y - plane.position.y
        const dz = Math.abs(state.camera.position.z - plane.position.z)
        const distXY = Math.sqrt(dx * dx + dy * dy)

        let dt = Math.abs(plane.userData.t - t)
        if (dt > 0.5) {
          dt = 1 - dt
        }

        const isInFocusZone = dt < state.focusTGate && dz < CAMERA.Z_GATE && distXY < CAMERA.FOCUS_DIST
        const targetScale = isInFocusZone
          ? computeFocusScale(distXY, CAMERA.FOCUS_DIST, CAMERA.MAX_SCALE)
          : 1

        plane.userData.setScale(targetScale)

        // During visualizer exit transition, keep planes fully visible —
        // the camera is still flying back and distance-based opacity
        // would fade everything to 0.25, making images invisible.
        if (state.visualizerTransitioning) {
          plane.material.opacity += (1 - plane.material.opacity) * 0.1
        } else {
          // Depth-of-field opacity: far-from-focus images gently fade into the fog
          const focusFactor = isInFocusZone
            ? 1 - (distXY / CAMERA.FOCUS_DIST) * 0.35
            : Math.max(0.25, 1 - (dt - state.focusTGate) * 3.5 - distXY * 0.08)
          const targetOpacity = Math.min(1, focusFactor)
          plane.material.opacity += (targetOpacity - plane.material.opacity) * 0.08
          plane.userData.targetOpacity = targetOpacity
        }
      }
    }

    // Sync shadow backings + instance rendering in gallery/zoom modes
    // (visualizer mode: planes are hidden, skip instance sync to save CPU)
    if (!state.visualizerMode) {
      syncBackings(state)
      syncPlaneInstances(state, now / 1000)
    }

    // Galaxy 星空背景:时间 / 鼠标平滑 / 激活衰减
    updateGalaxy(state, now / 1000)

    // 帧率监控:持续低帧率 → 动态降 DPR,恢复后还原(诊断面板可读 state.perf)
    const perf = state.perf
    perf.frames++
    const elapsed = now - perf.lastFpsTime
    if (elapsed >= 1000) {
      perf.fps = Math.round((perf.frames * 1000) / elapsed)
      perf.frames = 0
      perf.lastFpsTime = now
      if (perf.fps < state.qualityThreshold.low) {
        perf.lowSince += elapsed
        perf.highSince = 0
      } else if (perf.fps > state.qualityThreshold.high) {
        perf.highSince += elapsed
        perf.lowSince = 0
      } else {
        perf.lowSince = 0
        perf.highSince = 0
      }
      if (!perf.reduced && perf.lowSince >= 2000) {
        // smooth 档上限 1.25,降级到 1.0;其余降到 1.5
        applyPixelRatio(state, state.quality === 'smooth' ? 1.0 : 1.5)
        perf.reduced = true
      } else if (perf.reduced && perf.highSince >= 5000) {
        const cap = state.quality === 'smooth' ? 1.25 : 2.0
        applyPixelRatio(state, Math.min(window.devicePixelRatio, cap))
        perf.reduced = false
      }
    }

    // Dynamic bloom: stronger in visualizer, subtle in gallery/zoom
    const targetBloom = (state.visualizerMode ? BLOOM.VISUALIZER.strength : BLOOM.GALLERY.strength)
      + (state.visualizerMode ? state.visualizer.bloomBeat * 0.7 : 0)
    state.bloomPass.strength += (targetBloom - state.bloomPass.strength) * 0.05
    state.bloomPass.radius = state.visualizerMode ? BLOOM.VISUALIZER.radius : BLOOM.GALLERY.radius
    state.bloomPass.threshold = state.visualizerMode
      ? BLOOM.VISUALIZER.threshold
      : BLOOM.GALLERY.threshold

    // 渲染异常不允许中断主循环（画面冻结的根源之一）
    try {
      state.composer.render()
    } catch (e) {
      if (!state.visualizer.renderErrorLogged) {
        state.visualizer.renderErrorLogged = true
        console.error('Render error:', e)
      }
    }
  }

  animate()
}
