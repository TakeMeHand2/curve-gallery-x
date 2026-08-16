// 视觉化器主装配：玻璃球 / 辉光 / 轨道光环 / 流光 / 粒子壳 / 灯光 / 波形环 / 频谱条
// 数值与原始 main.js 的 createRingShaderMaterial (L458-516) + createVisualizer (L518-975) 逐字一致。
// 仅有的行为不变优化：模块级全局变量迁移到 state.visualizer 字段。

import * as THREE from 'three'
import {
  getDefaultPalette,
  createNoiseTexture,
  applyVisualizerPalette,
} from './palette.js'
import { createWaveformRings } from './waveform.js'
import { createSpectrumBars } from './spectrum.js'
import { createAngelicNotes } from './notes.js'
import { SPHERE_HEART } from '../config.js'
import noise from './shaders/noise.glsl?raw'
import fbm3 from './shaders/fbm3.glsl?raw'
import fbm4 from './shaders/fbm4.glsl?raw'
import sphereVertexBody from './shaders/sphereVertexBody.glsl?raw'
import sphereFragmentBody from './shaders/sphereFragmentBody.glsl?raw'
import ringVertex from './shaders/ringVertex.glsl?raw'
import ringFragment from './shaders/ringFragment.glsl?raw'
import particleVertex from './shaders/particleVertex.glsl?raw'
import particleFragment from './shaders/particleFragment.glsl?raw'
import haloVertex from './shaders/haloVertex.glsl?raw'
import haloFragment from './shaders/haloFragment.glsl?raw'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'

// 程序化影棚环境(PMREM + RoomEnvironment,three 内置,零外部资源):惰性生成一次,全局复用
let envMapCache = null
function getEnvMap(renderer) {
  if (envMapCache) return envMapCache
  const pmrem = new THREE.PMREMGenerator(renderer)
  const rt = pmrem.fromScene(new RoomEnvironment(), 0.04)
  envMapCache = rt.texture
  pmrem.dispose()
  return envMapCache
}

// 轨道光环材质（chromatic shimmer）
function createRingShaderMaterial(colorHex) {
  const color = new THREE.Color(colorHex)
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: color },
      uTime: { value: 0 },
      uAudio: { value: 0 },
      uBass: { value: 0 },
      uTreble: { value: 0 },
      uHueShift: { value: 0 },
    },
    vertexShader: ringVertex,
    fragmentShader: ringFragment,
    transparent: true,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  })
}

