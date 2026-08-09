// 视觉化器每帧更新：音感驱动的球体 / 内核 / 光环 / 拖尾 / 波形环 / 频谱条 / 粒子
// 数值与原始 main.js 的 updateVisualizer (L1225-1358) 逐字一致。
// 仅有的行为不变优化：
//  - ring.scale.lerp 的目标向量复用 scratch.v3a（原每帧 new Vector3）
//  - 频谱条 dir 向量改为直接计算 cos/sin（原每帧 new Vector3）
//  - 频谱条颜色复用 scratch.color（原每帧 new Color + clone）

import * as THREE from 'three'

// 轨道相机位置：以视觉化器中心为原点、球坐标求目标点
// out 复用 scratch.orbitPos，避免 animate 循环内每次调用都分配
export function updateOrbitCameraPosition(state, out = state.scratch.orbitPos) {
  const orbit = state.visualizer.orbit
  const center = state.visualizer.center
  const r = orbit.radius
  const theta = orbit.theta
  const phi = orbit.phi
  out.set(
    center.x + r * Math.cos(phi) * Math.cos(theta),
    center.y + r * Math.sin(phi),
    center.z + r * Math.cos(phi) * Math.sin(theta)
  )
  return out
}

export function updateVisualizer(state, time, levels) {
  const v = state.visualizer
  const scratch = state.scratch
  if (!v.group || !v.group.visible) return

  const { bass, mid, treble, overall, beat } = levels

  // Beat kicks the sphere scale and shader displacement
  v.coreSphere.scale.setScalar(1 + bass * 0.35 + overall * 0.12 + beat * 0.28)
  v.coreSphere.rotation.y += 0.004 + mid * 0.012 + beat * 0.03
  v.coreSphere.rotation.x += 0.002 + treble * 0.01 + beat * 0.02
  v.coreSphere.rotation.z += 0.001 + bass * 0.008 + beat * 0.015
  if (v.coreSphere.material.uniforms) {
    v.coreSphere.material.uniforms.uTime.value = time
    v.coreSphere.material.uniforms.uAudio.value = overall
    v.coreSphere.material.uniforms.uBass.value = Math.min(1, bass + beat * 0.7)
    v.coreSphere.material.uniforms.uTreble.value = treble
  }

  // Camera emotional curve: quiet = slow & stable, loud = fast & sweeping
  const energy = bass * 0.55 + overall * 0.35 + mid * 0.1
  const moodTarget = v.cameraMoodTarget
  moodTarget.thetaSpeed = 0.1 + energy * 0.55 + beat * 0.75
  moodTarget.phiSwing = 0.02 + energy * 0.06 + bass * 0.08
  moodTarget.radiusPulse = Math.sin(time * 1.4) * 0.35 + bass * 1.4 + beat * 2.8
  moodTarget.roll = (treble * 0.12 + beat * 0.3) * Math.sin(time * 2.2)

  v.group.children.forEach((child) => {
    if (child.userData.isInnerCore) {
      child.scale.copy(v.coreSphere.scale).multiplyScalar(0.68)
      child.rotation.y -= 0.003
      child.rotation.z += 0.002
      child.material.opacity = 0.15 + overall * 0.25
    }
  })

  if (v.glowSphere) {
    v.glowSphere.scale.copy(v.coreSphere.scale).multiplyScalar(1.12 + overall * 0.15)
    v.glowSphere.material.opacity = 0.03 + overall * 0.12
  }

  v.rings.forEach((ring, i) => {
    const dir = i % 2 === 0 ? 1 : -1
    const energy = 1.0 + treble * 2.5 + bass * 1.2 + beat * 3.0
    const spin = ring.userData.spinSpeed * energy * dir
    const precession = ring.userData.precessionSpeed * (1.0 + overall + beat)

    // Orbit-like spin around local tilt axis + precession
    ring.rotateOnAxis(ring.userData.tiltAxis, spin)
    ring.rotateY(precession * dir)

    // Beat bloom: rings expand on strong bass/beat and contract
    const basePulse = Math.max(bass, overall * 0.6)
    const targetScale = 1 + (i % 2 === 0 ? bass : treble) * 0.45 + basePulse * 0.18 + beat * 0.55
    scratch.v3a.set(targetScale, targetScale, targetScale)
    ring.scale.lerp(scratch.v3a, 0.12)

    // Density illusion: increase sweep frequency in shader with treble/beat
    ring.material.uniforms.uTime.value = time * (1.0 + treble * 0.8 + beat * 1.5)
    ring.material.uniforms.uAudio.value = overall
    ring.material.uniforms.uBass.value = Math.min(1, bass + beat * 0.8)
    ring.material.uniforms.uTreble.value = treble
  })

  const streakGroup = v.group.getObjectByName('streaks')
  if (streakGroup) {
    streakGroup.rotation.y += 0.0008 + mid * 0.004
    streakGroup.rotation.x += 0.0004 + treble * 0.002
    streakGroup.children.forEach((streak) => {
      streak.material.opacity = (0.025 + Math.random() * 0.03) * (1.0 + overall * 1.8)
      streak.scale.y = 1.0 + bass * 0.6
      streak.rotation.z += streak.userData.rotSpeed
    })
  }

  // Waveform rings: spin + audio-driven shader uniforms
  v.waveformRings.forEach((ring) => {
    const dir = ring.userData.dir
    const energy = 1.0 + treble * 1.8 + bass * 1.2 + beat * 2.5
    ring.rotateOnAxis(ring.userData.tiltAxis, ring.userData.spinSpeed * energy * dir)
    ring.rotateY(ring.userData.precessionSpeed * (1.0 + overall + beat) * dir)

    ring.material.uniforms.uTime.value = time * (1.0 + treble * 0.6 + beat)
    ring.material.uniforms.uAudio.value = overall
    ring.material.uniforms.uBass.value = Math.min(1, bass + beat * 0.8)
    ring.material.uniforms.uTreble.value = treble
  })

  // Spectrum bars: height mapped from frequency data
  if (v.spectrumBars && state.audio.frequencyData) {
    const { count, radius, maxHeight, thickness, heights } = v.spectrumBars.userData
    const bins = state.audio.frequencyData.length
    const smoothing = 0.25

    for (let i = 0; i < count; i++) {
      // Log-spaced bin sampling for more musical distribution
      const t0 = Math.pow(i / count, 1.6)
      const t1 = Math.pow((i + 1) / count, 1.6)
      const start = Math.floor(t0 * bins)
      const end = Math.max(start + 1, Math.floor(t1 * bins))

      let sum = 0
      for (let j = start; j < end; j++) sum += state.audio.frequencyData[j]
      const value = sum / (end - start) / 255

      const angle = (i / count) * Math.PI * 2
      const targetHeight = 0.2 + value * maxHeight + bass * 0.8
      heights[i] = THREE.MathUtils.lerp(heights[i], targetHeight, smoothing)

      v.spectrumBarDummy.position.set(Math.cos(angle) * radius, -1.2, Math.sin(angle) * radius)
      v.spectrumBarDummy.rotation.set(0, 0, 0)
      v.spectrumBarDummy.scale.set(thickness, heights[i], thickness)
      v.spectrumBarDummy.updateMatrix()
      v.spectrumBars.setMatrixAt(i, v.spectrumBarDummy.matrix)

      // Brightness pulse on beat
      // （复用 scratch.color，数值与 new THREE.Color(r,g,b).clone().multiplyScalar(pulse) 一致）
      scratch.color.setRGB(
        v.spectrumBarColors[i * 3],
        v.spectrumBarColors[i * 3 + 1],
        v.spectrumBarColors[i * 3 + 2]
      )
      const pulse = 1.0 + beat * 1.6 + value * 1.2 + bass * 0.6
      v.spectrumBars.setColorAt(i, scratch.color.multiplyScalar(pulse))
    }
    v.spectrumBars.instanceMatrix.needsUpdate = true
    if (v.spectrumBars.instanceColor) {
      v.spectrumBars.instanceColor.needsUpdate = true
    }
  }

  if (v.particleSystem) {
    v.particleSystem.material.uniforms.uTime.value = time
    v.particleSystem.material.uniforms.uAudio.value = overall
    v.particleSystem.material.uniforms.uBass.value = bass
    v.particleSystem.material.uniforms.uTreble.value = treble
    v.particleSystem.rotation.y -= 0.002 + mid * 0.012 + overall * 0.004
    v.particleSystem.rotation.x += treble * 0.008
  }
}
