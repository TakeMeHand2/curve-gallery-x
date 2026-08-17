// 二次元音乐播放器:Visualize 按钮下方,独立 audio 播放内置 15 首 + 本地上传 MP3
// 播放中每 1s 静音探针检测屏幕捕获的外部音乐,检测到即自动暂停播放器。
// 内置曲目:public/music/(MUSIC_LIBRARY);上传曲目:IndexedDB `music:uploaded`。

import { MUSIC_LIBRARY } from '../config.js'
import { idbGet, idbPut } from '../settings/idb.js'
import { onPlayerTrackChange, isEasterActive } from './easter-egg.js'

const UPLOAD_KEY = 'music:uploaded'
const STATE_KEY = 'music-player-state'
const EXTERNAL_THRESHOLD = 6   // 探针能量阈值(外部音乐检测)

let root = null
let audio = null
let prefetchEl = null  // 下一首预加载器(隐藏 audio,提前拉取下一首)
let listEl = null
let titleEl = null
let timeEl = null
let progressEl = null
let playBtn = null
let prevBtn = null
let nextBtn = null
let listBtn = null
let uploadInput = null
let listPanel = null
let probeTimer = null

// 播放列表 = 内置 + 上传曲目;当前项
// 内置曲目优先读取 public/music/manifest.json(由 scripts/gen-music-manifest.mjs 自动生成,
// 用户往 public/music/ 放新 MP3 即自动收录);manifest 缺失时回退 MUSIC_LIBRARY 配置。
let playlist = []
let current = -1
let externalPaused = false // 是否因检测到外部音乐而暂停(避免反复检测)

function trackTitle(t) {
  return `${t.title}${t.uploaded ? ' (上传)' : ''}`
}

