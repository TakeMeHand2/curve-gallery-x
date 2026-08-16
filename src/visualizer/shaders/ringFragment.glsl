uniform vec3 uColor;
uniform float uTime;
uniform float uAudio;
uniform float uTreble;
uniform float uHueShift; // 色相扫掠(节拍高潮短暂冷紫)
varying vec2 vUv;
varying vec3 vNormal;

void main() {
  float rim = 1.0 - abs(dot(vNormal, vec3(0.0, 0.0, 1.0)));
  rim = pow(rim, 1.25);

  float sweep = sin(vUv.x * 90.0 + uTime * 3.5) * 0.5 + 0.5;
  float alpha = rim * (0.42 + uAudio * 0.62) * sweep;

  // Chromatic split: shift RGB by view angle
  vec3 c = uColor;
  float shift = rim * (0.22 + uTreble * 0.32);
  c.r += shift;
  c.b -= shift;
  c = clamp(c, 0.0, 1.0);

  // Subtle hue drift
  c = mix(c, vec3(c.b, c.r, c.g), 0.12 * sin(uTime + vUv.x * 20.0));

  // 色相扫掠(与球体同步,节拍高潮冷紫)
  if (uHueShift > 0.001) {
    vec3 k = vec3(0.57735, 0.57735, 0.57735);
    float cosA = cos(uHueShift * 6.28318);
    float sinA = sin(uHueShift * 6.28318);
    c = c * cosA + cross(k, c) * sinA + k * dot(k, c) * (1.0 - cosA);
  }

  gl_FragColor = vec4(c, alpha);
}
