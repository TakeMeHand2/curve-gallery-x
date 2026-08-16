// FallingText 原生化移植（源自 React Bits「FallingText-JS-CSS」）
// 单词带重力下落、与透明边界碰撞反弹、可被鼠标拖拽，全部由 matter-js 物理驱动。
// 原版为 React 封装，这里仅保留其 JS + CSS 核心逻辑，行为一致。

import Matter from 'matter-js'

/**
 * 在 container 内创建下落文字动画。
 * @param {HTMLElement} container 动画容器（position: relative; overflow: hidden）
 * @param {object} opts
 * @param {string} opts.text 显示的文本（按空格拆分为单词）
 * @param {string[]} [opts.groups] 自定义词组：同组字符粘在一起作为整体掉落；
 *   拼接结果须与 text 完全一致（防错配回退为按空格拆分）
 * @param {string[]} [opts.highlightWords] 需要高亮的单词前缀列表
 * @param {number} [opts.gravity] 重力系数（默认 1）
 * @param {number} [opts.mouseConstraintStiffness] 鼠标拖拽刚度（默认 0.2）
 * @param {number} [opts.stagger] 组间有序掉落间隔(ms);>0 时各词组先悬浮、按等时间差依次释放(默认 0 = 同时掉落)
 * @param {number} [opts.dropStartDelay] 首组掉落延迟(ms,默认 0)
 * @param {boolean} [opts.startOnClick] 点击交互:true = 字符初始悬浮,鼠标点击容器后才开始掉落(默认 false = 自动掉落)
 * @param {() => void} [opts.onStart] 点击释放触发后的回调(用于外部启动阶段计时)
 * @param {string} [opts.fontSize] 字号（默认 '1rem'）
 * @returns {() => void} 销毁函数
 */
