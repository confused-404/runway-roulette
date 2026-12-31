// web/shaders.js — Crisp WebGL2 GLSL ES 3.00 shaders for the 3D toy-box diorama

export const DIORAMA_VERT = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec3 aColor;

uniform mat4 uViewProj;
uniform mat4 uModel;

out vec3 vWorldPos;
out vec3 vWorldNormal;
out vec3 vColor;

void main() {
  vec4 worldPos = uModel * vec4(aPosition, 1.0);
  vWorldPos = worldPos.xyz;
  // Exact normal transform even under non-uniform squash-and-stretch scaling
  mat3 normalMat = transpose(inverse(mat3(uModel)));
  vWorldNormal = normalize(normalMat * aNormal);
  vColor = aColor;
  gl_Position = uViewProj * worldPos;
}
`;

export const DIORAMA_FRAG = `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vWorldNormal;
in vec3 vColor;

uniform vec4 uTint;        // rgb tint multiplier, a alpha
uniform vec3 uEmissive;    // additive emissive glow
uniform float uHighlight;  // 0..1 bright white selection highlight mix
uniform vec3 uSunDir;      // normalized key sunlight direction
uniform vec3 uCamPos;      // camera world position
uniform float uGloss;      // 0..1 specular sheen (ice, glass, metal)
uniform float uAoFloor;    // 0..1 contact shadow darkening near y=0

out vec4 fragColor;

void main() {
  vec3 N = normalize(vWorldNormal);
  vec3 L = normalize(uSunDir);
  vec3 V = normalize(uCamPos - vWorldPos);

  vec3 baseColor = vColor * uTint.rgb;

  // Hemisphere sky / ground bounce ambient (bright Overcooked daylight feel)
  vec3 skyCol = vec3(0.62, 0.78, 0.96);
  vec3 groundCol = vec3(0.36, 0.34, 0.38);
  float hemi = N.y * 0.5 + 0.5;
  vec3 ambient = mix(groundCol, skyCol, hemi) * 0.62;

  // Warm key directional sunlight (soft wrapped diffuse for toy-box readability)
  float ndl = dot(N, L);
  float diff = clamp(ndl * 0.78 + 0.22, 0.0, 1.0);
  vec3 sunLight = vec3(1.04, 0.98, 0.88) * diff * 0.72;

  // Cool opposite fill light so shadowed faces stay vibrant
  vec3 fillDir = normalize(vec3(-L.x, 0.45, -L.z));
  float fillDiff = max(dot(N, fillDir), 0.0);
  vec3 fillLight = vec3(0.34, 0.46, 0.64) * fillDiff * 0.26;

  // Subtle silhouette rim light for crisp figure-ground separation
  float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  vec3 rimLight = vec3(0.85, 0.93, 1.0) * rim * 0.16 * max(N.y * 0.5 + 0.5, 0.25);

  // Optional Blinn-Phong specular sheen (ice tiles, glass, polished metal)
  vec3 spec = vec3(0.0);
  if (uGloss > 0.01) {
    vec3 H = normalize(L + V);
    float sp = pow(max(dot(N, H), 0.0), mix(18.0, 48.0, uGloss));
    spec = vec3(1.0, 0.99, 0.95) * sp * uGloss * 0.55;
  }

  // Soft contact shadow / ambient occlusion near ground plane
  float ao = 1.0;
  if (uAoFloor > 0.01) {
    float h = clamp(vWorldPos.y / 0.32, 0.0, 1.0);
    ao = mix(1.0 - 0.26 * uAoFloor, 1.0, h * h * (3.0 - 2.0 * h));
  }

  vec3 lit = baseColor * (ambient + sunLight + fillLight) * ao + rimLight + spec + uEmissive;

  // Bright white highlight for targeted tiles / interaction flash
  lit = mix(lit, vec3(1.0, 1.0, 1.0), clamp(uHighlight, 0.0, 1.0));

  // Gentle soft tone clamp to keep colors punchy without harsh clipping
  lit = lit / (vec3(1.0) + max(lit - vec3(1.0), vec3(0.0)) * 0.35);

  fragColor = vec4(lit, uTint.a);
}
`;

export const BACKDROP_VERT = `#version 300 es
precision highp float;

