// 视觉化器每帧更新：音感驱动的球体 / 内核 / 光环 / 拖尾 / 波形环 / 频谱条 / 粒子
// 数值与原始 main.js 的 updateVisualizer (L1225-1358) 逐字一致。
// 仅有的行为不变优化：
//  - ring.scale.lerp 的目标向量复用 scratch.v3a（原每帧 new Vector3）
//  - 频谱条 dir 向量改为直接计算 cos/sin（原每帧 new Vector3）
//  - 频谱条颜色复用 scratch.color（原每帧 new Color + clone）

import * as THREE from 'three'
import { updateAngelicNotes } from './notes.js'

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

  // 帧差(内部计算,基于传入的视觉时间;时间定格时自动变慢;防回退为负)
  const delta = v.lastUpdateTime ? Math.max(0, Math.min(0.1, time - v.lastUpdateTime)) : 0.016
  v.lastUpdateTime = time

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
    v.coreSphere.material.uniforms.uBeat.value = beat
    v.coreSphere.material.uniforms.uWaveAge.value = v.waveAge
  }

  // 镜像倒影球:同步时间/能量 uniforms + 尺度(倒置镜像),透明度随能量微增
  if (v.mirrorSphere) {
    const mu = v.mirrorSphere.material.uniforms
    if (mu) {
      mu.uTime.value = time
      mu.uAudio.value = overall
      mu.uBass.value = Math.min(1, bass + beat * 0.7)
      mu.uBeat.value = beat
    }
    const s = v.coreSphere.scale.x
    v.mirrorSphere.scale.set(s, -s, s)
  }

  // 光晕层:时间/能量/节拍/冲击波 uniform + 异步呼吸(慢速跟随主体 scale)
  if (v.haloMesh) {
    const hu = v.haloMesh.material.uniforms
    hu.uTime.value = time
    hu.uAudio.value = overall
    hu.uBass.value = Math.min(1, bass + beat * 0.7)
    hu.uBeat.value = beat
    hu.uWaveAge.value = v.waveAge
    // 光晕异步呼吸:节拍时主体先涨、光晕慢速后到(呼吸异步)
    const targetHalo = v.coreSphere.scale.x * 1.06
    v.haloMesh.scale.x += (targetHalo - v.haloMesh.scale.x) * 0.05
    v.haloMesh.scale.y = v.haloMesh.scale.x
    v.haloMesh.scale.z = v.haloMesh.scale.x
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

  ;(v.rings || []).forEach((ring, i) => {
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

  // Waveform rings: spin + audio-driven shader uniforms
  ;(v.waveformRings || []).forEach((ring) => {
    const dir = ring.userData.dir
    const energy = 1.0 + treble * 1.8 + bass * 1.2 + beat * 2.5
    ring.rotateOnAxis(ring.userData.tiltAxis, ring.userData.spinSpeed * energy * dir)
    ring.rotateY(ring.userData.precessionSpeed * (1.0 + overall + beat) * dir)

    ring.material.uniforms.uTime.value = time * (1.0 + treble * 0.6 + beat)
    ring.material.uniforms.uAudio.value = overall
    ring.material.uniforms.uBass.value = Math.min(1, bass + beat * 0.8)
    ring.material.uniforms.uTreble.value = treble
  })

  // 天使光环：缓慢自转 + 节拍脉冲 + 三维翻转摆动 + 沿环流光
  if (v.haloFlows) {
    v.haloFlows.forEach(({ halo, dots }, i) => {
      halo.rotation.y += halo.userData.speed
      // 绕自身法线轻微翻转，光环在三维空间呼吸摆动
      halo.rotation.z = Math.sin(time * 0.25 + i * 1.7) * 0.12
      halo.scale.setScalar(1 + beat * 0.06)

      // 流光光点：沿环匀速流动（节拍加速），如水面流光
      const flowBoost = 1 + beat * 0.4
      for (const dot of dots) {
        dot.userData.flowAngle += dot.userData.flowSpeed * flowBoost
        const r = halo.userData.baseRadius || 4.2
        const ca = Math.cos(dot.userData.flowAngle)
        const sa = Math.sin(dot.userData.flowAngle)
        // 光环平面内（绕 X 轴倾斜后仍跟随 halo 变换，此处用环的本地坐标）
        dot.position.set(ca * r, 0, sa * r)
        dot.material.opacity = 0.4 + overall * 0.35 + beat * 0.3
      }
    })
  }

  // 以太膜：缓慢自转 + 随能量呼吸
  if (v.etherShell) {
    v.etherShell.rotation.y += 0.0006 + overall * 0.002
    v.etherShell.rotation.x += 0.0003 + overall * 0.001
    v.etherShell.scale.setScalar(1 + overall * 0.03 + beat * 0.05)
    v.etherShell.material.opacity = 0.025 + overall * 0.035
  }

  // 羽毛粒子：圣光中缓缓漂浮
  if (v.particleSystem) {
    v.particleSystem.material.uniforms.uTime.value = time
    v.particleSystem.material.uniforms.uAudio.value = overall
    v.particleSystem.material.uniforms.uBass.value = bass
    v.particleSystem.material.uniforms.uTreble.value = treble
    v.particleSystem.rotation.y -= 0.002 + mid * 0.012 + overall * 0.004
    v.particleSystem.rotation.x += treble * 0.008
    v.particleSystem.position.y = Math.sin(time * 0.3) * 0.5
  }

  // 能量环墙:音乐高潮时亮起/加速旋转(空间纵深呼吸)
  if (v.ringWalls && v.ringWalls.length) {
    const wallBoost = v.energyEnv > 0.6 ? 1 : v.energyEnv / 0.6
    v.ringWalls.forEach((wall, i) => {
      wall.rotation.y += (0.002 + v.energyEnv * 0.012 + beat * 0.05) * wall.userData.dir * (i + 1)
      wall.material.opacity = 0.05 * wallBoost
      wall.scale.setScalar(1 + v.energyEnv * 0.06 + beat * 0.03)
    })
  }

  // 冷光线:节拍时快速扫过(与暖金碰撞),平时缓转
  if (v.coolRays) {
    v.coolRays.rotation.y += 0.004 + beat * 0.35 + v.energyEnv * 0.015
    v.coolRays.children.forEach((ray) => {
      ray.material.opacity = 0.05 + beat * 0.45 + v.energyEnv * 0.06
    })
  }

  // 圣光烛柱：频段能量 → 柱高 + 烛焰亮起(内层低频 + 外层中高频,立体频谱)
  // 无音频源时（idle）用相位正弦模拟，柱群如烛火摇曳；有音频时走真实频谱
  ;[v.spectrumBars, v.spectrumBarsOuter].forEach((layer, li) => {
    if (!layer) return
    const { bars, flames, dummy, count, radius, baseY, maxHeight, thickness, heights, barColors, freqExp } = layer
    const bins = state.audio.frequencyData?.length || 0
    const smoothing = 0.25

    for (let i = 0; i < count; i++) {
      let value
      if (bins > 0 && state.audio.frequencyData) {
        // Log-spaced bin sampling for more musical distribution
        const t0 = Math.pow(i / count, freqExp)
        const t1 = Math.pow((i + 1) / count, freqExp)
        const start = Math.floor(t0 * bins)
        const end = Math.max(start + 1, Math.floor(t1 * bins))

        let sum = 0
        for (let j = start; j < end; j++) sum += state.audio.frequencyData[j]
        value = sum / (end - start) / 255
      } else {
        // idle 模拟：整体能量 + 相位正弦（柱间错位，如烛火摇曳）
        value = Math.max(0, (Math.sin(time * 1.2 + i * 0.55) * 0.5 + 0.5) * (0.25 + overall * 0.75))
      }

      const targetHeight = Math.max(0.02, 0.2 + value * maxHeight + bass * 0.6)
      heights[i] = THREE.MathUtils.lerp(heights[i], targetHeight, smoothing)

      // 柱身矩阵
      const angle = (i / count) * Math.PI * 2
      dummy.position.set(Math.cos(angle) * radius, baseY, Math.sin(angle) * radius)
      dummy.rotation.set(0, 0, 0)
      dummy.scale.set(thickness, heights[i], thickness)
      dummy.updateMatrix()
      bars.setMatrixAt(i, dummy.matrix)

      // 烛焰：跟随柱顶，随高亮起
      const flame = flames[i]
      flame.position.y = baseY + heights[i] + 0.15
      flame.scale.setScalar(0.1 + heights[i] * 0.03)
      flame.material.opacity = 0.2 + heights[i] * 0.7 + beat * 0.4

      // 亮度脉冲（复用 scratch.color，数值与 new THREE.Color(r,g,b).clone().multiplyScalar(pulse) 一致）
      scratch.color.setRGB(
        barColors[i * 3],
        barColors[i * 3 + 1],
        barColors[i * 3 + 2]
      )
      const pulse = 1.0 + beat * 1.5 + heights[i] * 1.5 + bass * 0.6
      const pulsed = scratch.color.multiplyScalar(Math.min(3, pulse))
      bars.setColorAt(i, pulsed)
      flame.material.color.copy(pulsed)
    }
    bars.instanceMatrix.needsUpdate = true
    if (bars.instanceColor) bars.instanceColor.needsUpdate = true
    // 外层反向缓转(立体频谱球)
    if (li === 1) {
      bars.rotation.y += 0.003 + overall * 0.006 + beat * 0.02
    }
  })

  // 冲击光墙:膨胀扩散 + 淡出(0.5s 消散)
  if (v.shockWalls) {
    for (const w of v.shockWalls) {
      if (w.age >= 1) continue
      w.age += delta / 0.5
      if (w.age >= 1) {
        w.mesh.visible = false
        w.mesh.material.opacity = 0
        continue
      }
      const t = w.age
      const s = 3.5 + t * (30 - 3.5)
      w.mesh.scale.setScalar(s)
      w.mesh.material.opacity = 0.8 * (1 - t) * (1 - t)
    }
  }

  // 圣光裂痕闪电:闪现 0.15s 快速衰减
  if (v.lightning) {
    const ln = v.lightning
    if (ln.age < 1) {
      ln.age += delta / 0.15
      ln.line.material.opacity = Math.max(0, 0.9 * (1 - ln.age))
      if (ln.age >= 1) ln.line.material.opacity = 0
    }
  }

  // 全息能量场:时间/能量驱动(网格流动 + 呼吸)
  if (v.energyField) {
    v.energyField.material.uniforms.uTime.value = time
    v.energyField.material.uniforms.uEnergy.value = v.energyEnv
  }

  // ---- 圣咏纪元元素驱动 ----

  // 圣光十字环:反向缓转 + 节拍亮起
  if (v.crossRings) {
    v.crossRings.forEach((ring) => {
      if (ring.userData.rotAxis === 'x') ring.rotation.x += 0.0015 * ring.userData.dir * (1 + v.energyEnv * 0.8)
      else ring.rotation.y += 0.001 * ring.userData.dir * (1 + v.energyEnv * 0.8)
      const cu = ring.material.uniforms
      cu.uTime.value = time
      cu.uAudio.value = overall
      cu.uBeat.value = beat
    })
  }

  // 能量卫星:公转 + 光尾残影,beat 加速
  if (v.satellites) {
    v.satellites.forEach((sat) => {
      const ud = sat.userData
      // 公转(每秒 0.8-1.76 rad,约 4-8s 一圈),beat/能量加速
      ud.angle += ud.speed * (1 + beat * 0.8 + overall * 0.3) * delta * 4
      const ca = Math.cos(ud.angle)
      const sa = Math.sin(ud.angle)
      const st = Math.sin(ud.tilt)
      const ct = Math.cos(ud.tilt)
      sat.position.set(ca * ud.radius, sa * ud.radius * st, sa * ud.radius * ct)
      sat.material.uniforms.uTime.value = time
      sat.material.uniforms.uBeat.value = beat
      // 光尾残影(角度滞后)
      ud.ghosts.forEach((g, k) => {
        const ga = ud.angle - (k + 1) * 0.1
        g.position.set(
          Math.cos(ga) * ud.radius,
          Math.sin(ga) * ud.radius * st,
          Math.sin(ga) * ud.radius * ct
        )
        g.material.opacity = 0.22 * (1 - k * 0.35) * (0.6 + overall * 0.5 + beat * 0.5)
      })
    })
  }

  // 旋臂光流:整体缓转 + 能量呼吸
  if (v.armGroup) {
    v.armGroup.rotation.y += 0.0015 + v.energyEnv * 0.004
    v.armGroup.children.forEach((arm) => {
      arm.material.uniforms.uTime.value = time
      arm.material.uniforms.uEnergy.value = v.energyEnv
    })
  }

  // 天使光环涟漪 uniforms
  if (v.halos) {
    v.halos.forEach((halo) => {
      const hu = halo.material.uniforms
      hu.uTime.value = time
      hu.uAudio.value = overall
      hu.uBeat.value = beat
    })
  }

  // 圣咏音符：细水流动 / 音高漂浮 / 节拍震颤
  updateAngelicNotes(state, time, levels)
}
