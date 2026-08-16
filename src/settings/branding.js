// 品牌标题 / 画廊图片的应用
import { DEFAULT_CONFIG } from '../config.js'
import { loadTextureVariants, disposeTextures } from '../gallery/textures.js'
import { rebuildPlaneGroups } from '../gallery/planes.js'
import { idbGet, isIdbRef } from './idb.js'

export function applyBranding(state) {
  const titleEl = document.getElementById('brand-title')
  const subtitleEl = document.getElementById('brand-subtitle')
  if (titleEl) titleEl.textContent = state.config.title
  if (subtitleEl) subtitleEl.textContent = state.config.subtitle
  document.title = state.config.title
}

// 应用新图片列表(异步:解析 IndexedDB 引用 → 加载纹理 → 释放离场旧纹理 →
// 重新随机分配 → 重建实例分组)。注意:逻辑平面是透明代理(material 无 map),
// 实际纹理在 planeGroups 的 InstancedMesh ShaderMaterial uniform uMap 上,
// 必须重建实例层才能生效。
export async function applyImages(state) {
  const { config, textureLoader } = state
  if (config.images.length === 0) return

  // 解析 idb:// 引用为 dataURL;失败(存储被清理)时回退默认图,避免黑色平面
  const resolved = []
  for (let i = 0; i < config.images.length; i++) {
    const src = config.images[i]
    if (isIdbRef(src)) {
      const dataUrl = await idbGet(src.slice('idb://'.length)).catch(() => null)
      resolved.push(dataUrl || DEFAULT_CONFIG.images[i % DEFAULT_CONFIG.images.length])
    } else {
      resolved.push(src)
    }
  }

  const next = loadTextureVariants(
    resolved,
    textureLoader,
    state.renderer.capabilities.getMaxAnisotropy()
  )

  // 释放不再被新列表引用的旧纹理(TextureLoader 全局 URL 缓存,同一路径同实例)
  const nextSet = new Set(next)
  disposeTextures(state.textures.filter((t) => t && !nextSet.has(t)))
  state.textures = next

  if (!state.planes || state.planes.length === 0) return

  // 重新随机分配纹理(图片数量可能变化)
  for (const plane of state.planes) {
    plane.userData.textureIndex = Math.floor(Math.random() * next.length)
  }

  // 重建实例分组并应用当前色彩增强设置
  rebuildPlaneGroups(state)
}
