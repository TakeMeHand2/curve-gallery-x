// WarpText 原生化移植(React Bits WarpText-JS-CSS,非 React 项目)
// 效果:WebGL shader 将文字栅格化纹理做环境流动弯曲 + 指针透镜/折射色散。
// 移除 React 依赖;字号/字体/颜色继承容器计算值(布局尺寸不变,文字居中自动适配)。

import { Renderer, Program, Mesh, Triangle, Texture } from 'ogl'

const vertex = `#version 300 es
in vec2 position;
in vec2 uv;
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position, 0.0, 1.0);
}
`

const fragment = `#version 300 es
precision highp float;

uniform sampler2D uTextTexture;
uniform vec2 uResolution;
uniform vec2 uPointer;
uniform float uPointerActive;
uniform float uTime;
uniform float uWarpStrength;
uniform float uWarpScale;
uniform float uSpeed;
uniform float uPointerInfluence;
uniform float uPointerStrength;
uniform float uRefraction;
uniform float uRipple;
uniform float uMotion;

in vec2 vUv;
out vec4 fragColor;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);

  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));

  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float value = 0.0;
  float amplitude = 0.5;
  for (int i = 0; i < 4; i++) {
    value += amplitude * noise(p);
    p *= 2.02;
    amplitude *= 0.5;
  }
  return value;
}

vec4 sampleText(vec2 uv) {
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
    return vec4(0.0);
  }
  return texture(uTextTexture, uv);
}

void main() {
  vec2 uv = vUv;
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  float time = uTime * uSpeed;
  float scale = max(uWarpScale, 0.001);

  vec2 drift = vec2(time * 0.055, -time * 0.045);
  float n1 = fbm(uv * scale * 3.1 + drift);
  float n2 = fbm((uv + 19.17) * scale * 3.4 - drift.yx);
  vec2 ambient = (vec2(n1, n2) - 0.5) * uWarpStrength * 0.045 * uMotion;

  vec2 pointerDelta = uv - uPointer;
  vec2 aspectDelta = vec2(pointerDelta.x * aspect, pointerDelta.y);
  float dist = length(aspectDelta);
  float radius = max(uPointerInfluence, 0.001);
  float t = clamp(dist / radius, 0.0, 1.0);
  float lens = smoothstep(radius, 0.0, dist) * uPointerActive;
  float bulge = t * (1.0 - t) * (1.0 - t) * 6.75 * uPointerActive;
  vec2 dir = dist > 0.0001 ? vec2(aspectDelta.x / aspect, aspectDelta.y) / dist : vec2(0.0);

  float rippleWave = sin(dist * 28.0 - time * 4.2) * 0.5 + 0.5;
  float rippleRing = (rippleWave - 0.5) * uRipple;
  vec2 pointerWarp = -dir * bulge * uPointerStrength * 0.045;
  pointerWarp += dir * rippleRing * bulge * uPointerStrength * 0.016;

  vec2 displaced = uv + ambient + pointerWarp;
  vec2 splitDir = ambient + pointerWarp;
  float splitLen = length(splitDir);
  splitDir = splitLen > 0.00001 ? splitDir / splitLen : vec2(0.7071, 0.7071);
  vec2 split = splitDir * uRefraction * 0.16 * (0.35 + lens * 1.65);

  vec4 base = sampleText(displaced);
  float r = sampleText(displaced + split).r;
  float g = base.g;
  float b = sampleText(displaced - split).b;
  float a = max(max(sampleText(displaced + split).a, base.a), sampleText(displaced - split).a);

  vec3 color = vec3(r, g, b) + lens * base.a * 0.055;
  fragColor = vec4(color, a);
}
`

const getFontValue = (value) => (typeof value === 'number' ? `${value}px` : value)

const measureLine = (ctx, line, letterSpacing) => {
  const chars = Array.from(line)
  const textWidth = chars.reduce((width, char) => width + ctx.measureText(char).width, 0)
  return textWidth + Math.max(0, chars.length - 1) * letterSpacing
}

