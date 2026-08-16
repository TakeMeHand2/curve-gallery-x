// 开场流程编排(两阶段):
//   阶段 A:ASCIIText 标题动画('miHoYo' ASCII 渲染)→ 「Link Start」按钮自动淡入
//   点击按钮 → 交叉过渡(0.9s:ASCII 淡出 + 主流程淡入)
//   阶段 B:下落文字动画 → 点击 → 字符组1 → 白屏 → 字符组2 → 进入画廊
// 全屏 overlay 拦截一切交互,画廊在其下方照常渲染,overlay 移除即"进入画廊"。
// 全部文案/时序/背景集中在 config.js 的 INTRO 配置中,改文字/壁纸无需动此文件。

import './intro.css'
import { createFallingText } from './falling-text.js'
import { initASCIIText } from './ascii-text.js'
import { initWarpText } from './warp-text.js'
import { idbGet } from '../settings/idb.js'
import { INTRO } from '../config.js'

// 阶段背景应用:优先用户上传壁纸(IndexedDB,设置面板上传),无则用 INTRO.stages 配置
// 支持颜色/图片 URL('url(img/bg.jpg) center/cover')/动态视频壁纸('video(路径)')
// 视频壁纸用独立 <video> 背景层(autoplay/muted/loop),同一容器同时仅保留一个
async function applyStageBackground(el, stageKey) {
  // 令牌:异步查询期间阶段可能已切换,返回前校验避免旧背景覆盖新阶段
  el._bgStage = stageKey
  // 用户上传壁纸优先(设置面板 Intro wallpapers 上传,key 为 intro-bg:<stage>)
  try {
    const custom = await idbGet(`intro-bg:${stageKey}`)
    if (el._bgStage !== stageKey) return
    if (custom) {
      if (custom.startsWith('data:video/')) {
        createVideoBg(el, custom)
      } else {
        removeVideoBg(el)
        el.style.background = `url(${custom}) no-repeat center/cover`
      }
      return
    }
  } catch (e) { /* IndexedDB 不可用,回退配置 */ }
  if (el._bgStage !== stageKey) return
  const bg = INTRO.stages?.[stageKey]?.background
  if (!bg) return
  const videoMatch = /^video\((.+)\)$/.exec(bg.trim())
  if (videoMatch) {
    createVideoBg(el, videoMatch[1].trim())
    return
  }
  removeVideoBg(el)
  el.style.background = bg.startsWith('url') ? `${bg} no-repeat center/cover` : bg
}

// 创建动态视频背景层(替换旧层;muted + autoplay + loop + playsinline 原生循环)
// 减弱动态(prefers-reduced-motion)时暂停视频,保留首帧静态画面
function createVideoBg(el, src) {
  removeVideoBg(el)
  const video = document.createElement('video')
  video.className = 'intro-video-bg'
  video.muted = true
  video.loop = true
  video.playsInline = true
  video.setAttribute('autoplay', '')
  video.src = src
  // 加载失败:移除视频层,回退为无背景(容器默认)
  video.addEventListener('error', () => {
    if (el._videoBg === video) removeVideoBg(el)
  })
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    video.pause()
  }
  el._videoBg = video
  el.prepend(video)
  video.play().catch(() => { /* autoplay 被拒时保留首帧 */ })
}

// 移除并释放视频背景层(暂停 + 清空 src,释放解码资源)
function removeVideoBg(el) {
  const v = el._videoBg
  if (!v) return
  el._videoBg = null
  v.pause()
  v.removeAttribute('src')
  v.load()
  v.remove()
}

/**
 * 初始化开场动画,overlay 结束后调用 onDone。
 * @param {() => void} onDone 进入画廊的回调
 */
