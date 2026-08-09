uniform vec3 uColor;
uniform float uTime;
uniform float uAudio;
uniform float uTreble;
varying vec2 vUv;
varying float vRim;

void main() {
  float sweep = sin(vUv.x * 60.0 + uTime * 4.0) * 0.5 + 0.5;
  float alpha = vRim * (0.48 + uAudio * 0.65 + uTreble * 0.45) * sweep;
  vec3 c = uColor * (1.0 + uTreble * 1.0 + uAudio * 0.4);
  gl_FragColor = vec4(c, alpha);
}
