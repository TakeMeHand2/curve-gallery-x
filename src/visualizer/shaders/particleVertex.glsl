attribute float size;
attribute float phase;
varying vec3 vColor;
uniform float uTime;
uniform float uAudio;
uniform float uBass;
uniform float uTreble;

void main() {
  vColor = color;
  vec3 p = position;
  float wave = sin(uTime * 1.2 + phase) * 0.5 + 0.5;

  // Bass explosion outward, quiet moments inward drift
  float breathe = sin(uTime * 0.5 + phase) * 0.5 + 0.5;
  float displacement = uAudio * 1.2 + uBass * 3.5 * wave + breathe * 0.4;
  p += normalize(p) * displacement;

  // Treble twinkle in point size
  float twinkle = 1.0 + uTreble * 2.0 * sin(uTime * 8.0 + phase * 3.0);

  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = size * (260.0 / -mvPosition.z) * twinkle;
  gl_Position = projectionMatrix * mvPosition;
}
