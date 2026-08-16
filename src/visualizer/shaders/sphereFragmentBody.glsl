// 圣咏液态球 - 片元着色(质感升级):
// 表面质感层(NormalBlending):液态表面 + 程序化环境反射 + 各向异性高光 + 轮廓光 + SSS 内部渗出
// 发光感(日冕/星核外溢/冲击波/燃烧)已迁移至光晕层(haloFragment,Additive)
// 能量守恒:最终 Reinhard 归一化(亮部不过曝)

varying vec3 vNormal;
varying vec3 vPosition;
varying vec2 vUv;
varying vec3 vWorldPosition;
uniform float uTime;
uniform float uAudio;
uniform float uBass;
uniform float uTreble;
uniform float uBeat;
uniform float uWaveAge;
uniform float uHueShift;
uniform float uCrackAge;
uniform float uHeartBeat;   // 心跳脉冲(beat=心跳,血管整网亮起)
uniform float uGrowAge;     // 活体经文生长进度(0→1)
uniform float uVesselScale; // 血管经文网络尺度
uniform float uBloodSpeed;  // 血液光液速度
uniform float uNodeGlow;    // 血管节点符纹亮度
uniform sampler2D uNoiseTexture;
uniform samplerCube uEnvMap;
uniform vec3 uTintColor;
uniform vec3 uCoolCore;
uniform vec3 uWarmRim;
uniform vec3 uRoseRim;

// ---------- 圣心经文:Voronoi 血管网络(3D 晶胞) ----------
// 确定性 hash(晶胞随机)
vec3 hash3(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.xxy + p.yxx) * p.zyx);
}

// Voronoi 距离场(到最近晶胞中心)
float voronoi(vec3 p) {
  vec3 ip = floor(p);
  vec3 fp = fract(p);
  float d = 8.0;
  for (int x = -1; x <= 1; x++) {
    for (int y = -1; y <= 1; y++) {
      for (int z = -1; z <= 1; z++) {
        vec3 cell = vec3(float(x), float(y), float(z));
        vec3 pt = cell + hash3(ip + cell);
        d = min(d, length(fp - pt));
      }
    }
  }
  return d;
}

// Voronoi 边:两次采样差值近似(血管线)
float voronoiEdge(vec3 p) {
  float d1 = voronoi(p);
  float d2 = voronoi(p + vec3(0.18, 0.0, 0.0));
  return smoothstep(0.0, 0.14, abs(d1 - d2));
}

