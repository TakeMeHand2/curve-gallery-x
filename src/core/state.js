// 共享状态上下文
// 原 main.js 本质是"模块级单例互相引用"，这里按域聚合为单例对象，
// 避免模块拆分后的循环 import，且迁移 diff 最小。
// 模块各自读写 state.xxx，main.js 只负责按序装配。

import * as THREE from 'three'
import { createScratch } from '../utils/scratch.js'
import { COLORS } from '../config.js'

export const state = {
  // 渲染管线
  renderer: null,
  composer: null,
  bloomPass: null,
  scene: null,
  camera: null,
  textureLoader: null,
  galaxy: null,             // Galaxy 星空背景(galaxy.js)

  // 用户配置与画廊
  config: null,
  textures: [],
  planes: [],
  planeGroups: [],      // 实例渲染层（planes.js 创建，syncPlaneInstances 每帧同步）
  curve: null,
  focusTGate: null,
  currentPathIndex: 0,

  // 性能监控（帧率/动态 DPR 降级，诊断面板可读）
  perf: {
    fps: 60,
    frames: 0,
    lastFpsTime: 0,
    lowSince: 0,
    highSince: 0,
    reduced: false,
  },

  // 模式
  autoScroll: false,
  zoomMode: false,
  zoomedMesh: null,
  visualizerMode: false,
  visualizerTransitioning: false,

  // 鼠标归一化坐标(照片视差倾斜用,默认居中)
  pointerNdc: { x: 0, y: 0 },

  // 减弱动态(prefers-reduced-motion)
  reducedMotion: false,

  // 色彩增强模式(原始 ↔ 增强饱和度/对比度)
  colorBoost: false,

  // Galaxy 星空背景开关
  galaxyEnabled: true,

  // 点击光涟漪(ripples.js)
  ripples: [],

  // 照片感应光晕(鼠标悬停点亮)
  hoverGlowPlane: null,
  hoverGlowGroup: null,
  hoverGlowIndex: -1,

  // 画质档位 high | balanced | smooth
  quality: 'balanced',
  qualityThreshold: { low: 45, high: 55 },

  // 音频
  audio: {
    context: null,
    analyser: null,
    frequencyData: null,
    stream: null,
    initialized: false,
    bassHistory: new Array(24).fill(0),
    beatPulse: 0,
    lastBeatTime: 0,
  },

  // 视觉化器
  visualizer: {
    group: null,
    center: new THREE.Vector3(),
    orbit: { radius: 18, theta: 0, phi: 0.25, targetRadius: 18 },
    drag: { active: false, lastX: 0, lastY: 0 },
    autoRotate: true,
    savedCamProxyT: 0,
    toggleToken: 0,             // 过渡状态机令牌（旧回调校验）
    transitionTimeout: null,    // 过渡兜底定时器（可清理）
    renderErrorLogged: false,   // 主循环错误节流标记
    cameraMood: { thetaSpeed: 0.18, phiSwing: 0.03, radiusPulse: 0, roll: 0 },
    cameraMoodTarget: { thetaSpeed: 0.18, phiSwing: 0.03, radiusPulse: 0, roll: 0 },
    coreSphere: null,
    mirrorSphere: null,     // 镜像倒影球
    ringWalls: [],          // 能量环墙(空间纵深)
    coolRays: null,         // 冷光线(节拍扫过)
    // 拍点爆发链状态
    timeScale: 1,           // 时间脉冲(beat 定格→回弹)
    energyEnv: 0,           // 全局能量包络(attack 快 release 慢)
    bloomBeat: 0,           // Bloom 节拍调制系数
    lastBeatPulse: -9999,   // 时间脉冲节流(ms)
    lastBeatRipple: -9999,  // 节拍光波节流(ms)
    waveAge: 1,             // 圣核冲击波年龄(0-1)
    // 冲击元素扩展
    flare: null,            // 镜头光晕面片(全屏)
    shockWalls: [],         // 冲击光墙池
    lightning: null,        // 圣光裂痕闪电
    energyField: null,      // 全息能量场
    spectrumBarsOuter: null, // 外层频谱柱(3D 化)
    // 圣咏纪元元素
    crossRings: [],         // 圣光十字环
    satellites: [],         // 能量卫星
    armGroup: null,         // 旋臂光流
    glowSphere: null,
    haloMesh: null,           // 光晕层(Additive 发光,与主体两层分工)
    easterEgg: null,          // MP3↔MP4 联动彩蛋状态(模块内部管理)
    rings: [],
    waveformRings: [],
    halos: [],
    haloFlows: [],
    etherShell: null,
    angelicNotes: null,
    spectrumBars: null,
    spectrumBarDummy: new THREE.Object3D(),
    spectrumBarColors: null,
    particleSystem: null,
  },

  // 背景/雾代理（视觉模式进出时的淡入淡出）
  bgProxy: { ...COLORS.BACKGROUND_RGB },

  // 相机沿曲线缓动
  camProxy: { t: 0 },
  setCamT: null,
  targetT: 0,
  camPos: { x: 0, y: 0, z: 0 },

  // 缩放模式（enterZoom 写入，animate 的 zoomMode 分支读取）
  zoomTarget: new THREE.Vector3(),
  zoomLookAt: new THREE.Vector3(),

  // 每帧共享 scratch 对象（消除短生命周期分配）
  scratch: createScratch(),
}