export function initMusicPlayer(state) {
  root = document.getElementById('music-player-root')
  if (!root) return

  // ---- 结构 ----
  audio = document.createElement('audio')
  // 预加载策略:auto 让浏览器尽早拉取当前曲目;配合 prefetchNext 预加载下一首
  audio.preload = 'auto'
  root.appendChild(audio)

  // 下一首预加载器(切歌零缓冲):隐藏 audio 提前拉取下一首,浏览器 HTTP 缓存命中后立即播放
  prefetchEl = document.createElement('audio')
  prefetchEl.preload = 'auto'
  prefetchEl.style.display = 'none'
  root.appendChild(prefetchEl)

  const panel = document.createElement('div')
  panel.className = 'music-player'

  // 头部:曲名 + 折叠
  const header = document.createElement('div')
  header.className = 'music-player-header'
  titleEl = document.createElement('div')
  titleEl.className = 'music-player-title'
  titleEl.textContent = '♫ 圣咏点唱机'
  header.appendChild(titleEl)
  const foldBtn = document.createElement('button')
  foldBtn.className = 'music-player-fold'
  foldBtn.type = 'button'
  foldBtn.textContent = '—'
  foldBtn.title = '折叠/展开'
  foldBtn.addEventListener('click', () => {
    panel.classList.toggle('collapsed')
    foldBtn.textContent = panel.classList.contains('collapsed') ? '+' : '—'
  })
  header.appendChild(foldBtn)
  panel.appendChild(header)

  // 进度条 + 时间
  const progressWrap = document.createElement('div')
  progressWrap.className = 'music-player-progress-wrap'
  progressEl = document.createElement('div')
  progressEl.className = 'music-player-progress'
  progressEl.addEventListener('click', (e) => {
    if (!audio.duration) return
    const rect = progressEl.getBoundingClientRect()
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width))
    audio.currentTime = ratio * audio.duration
  })
  progressWrap.appendChild(progressEl)
  timeEl = document.createElement('div')
  timeEl.className = 'music-player-time'
  timeEl.textContent = '00:00 / 00:00'
  progressWrap.appendChild(timeEl)
  panel.appendChild(progressWrap)

  // 控制行
  const controls = document.createElement('div')
  controls.className = 'music-player-controls'
  prevBtn = document.createElement('button')
  prevBtn.type = 'button'
  prevBtn.className = 'music-player-btn'
  prevBtn.textContent = '⏮'
  prevBtn.title = '上一首'
  prevBtn.addEventListener('click', () => { if (isEasterActive()) return; if (current > 0) playIndex(current - 1) })
  controls.appendChild(prevBtn)

  playBtn = document.createElement('button')
  playBtn.type = 'button'
  playBtn.className = 'music-player-btn music-player-play'
  playBtn.textContent = '▶'
  playBtn.title = '播放/暂停'
  playBtn.addEventListener('click', togglePlay)
  controls.appendChild(playBtn)

  nextBtn = document.createElement('button')
  nextBtn.type = 'button'
  nextBtn.className = 'music-player-btn'
  nextBtn.textContent = '⏭'
  nextBtn.title = '下一首'
  nextBtn.addEventListener('click', () => { if (isEasterActive()) return; if (current < playlist.length - 1) playIndex(current + 1) })
  controls.appendChild(nextBtn)

  listBtn = document.createElement('button')
  listBtn.type = 'button'
  listBtn.className = 'music-player-btn'
  listBtn.textContent = '☰'
  listBtn.title = '播放列表'
  listBtn.addEventListener('click', () => {
    listPanel.classList.toggle('open')
    renderList()
  })
  controls.appendChild(listBtn)

  const uploadLabel = document.createElement('label')
  uploadLabel.className = 'music-player-upload'
  uploadInput = document.createElement('input')
  uploadInput.type = 'file'
  uploadInput.accept = 'audio/mpeg'
  uploadInput.addEventListener('change', handleUpload)
  uploadLabel.appendChild(uploadInput)
  const uploadSpan = document.createElement('span')
  uploadSpan.textContent = '上传'
  uploadLabel.appendChild(uploadSpan)
  controls.appendChild(uploadLabel)

  panel.appendChild(controls)

  // 播放列表弹层
  listPanel = document.createElement('div')
  listPanel.className = 'music-player-list'
  panel.appendChild(listPanel)

  root.appendChild(panel)

  // ---- 音频事件 ----
  audio.addEventListener('timeupdate', updateProgress)
  audio.addEventListener('ended', () => { if (current < playlist.length - 1) playIndex(current + 1) })
  audio.addEventListener('play', () => { playBtn.textContent = '⏸'; startProbe(state) })
  audio.addEventListener('pause', () => { playBtn.textContent = '▶'; stopProbe() })

  // ---- 初始化播放列表与续播 ----
  loadPlaylist().then(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STATE_KEY) || 'null')
      if (saved && saved.index >= 0 && saved.index < playlist.length) {
        current = saved.index
        audio.src = playlist[current].src
        if (saved.time) audio.currentTime = saved.time
        const t = trackTitle(playlist[current])
        audio.dataset.title = t
        titleEl.textContent = t
        onPlayerTrackChange(t)
        prefetchNext()   // 续播时也预加载下一首
      } else {
        playIndex(0, false)
      }
    } catch (e) { playIndex(0, false) }
  })
}

// 播放列表:内置(manifest 自动收录,回退配置)+ 上传
async function loadPlaylist() {
  let builtin = MUSIC_LIBRARY.map((t) => ({ ...t, src: `music/${t.file}`, uploaded: false }))
  try {
    const res = await fetch('music/manifest.json')
    if (res.ok) {
      const manifest = await res.json()
      if (Array.isArray(manifest) && manifest.length) {
        builtin = manifest.map((t) => ({
          title: t.title,
          file: t.file,
          src: `music/${t.file}`,
          uploaded: false,
        }))
      }
    }
  } catch (e) { /* manifest 缺失,回退 MUSIC_LIBRARY */ }
  const uploaded = await idbGet(UPLOAD_KEY).catch(() => null)
  playlist = uploaded?.dataUrl
    ? [...builtin, { title: uploaded.title || '上传曲目', src: uploaded.dataUrl, uploaded: true }]
    : builtin
}

async function handleUpload() {
  const file = uploadInput.files?.[0]
  uploadInput.value = ''
  if (!file) return
  if (!/^audio\/mpeg$/i.test(file.type) && !file.name.toLowerCase().endsWith('.mp3')) return
  if (file.size > 15 * 1024 * 1024) return
  try {
    const dataUrl = await new Promise((res, rej) => {
      const r = new FileReader()
      r.onload = () => res(r.result)
      r.onerror = () => rej(new Error('FileReader error'))
      r.readAsDataURL(file)
    })
    const title = file.name.replace(/\.mp3$/i, '')
    await idbPut(UPLOAD_KEY, { title, dataUrl })
    await loadPlaylist()
    playIndex(playlist.length - 1)
    renderList()
  } catch (e) { /* ignore */ }
}