void main() {
  vec3 viewDir = normalize(cameraPosition - vWorldPosition);
  vec3 normal = normalize(vNormal);

  // 液态表面法线扰动(降噪:2 次 snoise,第三通道时间复用)
  float n1 = snoise(vPosition * 1.2 + vec3(uTime * 0.18, uTime * 0.12, 0.0));
  float n2 = snoise(vPosition * 1.2 + vec3(100.0 + uTime * 0.12, 0.0, uTime * 0.18));
  normal = normalize(normal + vec3(n1, n2, n1 * 0.6) * 0.08);

  // 双段 Fresnel:窄强内层(液态膜) + 宽柔外层(以太光晕)
  float fresnelRaw = 1.0 - abs(dot(normal, viewDir));
  float fresnel = pow(fresnelRaw, 1.25);
  float fresnelInner = pow(fresnelRaw, 4.0);   // 窄而强的边缘
  float fresnelOuter = pow(fresnelRaw, 0.9);   // 宽而柔的光晕

  // 双光源 Blinn:主光暖(相机方向) + 顶光冷(冷暖高光对比)
  vec3 lightDir = normalize(cameraPosition - vWorldPosition);
  vec3 halfDir = normalize(viewDir + lightDir);
  float spec = pow(max(dot(normal, halfDir), 0.0), 48.0) * (0.35 + uTreble * 0.5);
  vec3 topHalf = normalize(viewDir + vec3(0.0, 1.0, 0.0));
  float specTop = pow(max(dot(normal, topHalf), 0.0), 32.0) * (0.10 + uAudio * 0.22);
  vec3 topColor = vec3(0.72, 0.86, 1.0); // 冷顶光(与暖金碰撞)

  // Dual-tone Fresnel: cool core vs warm rim, seeded by the gallery image
  vec3 coolCore = mix(uCoolCore, uTintColor * 0.35, 0.25);
  vec3 warmRim = uWarmRim;
  vec3 roseRim = uRoseRim;

  // Bass pushes the warm rim further into the surface
  float warmMix = smoothstep(0.12, 0.78, fresnel + uBass * 0.35);
  vec3 tone = mix(coolCore, warmRim, warmMix);
  tone = mix(tone, roseRim, warmMix * warmMix * 0.55);

  // 双层虹彩:低频主色 + 高频小幅(肥皂泡液态膜)
  float hue = fresnel * 2.8 + uTime * 0.12 + vPosition.x * 0.05 + vPosition.y * 0.04;
  vec3 irid = vec3(
    0.5 + 0.5 * cos(hue * 6.28318 + 0.0),
    0.5 + 0.5 * cos(hue * 6.28318 + 1.9),
    0.5 + 0.5 * cos(hue * 6.28318 + 3.7)
  );
  irid = pow(irid, vec3(0.78));
  float hue2 = hue * 6.8 + vPosition.z * 0.08;
  vec3 irid2 = vec3(
    0.5 + 0.5 * cos(hue2 * 6.28318 + 2.4),
    0.5 + 0.5 * cos(hue2 * 6.28318 + 4.1),
    0.5 + 0.5 * cos(hue2 * 6.28318 + 0.8)
  );
  irid2 = pow(irid2, vec3(1.2));

  // 三层内部流动:不同速度/方向(液态内部细腻翻滚)
  vec2 flowUv = vUv * 3.0 + vec2(uTime * 0.02, uTime * 0.015);
  float flow = texture2D(uNoiseTexture, flowUv).r;
  flowUv = vUv * 6.0 - vec2(uTime * 0.03, uTime * 0.01);
  flow += texture2D(uNoiseTexture, flowUv).r * 0.5;
  flowUv = vUv * 9.0 + vec2(uTime * 0.045, -uTime * 0.02);
  flow += texture2D(uNoiseTexture, flowUv).r * 0.3;
  flow = smoothstep(0.25, 0.75, flow) * 0.65;

  // 能量核心:内部发光 + 慢呼吸(SSS 内部渗出基础)
  float distCore = length(vPosition);
  float breathe = 0.18 + flow * 0.22 + uAudio * 0.35 + sin(uTime * 0.7) * 0.06;
  vec3 coreColor = coolCore * breathe;

  // 棱镜色散边缘:RGB 按视角偏移(色散光环)
  vec3 disperse = vec3(fresnelInner, fresnelInner * 0.86, fresnelInner * 0.7);
  disperse *= (0.28 + uBeat * 0.55);

  vec3 finalColor = mix(coreColor, tone, fresnel * (0.85 + uTreble * 0.45));
  finalColor += irid * fresnel * 0.55;
  finalColor += irid2 * fresnelInner * 0.35;
  finalColor += uTintColor * fresnelOuter * 0.28;
  finalColor += vec3(1.0, 0.97, 0.9) * spec * 0.5;    // 暖主高光
  finalColor += topColor * specTop * 0.9;              // 冷顶高光
  finalColor += vec3(1.0, 0.85, 0.6) * disperse;      // 棱镜色散

  // 程序化环境反射(PMREM 影棚,菲涅尔加权):表面获得真实空间感
  vec3 R = reflect(-viewDir, normal);
  vec3 envRefl = textureCube(uEnvMap, R).rgb;
  finalColor += envRefl * fresnel * 0.28 * (0.4 + uAudio * 0.3);

  // 各向异性高光:沿切向椭圆拉长(拉丝液态质感)
  vec3 perp = halfDir - normal * dot(halfDir, normal);
  float aniso = pow(max(0.0, 1.0 - length(perp) * 3.0), 12.0);
  finalColor += vec3(1.0, 0.97, 0.9) * aniso * (0.5 + uAudio * 0.4) * 0.32;

  // 轮廓光(Rim):冷青背光勾边,节拍增强
  finalColor += vec3(0.55, 0.75, 1.0) * pow(fresnelRaw, 3.0) * (0.22 + uBeat * 0.35);

  // SSS 厚度光强化:暖色从内部渗出(半透明圣咏质感)
  float sss = exp(-distCore * 2.0) * (0.3 + uAudio * 0.6 + uBass * 0.4);
  finalColor += vec3(1.0, 0.55, 0.25) * sss * 0.5;

  // ---------- 圣心经文:金色血管经文网络 + 血液光液 + 活体生长 ----------
  float vc = voronoi(vPosition * uVesselScale);
  float vasc = voronoiEdge(vPosition * uVesselScale);  // 血管线
  float node = 1.0 - smoothstep(0.0, 0.3, vc);         // 血管交汇节点符纹
  // 血液光液:沿血管相位脉冲(心跳泵送)
  float blood = (sin(vc * 18.0 - uTime * uBloodSpeed) * 0.5 + 0.5) * vasc;
  // 活体经文生长遮罩(beat 加速)
  float growth = smoothstep(0.0, 1.0, uGrowAge);
  // 心跳整网亮起(beat=心跳)
  float heartbeat = 0.3 + uHeartBeat * 1.5;
  vec3 vesselColor = mix(uWarmRim, vec3(1.0, 0.88, 0.55), 0.45);
  finalColor += vesselColor * (vasc * heartbeat * 0.8 + node * uNodeGlow * heartbeat * 0.7) * growth;
  finalColor += vec3(1.0, 0.7, 0.35) * blood * heartbeat * 0.9 * growth;  // 光液脉冲

  // 色相扫掠:节拍高潮短暂向冷紫偏移(暖金→淡紫金,冷暖碰撞的高潮点)
  if (uHueShift > 0.001) {
    vec3 k = vec3(0.57735, 0.57735, 0.57735);
    float cosA = cos(uHueShift * 6.28318);
    float sinA = sin(uHueShift * 6.28318);
    finalColor = finalColor * cosA + cross(k, finalColor) * sinA + k * dot(k, finalColor) * (1.0 - cosA);
  }

  // 能量裂缝:赤道环形裂缝带 + 噪声调制,beat 时张开露出圣核
  float crackNoise = snoise(vPosition * 3.0 + vec3(0.0, uTime * 0.12, uTime * 0.08));
  float crackBand = smoothstep(0.32, 0.5, abs(length(vPosition.xz) / 3.0 - 0.55));
  float crack = crackBand * (crackNoise * 0.5 + 0.5) * (1.0 - uCrackAge);
  finalColor += vec3(1.0, 0.78, 0.42) * crack * 2.8;
  finalColor += vec3(1.0, 0.95, 0.8) * crack * crack * 1.5;

  // 能量守恒:Reinhard 式归一化(亮部不过曝、暗部保留层次)
  finalColor = finalColor / (1.0 + finalColor);

  // 主体为 NormalBlending:alpha 中心高(液态实体感)边缘渐隐(与光晕层衔接)
  float alpha = clamp(0.55 + fresnel * 0.3 + flow * 0.06 + sss * 0.25, 0.12, 0.92);

  gl_FragColor = vec4(finalColor, alpha);
}
