// 设置面板：标题 / 副标题 / 图片上传与压缩 / 保存 / 重置
import { DEFAULT_CONFIG, STORAGE_KEY } from '../config.js'
import { saveConfig } from './store.js'
import { applyBranding, applyImages } from './branding.js'

// 将上传的图片压缩为 dataURL 存入 localStorage。
// maxSize 取 1280：zoom 模式下平面放大约 12 倍，1024px 在 4K 屏上仍会发糊；
// 再大则容易撑爆 localStorage（saveConfig 已有超配额提示兜底）。
// 返回 { dataUrl, mime }：mime 为实际编码格式（浏览器不支持 webp 编码时会回退为 image/png）
export function compressImage(file, maxSize = 1280, quality = 0.90) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('FileReader error'))
    reader.onload = (e) => {
      const img = new Image()
      img.onerror = () => reject(new Error('Image decode error'))
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height))
        const w = Math.max(1, Math.round(img.width * scale))
        const h = Math.max(1, Math.round(img.height * scale))
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d')
        // 使用高质量重采样（Lanczos），避免大图缩小时的双线性模糊
        ctx.imageSmoothingQuality = 'high'
        ctx.drawImage(img, 0, 0, w, h)
        const dataUrl = canvas.toDataURL('image/webp', quality)
        const mime = /^data:(image\/[a-z0-9.+-]+);/i.exec(dataUrl)?.[1] || 'image/webp'
        resolve({ dataUrl, mime })
      }
      img.src = e.target.result
    }
    reader.readAsDataURL(file)
  })
}

export function initSettings(state) {
  const settingsBtn = document.getElementById('settings-btn')
  const settingsRoot = document.getElementById('settings-root')
  const settingsTitle = document.getElementById('settings-title')
  const settingsSubtitle = document.getElementById('settings-subtitle')
  const settingsImages = document.getElementById('settings-images')
  const settingsThumbs = document.getElementById('settings-thumbs')
  const settingsSave = document.getElementById('settings-save')
  const settingsReset = document.getElementById('settings-reset')
  const settingsOverlay = document.getElementById('settings-overlay')
  const saveHint = document.getElementById('settings-save-hint')

  // 槽位替换模型：pendingSlots[i] 非空表示“第 i 张将被替换”，空槽位保持原图
  const pendingSlots = []
  let hadPngFallback = false

  // 已替换槽位显示新图，其余槽位显示现有图（完整列表，删除不会错位）
  function mergedImages() {
    return state.config.images.map((url, i) => pendingSlots[i] || url)
  }

  function renderThumbs() {
    settingsThumbs.innerHTML = ''
    mergedImages().forEach((src, i) => {
      const thumb = document.createElement('div')
      thumb.className = 'settings-thumb'
      const img = document.createElement('img')
      img.src = src
      img.alt = `Image ${i + 1}`
      thumb.appendChild(img)

      // 仅被替换的槽位显示删除按钮；点击后该槽位还原为原图，其余槽位不受影响
      if (pendingSlots[i]) {
        const removeBtn = document.createElement('button')
        removeBtn.className = 'settings-thumb-remove'
        removeBtn.type = 'button'
        removeBtn.textContent = '×'
        removeBtn.addEventListener('click', (e) => {
          e.stopPropagation()
          delete pendingSlots[i]
          renderThumbs()
        })
        thumb.appendChild(removeBtn)
      }

      settingsThumbs.appendChild(thumb)
    })
  }

  function openPanel() {
    settingsRoot.classList.remove('hidden')
    settingsTitle.value = state.config.title
    settingsSubtitle.value = state.config.subtitle
    pendingSlots.length = 0
    hadPngFallback = false
    saveHint.textContent = ''
    renderThumbs()
  }

  function closePanel() {
    settingsRoot.classList.add('hidden')
    settingsImages.value = ''
  }

  settingsBtn.addEventListener('click', openPanel)
  settingsOverlay.addEventListener('click', closePanel)

  settingsImages.addEventListener('change', async () => {
    const files = Array.from(settingsImages.files || [])
    if (files.length === 0) return
    saveHint.textContent = '正在压缩图片…'
    try {
      const compressed = await Promise.all(files.map((f) => compressImage(f)))
      // 每个新上传批次从槽位 0 开始依次覆盖（第1张→位置0，第2张→位置1……）
      compressed.forEach(({ dataUrl, mime }, i) => {
        pendingSlots[i] = dataUrl
        if (mime !== 'image/webp') hadPngFallback = true
      })
      saveHint.textContent = ''
      renderThumbs()
    } catch (e) {
      console.warn('Image compression failed:', e)
      saveHint.textContent = '部分图片读取失败，请重试'
    }
  })

  settingsSave.addEventListener('click', () => {
    state.config.title = settingsTitle.value.trim() || DEFAULT_CONFIG.title
    state.config.subtitle = settingsSubtitle.value.trim() || DEFAULT_CONFIG.subtitle
    const hasPending = pendingSlots.some(Boolean)
    // 按序一一对应替换：以当前图片列表为基底，有 pending 的槽位用新图，其余保持原样
    let previousImages = null
    if (hasPending) {
      previousImages = state.config.images
      state.config.images = previousImages.map((url, i) => pendingSlots[i] || url)
    }
    const saved = saveConfig(state)
    if (!saved) {
      // 保存失败（多为 localStorage 超配额）：回滚内存配置，保留面板内可见的失败提示
      if (hasPending) state.config.images = previousImages
      saveHint.textContent =
        '保存失败：自定义图片超出浏览器存储配额，请删除部分图片后重试' +
        (hadPngFallback ? '（当前浏览器未能以 WebP 编码，图片体积偏大更容易超限）' : '')
      return
    }
    applyBranding(state)
    if (hasPending) applyImages(state)
    closePanel()
  })

  settingsReset.addEventListener('click', () => {
    try { localStorage.removeItem(STORAGE_KEY) } catch (e) { /* ignore */ }
    state.config.title = DEFAULT_CONFIG.title
    state.config.subtitle = DEFAULT_CONFIG.subtitle
    state.config.images = DEFAULT_CONFIG.images.slice()
    saveConfig(state)
    applyBranding(state)
    applyImages(state)
    closePanel()
  })
}
