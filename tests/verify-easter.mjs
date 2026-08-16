// MP3↔MP4 彩蛋验证:触发/暂停/组合2串联/取消/拦截
// 用法：node tests/verify-easter.mjs
import { chromium } from 'playwright'
import { existsSync } from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const BASE_URL = 'http://localhost:5173/'
const EDGE_CANDIDATES = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
]
const executablePath = EDGE_CANDIDATES.find(existsSync)
const wait = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ executablePath, headless: true })
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message.slice(0, 200)))
  page.on('console', m => { if (m.type() === 'error' && !/WebGL|GPU|swiftshader|video/i.test(m.text())) errors.push('CONSOLE: ' + m.text().slice(0, 150)) })

  await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' })
  await wait(3000)
  await page.evaluate(() => document.querySelectorAll('.intro').forEach(el => el.remove()))
  await wait(500)

  let allPass = true
  const report = (name, ok, detail) => {
    allPass = allPass && ok
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`)
  }

  // ---- 1. 触发:组合1(牢大) 单视频 ----
  const s1 = await page.evaluate(async () => {
    const modUrl = p => performance.getEntriesByType('resource').map(e => e.name).find(n => n.includes(p))
    const { state } = await import(modUrl('/src/core/state.js'))
    const audio = document.querySelector('#music-player-root audio')
    audio.dataset.title = '《牢大の小曲》seeyouagain二倍速'
    audio.currentTime = 4
    state.visualizerMode = true
    audio.dispatchEvent(new Event('timeupdate'))
    await new Promise(r => setTimeout(r, 400))
    const overlay = document.querySelector('.easter-overlay')
    const vids = overlay ? [...overlay.querySelectorAll('video')] : []
    // 视频 play 在 headless 可能失败 → 彩蛋走 error 路径结束;此处只验证 overlay 创建与暂停
    return {
      overlay: !!overlay,
      videoCount: vids.length,
      audioPaused: audio.paused,
      noControls: vids.every(v => !v.controls),
    }
  })
  console.log('TRIGGER:', JSON.stringify(s1))
  report('触发:overlay 出现 + MP3 暂停 + 无 controls', s1.overlay && s1.videoCount === 1 && s1.audioPaused && s1.noControls, JSON.stringify(s1))

  // 模拟视频播放结束 → MP3 续播(直接操作内部状态:ended 事件)
  const s1b = await page.evaluate(async () => {
    const overlay = document.querySelector('.easter-overlay')
    if (!overlay) return { done: false }
    const vid = overlay.querySelector('video')
    vid.dispatchEvent(new Event('ended'))
    await new Promise(r => setTimeout(r, 300))
    const audio = document.querySelector('#music-player-root audio')
    return { overlayGone: !document.querySelector('.easter-overlay'), audioResumed: !audio.paused }
  })
  console.log('FINISH:', JSON.stringify(s1b))
  report('单视频播完 → overlay 消失 + MP3 续播', s1b.overlayGone && s1b.audioResumed, JSON.stringify(s1b))

  // ---- 2. 组合2(表白) 左中右串联 ----
  const s2 = await page.evaluate(async () => {
    const modUrl = p => performance.getEntriesByType('resource').map(e => e.name).find(n => n.includes(p))
    const { state } = await import(modUrl('/src/core/state.js'))
    const audio = document.querySelector('#music-player-root audio')
    audio.dataset.title = '表白 (电音remix版)'
    audio.currentTime = 5
    state.visualizerMode = true
    audio.dispatchEvent(new Event('timeupdate'))
    await new Promise(r => setTimeout(r, 400))
    const overlay = document.querySelector('.easter-overlay')
    const vids = overlay ? [...overlay.querySelectorAll('video')] : []
    // 左播放中(其余隐藏)
    const leftShown = vids[0]?.style.display === 'block'
    const othersHidden = vids.slice(1).every(v => v.style.display === 'none')
    // 左 ended → 中显示
    if (overlay) vids[0].dispatchEvent(new Event('ended'))
    await new Promise(r => setTimeout(r, 200))
    const centerShown = vids[1]?.style.display === 'block'
    const leftStayed = vids[0]?.style.display === 'block'
    // 中 ended → 右显示
    if (overlay) vids[1].dispatchEvent(new Event('ended'))
    await new Promise(r => setTimeout(r, 200))
    const rightShown = vids[2]?.style.display === 'block'
    // 右 ended → 全部消失 + 续播
    if (overlay) vids[2].dispatchEvent(new Event('ended'))
    await new Promise(r => setTimeout(r, 300))
    return {
      videoCount: vids.length,
      leftShown,
      othersHidden,
      centerShown,
      leftStayed,
      rightShown,
      overlayGone: !document.querySelector('.easter-overlay'),
      audioResumed: !audio.paused,
      slots: vids.map(v => v.getAttribute('data-slot')),
    }
  })
  console.log('LCR:', JSON.stringify(s2))
  report('组合2:三视频左中右 + 槽位', s2.videoCount === 3 && JSON.stringify(s2.slots) === JSON.stringify(['left', 'center', 'right']), JSON.stringify(s2))
  report('左先播其余隐藏', s2.leftShown && s2.othersHidden, JSON.stringify(s2))
  report('左播完停留 + 中开播', s2.leftStayed && s2.centerShown, JSON.stringify(s2))
  report('右播完三视频同时消失 + 续播', s2.rightShown && s2.overlayGone && s2.audioResumed, JSON.stringify(s2))

  // ---- 3. 取消观看(×) ----
  const s3 = await page.evaluate(async () => {
    const modUrl = p => performance.getEntriesByType('resource').map(e => e.name).find(n => n.includes(p))
    const { state } = await import(modUrl('/src/core/state.js'))
    const audio = document.querySelector('#music-player-root audio')
    audio.dataset.title = '下一站 Beyond This Station'
    audio.currentTime = 6
    state.visualizerMode = true
    audio.dispatchEvent(new Event('timeupdate'))
    await new Promise(r => setTimeout(r, 300))
    const close = document.querySelector('.easter-close')
    close?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await new Promise(r => setTimeout(r, 300))
    return {
      overlayGone: !document.querySelector('.easter-overlay'),
      audioResumed: !audio.paused,
    }
  })
  report('× 取消 → 消失 + 续播', s3.overlayGone && s3.audioResumed, JSON.stringify(s3))

  // ---- 4. 非组合曲目不触发 ----
  const s4 = await page.evaluate(async () => {
    const modUrl = p => performance.getEntriesByType('resource').map(e => e.name).find(n => n.includes(p))
    const { state } = await import(modUrl('/src/core/state.js'))
    const audio = document.querySelector('#music-player-root audio')
    audio.dataset.title = 'Moon Halo'
    audio.currentTime = 10
    state.visualizerMode = true
    audio.dispatchEvent(new Event('timeupdate'))
    await new Promise(r => setTimeout(r, 300))
    return { overlayGone: !document.querySelector('.easter-overlay') }
  })
  report('非组合曲目不触发', s4.overlayGone, JSON.stringify(s4))

  console.log('=== ERRORS ===')
  console.log(errors.length ? errors.join('\n') : 'none')
  console.log('RESULT:', allPass ? 'ALL PASS' : 'FAIL')
  await browser.close()
}

main().catch(err => { console.error('FATAL:', err); process.exit(1) })
