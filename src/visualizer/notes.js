// 圣咏音符：天使圣灵环绕圣光球公转盘旋，随音高在 5 层轨道间漂浮升降，
// 随节拍震颤发光。五线谱退化为 5 层极淡的轨道光影（魂魄），音符是绝对主角。
// 全新设计：珍珠白音符 + 内建金色光晕。

import * as THREE from 'three'

// ---------- 布局参数 ----------
const NOTE_COUNT = 40           // 音符数（圣灵）—— 光阴长河密集光流
const NOTES_PER_ORBIT = 8       // 每条轨道上的音符数
const NOTE_SCALE_MIN = 0.5      // 音符基础尺寸（更密更小，成河）
const NOTE_SCALE_MAX = 0.68
const BIN_RANGE = 0.6           // 频段采样上限
const NOTE_TYPES = ['quarter', 'eighth', 'beamed']
// 5 层轨道（五线谱的魂魄）：半径 / 倾角 / 垂直偏移 / 极淡不透明度 —— 三维交织
const ORBIT_CONFIG = [
  { radius: 4.8, tiltX: -0.22, yOffset: -1.2, opacity: 0.09 },
  { radius: 5.85, tiltX: 0.16, yOffset: -0.6, opacity: 0.075 },
  { radius: 6.9, tiltX: -0.08, yOffset: 0, opacity: 0.06 },
  { radius: 7.95, tiltX: 0.3, yOffset: 0.7, opacity: 0.055 },
  { radius: 9.0, tiltX: -0.28, yOffset: 1.4, opacity: 0.05 },
]
const ORBIT_COLOR = 0xffe8c8   // 淡金珍珠白
const PITCH_RADIAL = 0.28      // 音高 → 轨道间径向漂浮系数
const ORBIT_ECCENTRICITY = 0.12 // 椭圆公转：远近穿梭视差
const PARALLAX_PULSE = 0.12    // 公转位置 → 大小脉动（近大远小）
// 光河底色带（光阴长河辉光）
const RIVER_BAND_RADIUS = 0.10  // 宽光带截面半径
const RIVER_BAND_OPACITY = 0.035
const RIVER_GLOW_DOTS = 4       // 每条光带上的河床光点数(减法收敛)
const RIVER_DOT_SCALE = 0.5

// ---------- 音符纹理（128px：珍珠白音符 + 内建金色光晕，更饱满） ----------

