// 全局自定义配置
// 直接修改这里的 title / subtitle / images，即可换品牌标题和画廊图片，
// 无需改动其他代码。图片文件请放到 public/img/ 目录下，然后填写路径。
//
// 除了改配置文件，页面上也内置了设置面板（右下角 Settings 按钮）：
// 可以直接在浏览器里修改标题、上传本地图片，保存后会存到 localStorage，
// 刷新页面仍然生效。

// ---------------------------------------------------------------
// 开场动画文案与时序(单一配置源:修改文字只需改这里,intro.js 自动读取)
// ---------------------------------------------------------------
export const INTRO = {
  // 第一阶段:重力下落词组(按空格拆分)
  fallingText: '技术宅 拯救 世界',
  // 自定义分组:同组字符粘在一起作为整体掉落(拼接须与 fallingText 完全一致(忽略空格);
  // 不配置则回退为按空格拆分)
  fallingGroups: ['技术宅', '拯救', '世界'],
  // 有序掉落:各分组先悬浮,按等时间差依次释放(ms);0 = 同时掉落
  fallingStagger: 500,
  fallingDropDelay: 0,   // 首组掉落延迟(ms)
  // 点击交互:true = 字符初始悬浮,鼠标点击后开始掉落(点击后才计时进入下一阶段)
  fallingStartOnClick: true,
  fallingHighlights: ['技术宅', '世界'],
  // 底部友情提示
  hintText: '毒瘾发作：哒哒哒哒哒，好想玩原神',
  // 字符组1:点击后出现的整蛊文案(句中的高亮词单独强调)
  msg1Text: '愿此行，终抵群星',
  msg1Highlight: '群星',
  // 字符组2:与字符组1 相同效果的独立阶段(逐字弹入 + 高亮强调)
  msg2Text: '世界全剧终，欢迎来到新艾利都',
  msg2Highlight: '新艾利都',
  // 丝滑动画参数(ms)
  highlightDelay: 300,   // 字符组1 高亮词延迟弹出(叙事强调)
  // 阶段 A:ASCIIText 标题动画(React Bits 原生化移植)
  ascii: {
    text: 'miHoYo',
    asciiFontSize: 9,     // ASCII 字符尺寸(px)
    textFontSize: 200,    // 文字平面字号
    textColor: '#fdf9f3',
    planeBaseHeight: 7.5, // 平面高度(世界单位,屏幕占比)
    enableWaves: true,    // 顶点波动
  },
  // Link Start 按钮
  linkStart: {
    label: 'Link Start',
    appearDelay: 1500,    // 按钮淡入延迟(ms)
  },
  // 各阶段背景壁纸(颜色或图片 URL,如 'url(img/bg.jpg) center/cover';改配置即可换壁纸)
  // 注意:public/ 目录内容以站点根路径访问,路径不要写 public/ 前缀;路径一律用正斜杠 /
  // 动态壁纸:支持 'video(路径)' 语法(如 'video(videos/bg.mp4)'),autoplay/muted/loop 自动循环;
  // 视频建议 ≤10MB;加载失败自动回退静态背景。
  stages: {
    ascii:   { background: 'url(img/image23.webp)' },
    falling: { background: 'url(img/image2.webp)' },
    msg1:    { background: 'url(img/21.webp)' },
    msg2:    { background: 'url(img/image1.webp)' },
  },
  // 时序(ms) — 全自动流程,各阶段停留约 3.5s(人眼观看舒适,连贯推进)
  fallingHold: 3500,    // FallingText 停留时长(自动进入字符组1)
  msg1TypeInterval: 60, // 字符组逐字间隔(1/2 共用)
  msg1Hold: 3500,       // 字符组1 完整显示时长
  msg2Hold: 3500,       // 字符组2 完整显示时长
  msgExit: 500,         // 字符组淡出时长
  introExit: 800,       // intro 整体淡出时长
}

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
// MP3↔MP4 联动彩蛋(Visualize 内触发):播放器播放组合 MP3 超阈值 → 播放对应 MP4
// match:播放器曲目标题包含的关键词;videos:按序播放的 MP4(组合2 左中右串联)
// 自动组合约定:往 public/videos/ 放入「关键词-任意名.mp4」的文件(第一个 - 前为关键词),
// 重新 npm run dev/build 后自动成组(无需改配置);与显式组合 match 重复时合并 videos。
// ---------------------------------------------------------------
export const EASTER_EGGS = [
  { match: '牢大', videos: ['videos/8.mp4'] },
  { match: '表白', videos: ['videos/2.mp4', 'videos/4.mp4', 'videos/5.mp4'], layout: 'lcr' },
  { match: '下一站', videos: ['videos/3.mp4'] },
]
export const EASTER_TRIGGER_SECONDS = 10   // 组合 MP3 连续播放超此秒数触发