export function createFallingText(container, {
  text = '',
  groups = [],
  highlightWords = [],
  gravity = 1,
  mouseConstraintStiffness = 0.2,
  stagger = 0,
  dropStartDelay = 0,
  startOnClick = false,
  onStart = null,
  fontSize = '1rem',
} = {}) {
  const {
    Engine, Render, World, Bodies, Runner, Mouse, MouseConstraint,
  } = Matter

  // 文本容器：单词 span 挂在这里
  const target = document.createElement('div')
  target.className = 'falling-text-target'
  target.style.fontSize = fontSize
  target.style.lineHeight = '1.4'
  container.appendChild(target)

  // 词组来源：优先用户自定义分组（拼接(忽略空格)须与 text 一致，防错配），否则按空格拆分
  const words = groups.length && groups.join('') === text.replace(/\s+/g, '') ? groups : text.split(' ')
  target.innerHTML = words
    .map((word) => {
      const isHighlighted = highlightWords.some((hw) => word.startsWith(hw))
      return `<span class="word${isHighlighted ? ' highlighted' : ''}">${word}</span>`
    })
    .join(' ')

  const rect = container.getBoundingClientRect()
  const width = rect.width
  const height = rect.height
  if (width <= 0 || height <= 0) {
    container.removeChild(target)
    return () => {}
  }

  const engine = Engine.create()
  engine.world.gravity.y = gravity

  const render = Render.create({
    element: container,
    engine,
    options: {
      width,
      height,
      background: 'transparent',
      wireframes: false,
    },
  })

  // 透明边界：地板、左右墙、天花板，围出单词的碰撞盒
  const boundaryOptions = {
    isStatic: true,
    render: { fillStyle: 'transparent' },
  }
  const floor = Bodies.rectangle(width / 2, height + 25, width, 50, boundaryOptions)
  const leftWall = Bodies.rectangle(-25, height / 2, 50, height, boundaryOptions)
  const rightWall = Bodies.rectangle(width + 25, height / 2, 50, height, boundaryOptions)
  const ceiling = Bodies.rectangle(width / 2, -25, width, 50, boundaryOptions)

  // 每个单词一个物理 body：初始位置取单词排版位置
  // 悬浮策略:startOnClick 或 stagger>0 时先冻结(静态),释放时再给随机初速度
  const wordSpans = target.querySelectorAll('.word')
  const wordBodies = [...wordSpans].map((elem) => {
    const elRect = elem.getBoundingClientRect()
    const x = elRect.left - rect.left + elRect.width / 2
    const y = elRect.top - rect.top + elRect.height / 2

    const body = Bodies.rectangle(x, y, elRect.width, elRect.height, {
      render: { fillStyle: 'transparent' },
      restitution: 0.8,
      frictionAir: 0.01,
      friction: 0.2,
    })
    if (startOnClick || stagger > 0) {
      // 初始悬浮在排版位置,释放时再给初速度
      Matter.Body.setStatic(body, true)
    } else {
      Matter.Body.setVelocity(body, { x: (Math.random() - 0.5) * 5, y: 0 })
      Matter.Body.setAngularVelocity(body, (Math.random() - 0.5) * 0.05)
    }
    return { elem, body }
  })

  let destroyed = false
  let started = false

  // 释放单个 body:解除冻结 + 随机初速度
  function releaseBody(body) {
    Matter.Body.setStatic(body, false)
    Matter.Body.setVelocity(body, { x: (Math.random() - 0.5) * 5, y: 0 })
    Matter.Body.setAngularVelocity(body, (Math.random() - 0.5) * 0.05)
  }

  // 开始掉落(点击触发或自动):按 stagger 依次释放 / 同时释放
  function startDrop() {
    if (started || destroyed) return
    started = true
    if (stagger > 0) {
      wordBodies.forEach(({ body }, i) => {
        const timer = setTimeout(() => {
          if (destroyed) return
          releaseBody(body)
        }, dropStartDelay + stagger * i)
        releaseTimers.push(timer)
      })
    } else {
      wordBodies.forEach(({ body }) => releaseBody(body))
    }
    onStart?.()
  }

  // 点击交互:监听容器点击,点击后字符开始掉落
  const releaseTimers = []
  if (startOnClick) {
    container.addEventListener('click', startDrop, { once: true })
  } else if (stagger > 0) {
    // 自动:直接按序释放
    startDrop()
  } else {
    startDrop()
  }

  // 单词脱离文档流，位置完全交给物理引擎
  wordBodies.forEach(({ elem, body }) => {
    elem.style.position = 'absolute'
    elem.style.left = '0px'
    elem.style.top = '0px'
    elem.style.transform = 'none'
  })

  // 鼠标约束：可拖拽单词（保留原版交互）
  const mouse = Mouse.create(container)
  const mouseConstraint = MouseConstraint.create(engine, {
    mouse,
    constraint: {
      stiffness: mouseConstraintStiffness,
      render: { visible: false },
    },
  })
  render.mouse = mouse

  World.add(engine.world, [
    floor, leftWall, rightWall, ceiling, mouseConstraint,
    ...wordBodies.map((wb) => wb.body),
  ])

  // 物理推进交给 Runner（原版额外在 rAF 里再 Engine.update 一次会双倍速，这里修正）
  const runner = Runner.create()
  Runner.run(runner, engine)
  Render.run(render)

  // rAF 仅负责把 body 姿态同步到 DOM
  let rafId = 0
  const syncLoop = () => {
    for (const { body, elem } of wordBodies) {
      const { x, y } = body.position
      elem.style.left = `${x}px`
      elem.style.top = `${y}px`
      elem.style.transform = `translate(-50%, -50%) rotate(${body.angle}rad)`
    }
    rafId = requestAnimationFrame(syncLoop)
  }
  syncLoop()

  return function destroy() {
    if (destroyed) return
    destroyed = true
    releaseTimers.forEach(clearTimeout)
    if (startOnClick) container.removeEventListener('click', startDrop)
    cancelAnimationFrame(rafId)
    Render.stop(render)
    Runner.stop(runner)
    if (render.canvas && render.canvas.parentNode === container) {
      container.removeChild(render.canvas)
    }
    if (target.parentNode === container) container.removeChild(target)
    World.clear(engine.world)
    Engine.clear(engine)
  }
}
