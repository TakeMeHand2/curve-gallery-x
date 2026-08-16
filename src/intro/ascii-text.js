// ASCIIText:React Bits ASCIIText-JS-CSS 原生化移植(非 React 项目)
// 原版依赖 React(useEffect/useRef/JSX),本文件去除 React 依赖,导出 initASCIIText(container, options)。
// 效果保持与原始组件一致:Three.js 渲染带顶点波动的文字平面 → AsciiFilter 采样为 ASCII 字符
// (mix-blend-mode: difference + 渐变文字)→ 鼠标驱动平面旋转与 hue-rotate 色相。
// 原版来源:https://reactbits.dev/ (ASCIIText,源自 codepen JuanFuentes)

import * as THREE from 'three'

const vertexShader = `
varying vec2 vUv;
uniform float uTime;
uniform float mouse;
uniform float uEnableWaves;

void main() {
    vUv = uv;
    float time = uTime * 5.;

    float waveFactor = uEnableWaves;

    vec3 transformed = position;

    transformed.x += sin(time + position.y) * 0.5 * waveFactor;
    transformed.y += cos(time + position.z) * 0.15 * waveFactor;
    transformed.z += sin(time + position.x) * waveFactor;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.0);
}
`

const fragmentShader = `
varying vec2 vUv;
uniform float mouse;
uniform float uTime;
uniform sampler2D uTexture;

void main() {
    float time = uTime;
    vec2 pos = vUv;

    float move = sin(time + mouse) * 0.01;
    float r = texture2D(uTexture, pos + cos(time * 2. - time + pos.x) * .01).r;
    float g = texture2D(uTexture, pos + tan(time * .5 + pos.x - time) * .01).g;
    float b = texture2D(uTexture, pos - cos(time * 2. + time + pos.y) * .01).b;
    float a = texture2D(uTexture, pos).a;
    gl_FragColor = vec4(r, g, b, a);
}
`

const map = (n, start, stop, start2, stop2) =>
  ((n - start) / (stop - start)) * (stop2 - start2) + start2

class AsciiFilter {
  constructor(renderer, { fontSize, fontFamily, charset, invert } = {}) {
    this.renderer = renderer
    this.domElement = document.createElement('div')
    this.domElement.style.position = 'absolute'
    this.domElement.style.top = '0'
    this.domElement.style.left = '0'
    this.domElement.style.width = '100%'
    this.domElement.style.height = '100%'

    this.pre = document.createElement('pre')
    this.domElement.appendChild(this.pre)

    this.canvas = document.createElement('canvas')
    this.context = this.canvas.getContext('2d')
    this.domElement.appendChild(this.canvas)

    this.deg = 0
    this.invert = invert ?? true
    this.fontSize = fontSize ?? 12
    // 等宽字体回退链:IBM Plex Mono 加载失败时仍回退到等宽字体,
    // 保证 ASCII 网格字符宽度恒定(否则非等宽回退会令网格变形/错位)
    this.fontFamily = fontFamily ?? "'IBM Plex Mono', 'Courier New', monospace"
    this.charset = charset ?? ' .\'`^",:;Il!i~+_-?][}{1)(|/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$'

    this.context.webkitImageSmoothingEnabled = false
    this.context.mozImageSmoothingEnabled = false
    this.context.msImageSmoothingEnabled = false
    this.context.imageSmoothingEnabled = false

    this.onMouseMove = this.onMouseMove.bind(this)
    document.addEventListener('mousemove', this.onMouseMove)
  }

  setSize(width, height) {
    this.width = width
    this.height = height
    this.renderer.setSize(width, height)
    this.reset()

    this.center = { x: width / 2, y: height / 2 }
    this.mouse = { x: this.center.x, y: this.center.y }
  }

  reset() {
    this.context.font = `${this.fontSize}px ${this.fontFamily}`
    const charWidth = this.context.measureText('A').width

    // 网格密度按固定字符宽(等宽字体 ~0.6em)计算,不依赖 measureText 回退差异:
    // 无论字体加载成功与否,cols×charWidth ≈ 容器宽,网格始终铺满
    const fixedCharWidth = this.fontSize * 0.6
    const charW = charWidth > 0 && charWidth < this.fontSize * 1.5 ? charWidth : fixedCharWidth
    this.cols = Math.ceil(this.width / charW)
    this.rows = Math.ceil(this.height / this.fontSize)

    this.canvas.width = this.cols
    this.canvas.height = this.rows
    // 显示层显式全屏(不依赖任何全局 canvas 规则;字体/GPU/DPI 差异下覆盖始终稳定)
    this.pre.style.width = '100%'
    this.pre.style.height = '100%'
    this.pre.style.whiteSpace = 'pre'
    this.pre.style.fontFamily = this.fontFamily
    this.pre.style.fontSize = `${this.fontSize}px`
    this.pre.style.margin = '0'
    this.pre.style.padding = '0'
    this.pre.style.lineHeight = '1em'
    this.pre.style.position = 'absolute'
    this.pre.style.left = '0'
    this.pre.style.top = '0'
    this.pre.style.zIndex = '9'
    this.pre.style.backgroundAttachment = 'fixed'
    this.pre.style.mixBlendMode = 'difference'
    // 采样 canvas 显式全屏 + 像素化(全兼容写法:不用 inset,旧浏览器也生效)
    this.canvas.style.position = 'absolute'
    this.canvas.style.top = '0'
    this.canvas.style.left = '0'
    this.canvas.style.right = '0'
    this.canvas.style.bottom = '0'
    this.canvas.style.width = '100%'
    this.canvas.style.height = '100%'
    this.canvas.style.imageRendering = 'pixelated'
  }

