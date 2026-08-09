// 频谱条：围绕视觉化器底部一周的 64 根条柱（InstancedMesh）
// 数值与原始 main.js 的 createSpectrumBars 完全一致。

import * as THREE from 'three'
import { getDefaultPalette } from './palette.js'

const SPECTRUM_COUNT = 64
const SPECTRUM_RADIUS = 5.8
const SPECTRUM_MAX_HEIGHT = 6.0
const SPECTRUM_THICKNESS = 0.14

export function createSpectrumBars(state, parent) {
  const v = state.visualizer
  const count = SPECTRUM_COUNT
  const radius = SPECTRUM_RADIUS
  const maxHeight = SPECTRUM_MAX_HEIGHT
  const thickness = SPECTRUM_THICKNESS

  const geometry = new THREE.BoxGeometry(thickness, 1, thickness)
  geometry.translate(0, 0.5, 0)

  const material = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })

  const spectrumBars = new THREE.InstancedMesh(geometry, material, count)
  spectrumBars.instanceMatrix.setUsage(THREE.DynamicDrawUsage)

  const spectrumBarColors = new Float32Array(count * 3)
  const palette = getDefaultPalette().slice()

  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2
    const dir = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle))
    v.spectrumBarDummy.position.set(dir.x * radius, -1.2, dir.z * radius)
    v.spectrumBarDummy.rotation.set(0, 0, 0)
    v.spectrumBarDummy.scale.set(thickness, 0.01, thickness)
    v.spectrumBarDummy.updateMatrix()
    spectrumBars.setMatrixAt(i, v.spectrumBarDummy.matrix)

    const c = palette[i % palette.length]
    spectrumBarColors[i * 3] = c.r
    spectrumBarColors[i * 3 + 1] = c.g
    spectrumBarColors[i * 3 + 2] = c.b
    spectrumBars.setColorAt(i, c)
  }

  spectrumBars.userData = {
    count,
    radius,
    maxHeight,
    thickness,
    heights: new Float32Array(count).fill(0.15),
  }
  spectrumBars.instanceMatrix.needsUpdate = true
  if (spectrumBars.instanceColor) {
    spectrumBars.instanceColor.needsUpdate = true
  }

  v.spectrumBars = spectrumBars
  v.spectrumBarColors = spectrumBarColors
  parent.add(spectrumBars)
}
