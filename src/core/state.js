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

  // 用户配置与画廊
  config: null,
  textures: [],
  planes: [],
  curve: null,
  focusTGate: null,
  currentPathIndex: 0,

  // 模式
  autoScroll: false,
  zoomMode: false,
  zoomedMesh: null,
  visualizerMode: false,
  visualizerTransitioning: false,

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
    cameraMood: { thetaSpeed: 0.18, phiSwing: 0.03, radiusPulse: 0, roll: 0 },
    cameraMoodTarget: { thetaSpeed: 0.18, phiSwing: 0.03, radiusPulse: 0, roll: 0 },
    coreSphere: null,
    glowSphere: null,
    rings: [],
    waveformRings: [],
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
