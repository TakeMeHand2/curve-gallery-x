// 圣咏液态球 - 顶点着色(质感升级):
// ① 法线联动:T/B 切向差分重算流动后法线(消除高光漂移)
// ② 频段-尺度解耦:bass 驱动大尺度 fbm 域;treble 驱动高频微颤域
// ③ 弹性过冲:uSpring 驱动的液态粘稠振荡(定格回弹时)

varying vec3 vNormal;
varying vec3 vPosition;
varying vec2 vUv;
varying vec3 vWorldPosition;
uniform float uTime;
uniform float uBass;
uniform float uAudio;
uniform float uTreble;
uniform float uHeartBeat;

// 位移函数(供法线切向差分复用)
vec3 displacePoint(vec3 p) {
  float t = uTime * 0.35;
  float bassPulse = uBass * 1.2 + uAudio * 0.5;

  // Swirl field: rotate noise coordinates for fluid vorticity
  float angle = t * 0.25 + length(p.xy) * 0.15;
  mat3 swirl = mat3(
    cos(angle), -sin(angle), 0.0,
    sin(angle),  cos(angle), 0.0,
    0.0,        0.0,         1.0
  );

  // 反向漩涡：对流织纹（与主漩涡反向旋转）
  float angle2 = -t * 0.18 + length(p.xz) * 0.12;
  mat3 swirl2 = mat3(
    cos(angle2), -sin(angle2), 0.0,
    sin(angle2),  cos(angle2), 0.0,
    0.0,         0.0,         1.0
  );

  vec3 q = swirl * p * 0.48 + vec3(t * 0.5, t * 0.35, t * 0.2);
  float n = fbm(q);
  n += 0.22 * fbm(swirl * p * 1.25 + vec3(-t * 0.35, t * 0.55, -t * 0.2));
  n += 0.10 * fbm(swirl2 * p * 1.9 + vec3(t * 0.25, -t * 0.3, t * 0.4));

  // Localized bass bulges: large slow blobs that inflate with bass
  float blob = sin(p.x * 0.45 + t * 0.5)
             * sin(p.y * 0.45 + t * 0.4)
             * sin(p.z * 0.45 + t * 0.35);
  blob = smoothstep(-0.6, 1.0, blob);

  // Fine high-frequency ripples
  float ripple = sin(p.x * 2.8 + t * 1.4)
               * sin(p.y * 2.8 + t * 1.3)
               * sin(p.z * 2.8 + t * 1.2);
  ripple *= 0.12;

  // 第二层精细液体波纹（更细更快,高频域:由 treble 独立驱动,频段-尺度解耦）
  float ripple2 = sin(p.x * 5.2 + t * 2.1)
                * sin(p.y * 5.2 + t * 1.9)
                * sin(p.z * 5.2 + t * 2.3);
  ripple2 *= 0.06;

  float liquid = n * 0.55 + blob * 0.2 + ripple + ripple2 * 0.18;
  float displacement = liquid * (0.22 + bassPulse * 0.55);
  displacement += blob * bassPulse * 0.75;
  // 高音驱动高频微颤(频段-尺度解耦:不同频段作用于表面不同尺度)
  displacement += ripple2 * uTreble * 0.9;
  // 心跳双相波形(beat = 心跳):收缩相快速内缩 + 舒张相回弹振荡
  // 不对称:收缩快、舒张慢,区别于普通呼吸
  displacement += -uHeartBeat * 0.16;                                  // 收缩相
  displacement += uHeartBeat * 0.09 * sin(t * 9.0) * exp(-t * 2.2);    // 舒张过冲

  return p + normalize(p) * displacement;
}

void main() {
  vUv = uv;
  vPosition = position;

  vec3 normal = normalize(normal);
  // 切向差分采样 → 重算法线(反映位移后的真实表面朝向,消除高光漂移)
  vec3 T = normalize(cross(normal, vec3(0.0, 1.0, 0.0)) + 1e-4);
  vec3 B = normalize(cross(normal, T));
  float e = 0.05;
  vec3 p0 = displacePoint(position);
  vec3 p1 = displacePoint(position + T * e);
  vec3 p2 = displacePoint(position + B * e);
  vec3 newNormal = normalize(cross(p1 - p0, p2 - p0));

  vNormal = normalize(normalMatrix * newNormal);
  vWorldPosition = (modelMatrix * vec4(p0, 1.0)).xyz;

  gl_Position = projectionMatrix * modelViewMatrix * vec4(p0, 1.0);
}
