// 视觉化器调色板：噪声纹理 / 图片取色 / 调色板派生与应用
// 数值与原始 main.js 完全一致，仅把模块级变量改为 state.visualizer 字段。

import * as THREE from 'three'
import { PALETTE } from '../config.js'
import { rgbToHsl, hslToRgb } from '../utils/colors.js'

// 默认暖色调色板（与原始 main.js 的 defaultPalette 同源，来自 config 单一常量源）
export function getDefaultPalette() {
  return PALETTE.DEFAULT_HEX.map((hex) => new THREE.Color(hex))
}

export function createNoiseTexture(size = 512) {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  const imgData = ctx.createImageData(size, size)
  for (let i = 0; i < imgData.data.length; i += 4) {
    const v = Math.random() * 255
    imgData.data[i] = v
    imgData.data[i + 1] = v
    imgData.data[i + 2] = v
    imgData.data[i + 3] = 255
  }
  ctx.putImageData(imgData, 0, 0)
  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  return texture
}

// 从图片像素中采样颜色（缩放到小画布后网格采样；语义与原始 main.js 完全一致）
export function sampleImageColors(image, sampleCount = 64) {
  const canvas = document.createElement('canvas')
  const size = Math.min(image.width || 256, image.height || 256, 128)
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  try {
    ctx.drawImage(image, 0, 0, size, size)
  } catch (e) {
    // 跨域/不可解码图片：drawImage 抛错时直接回退（返回空样本 → 调用方用默认调色板）
    console.warn('Image draw failed, fallback to default palette:', e)
    return []
  }
  let data
  try {
    data = ctx.getImageData(0, 0, size, size).data
  } catch (e) {
    // 污染 canvas（远程图片无 CORS）：getImageData 抛 SecurityError，回退默认调色板
    console.warn('Image palette sampling blocked (tainted canvas), fallback to default:', e)
    return []
  }

  const samples = []
  const step = Math.max(1, Math.floor(size / Math.sqrt(sampleCount)))
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      const i = (y * size + x) * 4
      const r = data[i] / 255
      const g = data[i + 1] / 255
      const b = data[i + 2] / 255
      const a = data[i + 3] / 255
      if (a < 0.25) continue
      const max = Math.max(r, g, b)
      const min = Math.min(r, g, b)
      const saturation = max === 0 ? 0 : (max - min) / max
      const l = 0.299 * r + 0.587 * g + 0.114 * b
      samples.push({ r, g, b, l, s: saturation })
    }
  }
  return samples
}

// 按亮度分桶取代表色（与原始 main.js 完全一致，不做直方图/频次重排）
export function extractPaletteFromTexture(texture, count = 5) {
  const image = texture?.image
  if (!image || !image.complete || image.naturalWidth === 0) {
    return getDefaultPalette().slice(0, count)
  }

  const samples = sampleImageColors(image, 256)
  if (samples.length < count) {
    return getDefaultPalette().slice(0, count)
  }

  // Sort by luminance and pick representative colors from luminance buckets
  samples.sort((a, b) => a.l - b.l)
  const palette = []
  const bucketSize = Math.floor(samples.length / count)
  for (let i = 0; i < count; i++) {
    const start = i * bucketSize
    const end = i === count - 1 ? samples.length : (i + 1) * bucketSize
    const bucket = samples.slice(start, end)
    const avg = bucket.reduce((acc, s) => ({
      r: acc.r + s.r / bucket.length,
      g: acc.g + s.g / bucket.length,
      b: acc.b + s.b / bucket.length,
    }), { r: 0, g: 0, b: 0 })
    palette.push(new THREE.Color(avg.r, avg.g, avg.b))
  }

  return palette
}

// 颜色调整工具（输入输出均为 0-1 的 r/g/b，hsl 在内部转换）
export function adjustColor(
  color,
  { lighten = 0, darken = 0, saturate = 0, hueShift = 0 } = {}
) {
  const { h, s, l } = rgbToHsl(color.r, color.g, color.b)
  let newL = l + lighten - darken
  newL = Math.max(0.02, Math.min(0.98, newL))
  const newS = Math.max(0, Math.min(1, s * (1 + saturate)))
  const newH = (h + hueShift + 1) % 1
  const { r, g, b } = hslToRgb(newH, newS, newL)
  return new THREE.Color(r, g, b)
}

