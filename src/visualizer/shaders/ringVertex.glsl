varying vec2 vUv;
varying vec3 vNormal;
uniform float uTime;
uniform float uAudio;
uniform float uBass;
void main() {
  vUv = uv;
  vNormal = normalize(normalMatrix * normal);
  vec3 p = position;
  float pulse = 1.0 + uBass * 0.35 + uAudio * 0.18;
  p *= pulse;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
