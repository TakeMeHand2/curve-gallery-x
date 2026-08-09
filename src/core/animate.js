// 主渲染循环：自动滚动推进 / 画廊路径漫游 / 缩放模式 / 视觉化模式 / bloom 渐变
// 与原始 main.js 的 animate (L2071-2187) 逐字一致，仅将全局变量迁移到 state。

import { gsap } from 'gsap'
import { CAMERA, BLOOM, SCROLL } from '../config.js'
import { computeFocusScale } from '../gallery/focus.js'
import { syncBackings } from '../gallery/planes.js'
import { updateOrbitCameraPosition, updateVisualizer } from '../visualizer/update.js'
import { getAudioLevels } from '../audio/analysis.js'

const AUTO_T_PER_SEC = 1 / SCROLL.AUTO_DURATION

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
      const levels = getAudioLevels(state, time)
      updateVisualizer(state, time, levels)

      const v = state.visualizer

      // Smooth emotional curve interpolation
      const moodLerp = 1 - Math.exp(-5 * delta)
      v.cameraMood.thetaSpeed += (v.cameraMoodTarget.thetaSpeed - v.cameraMood.thetaSpeed) * moodLerp
      v.cameraMood.phiSwing += (v.cameraMoodTarget.phiSwing - v.cameraMood.phiSwing) * moodLerp
      v.cameraMood.radiusPulse += (v.cameraMoodTarget.radiusPulse - v.cameraMood.radiusPulse) * moodLerp
      v.cameraMood.roll += (v.cameraMoodTarget.roll - v.cameraMood.roll) * moodLerp

      // Smooth radius zoom (base + emotional pulse + beat kick)
      const beatKick = levels.beat * 2.2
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

    // Sync shadow backings in gallery/zoom modes (visualizer handles them separately)
    if (!state.visualizerMode) {
      syncBackings(state)
    }

    // Dynamic bloom: stronger in visualizer, subtle in gallery/zoom
    const targetBloom = state.visualizerMode ? BLOOM.VISUALIZER.strength : BLOOM.GALLERY.strength
    state.bloomPass.strength += (targetBloom - state.bloomPass.strength) * 0.05
    state.bloomPass.radius = state.visualizerMode ? BLOOM.VISUALIZER.radius : BLOOM.GALLERY.radius
    state.bloomPass.threshold = state.visualizerMode
      ? BLOOM.VISUALIZER.threshold
      : BLOOM.GALLERY.threshold

    state.composer.render()
  }

  animate()
}
