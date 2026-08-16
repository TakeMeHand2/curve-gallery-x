// 阶段 2 验证:微浮动 / 视差 / 聚焦信息层
// 用法：node tests/verify-s2.mjs
import { chromium } from 'playwright'
import { existsSync } from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const BASE_URL = 'http://localhost:5173/'
const EDGE_CANDIDATES = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
]
const executablePath = EDGE_CANDIDATES.find(existsSync)
const wait = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ executablePath, headless: true })
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message.slice(0, 150)))
  page.on('console', m => { if (m.type() === 'error' && !/WebGL|GPU|swiftshader/i.test(m.text())) errors.push('CONSOLE: ' + m.text().slice(0, 150)) })

  await page.goto(BASE_URL, { waitUntil: 'networkidle' })
  await wait(3000)
  await page.evaluate(() => document.querySelectorAll('.intro').forEach(el => el.remove()))
  await wait(800)

  let allPass = true
  const report = (name, ok, detail) => {
    allPass = allPass && ok
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`)
  }

  // ---- 微浮动:实例位置 vs 逻辑位置(存在 ±0.02 量级差异且随时间变化) ----
  const float1 = await page.evaluate(async () => {
    const modUrl = p => performance.getEntriesByType('resource').map(e => e.name).find(n => n.includes(p))
    const THREE_URL = performance.getEntriesByType('resource').map(e => e.name).find(n => n.includes('three.module') || n.includes('three.js'))
    const { state } = await import(modUrl('/src/core/state.js'))
    const { Matrix4, Vector3 } = await import(THREE_URL)
    const g0 = state.planeGroups[0]
    const idx = g0.indices[0]
    const p = state.planes[idx]
    const mat = new Matrix4()
    const pos = new Vector3()
    g0.mesh.getMatrixAt(0, mat)
    pos.setFromMatrixPosition(mat)
    return {
      logical: [p.position.x, p.position.y],
      instance: [pos.x, pos.y],
      delta: [+(pos.x - p.position.x).toFixed(4), +(pos.y - p.position.y).toFixed(4)],
    }
  })
  await wait(1500)
  const float2 = await page.evaluate(async () => {
    const modUrl = p => performance.getEntriesByType('resource').map(e => e.name).find(n => n.includes(p))
    const THREE_URL = performance.getEntriesByType('resource').map(e => e.name).find(n => n.includes('three.module') || n.includes('three.js'))
    const { state } = await import(modUrl('/src/core/state.js'))
    const { Matrix4, Vector3 } = await import(THREE_URL)
    const g0 = state.planeGroups[0]
    const mat = new Matrix4()
    const pos = new Vector3()
    g0.mesh.getMatrixAt(0, mat)
    pos.setFromMatrixPosition(mat)
    return [pos.x, pos.y]
  })
  const floatOk = Math.abs(float1.delta[0]) > 0.005 || Math.abs(float1.delta[1]) > 0.005
  const floatMoving = Math.abs(float2[0] - float1.instance[0]) > 0.001 || Math.abs(float2[1] - float1.instance[1]) > 0.001
  report('微浮动 实例叠加呼吸位移', floatOk, JSON.stringify(float1.delta))
  report('微浮动 位移随时间变化', floatMoving, JSON.stringify(float1.instance) + ' → ' + JSON.stringify(float2))

  // ---- 视差:pointermove 后实例 rotation 变化 ----
  await page.mouse.move(1000, 100)
  await wait(600)
  const parallax = await page.evaluate(async () => {
    const modUrl = p => performance.getEntriesByType('resource').map(e => e.name).find(n => n.includes(p))
    const THREE_URL = performance.getEntriesByType('resource').map(e => e.name).find(n => n.includes('three.module') || n.includes('three.js'))
    const { state } = await import(modUrl('/src/core/state.js'))
    const { Matrix4, Euler, Vector3 } = await import(THREE_URL)
    const g0 = state.planeGroups[0]
    const mat = new Matrix4()
    const euler = new Euler()
    const scale = new Vector3()
    g0.mesh.getMatrixAt(0, mat)
    euler.setFromRotationMatrix(mat)
    scale.setFromMatrixScale(mat)
    return { rx: +euler.x.toFixed(4), ry: +euler.y.toFixed(4), scale: scale.x.toFixed(3) }
  })
  await page.mouse.move(640, 360)
  await wait(600)
  report('视差 鼠标偏移后平面微倾', Math.abs(parallax.rx) > 0.001 || Math.abs(parallax.ry) > 0.001, JSON.stringify(parallax))

  // ---- 聚焦信息层 ----
  await page.mouse.click(640, 360)
  await wait(800)
  const zoomLabel = await page.evaluate(() => {
    const el = document.getElementById('zoom-label')
    return { hidden: el.classList.contains('hidden'), text: el.textContent }
  })
  report('聚焦信息层 zoom 时显示序号', !zoomLabel.hidden && /^#\d+$/.test(zoomLabel.text), JSON.stringify(zoomLabel))
  await page.keyboard.press('Escape')
  await wait(600)
  const zoomLabelOut = await page.evaluate(() => {
    const el = document.getElementById('zoom-label')
    return { hidden: el.classList.contains('hidden') }
  })
  report('聚焦信息层 退出后隐藏', zoomLabelOut.hidden)

  // ---- 回归:滚动/路径/Visualize 进出(键盘用 dispatchEvent,验证应用路径) ----
  for (let i = 0; i < 6; i++) await page.mouse.wheel(0, -300)
  await wait(1000)
  await page.locator('.path-btn[data-path="1"]').click()
  await wait(1500)
  const pathActive = await page.locator('.path-btn.active').getAttribute('data-path')
  report('回归 路径激活', pathActive === '1', `active=${pathActive}`)
  // 时间线采样:V 进入/退出的状态变化(键盘链路用 dispatchEvent 验证应用路径)
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'v', bubbles: true, cancelable: true })))
  const timeline = []
  for (let i = 0; i < 4; i++) {
    await wait(650)
    timeline.push(await page.evaluate(async () => {
      const modUrl = p => performance.getEntriesByType('resource').map(e => e.name).find(n => n.includes(p))
      const { state } = await import(modUrl('/src/core/state.js'))
      return { mode: state.visualizerMode, trans: state.visualizerTransitioning, zoom: state.zoomMode, btn: document.getElementById('visualizer-toggle').textContent }
    }))
  }
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'v', bubbles: true, cancelable: true })))
  for (let i = 0; i < 5; i++) {
    await wait(650)
    timeline.push(await page.evaluate(async () => {
      const modUrl = p => performance.getEntriesByType('resource').map(e => e.name).find(n => n.includes(p))
      const { state } = await import(modUrl('/src/core/state.js'))
      return { mode: state.visualizerMode, trans: state.visualizerTransitioning, zoom: state.zoomMode, btn: document.getElementById('visualizer-toggle').textContent }
    }))
  }
  console.log('TIMELINE:', JSON.stringify(timeline, null, 1))
  const stateIn = timeline[3]
  const stateOut = timeline[timeline.length - 1]
  report('回归 Visualize 进入', stateIn.mode && !stateIn.trans, JSON.stringify(stateIn))
  report('回归 Visualize 退出', !stateOut.mode && !stateOut.trans, JSON.stringify(stateOut))

  console.log('=== ERRORS ===')
  console.log(errors.length ? errors.join('\n') : 'none')
  console.log('RESULT:', allPass ? 'ALL PASS' : 'FAIL')
  await browser.close()
}

main().catch(err => { console.error('FATAL:', err); process.exit(1) })