const drawLine = (ctx, line, x, y, letterSpacing) => {
  const chars = Array.from(line)
  let cursor = x - measureLine(ctx, line, letterSpacing) / 2
  chars.forEach((char, index) => {
    ctx.fillText(char, cursor, y)
    cursor += ctx.measureText(char).width + (index === chars.length - 1 ? 0 : letterSpacing)
  })
}

const buildTextCanvas = ({ container, width, height, dpr, props }) => {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.floor(width * dpr))
  canvas.height = Math.max(1, Math.floor(height * dpr))

  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas

  // 字体/字号继承容器计算值(布局尺寸不变)
  const cs = window.getComputedStyle(container)
  const fontFamily = cs.fontFamily || 'sans-serif'
  const fontWeight = String(props.fontWeight || cs.fontWeight || 700)
  const letterSpacing = props.letterSpacing === 'normal' ? 0 : (parseFloat(cs.letterSpacing) || 0)

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, width, height)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = props.color || cs.color || '#fff'
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'

  const lines = String(props.text || '').split('\n')
  let fontSizePx = props.fontSize || parseFloat(cs.fontSize) || 40
  let lineHeight = fontSizePx * 1.1
  const applyFont = () => {
    ctx.font = `${fontWeight} ${fontSizePx}px ${fontFamily}`
  }
  applyFont()

  const maxWidth = width * 0.86
  const maxHeight = height * 0.78
  const widest = Math.max(...lines.map((line) => measureLine(ctx, line, letterSpacing)), 1)
  const blockHeight = Math.max(lineHeight * lines.length, 1)
  const fit = Math.min(1, maxWidth / widest, maxHeight / blockHeight)

  if (fit < 1) {
    // 容器过小时整体缩放字号/行高,文字始终完整居中
    fontSizePx *= fit
    lineHeight *= fit
    applyFont()
  }

  const startY = height / 2 - (lineHeight * (lines.length - 1)) / 2
  lines.forEach((line, index) => drawLine(ctx, line, width / 2, startY + index * lineHeight, letterSpacing))

  return canvas
}

/**
 * 在容器内初始化 WarpText 效果(WebGL 文字弯曲/折射)。
 * @param {HTMLElement} container 目标容器(需有尺寸;字号/字体/颜色继承计算值)
 * @param {object} props text / color / fontSize / fontWeight / warpStrength 等
 * @returns {{ dispose }} dispose 销毁渲染资源
 */
