// MP3↔MP4 联动彩蛋:Visualize 内,播放器播放组合 MP3 超阈值(EASTER_TRIGGER_SECONDS)→ 全屏播放对应 MP4。
// 彩蛋激活时 MP3 暂停,MP4 播放完(或用户 × 取消)后 MP3 从暂停点续播。
// 组合 2(左中右):左→中→右 依次串联播放,左/中播完停留画面,右播完三视频同时消失。
// MP4 只自动播放一次、无 controls(不可拖动/重播);重新播放组合 MP3 才再次触发。

import { EASTER_EGGS, EASTER_TRIGGER_SECONDS } from '../config.js'

let stateRef = null
let audio = null          // 播放器 audio 元素
let active = false        // 彩蛋激活中(拦截重复触发与播放器操作)
let activeEgg = null      // 当前组合
let pausePoint = 0        // MP3 暂停点
let overlayEl = null
let closeBtn = null
let videos = []           // 当前组合的 video 元素
let playingIndex = -1     // 正在播放的视频索引(-1 = 无)
let titleWatch = ''       // 触发时的曲目标题(用于重新触发判定)
let triggeredTitle = ''   // 本播放会话已触发过的曲目(切歌才重置,防续播死循环)
let eggList = null        // 完整组合列表(显式 + 自动),启动时一次性解析
let preloadVideos = []    // 当前组合预加载的 video 元素(触发时复用,零等待)
let preloadedEggKey = ''  // 已预加载的组合 match(切歌重置)

// 预加载组合 MP4:命中组合曲目即提前拉取,触发时已缓冲 → 播放不卡顿。
// 视频必须挂载 DOM 才会加载,用 offscreen 隐藏层承载;触发时移入 overlay 复用。
export function preloadEggVideos(egg) {
  if (!egg || !egg.videos?.length) return
  if (preloadedEggKey === egg.match) return
  releasePreloads()
  preloadedEggKey = egg.match
  preloadVideos = egg.videos.map((src) => {
    const v = document.createElement('video')
    v.className = 'easter-preload'
    v.preload = 'auto'
    v.muted = true          // 预加载不发声(触发时恢复)
    v.playsInline = true
    v.src = src
    document.body.appendChild(v)
    return v
  })
}

// 释放预加载视频(暂停 + 清空 src,释放解码资源)
function releasePreloads() {
  preloadVideos.forEach((v) => {
    v.pause()
    v.removeAttribute('src')
    v.load()
    v.remove()
  })
  preloadVideos = []
}

// 组合列表 = config 显式 EASTER_EGGS + videos/manifest 自动组合。
// 自动组合约定:public/videos/ 中文件名形如「关键词-任意名.mp4」(第一个 - 前为关键词)的
// 视频自动成组——播放器播放标题含该关键词的 MP3 超阈值即触发;无 - 的文件不自动成组。
// match 与显式重复时合并 videos(显式在前),保留显式 layout;多视频自动组合默认左中右串联。
async function loadEggList() {
  if (eggList) return eggList
  const list = EASTER_EGGS.map((e) => ({ ...e, videos: [...e.videos] }))
  try {
    const res = await fetch('videos/manifest.json')
    if (!res.ok) throw new Error('no manifest')
    const manifest = await res.json()
    if (!Array.isArray(manifest)) throw new Error('bad manifest')
    const auto = new Map()
    for (const { file } of manifest) {
      const m = /^(.+)-.+?\.mp4$/i.exec(file || '')
      if (!m) continue
      const key = m[1].trim()
      if (!key) continue
      if (!auto.has(key)) auto.set(key, [])
      auto.get(key).push(`videos/${file}`)
    }
    for (const [key, vids] of auto) {
      const existing = list.find((e) => e.match === key)
      if (existing) {
        existing.videos.push(...vids)
      } else {
        list.push({ match: key, videos: vids, layout: vids.length > 1 ? 'lcr' : undefined })
      }
    }
  } catch (e) { /* manifest 缺失,仅显式组合 */ }
  eggList = list
  return eggList
}

export function initEasterEgg(state) {
  stateRef = state
  audio = document.querySelector('#music-player-root audio')
  if (!audio) return
  // 预加载组合列表(含自动组合);加载完成前 timeupdate 回退显式组合
  loadEggList()
  // 检测:组合曲目连续播放超阈值且 Visualize 激活 → 触发
  audio.addEventListener('timeupdate', () => {
    if (active || !stateRef.visualizerMode) return
    const title = audio.dataset.title || ''
    if (!title) return
    if (title === triggeredTitle) return   // 本播放会话已触发过(防续播死循环)
    const list = eggList || EASTER_EGGS
    const egg = list.find((e) => title.includes(e.match))
    if (!egg) return
    // 命中组合曲目:提前预加载该组合 MP4(触发时零等待);未达阈值不触发
    preloadEggVideos(egg)
    if (audio.currentTime >= EASTER_TRIGGER_SECONDS) {
      trigger(egg, title)
    }
  })
}

