// 纹理加载与释放
import * as THREE from 'three'

// anisotropy：各向异性过滤级别，传 renderer.capabilities.getMaxAnisotropy() 可最大化
// 斜视角清晰度；不传则回退默认值 1（行为与旧版一致）。
export function loadTextureVariants(sources, loader, anisotropy = 1) {
  return sources.map((src) => {
    const tex = loader.load(
      src,
      undefined,
      undefined,
      () => {
        // 加载失败兜底：URL 失效/IndexedDB 引用丢失时纹理为空会渲染成纯黑平面;
        // 这里用中性色占位,并记录以便排查。
        console.warn('Texture load failed, using neutral placeholder:', src)
        const canvas = document.createElement('canvas')
        canvas.width = 8
        canvas.height = 8
        const ctx = canvas.getContext('2d')
        ctx.fillStyle = '#8a857c'
        ctx.fillRect(0, 0, 8, 8)
        tex.image = canvas
        tex.needsUpdate = true
      }
    )
    // 显式声明 sRGB 色彩空间：否则图片会被当作线性值解读，
    // 渲染结果发白发灰、对比度低（three r152+ 默认 NoColorSpace）。
    tex.colorSpace = THREE.SRGBColorSpace
    // 各向异性过滤：画廊平面大多与视线成斜角，能显著提升斜视方向的清晰度。
    tex.anisotropy = anisotropy
    return tex
  })
}

// 按纹理对象去重释放，防止同一纹理被多个平面引用时 double-dispose。
// 注意 THREE.TextureLoader 默认走全局 URL 缓存，同一路径会命中同一实例，
// 因此调用方应先过滤掉仍被平面引用的纹理，只释放真正离场的对象。
export function disposeTextures(textures) {
  const seen = new Set()
  for (const tex of textures) {
    if (!tex || seen.has(tex)) continue
    seen.add(tex)
    tex.dispose()
  }
}
