float fbm(vec3 p) {
  float v = 0.0;
  float a = 0.55;
  for (int i = 0; i < 3; i++) {
    v += a * snoise(p);
    p *= 2.1;
    a *= 0.45;
  }
  return v;
}
