// 设置面板：标题 / 副标题 / 图片上传与压缩 / 保存 / 重置
import { DEFAULT_CONFIG, STORAGE_KEY } from '../config.js'
import { saveConfig } from './store.js'
import { applyBranding, applyImages } from './branding.js'
import { applyQuality } from '../core/renderer.js'
import { idbPut, idbGet, idbClear, idbDelete, isIdbRef } from './idb.js'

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
        // 透明图片(如 PNG 透明底)直接编码 webp 会变成黑色,先填充暖白背景
        ctx.fillStyle = '#f4f1eb'
        ctx.fillRect(0, 0, w, h)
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
  const settingsExport = document.getElementById('settings-export')
  const settingsImport = document.getElementById('settings-import')
  const diagnosticsEl = document.getElementById('settings-diagnostics')
  const qualityInputs = document.querySelectorAll('input[name="quality"]')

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
      img.alt = `Image ${i + 1}`
      if (isIdbRef(src)) {
        // IndexedDB 引用:异步解析为 dataURL 显示缩略图
        img.src = ''
        idbGet(src.slice('idb://'.length))
          .then((dataUrl) => { if (dataUrl && img.isConnected) img.src = dataUrl })
          .catch(() => {})
      } else {
        img.src = src
      }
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
    syncQualityUI()
    startDiagnostics()
  }

  function closePanel() {
    settingsRoot.classList.add('hidden')
    settingsImages.value = ''
    stopDiagnostics()
  }

  // ---------- 诊断面板:实时 fps / 渲染信息 / 存储占用 ----------
  let diagTimer = null
  function updateDiagnostics() {
    if (!diagnosticsEl || settingsRoot.classList.contains('hidden')) return
    const gl = state.renderer?.getContext()
    let lines = []
    lines.push(`FPS: ${Math.round(state.perf?.fps || 0)}${state.perf?.reduced ? ' (DPR reduced)' : ''}`)
    if (gl) {
      lines.push(`Renderer: ${gl.getParameter(gl.RENDERER)}`)
      lines.push(`Draw calls: ${state.renderer.info.render.calls}`)
    }
    lines.push(`Render errors: ${state.visualizer.renderErrorLogged ? 'yes (see console)' : 'no'}`)

    // localStorage 占用估算
    try {
      let total = 0
      for (let i = 0; i < localStorage.length; i++) {
        total += (localStorage.getItem(localStorage.key(i)) || '').length
      }
      lines.push(`Storage: ${(total / 1024).toFixed(0)} KB used`)
    } catch (e) { /* ignore */ }

    // 配额(异步补充)
    if (navigator.storage?.estimate) {
      navigator.storage.estimate().then((est) => {
        if (diagnosticsEl && !settingsRoot.classList.contains('hidden')) {
          const freeKB = ((est.quota || 0) - (est.usage || 0)) / 1024
          diagnosticsEl.innerHTML = lines.map((l) => `<div>${l}</div>`).join('') +
            `<div>Storage free: ${freeKB.toFixed(0)} KB</div>`
        }
      }).catch(() => {})
    } else {
      diagnosticsEl.innerHTML = lines.map((l) => `<div>${l}</div>`).join('')
    }
  }
  function startDiagnostics() {
    stopDiagnostics()
    updateDiagnostics()
    diagTimer = setInterval(updateDiagnostics, 1000)
  }
  function stopDiagnostics() {
    if (diagTimer) {
      clearInterval(diagTimer)
      diagTimer = null
    }
  }

  // ---------- 开场动画壁纸:4 个阶段各自上传/预览/清除(IndexedDB,上传即生效) ----------
  const WALLPAPER_STAGES = [
    { key: 'ascii', label: 'ASCII 标题' },
    { key: 'falling', label: '下落文字' },
    { key: 'msg1', label: '群星文案' },
    { key: 'msg2', label: '终局文案' },
  ]
  const wallpaperRoot = document.getElementById('settings-wallpapers')
  const wallpaperKey = (k) => `intro-bg:${k}`

  function renderWallpapers() {
    if (!wallpaperRoot) return
    wallpaperRoot.innerHTML = ''
    WALLPAPER_STAGES.forEach(({ key, label }) => {
      const row = document.createElement('div')
      row.className = 'settings-wallpaper-row'

      const name = document.createElement('span')
      name.className = 'settings-wallpaper-name'
      name.textContent = label
      row.appendChild(name)

      const preview = document.createElement('div')
      preview.className = 'settings-wallpaper-preview'
      row.appendChild(preview)

      // 已有壁纸回显(图片用 img,动态视频用 video)
      idbGet(wallpaperKey(key)).then((dataUrl) => {
        if (!dataUrl || !preview.isConnected) return
        if (dataUrl.startsWith('data:video/')) {
          const v = document.createElement('video')
          v.src = dataUrl
          v.muted = true
          v.loop = true
          v.playsInline = true
          preview.replaceChildren(v)
        } else {
          const img = document.createElement('img')
          img.src = dataUrl
          img.alt = label
          preview.replaceChildren(img)
        }
      }).catch(() => {})

      const fileLabel = document.createElement('label')
      fileLabel.className = 'settings-file'
      const fileInput = document.createElement('input')
      fileInput.type = 'file'
      fileInput.accept = 'image/*,video/mp4,video/webm'
      fileInput.addEventListener('change', async () => {
        const file = fileInput.files?.[0]
        if (!file) return
        try {
          if (file.type.startsWith('video/')) {
            // 动态壁纸:≤10MB 原样存储(浏览器原生解码,不压缩)
            if (file.size > 10 * 1024 * 1024) throw new Error('视频需 ≤10MB')
            const dataUrl = await new Promise((res, rej) => {
              const r = new FileReader()
              r.onload = () => res(r.result)
              r.onerror = () => rej(new Error('FileReader error'))
              r.readAsDataURL(file)
            })
            await idbPut(wallpaperKey(key), dataUrl)
            const v = document.createElement('video')
            v.src = dataUrl
            v.muted = true
            v.loop = true
            v.playsInline = true
            preview.replaceChildren(v)
            saveHint.textContent = `${label} 动态壁纸已上传,刷新页面生效`
          } else {
            // 壁纸压缩:1920px 上限(全屏清晰),质量 0.82
            const { dataUrl } = await compressImage(file, 1920, 0.82)
            await idbPut(wallpaperKey(key), dataUrl)
            const img = document.createElement('img')
            img.src = dataUrl
            img.alt = label
            preview.replaceChildren(img)
            saveHint.textContent = `${label} 壁纸已上传,刷新页面生效`
          }
          saveHint.style.color = ''
        } catch (e) {
          saveHint.textContent = `${label} 壁纸上传失败:${e.message}`
          saveHint.style.color = '#e56'
        }
        fileInput.value = ''
      })
      fileLabel.appendChild(fileInput)
      const btn = document.createElement('span')
      btn.className = 'settings-file-label'
      btn.textContent = 'Upload'
      fileLabel.appendChild(btn)
      row.appendChild(fileLabel)

      // 清除按钮:删除该阶段壁纸,还原为 config 配置
      const clearBtn = document.createElement('button')
      clearBtn.className = 'settings-wallpaper-clear'
      clearBtn.type = 'button'
      clearBtn.textContent = 'Reset'
      clearBtn.addEventListener('click', async () => {
        await idbDelete(wallpaperKey(key)).catch(() => {})
        preview.replaceChildren()
        saveHint.textContent = `${label} 壁纸已还原为默认`
        saveHint.style.color = ''
      })
      row.appendChild(clearBtn)

      wallpaperRoot.appendChild(row)
    })
  }
  renderWallpapers()

  // ---------- GIF 游走装饰:最多 2 张,独立上传/尺寸滑块/清除(IndexedDB) ----------
  const gifRoot = document.getElementById('settings-gifs')
  const gifKey = (i) => `gif:${i}`
  const GIF_BASE_WIDTH = 160  // 尺寸基准宽(px)

  function renderGifs() {
    if (!gifRoot) return
    gifRoot.innerHTML = ''
    for (let i = 1; i <= 2; i++) {
      const row = document.createElement('div')
      row.className = 'settings-gif-row'

      const name = document.createElement('span')
      name.className = 'settings-wallpaper-name'
      name.textContent = `GIF ${i}`
      row.appendChild(name)

      const preview = document.createElement('img')
      preview.className = 'settings-gif-preview'
      preview.alt = `GIF ${i}`
      row.appendChild(preview)

      const fileLabel = document.createElement('label')
      fileLabel.className = 'settings-file'
      const fileInput = document.createElement('input')
      fileInput.type = 'file'
      fileInput.accept = 'image/gif'
      fileInput.addEventListener('change', async () => {
        const file = fileInput.files?.[0]
        if (!file) return
        if (!/^image\/gif$/i.test(file.type)) {
          saveHint.textContent = `GIF ${i}:仅支持 GIF 格式`
          saveHint.style.color = '#e56'
          fileInput.value = ''
          return
        }
        if (file.size > 5 * 1024 * 1024) {
          saveHint.textContent = `GIF ${i}:超过 5MB 限制`
          saveHint.style.color = '#e56'
          fileInput.value = ''
          return
        }
        try {
          // GIF 原样存 dataURL(动画不可压缩)
          const dataUrl = await new Promise((res, rej) => {
            const r = new FileReader()
            r.onload = () => res(r.result)
            r.onerror = () => rej(new Error('FileReader error'))
            r.readAsDataURL(file)
          })
          const cur = await idbGet(gifKey(i)).catch(() => null)
          await idbPut(gifKey(i), { dataUrl, size: cur?.size || 100 })
          preview.src = dataUrl
          sizeInput.value = cur?.size || 100
          saveHint.textContent = `GIF ${i} 已上传,进入 Visualize 模式生效`
          saveHint.style.color = ''
        } catch (e) {
          saveHint.textContent = `GIF ${i} 上传失败:${e.message}`
          saveHint.style.color = '#e56'
        }
        fileInput.value = ''
      })
      fileLabel.appendChild(fileInput)
      const btn = document.createElement('span')
      btn.className = 'settings-file-label'
      btn.textContent = 'Upload'
      fileLabel.appendChild(btn)
      row.appendChild(fileLabel)

      // 尺寸滑块(50-200%)
      const sizeInput = document.createElement('input')
      sizeInput.type = 'range'
      sizeInput.min = 50
      sizeInput.max = 200
      sizeInput.step = 5
      sizeInput.value = 100
      sizeInput.className = 'settings-gif-size'
      sizeInput.title = '尺寸 50%-200%'
      sizeInput.addEventListener('input', async () => {
        const cur = await idbGet(gifKey(i)).catch(() => null)
        if (!cur) return
        await idbPut(gifKey(i), { dataUrl: cur.dataUrl, size: +sizeInput.value })
        saveHint.textContent = `GIF ${i} 尺寸 ${sizeInput.value}%`
        saveHint.style.color = ''
      })
      row.appendChild(sizeInput)
      const sizeLabel = document.createElement('span')
      sizeLabel.className = 'settings-gif-size-label'
      sizeLabel.textContent = '100%'
      sizeInput.addEventListener('input', () => { sizeLabel.textContent = `${sizeInput.value}%` })
      row.appendChild(sizeLabel)

      // 清除按钮
      const clearBtn = document.createElement('button')
      clearBtn.className = 'settings-wallpaper-clear'
      clearBtn.type = 'button'
      clearBtn.textContent = 'Reset'
      clearBtn.addEventListener('click', async () => {
        await idbDelete(gifKey(i)).catch(() => {})
        preview.removeAttribute('src')
        sizeInput.value = 100
        sizeLabel.textContent = '100%'
        saveHint.textContent = `GIF ${i} 已清除`
        saveHint.style.color = ''
      })
      row.appendChild(clearBtn)

      // 已有数据回显
      idbGet(gifKey(i)).then((cfg) => {
        if (cfg?.dataUrl && preview.isConnected) {
          preview.src = cfg.dataUrl
          sizeInput.value = cfg.size || 100
          sizeLabel.textContent = `${cfg.size || 100}%`
        }
      }).catch(() => {})

      gifRoot.appendChild(row)
    }
  }
  renderGifs()

  // ---------- 配置导入导出 ----------
  settingsExport.addEventListener('click', async () => {
    try {
      // 解析 idb:// 引用为 dataURL 内嵌,导出文件可完整还原
      const images = []
      for (const src of state.config.images) {
        if (isIdbRef(src)) {
          images.push((await idbGet(src.slice('idb://'.length)).catch(() => null)) || src)
        } else {
          images.push(src)
        }
      }
      const data = JSON.stringify({ ...state.config, images }, null, 2)
      const blob = new Blob([data], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'curve-gallery-config.json'
      a.click()
      URL.revokeObjectURL(url)
      saveHint.textContent = '配置已导出'
    } catch (e) {
      console.warn('Export failed:', e)
      saveHint.textContent = '导出失败'
    }
  })

  settingsImport.addEventListener('change', async () => {
    const file = settingsImport.files?.[0]
    settingsImport.value = ''
    if (!file) return
    try {
      const text = await file.text()
      const cfg = JSON.parse(text)
      if (typeof cfg.title !== 'string' || !Array.isArray(cfg.images)) {
        throw new Error('invalid config')
      }
      // 导入的 dataURL 转入 IndexedDB 存储(引用 idb://),减小 localStorage 占用
      const images = []
      for (const src of cfg.images) {
        if (typeof src === 'string' && src.startsWith('data:')) {
          const id = `photo-${Date.now()}-${images.length}`
          try {
            await idbPut(id, src)
            images.push(`idb://${id}`)
          } catch (e) {
            images.push(src)
          }
        } else {
          images.push(src)
        }
      }
      state.config.title = cfg.title || DEFAULT_CONFIG.title
      state.config.subtitle = typeof cfg.subtitle === 'string' ? cfg.subtitle : DEFAULT_CONFIG.subtitle
      state.config.images = images.length > 0 ? images : DEFAULT_CONFIG.images.slice()
      if (saveConfig(state)) {
        applyBranding(state)
        await applyImages(state)
        saveHint.textContent = '配置已导入'
      }
      renderThumbs()
    } catch (e) {
      console.warn('Import failed:', e)
      saveHint.textContent = '导入失败:文件格式无效'
    }
  })

  settingsBtn.addEventListener('click', openPanel)
  settingsOverlay.addEventListener('click', closePanel)

  // ---------- 画质档位:high | balanced | smooth ----------
  function syncQualityUI() {
    qualityInputs.forEach((r) => {
      r.checked = r.value === state.quality
    })
  }
  qualityInputs.forEach((r) => {
    r.addEventListener('change', () => {
      if (!r.checked) return
      state.quality = r.value
      applyQuality(state)
      try {
        localStorage.setItem('curve-gallery-quality', state.quality)
      } catch (e) { /* ignore */ }
      saveHint.textContent =
        `Quality switched to ${r.value} (particle count applies on next load)`
    })
  })

  settingsImages.addEventListener('change', async () => {
    const files = Array.from(settingsImages.files || [])
    if (files.length === 0) return
    saveHint.textContent = '正在压缩图片…'
    try {
      const compressed = await Promise.all(files.map((f) => compressImage(f)))
      // 每个新上传批次从槽位 0 开始依次覆盖（第1张→位置0，第2张→位置1……）
      // 图片 dataURL 优先存 IndexedDB(容量 GB 级),引用为 idb://<id>;
      // IndexedDB 不可用时回退为 dataURL 直接进配置(localStorage)
      for (let i = 0; i < compressed.length; i++) {
        const { dataUrl, mime } = compressed[i]
        if (mime !== 'image/webp') hadPngFallback = true
        const id = `photo-${Date.now()}-${i}`
        try {
          await idbPut(id, dataUrl)
          pendingSlots[i] = `idb://${id}`
        } catch (e) {
          pendingSlots[i] = dataUrl
        }
      }
      // 配额预警:估算本次上传体积(IndexedDB 场景下仅为提示性)
      const totalMB = compressed.reduce((a, c) => a + c.dataUrl.length, 0) / (1024 * 1024)
      if (totalMB > 5) {
        saveHint.textContent = `本次上传约 ${totalMB.toFixed(1)} MB(已存入本地图库)`
      } else {
        saveHint.textContent = ''
      }
      renderThumbs()
    } catch (e) {
      console.warn('Image compression failed:', e)
      saveHint.textContent = '部分图片读取失败，请重试'
    }
  })

  settingsSave.addEventListener('click', async () => {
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
    if (hasPending) await applyImages(state)
    closePanel()
  })

  settingsReset.addEventListener('click', async () => {
    // 清空 IndexedDB 图片库 + localStorage 配置,恢复默认
    try { await idbClear() } catch (e) { /* ignore */ }
    try { localStorage.removeItem(STORAGE_KEY) } catch (e) { /* ignore */ }
    state.config.title = DEFAULT_CONFIG.title
    state.config.subtitle = DEFAULT_CONFIG.subtitle
    state.config.images = DEFAULT_CONFIG.images.slice()
    saveConfig(state)
    applyBranding(state)
    await applyImages(state)
    closePanel()
  })
}
