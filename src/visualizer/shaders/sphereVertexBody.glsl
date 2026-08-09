varying vec3 vNormal;
varying vec3 vPosition;
varying vec2 vUv;
varying vec3 vWorldPosition;
uniform float uTime;
uniform float uBass;
uniform float uAudio;

void main() {
  vUv = uv;
  vPosition = position;

  float t = uTime * 0.35;
  float bassPulse = uBass * 1.2 + uAudio * 0.5;

  // Swirl field: rotate noise coordinates for fluid vorticity
  float angle = t * 0.25 + length(position.xy) * 0.15;
  mat3 swirl = mat3(
    cos(angle), -sin(angle), 0.0,
    sin(angle),  cos(angle), 0.0,
    0.0,        0.0,         1.0
  );

  vec3 q = swirl * position * 0.48 + vec3(t * 0.5, t * 0.35, t * 0.2);
  float n = fbm(q);
  n += 0.22 * fbm(swirl * position * 1.25 + vec3(-t * 0.35, t * 0.55, -t * 0.2));

  // Localized bass bulges: large slow blobs that inflate with bass
  float blob = sin(position.x * 0.45 + t * 0.5)
             * sin(position.y * 0.45 + t * 0.4)
             * sin(position.z * 0.45 + t * 0.35);
  blob = smoothstep(-0.6, 1.0, blob);

  // Fine high-frequency ripples
  float ripple = sin(position.x * 2.8 + t * 1.4)
               * sin(position.y * 2.8 + t * 1.3)
               * sin(position.z * 2.8 + t * 1.2);
  ripple *= 0.12;

  float liquid = n * 0.72 + blob * 0.2 + ripple;
  float displacement = liquid * (0.22 + bassPulse * 0.55);
  displacement += blob * bassPulse * 0.75;

  vec3 newPos = position + normal * displacement;

  vNormal = normalize(normalMatrix * normal);
  vWorldPosition = (modelMatrix * vec4(newPos, 1.0)).xyz;

  gl_Position = projectionMatrix * modelViewMatrix * vec4(newPos, 1.0);
}
