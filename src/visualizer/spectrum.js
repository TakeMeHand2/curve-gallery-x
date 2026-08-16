// 圣光烛柱：64 根发光细柱环绕圣光球底部一周（音频柱回归，圣咏风格化）
// 每根柱顶端一个"烛焰"光点 —— 柱身与焰一体：频段能量驱动柱高与焰亮，
// 节拍整圈闪亮。柱身 InstancedMesh(1 draw call) + 烛焰 Sprite。

import * as THREE from 'three'
import { getDefaultPalette } from './palette.js'

const SPECTRUM_COUNT = 64
const SPECTRUM_RADIUS = 5.8
const SPECTRUM_BASE_Y = -3.5     // 柱底高度
const SPECTRUM_MAX_HEIGHT = 6.0  // 柱高上限
const BAR_THICKNESS = 0.06       // 柱截面边长

// 圆形圣光光点纹理（径向渐变白→金→透明），用于烛焰
function createGlowTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 64
  const ctx = canvas.getContext('2d')
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30)
  g.addColorStop(0, 'rgba(255, 255, 255, 1)')
  g.addColorStop(0.3, 'rgba(255, 240, 205, 0.6)')
  g.addColorStop(1, 'rgba(255, 220, 160, 0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 64, 64)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

export function createSpectrumBars(state, parent) {
  const v = state.visualizer
  // 内层(暖金,低频)+ 外层(冷青,中高频):立体频谱球
  v.spectrumBars = buildLayer(state, parent, {
    count: SPECTRUM_COUNT,
    radius: SPECTRUM_RADIUS,
    baseY: SPECTRUM_BASE_Y,
    maxHeight: SPECTRUM_MAX_HEIGHT,
    thickness: BAR_THICKNESS,
    opacity: 0.85,
    colorMix: 0, // 暖金(调色板原色)
    freqExp: 1.6,
  })
  v.spectrumBarsOuter = buildLayer(state, parent, {
    count: SPECTRUM_COUNT,
    radius: 9.5,
    baseY: SPECTRUM_BASE_Y,
    maxHeight: 4.5,
    thickness: 0.045,
    opacity: 0.45,
    colorMix: 0.35, // 混入冷青(克制点缀,暖金主角)
    freqExp: 2.4,   // 中高频段
  })
}

// 单层频谱柱构建(内外层共用)
function buildLayer(state, parent, cfg) {
  const v = state.visualizer
  const { count, radius, baseY, maxHeight, thickness, opacity, colorMix, freqExp } = cfg

  // 柱身几何：底部锚点（沿 y 向下平移 0.5），scale.y 即柱高
  const geometry = new THREE.BoxGeometry(thickness, 1, thickness)
  geometry.translate(0, 0.5, 0)

  const barMaterial = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })

  const bars = new THREE.InstancedMesh(geometry, barMaterial, count)
  bars.instanceMatrix.setUsage(THREE.DynamicDrawUsage)

  const flameTexture = createGlowTexture()
  const palette = getDefaultPalette().slice()

  const flames = []
  const dummy = new THREE.Object3D()
  const spectrumBarColors = new Float32Array(count * 3)

  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2
    const dirX = Math.cos(angle)
    const dirZ = Math.sin(angle)

    // 柱身初始矩阵（高度 0.02 起步）
    dummy.position.set(dirX * radius, baseY, dirZ * radius)
    dummy.rotation.set(0, 0, 0)
    dummy.scale.set(thickness, 0.02, thickness)
    dummy.updateMatrix()
    bars.setMatrixAt(i, dummy.matrix)

    // 烛焰：柱顶光点
    const flame = new THREE.Sprite(new THREE.SpriteMaterial({
      map: flameTexture,
      transparent: true,
      opacity: 0.2,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }))
    flame.position.set(dirX * radius, baseY + 0.17, dirZ * radius)
    flame.scale.setScalar(0.1)
    parent.add(flame)
    flames.push(flame)

    // 外层混入冷青(与暖金形成冷暖对比)
    let c = palette[i % palette.length].clone()
    if (colorMix > 0) {
      c.lerp(new THREE.Color(0x9fd8ff), colorMix)
    }
    spectrumBarColors[i * 3] = c.r
    spectrumBarColors[i * 3 + 1] = c.g
    spectrumBarColors[i * 3 + 2] = c.b
    bars.setColorAt(i, c)
  }

  bars.instanceMatrix.needsUpdate = true
  if (bars.instanceColor) bars.instanceColor.needsUpdate = true

  parent.add(bars)
  return {
    bars,
    flames,
    dummy,
    count,
    radius,
    baseY,
    maxHeight,
    thickness,
    freqExp,
    heights: new Float32Array(count).fill(0.1),
    barColors: spectrumBarColors,
  }
}
