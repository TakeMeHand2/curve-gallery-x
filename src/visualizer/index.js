// 视觉化器主装配：玻璃球 / 辉光 / 轨道光环 / 流光 / 粒子壳 / 灯光 / 波形环 / 频谱条
// 数值与原始 main.js 的 createRingShaderMaterial (L458-516) + createVisualizer (L518-975) 逐字一致。
// 仅有的行为不变优化：模块级全局变量迁移到 state.visualizer 字段。

import * as THREE from 'three'
import {
  getDefaultPalette,
  createNoiseTexture,
  applyVisualizerPalette,
} from './palette.js'
import { createWaveformRings } from './waveform.js'
import { createSpectrumBars } from './spectrum.js'
import noise from './shaders/noise.glsl?raw'
import fbm3 from './shaders/fbm3.glsl?raw'
import fbm4 from './shaders/fbm4.glsl?raw'
import sphereVertexBody from './shaders/sphereVertexBody.glsl?raw'
import sphereFragmentBody from './shaders/sphereFragmentBody.glsl?raw'
import ringVertex from './shaders/ringVertex.glsl?raw'
import ringFragment from './shaders/ringFragment.glsl?raw'
import particleVertex from './shaders/particleVertex.glsl?raw'
import particleFragment from './shaders/particleFragment.glsl?raw'

// 轨道光环材质（chromatic shimmer）
function createRingShaderMaterial(colorHex) {
  const color = new THREE.Color(colorHex)
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: color },
      uTime: { value: 0 },
      uAudio: { value: 0 },
      uBass: { value: 0 },
      uTreble: { value: 0 },
    },
    vertexShader: ringVertex,
    fragmentShader: ringFragment,
    transparent: true,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  })
}

