// Galaxy 星空背景:react-bits Galaxy-JS-CSS 原生化移植
// 原版依赖 ogl + React,核心是纯 GLSL fragment shader(程序化星空:
// 4 层视差星星 / 星芒 / 闪烁 / 色相 / 鼠标排斥交互 / 缓慢自转)。
// 移植方案:Three.js ShaderMaterial + 2x2 全屏平面(顶点直接输出 clip 空间,
// 不依赖相机),renderOrder=-1 作为最远背景层,照片与视觉化器渲染其上。
// 交互:鼠标位置平滑驱动 uMouse(视差/排斥),2 秒无移动自动衰减。

import * as THREE from 'three'

const vertexShader = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`

// 原版 fragment shader(uTransparent/uAutoCenterRepulsion 移除,输出 alpha=1)
const fragmentShader = `
precision highp float;

uniform float uTime;
uniform vec2 uResolution;
uniform vec2 uFocal;
uniform vec2 uRotation;
uniform float uStarSpeed;
uniform float uDensity;
uniform float uHueShift;
uniform float uSpeed;
uniform vec2 uMouse;
uniform float uGlowIntensity;
uniform float uSaturation;
uniform bool uMouseRepulsion;
uniform float uTwinkleIntensity;
uniform float uRotationSpeed;
uniform float uRepulsionStrength;
uniform float uMouseActiveFactor;

varying vec2 vUv;

#define NUM_LAYER 4.0
#define STAR_COLOR_CUTOFF 0.2
#define MAT45 mat2(0.7071, -0.7071, 0.7071, 0.7071)
#define PERIOD 3.0

float Hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float tri(float x) {
  return abs(fract(x) * 2.0 - 1.0);
}

float tris(float x) {
  float t = fract(x);
  return 1.0 - smoothstep(0.0, 1.0, abs(2.0 * t - 1.0));
}

float trisn(float x) {
  float t = fract(x);
  return 2.0 * (1.0 - smoothstep(0.0, 1.0, abs(2.0 * t - 1.0))) - 1.0;
}

vec3 hsv2rgb(vec3 c) {
  vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
  vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
  return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
}

float Star(vec2 uv, float flare) {
  float d = length(uv);
  float m = (0.05 * uGlowIntensity) / d;
  float rays = smoothstep(0.0, 1.0, 1.0 - abs(uv.x * uv.y * 1000.0));
  m += rays * flare * uGlowIntensity;
  uv *= MAT45;
  rays = smoothstep(0.0, 1.0, 1.0 - abs(uv.x * uv.y * 1000.0));
  m += rays * 0.3 * flare * uGlowIntensity;
  m *= smoothstep(1.0, 0.2, d);
  return m;
}

vec3 StarLayer(vec2 uv) {
  vec3 col = vec3(0.0);

  vec2 gv = fract(uv) - 0.5;
  vec2 id = floor(uv);

  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 offset = vec2(float(x), float(y));
      vec2 si = id + vec2(float(x), float(y));
      float seed = Hash21(si);
      float size = fract(seed * 345.32);
      float glossLocal = tri(uStarSpeed / (PERIOD * seed + 1.0));
      float flareSize = smoothstep(0.9, 1.0, size) * glossLocal;

      float red = smoothstep(STAR_COLOR_CUTOFF, 1.0, Hash21(si + 1.0)) + STAR_COLOR_CUTOFF;
      float blu = smoothstep(STAR_COLOR_CUTOFF, 1.0, Hash21(si + 3.0)) + STAR_COLOR_CUTOFF;
      float grn = min(red, blu) * seed;
      vec3 base = vec3(red, grn, blu);

      float hue = atan(base.g - base.r, base.b - base.r) / (2.0 * 3.14159) + 0.5;
      hue = fract(hue + uHueShift / 360.0);
      float sat = length(base - vec3(dot(base, vec3(0.299, 0.587, 0.114)))) * uSaturation;
      float val = max(max(base.r, base.g), base.b);
      base = hsv2rgb(vec3(hue, sat, val));

      vec2 pad = vec2(tris(seed * 34.0 + uTime * uSpeed / 10.0), tris(seed * 38.0 + uTime * uSpeed / 30.0)) - 0.5;

      float star = Star(gv - offset - pad, flareSize);
      vec3 color = base;

      float twinkle = trisn(uTime * uSpeed + seed * 6.2831) * 0.5 + 1.0;
      twinkle = mix(1.0, twinkle, uTwinkleIntensity);
      star *= twinkle;

      col += star * size * color;
    }
  }

  return col;
}

