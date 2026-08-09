varying vec2 vUv;
varying float vRim;
uniform float uTime;
uniform float uAudio;
uniform float uBass;
uniform float uTreble;

void main() {
  vUv = uv;
  float angle = atan(position.y, position.x);
  float radius = length(position.xy);

  // Waveform ripple around the ring
  float wave = sin(angle * 18.0 - uTime * 3.5) * 0.5 + 0.5;
  wave += sin(angle * 32.0 + uTime * 5.2) * 0.25;
  float displacement = wave * uAudio * 0.28 + uBass * 0.45 + uTreble * 0.12;

  // Wobble the ring in 3D
  float z = sin(angle * 10.0 + uTime * 2.0) * uAudio * 0.25 + uBass * 0.6;

  vec3 p = position;
  p.xy *= 1.0 + displacement * 0.04;
  p.z += z;

  vec3 worldNormal = normalize(normalMatrix * normal);
  vRim = 1.0 - abs(dot(worldNormal, vec3(0.0, 0.0, 1.0)));

  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