// 将调色板应用到整个视觉化器（球体/光环/粒子/频谱条/灯光）
// 圣咏基调固定：音符/轨道/天使光环/射线为珍珠白+金色，不随调色板变色；
// 其余元素向亮、淡、低饱和方向派生（消除金属感与暗色调）。
// 返回值 { bgDark, tintColor, glowColor } 供进入视觉模式时做背景淡入
export function applyVisualizerPalette(state, palette) {
  const v = state.visualizer
  if (!palette || palette.length < 3) return null

  const shadow = palette[0]
  const mid = palette[Math.floor(palette.length / 2)]
  const highlight = palette[palette.length - 1]

  // 向亮、淡、低饱和方向派生，保持圣洁白/金色基调
  const tintColor = adjustColor(highlight, { lighten: 0.45, saturate: -0.15 })
  const coolCore = adjustColor(shadow, { lighten: 0.55, hueShift: 0.04, saturate: -0.3 })
  const warmRim = adjustColor(highlight, { lighten: 0.4, hueShift: 0.03, saturate: -0.05 })
  const roseRim = adjustColor(mid, { lighten: 0.45, hueShift: 0.05, saturate: -0.1 })
  const glowColor = adjustColor(highlight, { lighten: 0.5, saturate: -0.1 })
  const bgDark = adjustColor(shadow, { darken: 0.28, saturate: -0.35 })

  // 核心球体（uniform 名与原 shader 定义一致；圣光基调，保留调色板细微染色）
  if (v.coreSphere && v.coreSphere.material.uniforms) {
    const uniforms = v.coreSphere.material.uniforms
    uniforms.uTintColor.value.copy(tintColor)
    uniforms.uCoolCore.value.copy(coolCore)
    uniforms.uWarmRim.value.copy(warmRim)
    uniforms.uRoseRim.value.copy(roseRim)
  }

  // 辉光球体
  if (v.glowSphere) {
    v.glowSphere.material.color.copy(glowColor)
  }

  // 光环（金色系，轻微受调色板影响）
  const ringColors = [
    adjustColor(highlight, { lighten: 0.3, saturate: -0.15 }),
    adjustColor(mid, { lighten: 0.3, saturate: -0.2 }),
    adjustColor(highlight, { lighten: 0.35 }),
  ]
  v.rings.forEach((ring, i) => {
    const c = ringColors[i % ringColors.length]
    ring.material.uniforms.uColor.value.copy(c)
  })

  // 粒子系统：羽毛粒子固定白/金（不随调色板重着色，保持圣洁）

  // 波形环（亮淡低饱和）
  v.waveformRings.forEach((ring, i) => {
    const c = adjustColor(palette[(i * 2) % palette.length], { lighten: 0.35, saturate: -0.2 })
    ring.material.uniforms.uColor.value.copy(c)
  })

  // 圣咏音符与轨道环：珍珠白/金色固定，不随调色板变色（主角不变色）

  // 圣光烛柱（柱 + 烛焰统一派生色，亮淡低饱和）
  if (v.spectrumBars) {
    const { bars, flames } = v.spectrumBars
    v.spectrumBarColors = new Float32Array(v.spectrumBars.count * 3)
    for (let i = 0; i < v.spectrumBars.count; i++) {
      const c = adjustColor(palette[i % palette.length], { lighten: 0.3, saturate: -0.25 })
      v.spectrumBarColors[i * 3] = c.r
      v.spectrumBarColors[i * 3 + 1] = c.g
      v.spectrumBarColors[i * 3 + 2] = c.b
      bars.setColorAt(i, c)
      flames[i].material.color.copy(c)
    }
    if (bars.instanceColor) bars.instanceColor.needsUpdate = true
  }

  // 灯光（进入时打的三个强调光 + 中心补光 + 环境光）
  v.group.children.forEach((child) => {
    if (child.isPointLight && child.userData.paletteIndex !== undefined) {
      const idx = child.userData.paletteIndex
      const c = adjustColor(palette[(idx + palette.length - 1) % palette.length], { lighten: 0.35, saturate: -0.1 })
      child.color.copy(c)
    } else if (child.userData.isCenterLight) {
      child.color.copy(tintColor)
    } else if (child.userData.isAmbientLight) {
      const ambientTint = adjustColor(shadow, { lighten: 0.2, saturate: -0.3 })
      child.color.copy(ambientTint)
    }
  })

  return { bgDark, tintColor, glowColor }
}