void main() {
  vec2 focalPx = uFocal * uResolution.xy;
  vec2 uv = (vUv * uResolution.xy - focalPx) / uResolution.y;

  vec2 mouseNorm = uMouse - vec2(0.5);

  if (uMouseRepulsion) {
    vec2 mousePosUV = (uMouse * uResolution.xy - focalPx) / uResolution.y;
    float mouseDist = length(uv - mousePosUV);
    vec2 repulsion = normalize(uv - mousePosUV) * (uRepulsionStrength / (mouseDist + 0.1));
    uv += repulsion * 0.05 * uMouseActiveFactor;
  } else {
    vec2 mouseOffset = mouseNorm * 0.1 * uMouseActiveFactor;
    uv += mouseOffset;
  }

  float autoRotAngle = uTime * uRotationSpeed;
  mat2 autoRot = mat2(cos(autoRotAngle), -sin(autoRotAngle), sin(autoRotAngle), cos(autoRotAngle));
  uv = autoRot * uv;

  uv = mat2(uRotation.x, -uRotation.y, uRotation.y, uRotation.x) * uv;

  vec3 col = vec3(0.0);

  for (float i = 0.0; i < 1.0; i += 1.0 / NUM_LAYER) {
    float depth = fract(i + uStarSpeed * uSpeed);
    float scale = mix(20.0 * uDensity, 0.5 * uDensity, depth);
    float fade = depth * smoothstep(1.0, 0.9, depth);
    col += StarLayer(uv * scale + i * 453.32) * fade;
  }

  gl_FragColor = vec4(col, 1.0);
}
`

// 挂入场景(应在 initScene 后调用),返回 galaxy 状态对象
export function attachGalaxyBackground(state) {
  const geometry = new THREE.PlaneGeometry(2, 2)
  const material = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: {
      uTime: { value: 0 },
      uResolution: { value: new THREE.Vector2(1, 1) },
      uFocal: { value: new THREE.Vector2(0.5, 0.5) },
      uRotation: { value: new THREE.Vector2(1, 0) },
      uStarSpeed: { value: 0.5 },
      // smooth 画质或减弱动态时降低密度/辉光(创建时读取)
      uDensity: { value: state.quality === 'smooth' ? 0.7 : 1 },
      uHueShift: { value: 140 },
      uSpeed: { value: state.reducedMotion ? 0 : 1 },
      uMouse: { value: new THREE.Vector2(0.5, 0.5) },
      uGlowIntensity: { value: state.quality === 'smooth' ? 0.2 : 0.3 },
      uSaturation: { value: 0 },
      uMouseRepulsion: { value: 1 },
      uTwinkleIntensity: { value: 0.3 },
      uRotationSpeed: { value: 0.1 },
      uRepulsionStrength: { value: 2 },
      uMouseActiveFactor: { value: 0 },
    },
    depthWrite: false,
  })

  const mesh = new THREE.Mesh(geometry, material)
  mesh.renderOrder = -1 // 最远背景层,照片/视觉化器渲染其上
  mesh.frustumCulled = false
  state.scene.add(mesh)

  const galaxy = {
    mesh,
    material,
    mouse: { x: 0.5, y: 0.5 },
    active: 0,
    lastMove: -99999,
  }
  state.galaxy = galaxy
  return galaxy
}

// 每帧更新(并入主循环):时间 / 鼠标平滑 / 激活衰减 / 分辨率
export function updateGalaxy(state, time) {
  const g = state.galaxy
  if (!g) return
  const u = g.material.uniforms
  u.uTime.value = time
  u.uStarSpeed.value = (time * 0.5) / 10.0

  // 鼠标目标:pointerNdc → 0-1 归一化
  const ndc = state.pointerNdc || { x: 0, y: 0 }
  const targetX = (ndc.x + 1) / 2
  const targetY = 1 - (ndc.y + 1) / 2
  g.mouse.x += (targetX - g.mouse.x) * 0.05
  g.mouse.y += (targetY - g.mouse.y) * 0.05

  // 激活:2 秒无鼠标移动自动衰减
  const targetActive = time - g.lastMove > 2 ? 0 : 1
  g.active += (targetActive - g.active) * 0.05

  u.uMouse.value.set(g.mouse.x, g.mouse.y)
  u.uMouseActiveFactor.value = g.active
}

// 窗口尺寸变化时更新分辨率(由 renderer resize 统一调用)
export function resizeGalaxy(state) {
  const g = state.galaxy
  if (!g) return
  const canvas = state.renderer.domElement
  g.material.uniforms.uResolution.value.set(canvas.width, canvas.height)
}