export function initIntro(onDone) {
  const mount = document.getElementById('intro-root')
  if (!mount) {
    onDone?.()
    return
  }

  // ---------- 根容器 ----------
  const root = document.createElement('div')
  root.className = 'intro'
  mount.appendChild(root)

  // ---------- 阶段 A:ASCIIText 标题 ----------
  const asciiStage = document.createElement('div')
  asciiStage.className = 'intro-ascii-stage'
  applyStageBackground(asciiStage, 'ascii')
  root.appendChild(asciiStage)

  // Link Start 按钮(自动延迟淡入)
  const linkBtn = document.createElement('button')
  linkBtn.className = 'intro-link-start'
  linkBtn.type = 'button'
  linkBtn.textContent = INTRO.linkStart?.label || 'Link Start'
  // data-text:故障风格伪元素复制文字用
  linkBtn.dataset.text = INTRO.linkStart?.label || 'Link Start'
  asciiStage.appendChild(linkBtn)
  setTimeout(() => linkBtn.classList.add('show'), INTRO.linkStart?.appearDelay ?? 1500)

  // ASCIIText 标题动画(初始化失败不影响流程)
  let asciiInstance = null
  initASCIIText(asciiStage, INTRO.ascii || {}).then(
    (inst) => { asciiInstance = inst },
    (e) => console.warn('ASCIIText init failed:', e)
  )

  // ---------- 阶段 B:主流程(交叉过渡后创建) ----------
  let stage = null // { destroyFalling, ... }
  let started = false

  function buildMainStage() {
    stage = document.createElement('div')
    stage.className = 'intro-main-stage'
    applyStageBackground(stage, 'falling')
    root.appendChild(stage)

    const fallingWrap = document.createElement('div')
    fallingWrap.className = 'intro-falling'
    stage.appendChild(fallingWrap)

    const hint = document.createElement('p')
    hint.className = 'intro-hint'
    hint.textContent = INTRO.hintText
    stage.appendChild(hint)

    const msg1 = document.createElement('div')
    msg1.className = 'intro-msg1'
    stage.appendChild(msg1)

    const msg2 = document.createElement('div')
    msg2.className = 'intro-msg1 intro-msg1-2' // 与字符组1 同款布局,独立阶段
    // 字符数自适应:长句(>10 字)缩小字号(字符组2 共用)
    if ([...INTRO.msg2Text].length > 10) {
      msg2.style.setProperty('--msg2-scale', '0.72')
    }
    stage.appendChild(msg2)

    // ---------- 阶段 0:FallingText 自动下落 ----------
    const clickToStart = INTRO.fallingStartOnClick !== false
    const destroyFalling = createFallingText(fallingWrap, {
      text: INTRO.fallingText,
      groups: INTRO.fallingGroups || [],
      highlightWords: INTRO.fallingHighlights,
      gravity: 1,
      mouseConstraintStiffness: 0.2,
      stagger: INTRO.fallingStagger || 0,
      dropStartDelay: INTRO.fallingDropDelay || 0,
      startOnClick: clickToStart,
      onStart: () => {
        // 点击释放后开始 fallingHold 计时(点击前不计时,保证看到完整掉落过程)
        setTimeout(startSequence, INTRO.fallingHold)
      },
      fontSize: 'clamp(1.6rem, 4.2vw, 3.4rem)',
    })

    // ---------- 字符组逐字弹入(参数化:字符组1 用;字符组2 改用 WarpText) ----------
    const msgShown = {}
    function showChars(el, text, highlight) {
      if (msgShown[text]) return
      msgShown[text] = true
      // GlitchText 效果:容器加 data-text + glitch 类(伪元素分裂,字符/布局不变)
      el.dataset.text = text
      el.classList.add('glitch-msg')
      el.innerHTML = ''
      const chars = [...text]
      const hotStart = text.indexOf(highlight)
      chars.forEach((ch, i) => {
        const span = document.createElement('span')
        span.className = 'intro-msg1-char'
        span.textContent = ch
        if (i >= hotStart && i < hotStart + highlight.length) {
          // 按序染色(与字符组2 三色大字呼应)
          span.classList.add('intro-msg1-hot', `intro-msg1-hot-${i - hotStart + 1}`)
        }
        // 高亮词延迟弹出(叙事强调,在其他字之后登场)
        const isHot = i >= hotStart && i < hotStart + highlight.length
        const baseDelay = i * INTRO.msg1TypeInterval
        span.style.animationDelay = `${isHot ? baseDelay + INTRO.highlightDelay : baseDelay}ms`
        el.appendChild(span)
      })
      el.classList.add('show')
    }

    // 字符组2 WarpText 渲染(WebGL 文字弯曲/折射,字号/布局继承容器)
    function showWarpMsg2(el, text) {
      if (msgShown[text]) return
      msgShown[text] = true
      el.dataset.text = text
      el.innerHTML = ''
      const warp = initWarpText(el, { text })
      el.classList.add('show')
      el._warpDispose = () => warp.dispose()
    }

    // ---------- 全自动时序(无点击交互;阶段连贯推进,背景随阶段切换) ----------
    function startSequence() {
      if (started) return
      started = true

      // FallingText + 提示语停留 fallingHold 后一起退场(彻底移除,不与字符组1 重叠)
      fallingWrap.classList.add('exit')
      hint.classList.add('fade-out')
      setTimeout(() => {
        fallingWrap.style.display = 'none'
        hint.style.display = 'none'
        // 背景切换到字符组1 阶段(壁纸化:由 INTRO.stages.msg1 控制)
        applyStageBackground(stage, 'msg1')
        showChars(msg1, INTRO.msg1Text, INTRO.msg1Highlight)
        setTimeout(() => {
          msg1.classList.add('exit')
          setTimeout(() => {
            // 字符组2 独立阶段:背景切换 + WarpText 弯曲折射(字符/布局不变)
            applyStageBackground(stage, 'msg2')
            showWarpMsg2(msg2, INTRO.msg2Text)
            setTimeout(() => {
              msg2.classList.add('exit')
              setTimeout(() => {
                root.classList.add('exit')
                setTimeout(() => {
                  destroyFalling()
                  msg2._warpDispose?.()
                  // 释放视频壁纸层(暂停 + 清空 src,随 DOM 移除)
                  removeVideoBg(asciiStage)
                  removeVideoBg(stage)
                  asciiStage.remove()
                  stage?.remove()
                  root.remove()
                  onDone?.()
                }, INTRO.introExit)
              }, INTRO.msgExit)
            }, INTRO.msg2Hold)
          }, INTRO.msgExit)
        }, INTRO.msg1Hold)
      }, 500)
    }

    // 非点击模式:fallingHold 后自动进入下一阶段;点击模式由 onStart 启动计时
    if (!clickToStart) {
      setTimeout(startSequence, INTRO.fallingHold)
    }

    return { destroyFalling }
  }

  // ---------- Link Start 点击:交叉过渡 → 主流程 ----------
  let transitioning = false
  async function handleLinkStart() {
    if (transitioning) return
    transitioning = true
    linkBtn.disabled = true

    // 点击反馈:波纹 + 闪光
    linkBtn.classList.add('clicked')

    // 创建主流程(过渡期间初始化 FallingText)
    buildMainStage()
    // transitioning 类保持(驱动 main-stage 淡入过渡至完成,不提前移除)
    root.classList.add('transitioning')

    // 过渡动画:ASCII 淡出 + 主流程淡入(0.9s)
    await new Promise((r) => setTimeout(r, 900))

    asciiStage.classList.add('hidden')
    asciiInstance?.dispose()
    asciiInstance = null
  }
  linkBtn.addEventListener('click', handleLinkStart)
}