// ---------------------------------------------------------------
// 内置音乐库(public/music/ 编号文件,标题保留原名)
// ---------------------------------------------------------------
export const MUSIC_LIBRARY = [
  { title: '下一站 Beyond This Station', file: 'music-01.mp3' },
  { title: 'Moon Halo', file: 'music-02.mp3' },
  { title: 'Shivers - Ed Sheeran', file: 'music-03.mp3' },
  { title: '不眠之夜', file: 'music-04.mp3' },
  { title: '耳朵怀孕单曲循环系列，心微动，奈何情己远', file: 'music-05.mp3' },
  { title: '耀斑', file: 'music-06.mp3' },
  { title: '表白 (电音remix版)', file: 'music-07.mp3' },
  { title: '神明划火柴', file: 'music-08.mp3' },
  { title: '多远都要在一起', file: 'music-09.mp3' },
  { title: '就忘了吧', file: 'music-10.mp3' },
  { title: '丽都假日', file: 'music-11.mp3' },
  { title: '哪里都是你', file: 'music-12.mp3' },
  { title: '奇迹再现', file: 'music-13.mp3' },
  { title: '「僕は...」(我...)', file: 'music-14.mp3' },
  { title: '神のまにまに (随神之侧)', file: 'music-15.mp3' },
]

// ---------------------------------------------------------------
// 圣心经文结界(圣心 × 活体经文):参数集中于此,禁止散落魔法数
// ---------------------------------------------------------------
export const SPHERE_HEART = {
  vessel: { scale: 3.0 },        // 血管经文网络尺度(越小血管越粗)
  blood:  { speed: 2.4 },        // 血液光液流动速度
  node:   { glow: 1.0 },         // 血管节点符纹亮度
  growth: { rate: 0.45, boost: 2.0 }, // 符纹生长速度 / beat 加速倍率
}

// ---------------------------------------------------------------
// 引擎 / 渲染常量（单一来源，禁止在模块中散落魔法数）
// ---------------------------------------------------------------

export const COLORS = {
  // 深暖灰(Galaxy 关闭时的画廊背景):暗底彩色照片对比最强、最清晰,
  // 暖调与圣咏金呼应,亮度适中不似纯黑
  BACKGROUND: 0x2e2a26,
  // 0x2e2a26 的 RGB 分解,用于视觉模式背景淡入淡出代理。
  // 注意:这些是 sRGB 分量(非线性亮度),与 setBackgroundRGB 按
  // THREE.SRGBColorSpace 解释入参的约定配套,勿当作线性空间值使用。
  BACKGROUND_RGB: { r: 0.18, g: 0.165, b: 0.149 },
  BACKING: 0x2a2622,
  FOG: { near: 12, far: 45 },
  VIS_FOG: { near: 20, far: 90 },
}

export const CAMERA = {
  FOV: 60,
  NEAR: 0.1,
  FAR: 200,
  CAM_Z: 10,
  FOCUS_DIST: 6.0,
  MAX_SCALE: 10,
  Z_GATE: 11,
}

export const GALLERY = {
  TOTAL: 500,
  SCALE: 16,
  LATERAL_OFFSET_RANGE: [-1, 1],
  DEPTH_OFFSET_RANGE: [-0.75, 0.75],
  SIZE_RANGE: [0.14, 0.3],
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