out vec2 vUv;

void main() {
  // Fullscreen triangle from gl_VertexID (0, 1, 2)
  vec2 pos = vec2(
    (gl_VertexID == 1) ? 3.0 : -1.0,
    (gl_VertexID == 2) ? 3.0 : -1.0
  );
  vUv = pos * 0.5 + 0.5;
  gl_Position = vec4(pos, 0.9999, 1.0);
}
`;

export const BACKDROP_FRAG = `#version 300 es
precision highp float;

in vec2 vUv;
uniform float uTime;
uniform float uWindIntensity;
uniform float uStormIntensity;
uniform float uLightning;

out vec4 fragColor;

void main() {
  // Panoramic daylight airport sky & distant airfield horizon
  vec3 bottomApron = vec3(0.14, 0.18, 0.25);
  vec3 midTarmac   = vec3(0.22, 0.28, 0.36);
  vec3 horizonHaze = vec3(0.66, 0.80, 0.92);
  vec3 midSky      = vec3(0.36, 0.62, 0.88);
  vec3 upperSky    = vec3(0.18, 0.42, 0.74);

  float y = clamp(vUv.y, 0.0, 1.0);
  vec3 col;
  if (y < 0.56) {
    col = mix(bottomApron, midTarmac, smoothstep(0.0, 0.56, y));
  } else if (y < 0.68) {
    col = mix(midTarmac, horizonHaze, smoothstep(0.56, 0.68, y));
  } else if (y < 0.84) {
    col = mix(horizonHaze, midSky, smoothstep(0.68, 0.84, y));
  } else {
    col = mix(midSky, upperSky, smoothstep(0.84, 1.0, y));
  }

  // Soft distant cloud wisps in the upper sky
  float skyMask = smoothstep(0.66, 0.82, y);
  float cloudWave = sin(vUv.x * 9.0 + uTime * 0.08) * cos(vUv.x * 4.5 - uTime * 0.04);
  float cloudBand = smoothstep(0.25, 0.85, cloudWave * 0.5 + 0.5) * skyMask * 0.08;
  col += vec3(0.95, 0.97, 1.0) * cloudBand;

  // Storm mood darkening when a storm cell is over a runway
  float storm = clamp(uStormIntensity, 0.0, 1.0);
  col = mix(col, col * vec3(0.62, 0.66, 0.80), storm * 0.55);

  // Brief sky flash on lightning strike
  col += vec3(0.75, 0.88, 1.0) * clamp(uLightning, 0.0, 1.0) * skyMask * 0.55;

  // Cool wind tint when crosswind is active
  col = mix(col, col * vec3(0.84, 0.96, 1.12), clamp(uWindIntensity, 0.0, 1.0) * 0.42);

  // Subtle radial vignette so the bright central control tower & airspace pop
  vec2 d = vUv - vec2(0.5, 0.48);
  float vig = 1.0 - dot(d, d) * 0.30;
  col *= vig;

  fragColor = vec4(col, 1.0);
}
`;

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  if (!shader) {
    throw new Error('Failed to create WebGL2 shader');
  }
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader) || 'Unknown shader compile error';
    gl.deleteShader(shader);
    throw new Error(`Shader compile error: ${log}`);
  }
  return shader;
}

export function createProgram(gl, vertSrc, fragSrc) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vertSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragSrc);
  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    throw new Error('Failed to create WebGL2 program');
  }
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(program) || 'Unknown program link error';
    gl.deleteProgram(program);
    throw new Error(`Program link error: ${log}`);
  }
  return program;
}