function drawNoteKind(ctx, kind) {
  ctx.clearRect(0, 0, 128, 128)

  // 柔和金色光晕（径向渐变，光点中心在音符位置）
  const glow = ctx.createRadialGradient(61, 59, 5, 61, 59, 61)
  glow.addColorStop(0, 'rgba(255, 226, 168, 0.5)')
  glow.addColorStop(0.35, 'rgba(255, 214, 140, 0.16)')
  glow.addColorStop(1, 'rgba(255, 214, 140, 0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, 128, 128)

  // 珍珠白音符主体（白色渐变填充 + 高光点）
  const body = ctx.createLinearGradient(0, 10, 0, 83)
  body.addColorStop(0, '#ffffff')
  body.addColorStop(1, '#ffe9cf')
  ctx.fillStyle = body
  ctx.strokeStyle = '#ffffff'

  const head = (x, y) => {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(-0.3)
    ctx.beginPath()
    ctx.ellipse(0, 0, 14, 10, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }
  const stem = (x, top, bottom) => {
    ctx.fillRect(x - 1.3, top, 2.6, bottom - top)
  }
  const flag = (topX, topY) => {
    ctx.beginPath()
    ctx.moveTo(topX, topY)
    ctx.quadraticCurveTo(topX + 22, topY + 4, topX + 19, topY + 25)
    ctx.lineWidth = 3.4
    ctx.stroke()
  }

  if (kind === 'quarter') {
    head(45, 67)
    stem(56, 11, 67)
  } else if (kind === 'eighth') {
    head(40, 67)
    stem(51, 11, 67)
    flag(51, 11)
  } else {
    head(35, 67)
    head(77, 67)
    stem(45, 11, 67)
    stem(88, 11, 67)
    ctx.fillRect(45, 7, 45, 5)
  }
}

function createNoteTexture(kind) {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 128
  drawNoteKind(canvas.getContext('2d'), kind)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

// 柔和光点纹理（光河河床辉光）
function createGlowTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 64
  const ctx = canvas.getContext('2d')
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30)
  g.addColorStop(0, 'rgba(255, 255, 255, 1)')
  g.addColorStop(0.35, 'rgba(255, 235, 190, 0.4)')
  g.addColorStop(1, 'rgba(255, 220, 160, 0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 64, 64)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

// ---------- 创建：5 轨道环 + 16 圣咏音符 ----------

export function createAngelicNotes(state, parent) {
  const v = state.visualizer
  const textures = {
    quarter: createNoteTexture('quarter'),
    eighth: createNoteTexture('eighth'),
    beamed: createNoteTexture('beamed'),
  }
  const bins = state.audio.frequencyData?.length || 512

  const group = new THREE.Group()
  parent.add(group)

  // 5 层轨道环（五线谱的魂魄）：倾斜 + 垂直偏移，在三维空间交织
  const orbitLines = []
  for (let i = 0; i < ORBIT_CONFIG.length; i++) {
    const cfg = ORBIT_CONFIG[i]
    const line = new THREE.Mesh(
      new THREE.TorusGeometry(cfg.radius, 0.003, 8, 160),
      new THREE.MeshBasicMaterial({
        color: ORBIT_COLOR,
        transparent: true,
        opacity: cfg.opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    )
    line.rotation.x = cfg.tiltX
    line.position.y = cfg.yOffset
    group.add(line)
    orbitLines.push(line)
  }

  // 光河底色带：每条轨道一条宽光带 + 河床光点（光阴长河辉光底色）
  const glowTexture = createGlowTexture()
  const riverBands = []
  for (let i = 0; i < ORBIT_CONFIG.length; i++) {
    const cfg = ORBIT_CONFIG[i]
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(cfg.radius, RIVER_BAND_RADIUS, 8, 160),
      new THREE.MeshBasicMaterial({
        color: 0xffe9c4,
        transparent: true,
        opacity: RIVER_BAND_OPACITY,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    )
    band.rotation.x = cfg.tiltX
    band.position.y = cfg.yOffset
    group.add(band)

    // 河床光点：沿带分布，随带缓慢旋转（河面光流）
    const dots = []
    for (let j = 0; j < RIVER_GLOW_DOTS; j++) {
      const dot = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glowTexture,
        transparent: true,
        opacity: 0.05,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }))
      dot.scale.setScalar(RIVER_DOT_SCALE)
      const a = (j / RIVER_GLOW_DOTS) * Math.PI * 2 + Math.random() * 0.3
      const r = cfg.radius + (Math.random() - 0.5) * 0.5
      dot.position.set(Math.cos(a) * r, 0, Math.sin(a) * r)
      band.add(dot)
      dots.push(dot)
    }
    riverBands.push({ band, dots })
  }

  // 40 个圣咏音符（主角）：每条轨道 8 个，相位错开如密集光流
  const notes = []
  const noteSprites = []
  for (let i = 0; i < NOTE_COUNT; i++) {
    const kind = NOTE_TYPES[i % NOTE_TYPES.length]
    const texture = textures[kind]
    const makeSprite = (opacity) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }))
      s.userData = {}
      group.add(s)
      noteSprites.push(s)
      return s
    }

    const sprite = makeSprite(0.85)
    // 减弱动态时关闭光尾残影
    const ghosts = state.reducedMotion ? [] : [makeSprite(0.22)] // 1 个光尾残影(性能平衡)
    const orbitIdx = Math.floor(i / NOTES_PER_ORBIT)
    const cfg = ORBIT_CONFIG[orbitIdx]
    const direction = i % 2 === 0 ? 1 : -1 // 顺逆交错，圣歌环绕
    notes.push({
      orbitIdx,
      tiltX: cfg.tiltX,
      yOffset: cfg.yOffset,
      // 轨道附近随机基准半径
      baseRadius: cfg.radius + (Math.random() - 0.5) * 0.4,
      angle: ((i % NOTES_PER_ORBIT) / NOTES_PER_ORBIT) * Math.PI * 2 + Math.random() * 0.2,
      // 公转速度与频段挂钩：低频慢、高频快
      orbitSpeed: direction * (0.1 + (i / NOTE_COUNT) * 0.2),
      bin: Math.floor((i / NOTE_COUNT) * bins * BIN_RANGE),
      currentPitch: 4,
      energy: 0,
      phase: Math.random() * Math.PI * 2,
      baseScale: NOTE_SCALE_MIN + Math.random() * (NOTE_SCALE_MAX - NOTE_SCALE_MIN),
      sprite,
      ghosts,
    })
  }

  v.angelicNotes = { group, orbitLines, riverBands, notes, noteSprites, lastTime: 0 }

  // 星座连线(光谱链):按频段 bin 排序的相邻音符两两连线,随音符流动
  const order = notes.map((_, i) => i).sort((a, b) => notes[a].bin - notes[b].bin)
  const constPositions = new Float32Array(NOTE_COUNT * 2 * 3)
  const constAttr = new THREE.BufferAttribute(constPositions, 3)
  constAttr.setUsage(THREE.DynamicDrawUsage)
  const constGeo = new THREE.BufferGeometry()
  constGeo.setAttribute('position', constAttr)
  const constMat = new THREE.LineBasicMaterial({
    color: 0xffd98a,
    transparent: true,
    opacity: 0.08,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
  const constLine = new THREE.LineSegments(constGeo, constMat)
  group.add(constLine)
  v.angelicNotes.constellation = {
    line: constLine,
    order,
    positions: constPositions,
    attr: constAttr,
  }
}

// ---------- 每帧更新：细水般流动 / 音高漂浮 / 节拍震颤 ----------
// 音符不再做刚性公转，而是多频正弦叠加的流体扰动轨迹：
// 角速度有急有缓、径向流体游动、高度多频漂浮，如细水中的光点流淌。

export function updateAngelicNotes(state, time, levels) {
  const v = state.visualizer
  const a = v.angelicNotes
  if (!a || !a.group) return

  const { overall, beat } = levels
  const bins = state.audio.frequencyData?.length || 0
  const dt = Math.min(0.1, a.lastTime ? time - a.lastTime : 0.016)
  a.lastTime = time

  // 轨道环随整体能量轻微呼吸
  a.orbitLines.forEach((line, i) => {
    line.material.opacity = ORBIT_CONFIG[i].opacity * (0.6 + overall * 0.5)
  })

  // 光河底色带：缓慢旋转（河面光流）+ 随能量呼吸
  if (a.riverBands) {
    for (const { band, dots } of a.riverBands) {
      band.rotation.y += 0.0008 + overall * 0.0015
      band.material.opacity = RIVER_BAND_OPACITY * (0.6 + overall * 0.8)
      for (const dot of dots) {
        dot.material.opacity = 0.04 + overall * 0.05 + beat * 0.06
      }
    }
  }

  // 整组圣坛悬浮（空间纵深呼吸）
  a.group.position.y = Math.sin(time * 0.3) * 0.4

  // 圣咏音符
  for (const d of a.notes) {
    // 频段能量（有音频取真实频段，无音频正弦模拟）
    let value
    if (bins > 0 && state.audio.frequencyData) {
      value = state.audio.frequencyData[Math.min(d.bin, bins - 1)] / 255
    } else {
      value = (Math.sin(time * 1.3 + d.phase) * 0.5 + 0.5) * (0.3 + overall * 0.7)
    }
    d.energy += (value - d.energy) * 0.18

    // 细水角速度：基础公转 + 多频流体脉动（有急有缓）
    const flowSpeed = d.orbitSpeed * (1 + overall * 0.6 + beat * 0.4)
      + Math.sin(time * 0.9 + d.phase) * 0.12
      + Math.sin(time * 1.7 + d.phase * 1.3) * 0.07
    d.angle += flowSpeed * dt

    // 音高 → 轨道间径向漂浮（5 线 4 间语义，但音符才是主角）
    const targetPitch = value * 8
    d.currentPitch += (targetPitch - d.currentPitch) * 0.18
    const pitchR = (d.currentPitch - 4) * PITCH_RADIAL

    // 径向流体游动：椭圆远近 + 慢速水波漂移（多频叠加）
    const a0 = d.angle
    const r = d.baseRadius
      * (1 + ORBIT_ECCENTRICITY * Math.sin(2 * a0 + d.phase)
        + 0.06 * Math.sin(time * 0.6 + d.phase * 2))
      + pitchR

    // 倾斜轨道上的位置（绕 X 轴旋转 tiltX）
    const x = Math.cos(a0) * r
    const y0 = Math.sin(a0) * r
    const st = Math.sin(d.tiltX)
    const ct = Math.cos(d.tiltX)

    // 高度多频漂浮（3 频率递减，细水起伏）：幅度随轨道半径增大
    const floatAmp = 0.6 + d.baseRadius * 0.05
    const floatY = Math.sin(time * 0.5 + d.phase) * floatAmp
      + Math.sin(time * 0.9 + d.phase * 1.7) * floatAmp * 0.45
      + Math.sin(time * 1.4 + d.phase * 0.6) * floatAmp * 0.2
    const y = -y0 * st + d.yOffset
      + floatY
      + (d.currentPitch - 4) * 0.18
      + beat * 0.35 * value
    const z = y0 * ct

    const sprite = d.sprite
    sprite.position.set(x, y, z)

    // 节拍震颤 + 近大远小视差脉动 + 随波自转
    const pulse = 1 + beat * 0.45 + d.energy * 0.15
    const parallax = 1 + PARALLAX_PULSE * Math.sin(a0 + d.phase)
    sprite.scale.setScalar(d.baseScale * pulse * parallax)
    sprite.material.opacity = Math.min(1, 0.85 + beat * 0.15)
    // 过曝白闪:beat 时音符瞬时偏白(additive 下 >1 产生过曝感),平时恢复纯白
    sprite.material.color.setScalar(1 + beat * 0.6)
    sprite.material.rotation =
      Math.sin(time * 0.4 + d.phase) * 0.06
      + Math.sin(time * 1.1 + d.phase * 1.4) * 0.04

    // 羽毛光尾（角度滞后，跟随流体轨迹）
    d.ghosts.forEach((g, k) => {
      const lag = (k + 1) * 0.06
      const ga = a0 - lag
      const gr = d.baseRadius
        * (1 + ORBIT_ECCENTRICITY * Math.sin(2 * ga + d.phase)
          + 0.06 * Math.sin(time * 0.6 + d.phase * 2))
        + pitchR
      const gy = -Math.sin(ga) * gr * st + d.yOffset + floatY
        + (d.currentPitch - 4) * 0.18 + beat * 0.35 * value
      g.position.set(
        Math.cos(ga) * gr,
        gy,
        Math.sin(ga) * gr * ct
      )
      g.material.opacity = (k === 0 ? 0.22 : 0.11) * (0.6 + overall * 0.4)
      g.scale.copy(sprite.scale)
    })
  }

  // 星座连线（光谱链）：相邻音符连线跟随运动，透明度随平均能量
  if (a.constellation) {
    const { line, order, positions, attr } = a.constellation
    let energySum = 0
    for (let i = 0; i < order.length; i++) {
      const pos = a.notes[order[i]].sprite.position
      const o = i * 6
      positions[o] = pos.x
      positions[o + 1] = pos.y
      positions[o + 2] = pos.z
      const next = a.notes[order[(i + 1) % order.length]].sprite.position
      positions[o + 3] = next.x
      positions[o + 4] = next.y
      positions[o + 5] = next.z
      energySum += a.notes[order[i]].energy
    }
    attr.needsUpdate = true
    line.material.opacity = 0.06 + (energySum / order.length) * 0.18
  }
}