function playIndex(i, autoplay = true) {
  if (i < 0 || i >= playlist.length) return
  current = i
  audio.src = playlist[i].src
  const title = trackTitle(playlist[i])
  audio.dataset.title = title          // 彩蛋检测:曲目标题(含组合关键词)
  titleEl.textContent = title
  onPlayerTrackChange(title)           // 彩蛋计时重置
  renderList()
  if (autoplay) audio.play().catch(() => {})
  // 预加载下一首:切歌/自动连播时浏览器已缓存,播放无缓冲延迟
  prefetchNext()
  // 持久化
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify({ index: i, time: 0 }))
  } catch (e) { /* ignore */ }
}

// 预加载下一首(仅内置/相对路径曲目;上传 dataURL 无需预取)
function prefetchNext() {
  if (!prefetchEl) return
  const next = playlist[current + 1]
  if (!next || next.uploaded) return
  prefetchEl.src = next.src
  prefetchEl.load()
}

function togglePlay() {
  if (isEasterActive()) return   // 彩蛋激活中拦截播放器操作(仅 × 可退出)
  if (current < 0) playIndex(0)
  else if (audio.paused) audio.play().catch(() => {})
  else audio.pause()
}

function updateProgress() {
  if (!audio.duration) return
  const ratio = audio.currentTime / audio.duration
  progressEl.style.setProperty('--p', `${ratio * 100}%`)
  const fmt = (s) => {
    const m = Math.floor(s / 60), ss = Math.floor(s % 60)
    return `${String(m).padStart(2, '0')}:${String(ss).padStart(2, '0')}`
  }
  timeEl.textContent = `${fmt(audio.currentTime)} / ${fmt(audio.duration)}`
  // 进度持久化(节流:每 3s 或结束时)
  if (Math.floor(audio.currentTime) % 3 === 0) {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify({ index: current, time: audio.currentTime }))
    } catch (e) { /* ignore */ }
  }
}

function renderList() {
  if (!listPanel) return
  listPanel.innerHTML = ''
  playlist.forEach((t, i) => {
    const item = document.createElement('div')
    item.className = `music-player-list-item${i === current ? ' active' : ''}`
    item.textContent = `${i + 1}. ${trackTitle(t)}`
    item.addEventListener('click', () => playIndex(i))
    listPanel.appendChild(item)
  })
}

// ---- 外部音乐检测:播放中每 1s 静音探针 ----
// 探针:audio 临时静音 0.3s,若屏幕捕获(Visualize analyser)仍有能量 → 外部设备在播放音乐 → 暂停播放器
function startProbe(state) {
  stopProbe()
  externalPaused = false
  probeTimer = setInterval(() => {
    if (audio.paused) return
    // 仅屏幕捕获源才检测外部音乐:麦克风捕获的是环境/回声、合成音轨是自身输出,
    // 均不判定为"外部设备正在播放音乐"(修复未共享屏幕时误暂停)
    if (state.audio.sourceType !== 'screen') return
    const an = state.audio?.analyser
    if (!an) return
    const freq = state.audio.frequencyData
    if (!freq || freq.length === 0) return
    audio.muted = true
    setTimeout(() => {
      let sum = 0
      for (let i = 0; i < freq.length; i += 8) sum += freq[i]
      const avg = sum / (freq.length / 8)
      audio.muted = false
      if (avg > EXTERNAL_THRESHOLD) {
        audio.pause()
        externalPaused = true
        titleEl.textContent = '♪ 检测到系统音乐,播放器已暂停'
        setTimeout(() => {
          if (current >= 0 && current < playlist.length) titleEl.textContent = trackTitle(playlist[current])
        }, 1800)
      }
    }, 300)
  }, 1000)
}

function stopProbe() {
  if (probeTimer) {
    clearInterval(probeTimer)
    probeTimer = null
  }
  if (audio) audio.muted = false
}