  render(scene, camera) {
    this.renderer.render(scene, camera)

    const w = this.canvas.width
    const h = this.canvas.height
    this.context.clearRect(0, 0, w, h)
    if (this.context && w && h) {
      this.context.drawImage(this.renderer.domElement, 0, 0, w, h)
    }

    this.asciify(this.context, w, h)
    this.hue()
  }

  onMouseMove(e) {
    // CSS 像素(与 setSize 的 center 一致;高 DPI 下无需乘 devicePixelRatio)
    this.mouse = { x: e.clientX, y: e.clientY }
  }

  get dx() {
    return this.mouse.x - this.center.x
  }

  get dy() {
    return this.mouse.y - this.center.y
  }

  hue() {
    const deg = (Math.atan2(this.dy, this.dx) * 180) / Math.PI
    this.deg += (deg - this.deg) * 0.075
    this.domElement.style.filter = `hue-rotate(${this.deg.toFixed(1)}deg)`
  }

  asciify(ctx, w, h) {
    if (w && h) {
      const imgData = ctx.getImageData(0, 0, w, h).data
      let str = ''
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = x * 4 + y * 4 * w
          const [r, g, b, a] = [imgData[i], imgData[i + 1], imgData[i + 2], imgData[i + 3]]

          if (a === 0) {
            str += ' '
            continue
          }

          let gray = (0.3 * r + 0.6 * g + 0.1 * b) / 255
          let idx = Math.floor((1 - gray) * (this.charset.length - 1))
          if (this.invert) idx = this.charset.length - idx - 1
          str += this.charset[idx]
        }
        str += '\n'
      }
      this.pre.innerHTML = str
    }
  }

  dispose() {
    document.removeEventListener('mousemove', this.onMouseMove)
  }
}

class CanvasTxt {
  constructor(txt, { fontSize = 200, fontFamily = 'Arial', color = '#fdf9f3' } = {}) {
    this.canvas = document.createElement('canvas')
    this.context = this.canvas.getContext('2d')
    this.txt = txt
    this.fontSize = fontSize
    this.fontFamily = fontFamily
    this.color = color

    this.font = `600 ${this.fontSize}px ${this.fontFamily}`
  }

  resize() {
    this.context.font = this.font
    const metrics = this.context.measureText(this.txt)

    const textWidth = Math.ceil(metrics.width) + 20
    const textHeight = Math.ceil(metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent) + 20

    this.canvas.width = textWidth
    this.canvas.height = textHeight
  }

  render() {
    this.context.clearRect(0, 0, this.canvas.width, this.canvas.height)
    this.context.fillStyle = this.color
    this.context.font = this.font

    const metrics = this.context.measureText(this.txt)
    const yPos = 10 + metrics.actualBoundingBoxAscent

    this.context.fillText(this.txt, 10, yPos)
  }

  get width() {
    return this.canvas.width
  }

  get height() {
    return this.canvas.height
  }

  get texture() {
    return this.canvas
  }
}

class CanvAscii {
  constructor(opts, containerElem, width, height) {
    this.textString = opts.text
    this.asciiFontSize = opts.asciiFontSize
    this.textFontSize = opts.textFontSize
    this.textColor = opts.textColor
    this.planeBaseHeight = opts.planeBaseHeight
    this.container = containerElem
    this.width = width
    this.height = height
    this.enableWaves = opts.enableWaves

    this.camera = new THREE.PerspectiveCamera(45, this.width / this.height, 1, 1000)
    this.camera.position.z = 30

    this.scene = new THREE.Scene()
    this.mouse = { x: this.width / 2, y: this.height / 2 }

    this.onMouseMove = this.onMouseMove.bind(this)
  }

  async init() {
    try {
      await document.fonts.load('600 200px "IBM Plex Mono"')
      await document.fonts.load('500 12px "IBM Plex Mono"')
    } catch (e) {
      // Font loading failed, continue with fallback
    }
    await document.fonts.ready

    this.setMesh()
    this.setRenderer()
  }