export function createVisualizer(state) {
  const v = state.visualizer

  const group = new THREE.Group()
  group.visible = false
  state.scene.add(group)
  v.group = group

  const defaultPalette = getDefaultPalette()
  const noiseTexture = createNoiseTexture(512)

  // Liquid glass sphere with flowing displacement and iridescent rim
  const geometry = new THREE.IcosahedronGeometry(3, 80)
  const sphereMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uAudio: { value: 0 },
      uBass: { value: 0 },
      uTreble: { value: 0 },
      uNoiseTexture: { value: noiseTexture },
      uTintColor: { value: new THREE.Color(0xd4c4b0) },
      uCoolCore: { value: new THREE.Color(0x35b8f3) },
      uWarmRim: { value: new THREE.Color(0xff6b47) },
      uRoseRim: { value: new THREE.Color(0xf28c9e) },
    },
    vertexShader: `${noise}\n${fbm3}\n${sphereVertexBody}`,
    fragmentShader: `${noise}\n${fbm4}\n${sphereFragmentBody}`,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  const coreSphere = new THREE.Mesh(geometry, sphereMat)
  group.add(coreSphere)
  v.coreSphere = coreSphere

  // Soft outer glow
  const glowGeo = new THREE.IcosahedronGeometry(3.8, 24)
  const glowMat = new THREE.MeshBasicMaterial({
    color: defaultPalette[0].clone(),
    transparent: true,
    opacity: 0.015,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
  const glowSphere = new THREE.Mesh(glowGeo, glowMat)
  group.add(glowSphere)
  v.glowSphere = glowSphere

  // Thin flowing orbital rings with chromatic shimmer
  const ringPalette = defaultPalette.map((c) => c.getHex())
  const ringRadii = [4.0, 4.9, 5.9, 7.0, 8.2, 9.5, 10.9, 12.4, 14.0, 15.7]
  v.rings = ringPalette.map((color, i) => {
    const radius = ringRadii[i % ringRadii.length]
    const ringGeo = new THREE.TorusGeometry(radius, 0.006, 10, 240)
    const ringMat = createRingShaderMaterial(color)
    const ring = new THREE.Mesh(ringGeo, ringMat)
    ring.rotation.x = Math.random() * Math.PI
    ring.rotation.y = Math.random() * Math.PI
    ring.userData.baseRadius = radius
    ring.userData.tiltAxis = new THREE.Vector3(
      Math.random() - 0.5,
      Math.random() - 0.5,
      Math.random() - 0.5
    ).normalize()
    ring.userData.spinSpeed = 0.002 + Math.random() * 0.004
    ring.userData.precessionSpeed = 0.0005 + Math.random() * 0.001
    group.add(ring)
    return ring
  })

  // Soft light streaks / lens-flare-like planes
  const streakGroup = new THREE.Group()
  streakGroup.name = 'streaks'
  for (let i = 0; i < 14; i++) {
    const streakGeo = new THREE.PlaneGeometry(0.018, 2.2 + Math.random() * 2.8)
    const streakMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.035 + Math.random() * 0.04,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
    const streak = new THREE.Mesh(streakGeo, streakMat)
    const theta = Math.random() * Math.PI * 2
    const phi = Math.acos(2 * Math.random() - 1)
    const r = 5 + Math.random() * 10
    streak.position.set(
      r * Math.sin(phi) * Math.cos(theta),
      r * Math.sin(phi) * Math.sin(theta),
      r * Math.cos(phi)
    )
    streak.lookAt(0, 0, 0)
    streak.userData.rotSpeed = (Math.random() - 0.5) * 0.015
    streakGroup.add(streak)
  }
  group.add(streakGroup)

  // Central and ambient lighting
  const centerLight = new THREE.PointLight(0xffffff, 20, 40)
  centerLight.userData.isCenterLight = true
  group.add(centerLight)
  const ambient = new THREE.AmbientLight(0x303040, 0.7)
  ambient.userData.isAmbientLight = true
  group.add(ambient)

  // Chromatic particle shell
  const particleCount = 1800
  const pos = new Float32Array(particleCount * 3)
  const color = new Float32Array(particleCount * 3)
  const sizes = new Float32Array(particleCount)
  const phases = new Float32Array(particleCount)

  const palette = defaultPalette.slice()

  for (let i = 0; i < particleCount; i++) {
    const r = 8 + Math.random() * 11
    const theta = Math.random() * Math.PI * 2
    const phi = Math.acos(2 * Math.random() - 1)

    const x = r * Math.sin(phi) * Math.cos(theta)
    const y = r * Math.sin(phi) * Math.sin(theta)
    const z = r * Math.cos(phi)

    pos[i * 3] = x
    pos[i * 3 + 1] = y
    pos[i * 3 + 2] = z

    const c = palette[Math.floor(Math.random() * palette.length)]
    color[i * 3] = c.r
    color[i * 3 + 1] = c.g
    color[i * 3 + 2] = c.b

    sizes[i] = 0.03 + Math.random() * 0.08
    phases[i] = Math.random() * Math.PI * 2
  }

  const pGeo = new THREE.BufferGeometry()
  pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  pGeo.setAttribute('color', new THREE.BufferAttribute(color, 3))
  pGeo.setAttribute('size', new THREE.BufferAttribute(sizes, 1))
  pGeo.setAttribute('phase', new THREE.BufferAttribute(phases, 1))

  const pMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uAudio: { value: 0 },
      uBass: { value: 0 },
      uTreble: { value: 0 },
    },
    vertexShader: particleVertex,
    fragmentShader: particleFragment,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    vertexColors: true,
  })

  const particleSystem = new THREE.Points(pGeo, pMat)
  group.add(particleSystem)
  v.particleSystem = particleSystem

  // Accent lights themed by the gallery palette
  defaultPalette.slice(0, 3).forEach((col, i) => {
    const light = new THREE.PointLight(col.clone(), 40, 50)
    light.userData.paletteIndex = i
    const angle = (i / 3) * Math.PI * 2
    light.position.set(Math.cos(angle) * 10, Math.sin(angle) * 10, 6)
    group.add(light)
  })

  // Audio-reactive waveform rings
  createWaveformRings(state, group)

  // Circular spectrum bars
  createSpectrumBars(state, group)

  // Initialize with the default warm gallery palette
  applyVisualizerPalette(state, defaultPalette)
}