export function createVisualizer(state) {
  const v = state.visualizer

  const group = new THREE.Group()
  group.visible = false
  state.scene.add(group)
  v.group = group

  const defaultPalette = getDefaultPalette()
  const noiseTexture = createNoiseTexture(512)

  // Liquid glass sphere with flowing displacement and iridescent rim
  // 圣咏配色：珍珠白 / 淡金 / 暖金 / 淡玫瑰金（细分 24：影视级重构后降面数,片元决定视觉）
  const geometry = new THREE.IcosahedronGeometry(3, 24)
  const sphereMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uAudio: { value: 0 },
      uBass: { value: 0 },
      uTreble: { value: 0 },
      uBeat: { value: 0 },
      uWaveAge: { value: 1 },
      uHueShift: { value: 0 },
      uCrackAge: { value: 1 },
      // 圣心经文:心跳/生长/血管参数(uniform 名与 shader 一致)
      uHeartBeat: { value: 0 },
      uGrowAge: { value: 0 },
      uVesselScale: { value: SPHERE_HEART.vessel.scale },
      uBloodSpeed: { value: SPHERE_HEART.blood.speed },
      uNodeGlow: { value: SPHERE_HEART.node.glow },
      uNoiseTexture: { value: noiseTexture },
      uEnvMap: { value: null },
      uTintColor: { value: new THREE.Color(0xffffff) },
      uCoolCore: { value: new THREE.Color(0xffe8b0) },
      uWarmRim: { value: new THREE.Color(0xffd27a) },
      uRoseRim: { value: new THREE.Color(0xffc4ad) },
    },
    vertexShader: `${noise}\n${fbm3}\n${sphereVertexBody}`,
    fragmentShader: `${noise}\n${fbm4}\n${sphereFragmentBody}`,
    transparent: true,
    blending: THREE.NormalBlending,   // 主体实体质感(发光迁移至光晕层)
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  const coreSphere = new THREE.Mesh(geometry, sphereMat)
  group.add(coreSphere)
  v.coreSphere = coreSphere

  // 程序化影棚环境反射(PMREM + RoomEnvironment,惰性生成一次)
  sphereMat.uniforms.uEnvMap.value = getEnvMap(state.renderer)

  // 光晕层:Additive 发光(日冕/星核外溢/冲击波/燃烧扩散),与主体两层分工
  const haloMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uAudio: { value: 0 },
      uBass: { value: 0 },
      uBeat: { value: 0 },
      uWaveAge: { value: 1 },
      uBurnAge: { value: 1 },
      uWarmRim: { value: new THREE.Color(0xffd27a) },
      uCoolCore: { value: new THREE.Color(0xffe8b0) },
    },
    vertexShader: haloVertex,
    fragmentShader: `${noise}\n${haloFragment}`,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  const haloMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(3.12, 12), haloMat)
  group.add(haloMesh)
  v.haloMesh = haloMesh

  // 镜像倒影球:下方倒置影球(简化 shader:暖金 fresnel 倒影 + 星核辉光,透明度独立)
  const mirrorMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uAudio: { value: 0 },
      uBass: { value: 0 },
      uBeat: { value: 0 },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vPosition;
      varying vec3 vWorldPosition;
      uniform float uTime;
      uniform float uBass;
      void main() {
        vNormal = normalize(normalMatrix * normal);
        vPosition = position;
        float t = uTime * 0.35;
        float pulse = 1.0 + sin(position.x * 0.5 + t) * sin(position.y * 0.5 + t) * 0.08 + uBass * 0.15;
        vec3 newPos = position + normal * pulse * 0.15;
        vWorldPosition = (modelMatrix * vec4(newPos, 1.0)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(newPos, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uAudio;
      uniform float uBeat;
      varying vec3 vNormal;
      varying vec3 vPosition;
      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorldPosition);
        float fresnel = pow(1.0 - abs(dot(normalize(vNormal), viewDir)), 2.2);
        float distCore = length(vPosition);
        float coreGlow = exp(-distCore * 1.8) * (0.15 + uAudio * 0.3 + uBeat * 0.5);
        vec3 color = mix(vec3(0.35, 0.28, 0.2), vec3(1.0, 0.85, 0.6), fresnel);
        color += vec3(1.0, 0.8, 0.5) * coreGlow;
        float alpha = (0.1 + fresnel * 0.3 + coreGlow * 0.25) * 0.45;
        gl_FragColor = vec4(color, clamp(alpha, 0.0, 0.4));
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  const mirrorSphere = new THREE.Mesh(geometry, mirrorMat)
  mirrorSphere.position.y = -7.4
  mirrorSphere.scale.y = -1
  group.add(mirrorSphere)
  v.mirrorSphere = mirrorSphere

  // 以太膜外层壳：液态表面的柔光薄膜（低模球，缓慢自转 + 呼吸）
  const etherShell = new THREE.Mesh(
    new THREE.SphereGeometry(3.18, 48, 48),
    new THREE.MeshBasicMaterial({
      color: 0xfff2dd,
      transparent: true,
      opacity: 0.035,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  )
  group.add(etherShell)
  v.etherShell = etherShell

  // 天使光环（halo）：金色薄环，环绕圣光球，缓慢自转（转速提升，转动可见）
  // 涟漪 shader:环面相位波纹持续扩散,节拍时波纹强度脉冲
  const HALO_CONFIG = [
    { radius: 4.2, tiltX: 0.2, opacity: 0.3, speed: 0.008 },
    { radius: 6.6, tiltX: -0.14, opacity: 0.22, speed: -0.006 },
    { radius: 9.6, tiltX: 0.38, opacity: 0.16, speed: 0.004 },
  ]
  // 圆形光点纹理（光环上的流光光点）
  const dotCanvas = document.createElement('canvas')
  dotCanvas.width = 32
  dotCanvas.height = 32
  const dotCtx = dotCanvas.getContext('2d')
  const dg = dotCtx.createRadialGradient(16, 16, 1, 16, 16, 15)
  dg.addColorStop(0, 'rgba(255, 255, 255, 1)')
  dg.addColorStop(0.4, 'rgba(255, 235, 190, 0.5)')
  dg.addColorStop(1, 'rgba(255, 220, 160, 0)')
  dotCtx.fillStyle = dg
  dotCtx.fillRect(0, 0, 32, 32)
  const dotTexture = new THREE.CanvasTexture(dotCanvas)
  dotTexture.colorSpace = THREE.SRGBColorSpace

  v.halos = HALO_CONFIG.map((cfg) => {
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(cfg.radius - 0.05, cfg.radius + 0.05, 160, 1),
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uAudio: { value: 0 },
          uBeat: { value: 0 },
          uOpacity: { value: cfg.opacity },
        },
        vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `
          uniform float uTime;
          uniform float uAudio;
          uniform float uBeat;
          uniform float uOpacity;
          varying vec2 vUv;
          void main() {
            // 环面涟漪:沿环周相位波 + 内外缘衰减(水面波纹感)
            float ripple = sin(vUv.x * 40.0 - uTime * 2.2) * 0.5 + 0.5;
            float ripple2 = sin(vUv.x * 80.0 - uTime * 3.5) * 0.5 + 0.5;
            float edge = 1.0 - abs(vUv.y - 0.5) * 2.0;
            float alpha = edge * (0.35 + ripple * 0.45 + ripple2 * 0.2)
              * uOpacity * (1.0 + uAudio * 0.6 + uBeat * 1.4);
            vec3 color = mix(vec3(1.0, 0.85, 0.55), vec3(1.0, 0.96, 0.82), ripple);
            gl_FragColor = vec4(color, clamp(alpha, 0.0, 0.8));
          }
        `,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    )
    halo.rotation.x = cfg.tiltX
    halo.userData = { speed: cfg.speed, baseOpacity: cfg.opacity, baseRadius: cfg.radius }
    group.add(halo)

    // 沿环流光光点：4 个微型光点沿环匀速流动（光环如水面流光）
    const dots = []
    for (let j = 0; j < 4; j++) {
      const dot = new THREE.Sprite(new THREE.SpriteMaterial({
        map: dotTexture,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }))
      dot.scale.setScalar(0.09)
      dot.userData = {
        flowAngle: (j / 4) * Math.PI * 2,
        // 每帧增量（60fps 下 ≈ 0.25-0.6 rad/s），方向交替
        flowSpeed: ((0.25 + Math.random() * 0.35) / 60) * (j % 2 === 0 ? 1 : -1),
      }
      halo.add(dot)
      dots.push(dot)
    }
    return halo
  })
  // 流光光点引用（update 中统一更新流动角度）
  v.haloFlows = v.halos.map((halo) => ({
    halo,
    dots: halo.children.filter((c) => c.isSprite),
  }))

  // Thin flowing orbital rings with chromatic shimmer
  const ringPalette = defaultPalette.map((c) => c.getHex())
  const ringRadii = [4.0, 5.4, 7.0, 8.8, 10.8, 13.0]
  v.rings = ringPalette.map((color, i) => {
    const radius = ringRadii[i % ringRadii.length]
    const ringGeo = new THREE.TorusGeometry(radius, 0.006, 10, 240)
    const ringMat = createRingShaderMaterial(color)
    const ring = new THREE.Mesh(ringGeo, ringMat)
    ring.rotation.x = Math.random() * Math.PI
    ring.rotation.y = Math.random() * Math.PI
    ring.userData.baseRadius = radius
    ring.userData.tiltAxis = new THREE.Vector3(
      Math.random() - 0.5,
      Math.random() - 0.5,
      Math.random() - 0.5
    ).normalize()
    ring.userData.spinSpeed = 0.003 + Math.random() * 0.006
    ring.userData.precessionSpeed = 0.0005 + Math.random() * 0.001
    group.add(ring)
    return ring
  })

  // 中央和氛围光
  const centerLight = new THREE.PointLight(0xffffff, 20, 40)
  centerLight.userData.isCenterLight = true
  group.add(centerLight)
  const ambient = new THREE.AmbientLight(0x303040, 0.7)
  ambient.userData.isAmbientLight = true
  group.add(ambient)

  // 能量环墙(空间纵深):远处大环,音乐高潮时亮起/加速旋转
  const ringWalls = [22, 28].map((radius, i) => {
    const wall = new THREE.Mesh(
      new THREE.TorusGeometry(radius, 0.004, 8, 240),
      new THREE.MeshBasicMaterial({
        color: 0xffe0b0,
        transparent: true,
        opacity: 0.038,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    )
    wall.rotation.x = (i === 0 ? 0.5 : -0.42) + Math.PI / 2
    wall.userData.dir = i % 2 === 0 ? 1 : -1
    group.add(wall)
    return wall
  })
  v.ringWalls = ringWalls

  // 冷光线:冷青细光线环绕球体,节拍时扫过(与暖金碰撞)
  const coolRayGroup = new THREE.Group()
  coolRayGroup.name = 'coolRays'
  for (let i = 0; i < 8; i++) {
    const ray = new THREE.Mesh(
      new THREE.PlaneGeometry(0.015, 7 + Math.random() * 3),
      new THREE.MeshBasicMaterial({
        color: 0x9fd8ff,
        transparent: true,
        opacity: 0.045,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    )
    const angle = (i / 8) * Math.PI * 2
    const r = 9 + Math.random() * 3
    ray.position.set(Math.cos(angle) * r, (Math.random() - 0.5) * 4, Math.sin(angle) * r)
    ray.lookAt(0, 0, 0)
    coolRayGroup.add(ray)
  }
  group.add(coolRayGroup)
  v.coolRays = coolRayGroup

  // 羽毛粒子（angelic dust）：白/金为主，更小更密，营造轻盈圣洁氛围
  // 减弱动态或 smooth 画质时粒子减半
  const particleCount = state.reducedMotion || state.quality === 'smooth' ? 900 : 1500
  const pos = new Float32Array(particleCount * 3)
  const color = new Float32Array(particleCount * 3)
  const sizes = new Float32Array(particleCount)
  const phases = new Float32Array(particleCount)

  // 珍珠白主色 + 少量暖金点缀
  const WHITE = { r: 1, g: 1, b: 1 }
  const GOLD = { r: 1, g: 0.92, b: 0.75 }

  for (let i = 0; i < particleCount; i++) {
    const r = 3 + Math.random() * 10
    const theta = Math.random() * Math.PI * 2
    const phi = Math.acos(2 * Math.random() - 1)

    const x = r * Math.sin(phi) * Math.cos(theta)
    const y = r * Math.sin(phi) * Math.sin(theta)
    const z = r * Math.cos(phi)

    pos[i * 3] = x
    pos[i * 3 + 1] = y
    pos[i * 3 + 2] = z

    const c = Math.random() < 0.2 ? GOLD : WHITE
    color[i * 3] = c.r
    color[i * 3 + 1] = c.g
    color[i * 3 + 2] = c.b

    sizes[i] = 0.02 + Math.random() * 0.05
    phases[i] = Math.random() * Math.PI * 2
  }

  const pGeo = new THREE.BufferGeometry()
  pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  pGeo.setAttribute('color', new THREE.BufferAttribute(color, 3))
  pGeo.setAttribute('size', new THREE.BufferAttribute(sizes, 1))
  pGeo.setAttribute('phase', new THREE.BufferAttribute(phases, 1))

  const pMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uAudio: { value: 0 },
      uBass: { value: 0 },
      uTreble: { value: 0 },
    },
    vertexShader: particleVertex,
    fragmentShader: particleFragment,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    vertexColors: true,
  })

  const particleSystem = new THREE.Points(pGeo, pMat)
  group.add(particleSystem)
  v.particleSystem = particleSystem

  // Accent light themed by the gallery palette(1 盏,配角克制)
  defaultPalette.slice(0, 1).forEach((col, i) => {
    const light = new THREE.PointLight(col.clone(), 40, 50)
    light.userData.paletteIndex = i
    const angle = (i / 1) * Math.PI * 2
    light.position.set(Math.cos(angle) * 10, Math.sin(angle) * 10, 6)
    group.add(light)
  })

  // Audio-reactive waveform rings
  createWaveformRings(state, group)

  // Circular spectrum bars
  createSpectrumBars(state, group)

  // Angelic notes: celestial spirits orbiting the holy light
  createAngelicNotes(state, group)

  // ---- 冲击元素扩展 ----

  // 镜头光晕脉冲:全屏径向光晕(beat 闪爆,仅 visualizer 模式显示)
  const flareMat = new THREE.ShaderMaterial({
    uniforms: { uBeat: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.9999, 1.0); }`,
    fragmentShader: `
      uniform float uBeat;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv - 0.5;
        float d = length(p);
        float glow = exp(-d * d * 14.0);
        vec3 color = mix(vec3(1.0, 0.95, 0.85), vec3(1.0, 0.7, 0.45), d * 2.0);
        float alpha = glow * (0.03 + uBeat * 0.32);
        gl_FragColor = vec4(color, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: false,
  })
  const flare = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), flareMat)
  flare.renderOrder = 999
  flare.visible = false
  state.scene.add(flare)
  v.flare = flare

  // 冲击光墙池:beat 水平冲击波(2 个池化,环形渐变面片)
  const shockWalls = []
  for (let i = 0; i < 2; i++) {
    const wall = new THREE.Mesh(
      new THREE.RingGeometry(0.9, 1.0, 96),
      new THREE.MeshBasicMaterial({
        color: 0xffd98a,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    )
    wall.rotation.x = -Math.PI / 2 + (i === 0 ? 0.15 : -0.15)
    wall.visible = false
    group.add(wall)
    shockWalls.push({ mesh: wall, age: 1 })
  }
  v.shockWalls = shockWalls

  // 圣光裂痕闪电:节拍闪现(4 条分形折线,64 顶点)
  const boltPositions = new Float32Array(4 * 4 * 3)
  const boltGeo = new THREE.BufferGeometry()
  boltGeo.setAttribute('position', new THREE.BufferAttribute(boltPositions, 3))
  const boltMat = new THREE.LineBasicMaterial({
    color: 0xffe6b0,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
  const bolt = new THREE.LineSegments(boltGeo, boltMat)
  group.add(bolt)
  v.lightning = { line: bolt, positions: boltPositions, age: 1 }

  // 全息能量场:球体下方圆形网格(极坐标线 + 径向脉冲环)
  const fieldMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uEnergy: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float uTime;
      uniform float uEnergy;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv - 0.5;
        float r = length(p) * 2.0;
        float ang = atan(p.y, p.x);
        float gridR = abs(fract(r * 6.0 - uTime * 0.05) - 0.5) * 2.0;
        float gridA = abs(fract(ang / 6.28318 * 24.0 - uTime * 0.02) - 0.5) * 2.0;
        float line = smoothstep(0.96, 1.0, max(gridR, gridA));
        float ring = smoothstep(0.04, 0.0, abs(fract(r * 2.0 - uTime * 0.12) - 0.5) * 2.0 - 0.5);
        float fade = smoothstep(1.0, 0.6, r);
        float alpha = (line * 0.7 + ring * 0.25) * fade * (0.075 + uEnergy * 0.18);
        gl_FragColor = vec4(vec3(1.0, 0.85, 0.6), alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  const field = new THREE.Mesh(new THREE.CircleGeometry(14, 64), fieldMat)
  field.rotation.x = -Math.PI / 2
  field.position.y = -2.0
  group.add(field)
  v.energyField = field

  // ---- 圣咏纪元元素 ----

  // 圣光十字环:2 条正交大环(哥特玫瑰窗),环面十字光斑
  const crossRingMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uAudio: { value: 0 }, uBeat: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float uTime;
      uniform float uAudio;
      uniform float uBeat;
      varying vec2 vUv;
      void main() {
        // 每 90° 一个十字光斑(玫瑰窗分段)
        float seg = fract(vUv.x * 4.0);
        float cross = smoothstep(0.3, 0.5, seg) * smoothstep(0.78, 0.62, seg);
        float alpha = (0.12 + cross * 0.88) * (0.26 + uAudio * 0.4 + uBeat * 0.6);
        vec3 color = mix(vec3(1.0, 0.8, 0.5), vec3(1.0, 0.95, 0.8), cross);
        gl_FragColor = vec4(color, clamp(alpha, 0.0, 0.85));
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  const crossRings = [
    { radius: 11, axis: 'x' },
    { radius: 13, axis: 'y' },
  ].map((cfg) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(cfg.radius, 0.008, 8, 240), crossRingMat.clone())
    if (cfg.axis === 'x') ring.rotation.y = Math.PI / 2
    ring.userData.dir = cfg.axis === 'x' ? 1 : -1
    ring.userData.rotAxis = cfg.axis === 'x' ? 'x' : 'y'
    group.add(ring)
    return ring
  })
  v.crossRings = crossRings

  // 能量卫星:3 颗小光球绕主球公转(圣光原子),带光尾残影
  const satelliteMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uBeat: { value: 0 } },
    vertexShader: `varying vec3 vNormal; varying vec3 vWorldPosition; void main() {
      vNormal = normalize(normalMatrix * normal);
      vWorldPosition = (modelMatrix * vec4(position, 1.0)).xyz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
    fragmentShader: `
      uniform float uTime;
      uniform float uBeat;
      varying vec3 vNormal;
      varying vec3 vWorldPosition;
      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorldPosition);
        float fresnel = pow(1.0 - abs(dot(normalize(vNormal), viewDir)), 2.5);
        float pulse = 0.55 + sin(uTime * 3.0 + vWorldPosition.x) * 0.15;
        vec3 color = vec3(1.0, 0.9, 0.65) * (0.25 + fresnel * 1.3 + uBeat * 0.9 + pulse * 0.3);
        gl_FragColor = vec4(color, 0.9);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  const satellites = []
  for (let i = 0; i < 3; i++) {
    const sat = new THREE.Mesh(new THREE.SphereGeometry(0.35, 24, 24), satelliteMat.clone())
    sat.userData = {
      radius: 6.5 + i * 1.5,
      tilt: 0.4 + i * 0.5,
      speed: (0.2 + i * 0.12) * (i % 2 === 0 ? 1 : -1),
      angle: (i / 3) * Math.PI * 2,
      ghosts: [],
    }
    group.add(sat)
    // 光尾残影(2 个 sprite)
    for (let g = 0; g < 2; g++) {
      const ghost = new THREE.Sprite(new THREE.SpriteMaterial({
        map: dotTexture,
        transparent: true,
        opacity: 0.25,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }))
      ghost.scale.setScalar(0.24)
      group.add(ghost)
      sat.userData.ghosts.push(ghost)
    }
    satellites.push(sat)
  }
  v.satellites = satellites

  // 旋臂光流:2 条对数螺旋光带(微型银河旋臂)
  const armMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uEnergy: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float uTime;
      uniform float uEnergy;
      varying vec2 vUv;
      void main() {
        // 沿管流动光点(星尘)
        float flow = fract(vUv.x * 8.0 - uTime * 0.15);
        float dot = smoothstep(0.0, 0.06, flow) * smoothstep(0.3, 0.24, flow);
        vec3 color = vec3(1.0, 0.9, 0.7) * (0.06 + dot * 0.6 + uEnergy * 0.12);
        gl_FragColor = vec4(color, clamp(0.09 + dot * 0.5, 0.0, 0.6));
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  const armGroup = new THREE.Group()
  for (let a = 0; a < 2; a++) {
    // 对数螺旋采样点(半径 4→16,约 1.5 圈)
    const points = []
    for (let i = 0; i <= 80; i++) {
      const t = i / 80
      const r = 4 + t * 12
      const ang = t * Math.PI * 3 + a * Math.PI
      points.push(new THREE.Vector3(Math.cos(ang) * r, Math.sin(t * Math.PI) * 0.8, Math.sin(ang) * r))
    }
    const curve = new THREE.CatmullRomCurve3(points)
    const arm = new THREE.Mesh(new THREE.TubeGeometry(curve, 80, 0.02, 6, false), armMat.clone())
    armGroup.add(arm)
  }
  group.add(armGroup)
  v.armGroup = armGroup

  // Initialize with the default warm gallery palette
  applyVisualizerPalette(state, defaultPalette)
}
