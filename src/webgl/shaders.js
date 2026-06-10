// All GLSL lives here as template literals (no build plugin needed).
// Points use soft-disc sprites; far hemisphere dims instead of hard-culling
// so the globe reads as a volume. uReveal drives the west-to-east entrance sweep.

export const pointsVert = /* glsl */ `
uniform float uTime;
uniform float uReveal;
uniform float uSize;
uniform float uPixelRatio;
uniform float uMotion; // 0 under reduced motion
attribute float aLon01;
attribute float aRand;
varying float vAlpha;

void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;

  vec3 n = normalize(normalMatrix * position);
  float facing = mix(0.07, 1.0, smoothstep(-0.25, 0.3, n.z));

  // entrance: points appear as uReveal sweeps past their longitude
  float reveal = 1.0 - smoothstep(uReveal - 0.25, uReveal, aLon01);

  float shimmer = mix(1.0, 0.78 + 0.22 * sin(uTime * 0.6 + aRand * 6.2831), uMotion);

  vAlpha = facing * reveal * shimmer;
  gl_PointSize = uSize * uPixelRatio * (0.75 + 0.5 * aRand) * (2.6 / -mv.z);
}
`

export const pointsFrag = /* glsl */ `
precision highp float;
uniform vec3 uColor;
uniform float uAlpha;
varying float vAlpha;

void main() {
  float d = length(gl_PointCoord - 0.5);
  float disc = smoothstep(0.5, 0.28, d);
  float a = disc * vAlpha * uAlpha;
  if (a < 0.004) discard;
  gl_FragColor = vec4(uColor, a);
}
`

// All arcs share ONE LineSegments draw call. Per-arc state (draw-on progress,
// pulse head, alpha) lives in a uniform vec3 array indexed by aArc.
export const arcsVert = (count) => /* glsl */ `
uniform vec3 uArcState[${count}]; // x: draw 0..1, y: pulse head 0..1, z: alpha
attribute float aProgress;
attribute float aArc;
varying float vA;

void main() {
  vec3 st = uArcState[int(aArc + 0.5)];
  float vis = 1.0 - smoothstep(st.x - 0.04, st.x, aProgress);
  float d = aProgress - st.y;
  float glow = exp(-60.0 * abs(d)) + 0.45 * exp(-16.0 * max(-d, 0.0));
  vA = (0.16 + glow) * vis * st.z;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

export const arcsFrag = /* glsl */ `
precision highp float;
uniform vec3 uColor;
uniform float uAlpha;
varying float vA;

void main() {
  float a = clamp(vA, 0.0, 1.0) * uAlpha;
  if (a < 0.004) discard;
  gl_FragColor = vec4(uColor, a);
}
`

export const atmoVert = /* glsl */ `
varying float vF;

void main() {
  vec3 n = normalize(normalMatrix * normal);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vF = pow(1.0 - abs(dot(normalize(-mv.xyz), n)), 3.0);
  gl_Position = projectionMatrix * mv;
}
`

export const atmoFrag = /* glsl */ `
precision highp float;
uniform vec3 uColor;
uniform float uAlpha;
varying float vF;

void main() {
  gl_FragColor = vec4(uColor, vF * 0.16 * uAlpha);
}
`