export function initWarpText(container, props = {}) {
  const {
    text = '',
    color,
    fontSize,
    fontWeight,
    warpStrength = 0.08,
    warpScale = 1.7,
    speed = 0.55,
    pointerInfluence = 0.42,
    pointerStrength = 0.38,
    refraction = 0.018,
    ripple = true,
  } = props

  container.classList.add('warp-text')
  container.setAttribute('role', 'img')
  container.setAttribute('aria-label', text)

  const renderer = new Renderer({
    webgl: 2,
    alpha: true,
    premultipliedAlpha: false,
    antialias: true,
    dpr: Math.min(window.devicePixelRatio || 1, 2),
  })
  const gl = renderer.gl
  gl.clearColor(0, 0, 0, 0)
  const canvas = gl.canvas
  canvas.style.position = 'absolute'
  canvas.style.inset = '0'
  canvas.style.width = '100%'
  canvas.style.height = '100%'
  canvas.style.display = 'block'
  canvas.setAttribute('aria-hidden', 'true')
  container.appendChild(canvas)

  const texture = new Texture(gl, {
    generateMipmaps: false,
    minFilter: gl.LINEAR,
    magFilter: gl.LINEAR,
    wrapS: gl.CLAMP_TO_EDGE,
    wrapT: gl.CLAMP_TO_EDGE,
  })
  const geometry = new Triangle(gl)
  const program = new Program(gl, {
    vertex,
    fragment,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uTextTexture: { value: texture },
      uResolution: { value: new Float32Array([1, 1]) },
      uPointer: { value: new Float32Array([0.5, 0.5]) },
      uPointerActive: { value: 0 },
      uTime: { value: 0 },
      uWarpStrength: { value: warpStrength },
      uWarpScale: { value: warpScale },
      uSpeed: { value: speed },
      uPointerInfluence: { value: pointerInfluence },
      uPointerStrength: { value: pointerStrength },
      uRefraction: { value: refraction },
      uRipple: { value: ripple ? 1 : 0 },
      uMotion: { value: 1 },
    },
  })
  const mesh = new Mesh(gl, { geometry, program })

  const pointer = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, active: 0, activeTarget: 0 }
  const startTime = performance.now()
  let raf = 0
  let disposed = false
  let contextLost = false
  // 减弱动态:uMotion 置 0 冻结环境流动(原版能力,移植补齐)
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
  if (reduceMotion) program.uniforms.uMotion.value = 0

  const rasterize = () => {
    if (disposed || contextLost) return
    const rect = container.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const textCanvas = buildTextCanvas({
      container,
      width: rect.width,
      height: rect.height,
      dpr,
      props: { text, color, fontSize, fontWeight },
    })
    texture.image = textCanvas
    texture.needsUpdate = true
    renderer.render({ scene: mesh })
  }

  const resize = () => {
    if (disposed || contextLost) return
    const rect = container.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return
    renderer.dpr = Math.min(window.devicePixelRatio || 1, 2)
    renderer.setSize(rect.width, rect.height)
    program.uniforms.uResolution.value[0] = gl.drawingBufferWidth
    program.uniforms.uResolution.value[1] = gl.drawingBufferHeight
    rasterize()
  }

  const onPointerMove = (event) => {
    if (event.pointerType === 'touch') return
    const rect = canvas.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return
    pointer.tx = (event.clientX - rect.left) / rect.width
    pointer.ty = 1 - (event.clientY - rect.top) / rect.height
    pointer.activeTarget = 1
  }
  const onPointerLeave = () => { pointer.activeTarget = 0 }
  const onContextLost = (event) => {
    event.preventDefault()
    contextLost = true
    if (raf) cancelAnimationFrame(raf)
    raf = 0
  }

  const loop = (now) => {
    if (disposed || contextLost) return
    const elapsed = (now - startTime) * 0.001
    const idleX = 0.5 + Math.sin(elapsed * 0.33) * 0.12
    const idleY = 0.5 + Math.cos(elapsed * 0.27) * 0.1
    const targetX = pointer.activeTarget > 0 ? pointer.tx : idleX
    const targetY = pointer.activeTarget > 0 ? pointer.ty : idleY
    const damping = pointer.activeTarget > 0 ? 0.12 : 0.035
    pointer.x += (targetX - pointer.x) * damping
    pointer.y += (targetY - pointer.y) * damping
    pointer.active += ((pointer.activeTarget > 0 ? 1 : 0.18) - pointer.active) * 0.06

    program.uniforms.uPointer.value[0] = pointer.x
    program.uniforms.uPointer.value[1] = pointer.y
    program.uniforms.uPointerActive.value = reduceMotion ? pointer.active * 0.35 : pointer.active
    program.uniforms.uTime.value = reduceMotion ? 0 : elapsed

    renderer.render({ scene: mesh })
    raf = requestAnimationFrame(loop)
  }

  const resizeObserver = new ResizeObserver(resize)
  resizeObserver.observe(container)
  canvas.addEventListener('pointermove', onPointerMove)
  canvas.addEventListener('pointerleave', onPointerLeave)
  canvas.addEventListener('webglcontextlost', onContextLost, false)

  resize()
  raf = requestAnimationFrame(loop)

  return {
    dispose() {
      disposed = true
      if (raf) cancelAnimationFrame(raf)
      resizeObserver?.disconnect()
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerleave', onPointerLeave)
      canvas.removeEventListener('webglcontextlost', onContextLost)
      if (!contextLost) {
        try {
          if (texture?.texture) gl.deleteTexture(texture.texture)
          geometry?.remove?.()
          program?.remove?.()
          gl.getExtension('WEBGL_lose_context')?.loseContext()
        } catch (e) { /* noop */ }
      }
      if (canvas.parentNode === container) container.removeChild(canvas)
      container.classList.remove('warp-text')
    },
  }
}
