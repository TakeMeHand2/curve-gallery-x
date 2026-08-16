// 光晕层 - 片元着色:发光感迁移层(Additive)
// 日冕 / 星核外溢 / 圣核冲击波 / 燃烧扩散——主体球获得对比度,发光保留在这一层
varying vec3 vNormal;
varying vec3 vPosition;
varying vec3 vWorldPosition;
uniform float uTime;
uniform float uAudio;
uniform float uBass;
uniform float uBeat;
uniform float uWaveAge;
uniform float uBurnAge;
uniform vec3 uWarmRim;
uniform vec3 uCoolCore;

void main() {
  vec3 viewDir = normalize(cameraPosition - vWorldPosition);
  vec3 normal = normalize(vNormal);
  float fresnelRaw = 1.0 - abs(dot(normal, viewDir));
  float fresnel = pow(fresnelRaw, 1.6);
  float distCore = length(vPosition);

  // 能量日冕:噪声抖动外环,beat 时向外爆发
  float nCorona = snoise(normal * 2.0 + vec3(uTime * 0.28, uTime * 0.14, uTime * 0.2));
  float corona = (nCorona * 0.5 + 0.5) * pow(fresnelRaw, 1.6) * (1.0 + uBeat * 3.2);

  // 能量星核外溢(内部径向辉光)
  float coreGlow = exp(-distCore * 1.5) * (0.25 + uAudio * 0.55 + uBeat * 0.9);

  // 圣核冲击波:从球心向外扩散的同心亮环
  float wave = sin(distCore * 42.0 - uTime * 14.0) * 0.5 + 0.5;
  wave *= exp(-distCore * 0.75);
  wave *= (1.0 - uWaveAge);

  // 燃烧扩散:beat 触发后暖金从球心向外燃烧填充(表面叙事)
  float burn = smoothstep(distCore, distCore + 0.5, uBurnAge * 3.0);

  vec3 col = uWarmRim * (fresnel * 0.5 + corona * 0.45 + wave * 1.4);
  col += uCoolCore * coreGlow * 1.3;
  col += vec3(1.0, 0.65, 0.3) * burn * (0.5 + uBeat * 0.6);

  float alpha = clamp(fresnel * 0.5 + corona * 0.3 + coreGlow * 0.35 + wave * 0.4 + burn * 0.3, 0.0, 0.65);
  gl_FragColor = vec4(col, alpha);
}
