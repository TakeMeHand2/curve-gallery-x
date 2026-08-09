// 品牌标题 / 画廊图片的应用
import { loadTextureVariants, disposeTextures } from '../gallery/textures.js'

export function applyBranding(state) {
  const titleEl = document.getElementById('brand-title')
  const subtitleEl = document.getElementById('brand-subtitle')
  if (titleEl) titleEl.textContent = state.config.title
  if (subtitleEl) subtitleEl.textContent = state.config.subtitle
  document.title = state.config.title
}

export function applyImages(state) {
  const { config, textureLoader } = state
  if (config.images.length === 0) return
  // 与 main.js 初始加载保持一致的色彩空间 / 各向异性设置
  const next = loadTextureVariants(
    config.images,
    textureLoader,
    state.renderer.capabilities.getMaxAnisotropy()
  )

  // 只释放真正离场的纹理：TextureLoader 走全局 URL 缓存，同一路径是同一实例，
  // 若仍被任一平面引用则必须保留，否则会造成黑图（视觉回归）。
  const inUse = new Set()
  if (state.planes) {
    for (const plane of state.planes) inUse.add(plane.material.map)
  }
  disposeTextures(state.textures.filter((t) => t && !inUse.has(t)))
  state.textures = next

  if (!state.planes || state.planes.length === 0) return
  for (const plane of state.planes) {
    plane.material.map = next[Math.floor(Math.random() * next.length)]
    plane.material.needsUpdate = true
  }
}
