// 全局自定义配置
// 直接修改这里的 title / subtitle / images，即可换品牌标题和画廊图片，
// 无需改动其他代码。图片文件请放到 public/img/ 目录下，然后填写路径。
//
// 除了改配置文件，页面上也内置了设置面板（右下角 Settings 按钮）：
// 可以直接在浏览器里修改标题、上传本地图片，保存后会存到 localStorage，
// 刷新页面仍然生效。

export const DEFAULT_CONFIG = {
  // 品牌标题（左上角大标题）
  title: 'Curve Gallery',
  // 品牌副标题（标题下方的英文小字）
  subtitle: 'Scroll · Focus · Visualize',
  // 画廊图片列表：使用相对路径（相对页面所在目录），
  // 这样无论是 file:// 直接打开、根路径部署还是子路径部署都能加载；
  // 也支持 data:image/... 的 dataURL（由设置面板上传产生）。
  images: Array.from({ length: 19 }, (_, i) => `img/${i + 1}.webp`),
}

// localStorage 中用户自定义配置的存储键
export const STORAGE_KEY = 'curve-gallery-custom'

// ---------------------------------------------------------------
// 引擎 / 渲染常量（单一来源，禁止在模块中散落魔法数）
// ---------------------------------------------------------------

export const COLORS = {
  // 略深的暖调背景：提升图片与背景的对比度，使图片更"跳"出来、显得更清晰
  BACKGROUND: 0xe5e1dc,
  // 0xe5e1dc 的 RGB 分解，用于视觉模式背景淡入淡出代理。
  // 注意：这些是 sRGB 分量（非线性亮度），与 setBackgroundRGB 按
  // THREE.SRGBColorSpace 解释入参的约定配套，勿当作线性空间值使用。
  BACKGROUND_RGB: { r: 0.898, g: 0.882, b: 0.863 },
  BACKING: 0x2a2622,
  FOG: { near: 12, far: 45 },
  VIS_FOG: { near: 20, far: 90 },
}

export const CAMERA = {
  FOV: 60,
  NEAR: 0.1,
  FAR: 200,
  CAM_Z: 10,
  FOCUS_DIST: 5.5,
  MAX_SCALE: 14,
  Z_GATE: 11,
}

export const GALLERY = {
  TOTAL: 500,
  SCALE: 16,
  LATERAL_OFFSET_RANGE: [-1, 1],
  DEPTH_OFFSET_RANGE: [-0.75, 0.75],
  SIZE_RANGE: [0.18, 0.4],
  BACKING_Z_OFFSET: -0.08,
}

export const PALETTE = {
  // 暖色调色板（与原始 main.js 的 defaultPalette 同源）；数字字面量，
  // 可直接传给 new THREE.Color(hex)（字符串 '0x…' 无法被 Color 解析）
  DEFAULT_HEX: [0xd4c4b0, 0xc4a88c, 0xa88b6f, 0x8b6d52, 0x6b4f3d],
}

export const AUDIO = {
  FFT_SIZE: 512,
  BEAT_COOLDOWN_MS: 180,
}

export const BLOOM = {
  GALLERY: { strength: 0.18, radius: 0.35, threshold: 0.9 },
  VISUALIZER: { strength: 0.55, radius: 0.42, threshold: 0.74 },
}

export const SCROLL = {
  SENSITIVITY_DIVISOR: 4,
  AUTO_DURATION: 10,
}