  setMesh() {
    this.textCanvas = new CanvasTxt(this.textString, {
      fontSize: this.textFontSize,
      // 等宽回退链(与 AsciiFilter 一致)
      fontFamily: "'IBM Plex Mono', 'Courier New', monospace",
      color: this.textColor
    })
    this.textCanvas.resize()
    this.textCanvas.render()

    this.texture = new THREE.CanvasTexture(this.textCanvas.texture)
    this.texture.minFilter = THREE.NearestFilter

    const textAspect = this.textCanvas.width / this.textCanvas.height
    const baseH = this.planeBaseHeight
    const planeW = baseH * textAspect
    const planeH = baseH

    this.geometry = new THREE.PlaneGeometry(planeW, planeH, 36, 36)
    this.material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      transparent: true,
      uniforms: {
        uTime: { value: 0 },
        mouse: { value: 1.0 },
        uTexture: { value: this.texture },
        uEnableWaves: { value: this.enableWaves ? 1.0 : 0.0 }
      }
    })

    this.mesh = new THREE.Mesh(this.geometry, this.material)
    this.scene.add(this.mesh)
  }

  setRenderer() {
    // preserveDrawingBuffer: true — 真实 GPU 下 drawImage(WebGL canvas) 才能读到像素,
    // 否则 ASCII 采样层拿到空 buffer(软件渲染下恰好有效,掩盖了此问题)
    this.renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, preserveDrawingBuffer: true })
    this.renderer.setPixelRatio(1)
    this.renderer.setClearColor(0x000000, 0)

    this.filter = new AsciiFilter(this.renderer, {
      // 等宽回退链:加载失败仍等宽,网格不变形
      fontFamily: "'IBM Plex Mono', 'Courier New', monospace",
      fontSize: this.asciiFontSize,
      invert: true
    })

    this.container.appendChild(this.filter.domElement)
    this.setSize(this.width, this.height)

    this.container.addEventListener('mousemove', this.onMouseMove)
    this.container.addEventListener('touchmove', this.onMouseMove)
  }

  setSize(w, h) {
    this.width = w
    this.height = h

    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()

    this.filter.setSize(w, h)

    this.center = { x: w / 2, y: h / 2 }
  }

  load() {
    this.animate()
    // 窗口尺寸变化时重设渲染尺寸/字符网格(原版能力,移植时补齐)
    this.resizeObserver = new ResizeObserver(() => {
      const rect = this.container.getBoundingClientRect()
      if (rect.width > 0 && rect.height > 0) {
        this.setSize(rect.width, rect.height)
      }
    })
    this.resizeObserver.observe(this.container)
  }

  onMouseMove(evt) {
    const e = evt.touches ? evt.touches[0] : evt
    const bounds = this.container.getBoundingClientRect()
    const x = e.clientX - bounds.left
    const y = e.clientY - bounds.top
    this.mouse = { x, y }
  }

  animate() {
    const animateFrame = () => {
      this.animationFrameId = requestAnimationFrame(animateFrame)
      this.render()
    }
    animateFrame()
  }

  render() {
    const time = new Date().getTime() * 0.001

    this.textCanvas.render()
    this.texture.needsUpdate = true

    this.mesh.material.uniforms.uTime.value = Math.sin(time)

    this.updateRotation()
    this.filter.render(this.scene, this.camera)
  }

  updateRotation() {
    const x = map(this.mouse.y, 0, this.height, 0.5, -0.5)
    const y = map(this.mouse.x, 0, this.width, -0.5, 0.5)

    this.mesh.rotation.x += (x - this.mesh.rotation.x) * 0.05
    this.mesh.rotation.y += (y - this.mesh.rotation.y) * 0.05
  }

  clear() {
    this.scene.traverse((obj) => {
      if (obj.isMesh && typeof obj.material === 'object' && obj.material !== null) {
        Object.keys(obj.material).forEach((key) => {
          const matProp = obj.material[key]
          if (matProp !== null && typeof matProp === 'object' && typeof matProp.dispose === 'function') {
            matProp.dispose()
          }
        })
        obj.material.dispose()
        obj.geometry.dispose()
      }
    })
    this.scene.clear()
  }

  dispose() {
    cancelAnimationFrame(this.animationFrameId)
    this.resizeObserver?.disconnect()
    if (this.filter) {
      this.filter.dispose()
      if (this.filter.domElement.parentNode) {
        this.container.removeChild(this.filter.domElement)
      }
    }
    this.container.removeEventListener('mousemove', this.onMouseMove)
    this.container.removeEventListener('touchmove', this.onMouseMove)
    this.clear()
    if (this.renderer) {
      this.renderer.dispose()
      this.renderer.forceContextLoss()
    }
  }
}

// 原生化入口:在容器内初始化 ASCIIText 动画
// 返回 { dispose } 用于销毁;容器需为绝对定位的可见元素(初始化读取其尺寸)
export async function initASCIIText(container, options = {}) {
  const rect = container.getBoundingClientRect()
  const width = rect.width || window.innerWidth
  const height = rect.height || window.innerHeight

  const instance = new CanvAscii(
    {
      text: options.text ?? 'miHoYo',
      asciiFontSize: options.asciiFontSize ?? 9,
      textFontSize: options.textFontSize ?? 200,
      textColor: options.textColor ?? '#fdf9f3',
      planeBaseHeight: options.planeBaseHeight ?? 7.5,
      enableWaves: options.enableWaves ?? true,
    },
    container,
    width,
    height
  )
  await instance.init()
  instance.load()
  return { dispose: () => instance.dispose() }
}
