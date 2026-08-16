// 波形环：5 层环形网格，音感驱动顶点波浪
// 数值与原始 main.js 的 createWaveformRingMaterial / createWaveformRings 完全一致。

import * as THREE from 'three'
import { getDefaultPalette } from './palette.js'
import waveformVertex from './shaders/waveformVertex.glsl?raw'
import waveformFragment from './shaders/waveformFragment.glsl?raw'

function createWaveformRingMaterial(color) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: color.clone() },
      uTime: { value: 0 },
      uAudio: { value: 0 },
      uBass: { value: 0 },
      uTreble: { value: 0 },
    },
    vertexShader: waveformVertex,
    fragmentShader: waveformFragment,
    transparent: true,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  })
}

const WAVEFORM_COUNT = 5
const WAVEFORM_RADII = [5.8, 7.2, 8.8, 10.4, 12.0]

export function createWaveformRings(state, parent) {
  const v = state.visualizer
  const defaultPalette = getDefaultPalette()
  v.waveformRings = []

  for (let i = 0; i < WAVEFORM_COUNT; i++) {
    const radius = WAVEFORM_RADII[i]
    const geometry = new THREE.RingGeometry(radius - 0.04, radius + 0.04, 180, 2)
    const material = createWaveformRingMaterial(defaultPalette[i % defaultPalette.length])
    const ring = new THREE.Mesh(geometry, material)
    ring.rotation.x = Math.random() * Math.PI
    ring.rotation.y = Math.random() * Math.PI
    ring.userData = {
      radius,
      spinSpeed: 0.0013 + Math.random() * 0.0026,
      precessionSpeed: 0.0005 + Math.random() * 0.001,
      tiltAxis: new THREE.Vector3(
        Math.random() - 0.5,
        Math.random() - 0.5,
        Math.random() - 0.5
      ).normalize(),
      dir: i % 2 === 0 ? 1 : -1,
    }
    parent.add(ring)
    v.waveformRings.push(ring)
  }
}
