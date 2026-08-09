varying vec3 vColor;
uniform float uAudio;
uniform float uTreble;
void main() {
  vec2 c = gl_PointCoord - vec2(0.5);
  float d = length(c);
  if (d > 0.5) discard;
  float alpha = 1.0 - smoothstep(0.0, 0.5, d);
  alpha *= 0.35 + uAudio * 0.3 + uTreble * 0.45;

  // Treble flash at center
  vec3 finalColor = vColor * (1.0 + uTreble * 1.5);

  // Soft chromatic fringe
  float fringe = d * 0.22;
  finalColor.r += fringe;
  finalColor.b -= fringe;

  gl_FragColor = vec4(finalColor, alpha);
}
