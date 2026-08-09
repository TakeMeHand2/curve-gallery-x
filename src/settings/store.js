// 用户自定义配置的读写（localStorage 持久化）
import { DEFAULT_CONFIG, STORAGE_KEY } from '../config.js'

export function loadConfig() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null')
    if (saved && typeof saved.title === 'string') {
      return {
        title: saved.title || DEFAULT_CONFIG.title,
        subtitle: saved.subtitle || DEFAULT_CONFIG.subtitle,
        images: Array.isArray(saved.images) && saved.images.length > 0
          // 兼容旧版本保存的绝对路径（/img/… → img/…），保证 file:// 下仍可加载
          ? saved.images.map((p) =>
              typeof p === 'string' && p.startsWith('/img/') ? p.slice(1) : p
            )
          : DEFAULT_CONFIG.images.slice(),
      }
    }
  } catch (e) {
    console.warn('Failed to read custom config:', e)
  }
  return {
    title: DEFAULT_CONFIG.title,
    subtitle: DEFAULT_CONFIG.subtitle,
    images: DEFAULT_CONFIG.images.slice(),
  }
}

// 返回 true 表示保存成功；false 表示失败（多为 localStorage 超配额），调用方可展示提示
export function saveConfig(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.config))
    return true
  } catch (e) {
    console.warn('Custom config too large to save (try fewer images):', e)
    // 保存失败时在面板内展示提示，由调用方决定是否补充更详细的文案
    const hint = document.getElementById('settings-save-hint')
    if (hint) hint.textContent = '保存失败：存储空间不足，请减少图片数量后重试'
    return false
  }
}
