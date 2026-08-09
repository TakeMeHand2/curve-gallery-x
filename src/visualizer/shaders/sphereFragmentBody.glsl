varying vec3 vNormal;
varying vec3 vPosition;
varying vec2 vUv;
varying vec3 vWorldPosition;
uniform float uTime;
uniform float uAudio;
uniform float uBass;
uniform float uTreble;
uniform sampler2D uNoiseTexture;
uniform vec3 uTintColor;
uniform vec3 uCoolCore;
uniform vec3 uWarmRim;
uniform vec3 uRoseRim;

void main() {
  vec3 viewDir = normalize(cameraPosition - vWorldPosition);
  vec3 normal = normalize(vNormal);

  // Perturb normal with flowing noise for liquid shimmer
  float n1 = snoise(vPosition * 1.2 + vec3(uTime * 0.18, uTime * 0.12, 0.0));
  float n2 = snoise(vPosition * 1.2 + vec3(100.0 + uTime * 0.12, 0.0, uTime * 0.18));
  float n3 = snoise(vPosition * 1.2 + vec3(0.0, 200.0 + uTime * 0.22, uTime * 0.08));
  normal = normalize(normal + vec3(n1, n2, n3) * 0.08);

  float fresnel = 1.0 - abs(dot(normal, viewDir));
  fresnel = pow(fresnel, 1.25);

  // Dual-tone Fresnel: cool core vs warm rim, seeded by the gallery image
  vec3 coolCore = mix(uCoolCore, uTintColor * 0.35, 0.25);
  vec3 warmRim = uWarmRim;
  vec3 roseRim = uRoseRim;

  // Bass pushes the warm rim further into the surface
  float warmMix = smoothstep(0.12, 0.78, fresnel + uBass * 0.35);
  vec3 tone = mix(coolCore, warmRim, warmMix);
  tone = mix(tone, roseRim, warmMix * warmMix * 0.55);

  // Iridescent soap-bubble rim
  float hue = fresnel * 2.8 + uTime * 0.12 + vPosition.x * 0.05 + vPosition.y * 0.04;
  vec3 irid = vec3(
    0.5 + 0.5 * cos(hue * 6.28318 + 0.0),
    0.5 + 0.5 * cos(hue * 6.28318 + 1.9),
    0.5 + 0.5 * cos(hue * 6.28318 + 3.7)
  );
  irid = pow(irid, vec3(0.78));

  // Internal liquid flow
  vec2 flowUv = vUv * 3.0 + vec2(uTime * 0.02, uTime * 0.015);
  float flow = texture2D(uNoiseTexture, flowUv).r;
  flowUv = vUv * 6.0 - vec2(uTime * 0.03, uTime * 0.01);
  flow += texture2D(uNoiseTexture, flowUv).r * 0.5;
  flow = smoothstep(0.25, 0.75, flow) * 0.65;

  vec3 coreColor = coolCore * (0.18 + flow * 0.22 + uAudio * 0.35);

  vec3 finalColor = mix(coreColor, tone, fresnel * (0.85 + uTreble * 0.45));
  finalColor += irid * fresnel * 0.55;
  finalColor += uTintColor * fresnel * fresnel * 0.38;

  float alpha = 0.02 + fresnel * 0.38 + flow * 0.02;
  alpha = clamp(alpha, 0.0, 0.55);

  gl_FragColor = vec4(finalColor, alpha);
}
