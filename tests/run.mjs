// 统一回归测试运行器
// 自启动 Vite dev server（strictPort 5173），用本机 Edge 驱动 Playwright，
// 依次执行核心回归断言：加载无错、DOM 结构、品牌、路径切换、滚动切换、
// 视觉化响应、设置持久化。截图输出到 tests/.qa-screenshots/。
// 用法：npm test （或 node tests/run.mjs）
// 退出码：0 = 全部通过；1 = 有失败。

import { createServer } from 'vite'
import { chromium } from 'playwright'
import { existsSync } from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT_DIR = path.join(ROOT, 'tests', '.qa-screenshots')
const PORT = 5173
const BASE_URL = `http://localhost:${PORT}/`

const EDGE_CANDIDATES = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
]
const executablePath = EDGE_CANDIDATES.find(existsSync)

const wait = ms => new Promise(r => setTimeout(r, ms))

const results = []
function check(name, ok, detail = '') {
  results.push({ name, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`)
}

async function main() {
  // 1) 启动 dev server
  const server = await createServer({ root: ROOT })
  await server.listen()
  console.log(`Dev server: ${BASE_URL}`)

  // 2) 启动浏览器
  const browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ['--autoplay-policy=no-user-gesture-required'],
  })
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    reducedMotion: 'no-preference',
  })
  const page = await context.newPage()

  // mock 媒体设备：headless 无屏幕/麦克风，若真实调用 getDisplayMedia
  // 会永久挂起并阻塞后续输入事件；mock 为立即拒绝 → initAudio 快速降级，
  // 让视觉化模式可正常进入/退出（与"用户拒绝授权"的真实降级路径一致）
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        getDisplayMedia: () => Promise.reject(new DOMException('denied', 'NotAllowedError')),
        getUserMedia: () => Promise.reject(new DOMException('denied', 'NotAllowedError')),
      },
      configurable: true,
    })
  })

  // 3) 收集运行期错误
  const runtimeErrors = []
  page.on('pageerror', err => runtimeErrors.push(`pageerror: ${err.message}`))
  page.on('console', msg => {
    if (msg.type() === 'error') {
      const text = msg.text()
      // WebGL 在无 GPU 的 headless 环境可能打软渲染警告，不属于业务错误
      if (!/WebGL|GPU|swiftshader/i.test(text)) runtimeErrors.push(`console: ${text}`)
    }
  })

  await page.goto(BASE_URL, { waitUntil: 'networkidle' })
  await wait(2500)

  // 跳过开场文本动画（intro overlay 会拦截后续所有点击，直接移除 DOM）
  await page.evaluate(() => document.querySelectorAll('.intro').forEach(el => el.remove()))
  await wait(300)

  // --- 核心断言 ---
  check('页面加载无运行期错误', runtimeErrors.length === 0, runtimeErrors.join(' | '))

  const canvasCount = await page.locator('#canvas-container canvas').count()
  check('WebGL canvas 已挂载', canvasCount >= 1, `canvas=${canvasCount}`)

  const title = await page.locator('#brand-title').textContent()
  check('品牌标题渲染', title.trim() === 'Curve Gallery', title.trim())

  const pathBtns = await page.locator('.path-btn').count()
  check('5 个路径按钮存在', pathBtns === 5, `count=${pathBtns}`)

  // 路径切换：点击 Path 3 → active 移动且无错误
  const errCountBefore = runtimeErrors.length
  await page.locator('.path-btn[data-path="2"]').click()
  await wait(1200)
  const activePath = await page.locator('.path-btn.active').getAttribute('data-path')
  check(
    '路径切换生效',
    activePath === '2' && runtimeErrors.length === errCountBefore,
    `active=${activePath}`
  )

  // 滚动开关：Space 切换 active 状态
  const scrollClassBefore = await page
    .locator('#scroll-toggle')
    .evaluate(el => el.classList.contains('active'))
  await page.keyboard.press(' ')
  await wait(300)
  const scrollClassAfter = await page
    .locator('#scroll-toggle')
    .evaluate(el => el.classList.contains('active'))
  check('空格切换自动滚动', scrollClassBefore !== scrollClassAfter, `${scrollClassBefore}→${scrollClassAfter}`)

  // 视觉化：V 键进入 → 出现 audio-hint 或切换 active；再按 V 恢复
  const visClassBefore = await page
    .locator('#visualizer-toggle')
    .evaluate(el => el.classList.contains('active'))
  await page.keyboard.press('v')
  await wait(1800)
  const hintVisible = await page.locator('#audio-hint').evaluate(el => !el.classList.contains('hidden'))
  const visClassDuring = await page
    .locator('#visualizer-toggle')
    .evaluate(el => el.classList.contains('active'))
  check(
    'V 键响应视觉化',
    visClassBefore !== visClassDuring || hintVisible,
    `active ${visClassBefore}→${visClassDuring}, hint=${hintVisible}`
  )
  await page.keyboard.press('v')
  await wait(1800)

  // 设置面板：打开 → 修改标题 → Apply → 标题更新 → Reset → 恢复默认
  await page.locator('#settings-btn').click()
  await wait(500)
  const panelVisible = await page.locator('#settings-root').evaluate(el => !el.classList.contains('hidden'))
  check('设置面板可打开', panelVisible)
  if (panelVisible) {
    await page.locator('#settings-title').fill('My Curve')
    await page.locator('#settings-subtitle').fill('Test Sub')
    await page.locator('#settings-save').click()
    await wait(600)
    const newTitle = await page.locator('#brand-title').textContent()
    const newSub = await page.locator('#brand-subtitle').textContent()
    check('品牌标题持久化生效', newTitle.trim() === 'My Curve' && newSub.trim() === 'Test Sub', `${newTitle} / ${newSub}`)

    // 保存后面板自动关闭，重置前需重新打开
    await page.locator('#settings-btn').click()
    await wait(500)
    await page.locator('#settings-reset').click()
    await wait(600)
    const resetTitle = await page.locator('#brand-title').textContent()
    check('Reset 恢复默认', resetTitle.trim() === 'Curve Gallery', resetTitle.trim())
    await page.locator('#settings-btn').click()
    await wait(300)
  }

  // 4) 截图存档
  const shot = path.join(OUT_DIR, '40-regression-gallery.png')
  await page.screenshot({ path: shot })
  check('截图已保存', existsSync(shot), shot)

  await browser.close()
  await server.close()

  // 5) 汇总
  const failed = results.filter(r => !r.ok)
  console.log(`\n${results.length - failed.length}/${results.length} 项通过`)
  if (failed.length) {
    console.log('失败项:')
    for (const f of failed) console.log(`  - ${f.name}: ${f.detail}`)
    process.exit(1)
  }
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