// 播放器切歌时重置(切歌后重新播放组合曲目可再次触发;同曲续播不触发)
export function onPlayerTrackChange(title) {
  titleWatch = title
  triggeredTitle = ''
  // 切歌:释放旧组合的预加载视频,新组合重新预加载
  preloadedEggKey = ''
  releasePreloads()
}

// 彩蛋激活中拦截播放器操作(仅 × 可退出)
export function isEasterActive() {
  return active
}

function trigger(egg, title) {
  if (active) return
  active = true
  activeEgg = egg
  titleWatch = title
  triggeredTitle = title
  pausePoint = audio.currentTime
  audio.pause()
  buildOverlay(egg)
}

function buildOverlay(egg) {
  overlayEl = document.createElement('div')
  overlayEl.className = 'easter-overlay'

  // 关闭按钮(取消观看 → 视频消失 + MP3 续播)
  closeBtn = document.createElement('button')
  closeBtn.className = 'easter-close'
  closeBtn.type = 'button'
  closeBtn.textContent = '×'
  closeBtn.addEventListener('click', cancel)
  overlayEl.appendChild(closeBtn)

  const isLcr = egg.layout === 'lcr'
  videos = egg.videos.map((src, i) => {
    // 优先复用预加载的视频(已缓冲,立即播放);未预加载(直接触发)则新建
    const fileName = src.split('/').pop()
    const ci = preloadVideos.findIndex((v) => v.src.endsWith(fileName))
    let video = null
    if (ci >= 0) {
      video = preloadVideos.splice(ci, 1)[0]
      video.classList.remove('easter-preload')
      video.muted = false   // 恢复声音(彩蛋播放时 MP3 已暂停,无双音源)
    } else {
      video = document.createElement('video')
      video.src = src
      video.muted = false
      video.playsInline = true
    }
    // 无 controls:不可拖动进度、不可手动重播(只自动播放一次)
    video.addEventListener('ended', () => onVideoEnded(i))
    video.addEventListener('error', () => onVideoError(i))
    if (isLcr) {
      video.className = 'easter-video easter-video-lcr'
      // 左中右:依次出现(非当前视频隐藏,播完停留)
      video.style.display = 'none'
      video.setAttribute('data-slot', ['left', 'center', 'right'][i])
    } else {
      video.className = 'easter-video'
    }
    overlayEl.appendChild(video)
    return video
  })

  document.body.appendChild(overlayEl)

  if (isLcr) {
    // 组合 2:左 → 中 → 右 串联
    playingIndex = 0
    showAndPlay(0)
  } else {
    playingIndex = 0
    videos[0].play().catch(() => cancel())
  }
}

function showAndPlay(i) {
  if (i >= videos.length) return
  videos[i].style.display = 'block'
  videos[i].play().catch(() => onVideoError(i))
}

function onVideoEnded(i) {
  const isLcr = activeEgg?.layout === 'lcr'
  if (!isLcr) {
    // 单视频:播完 → 全部消失 → MP3 续播
    finish()
    return
  }
  if (i === videos.length - 1) {
    // 右视频播完 → 三视频同时消失 → MP3 续播
    finish()
  } else {
    // 左/中播完:停留画面,继续播下一个(串联)
    showAndPlay(i + 1)
  }
}

function onVideoError(i) {
  // 视频加载失败:跳过该视频继续;全部失败则取消彩蛋
  if (activeEgg?.layout === 'lcr') {
    if (i === videos.length - 1) finish()
    else showAndPlay(i + 1)
  } else {
    finish()
  }
}

function finish() {
  if (!active) return
  cleanup()
  // MP3 从暂停点续播
  audio.currentTime = pausePoint
  audio.play().catch(() => {})
}

// 用户取消观看:随时关闭 → 视频消失 + MP3 续播
function cancel() {
  if (!active) return
  cleanup()
  audio.currentTime = pausePoint
  audio.play().catch(() => {})
}

function cleanup() {
  active = false
  activeEgg = null
  playingIndex = -1
  videos.forEach((v) => {
    v.pause()
    v.removeAttribute('src')
    v.load()
  })
  videos = []
  releasePreloads()   // 释放残留预加载(彩蛋结束/取消)
  if (overlayEl) {
    overlayEl.remove()
    overlayEl = null
  }
  closeBtn = null
}
