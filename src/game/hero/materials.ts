/** Ported from the football game (hero cel shading), adapted to the cricket MRT pipeline, shadows and time of day. */
import * as THREE from 'three';
import { G } from '../render/materials';


/* ------------------------------------------------------------------ */
/* Shared uniforms                                                     */
/* ------------------------------------------------------------------ */
export const shared = {
  uTime: G.uTime,
  uLightDir: { value: new THREE.Vector3(0.45, 0.72, 0.52).normalize() },
  uRes: { value: new THREE.Vector2(1280, 720) },
  uPR: { value: 1 },
};

/* ------------------------------------------------------------------ */
/* Ramp atlas: one row per material family, NearestFilter.            */
/* Each entry: [upper threshold on half-lambert, multiplier colour]   */
/* ------------------------------------------------------------------ */
export const ROW = { skin: 0, hair: 1, fabric: 2, boot: 3, world: 4 };
type Band = [number, number];
const RAMPS: Band[][] = [
  // skin: warm, rosy shadow, never grey
  [[0.3, 0xc4747a], [0.52, 0xe29a86], [0.93, 0xffffff], [1.01, 0xfff6ea]],
  // hair: deep cool-violet shadow
  [[0.34, 0x56427e], [0.56, 0x93739f], [0.88, 0xffffff], [1.01, 0xfff4e0]],
  // fabric: crisp three-tone with blue-violet shadow
  [[0.3, 0x6a58a8], [0.54, 0xa592cc], [0.9, 0xffffff], [1.01, 0xfffbf0]],
  // boots: hard contrast
  [[0.4, 0x4a3a70], [0.62, 0x8a7ab8], [0.82, 0xe8e4ff], [1.01, 0xffffff]],
  // world
  [[0.35, 0x8478b8], [0.55, 0xbcb0dc], [0.86, 0xffffff], [1.01, 0xfff8e8]],
];

function makeRamp() {
  const W = 256;
  const data = new Uint8Array(W * RAMPS.length * 4);
  RAMPS.forEach((bands, row) => {
    for (let i = 0; i < W; i++) {
      const u = (i + 0.5) / W;
      const c = bands.find((b) => u < b[0])?.[1] ?? bands[bands.length - 1][1];
      const o = (row * W + i) * 4;
      data[o] = (c >> 16) & 255;
      data[o + 1] = (c >> 8) & 255;
      data[o + 2] = c & 255;
      data[o + 3] = 255;
    }
  });
  const t = new THREE.DataTexture(data, W, RAMPS.length, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
}
export const rampTex = makeRamp();
export const NROWS = RAMPS.length;

/* ------------------------------------------------------------------ */
/* GLSL chunks                                                         */
/* ------------------------------------------------------------------ */
export const G_OUT = /* glsl */ `
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outNormal;
`;

export const G_COMMON = /* glsl */ `
uniform sampler2D uRamp;
uniform vec3 uLightDir;
uniform float uTime;
vec3 ramp(float halfL, float row) {
  return texture(uRamp, vec2(clamp(halfL, 0.001, 0.999), (row + 0.5) / ${NROWS}.0)).rgb;
}
vec4 gbuf(vec3 wn, float viewZ, float edge) {
  vec3 vn = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
  return vec4(vn * 0.5 + 0.5, edge);
}
`;

/** cricket sun/shadow tint and ghost fade, shared by every hero surface */
export const GRADE = /* glsl */ `
uniform vec3 uSun, uMid, uShade;
uniform sampler2D uNearMap, uFarMap;
uniform mat4 uNearMatrix, uFarMatrix;
uniform float uFlood, uFade;
float heroTap(sampler2D m, vec3 c){ return step(c.z - 0.0012, texture(m, c.xy).r); }
vec3 heroGrade(vec3 col, vec3 wp){
  if (uFade < 0.999) {
    ivec2 q = ivec2(gl_FragCoord.xy) % 2;
    if (uFade < float(q.x*2 + q.y*3 - q.x*q.y*4)*0.25 + 0.125) discard;
  }
  float sh = 1.0;
  vec3 c = (uNearMatrix * vec4(wp, 1.0)).xyz * 0.5 + 0.5;
  if (c.x > 0.005 && c.x < 0.995 && c.y > 0.005 && c.y < 0.995 && c.z < 1.0) sh = heroTap(uNearMap, c);
  vec3 lit = mix(vec3(1.0), uSun, 0.7);
  vec3 dim = mix(uMid, uShade, 0.35);
  return col * mix(mix(vec3(1.0), dim, 0.75), lit, sh) + col * uFlood * 0.06;
}
`;
export const gradeUniforms = () => ({
  uSun: G.uSun, uMid: G.uMid, uShade: G.uShade, uFlood: G.uFlood, uFade: { value: 1 },
  uNearMap: G.uNearMap, uFarMap: G.uFarMap, uNearMatrix: G.uNearMatrix, uFarMatrix: G.uFarMatrix,
});

/* ------------------------------------------------------------------ */
/* Simple toon material: vertex colour or flat colour, optional skin. */
/* Used for hands, hair, boots, goals, props, instanced things.       */
/* ------------------------------------------------------------------ */
export interface ToonOpts {
  color?: number;
  row?: number;
  vertexColors?: boolean;
  rim?: number;
  rimColor?: number;
  spec?: number;
  hair?: boolean; // banded angel ring + sway
  matcap?: boolean;
  emissive?: number;
  edge?: number;
  instanced?: boolean;
  side?: THREE.Side;
}

export function toonMaterial(o: ToonOpts = {}) {
  const defines: Record<string, string> = {};
  if (o.vertexColors) defines.VCOL = '';
  if (o.hair) defines.HAIR = '';
  if (o.matcap) defines.MATCAP = '';
  const mat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    defines,
    side: o.side ?? THREE.FrontSide,
    uniforms: {
      ...gradeUniforms(),
      uRamp: { value: rampTex },
      uLightDir: shared.uLightDir,
      uTime: shared.uTime,
      uColor: { value: new THREE.Color(o.color ?? 0xffffff) },
      uHi: { value: new THREE.Color(0xffffff) },
      uRow: { value: o.row ?? ROW.world },
      uRim: { value: o.rim ?? 0.5 },
      uRimColor: { value: new THREE.Color(o.rimColor ?? 0x9fe8ff) },
      uSpec: { value: o.spec ?? 0 },
      uEmissive: { value: o.emissive ?? 0 },
      uEdge: { value: o.edge ?? 1 },
      uSway: { value: new THREE.Vector3() },
    },
    vertexShader: /* glsl */ `
      #include <common>
      #include <skinning_pars_vertex>
      #ifdef VCOL
      attribute vec3 color;
      #endif
      #ifdef HAIR
      attribute float aSway;
      uniform vec3 uSway;
      uniform float uTime;
      #endif
      varying vec3 vWN; varying vec3 vWP; varying vec3 vCol; varying vec3 vObj; varying float vZ;
      void main() {
        vec3 transformed = position;
        vec3 objectNormal = normal;
        #ifdef USE_SKINNING
          #include <skinbase_vertex>
          #include <skinnormal_vertex>
          #include <skinning_vertex>
        #endif
        #ifdef HAIR
          transformed += (uSway + vec3(sin(uTime*7.0+position.y*40.0), cos(uTime*6.0+position.x*50.0), 0.0)*0.004) * aSway;
        #endif
        #ifdef USE_INSTANCING
          transformed = (instanceMatrix * vec4(transformed, 1.0)).xyz;
          objectNormal = mat3(instanceMatrix) * objectNormal;
        #endif
        vec4 wp = modelMatrix * vec4(transformed, 1.0);
        vWP = wp.xyz;
        vWN = normalize(mat3(modelMatrix) * objectNormal);
        vObj = position;
        vec4 mv = viewMatrix * wp;
        vZ = -mv.z;
        vCol = vec3(1.0);
        #ifdef VCOL
          vCol = color;
        #endif
        #ifdef USE_INSTANCING_COLOR
          vCol *= instanceColor;
        #endif
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      ${G_OUT}
      ${G_COMMON}
      ${GRADE}
      uniform vec3 uColor, uRimColor, uHi;
      uniform float uRow, uRim, uSpec, uEmissive, uEdge;
      varying vec3 vWN; varying vec3 vWP; varying vec3 vCol; varying vec3 vObj; varying float vZ;
      void main() {
        vec3 N = normalize(vWN);
        if (!gl_FrontFacing) N = -N;
        vec3 V = normalize(cameraPosition - vWP);
        float hl = dot(N, uLightDir) * 0.5 + 0.5;
        vec3 base = uColor * vCol;
        vec3 col = base * ramp(hl, uRow);
        #ifdef HAIR
          // banded, zig-zag "angel ring" highlight
          vec3 H = normalize(uLightDir + V);
          float ang = atan(vObj.x, vObj.z);
          float zig = abs(fract(ang * 5.0) - 0.5) * 0.022 + abs(fract(ang*13.0)-0.5)*0.009;
          float band = vObj.y + zig - (H.y - 0.55) * 0.05;
          float ring = step(0.055, band) * step(band, 0.078) * step(0.45, dot(N, H));
          col = mix(col, mix(base, uHi, 0.75), ring);
        #endif
        #ifdef MATCAP
          vec3 vn = normalize((viewMatrix * vec4(N, 0.0)).xyz);
          vec2 mc = vn.xy * 0.5 + 0.5;
          float streak = step(0.62, mc.x*0.4 + mc.y*0.6) * step(mc.x*0.4 + mc.y*0.6, 0.72);
          float low = step(mc.y, 0.2);
          col = mix(col, vec3(1.0), streak * 0.65);
          col = mix(col, uRimColor * 0.7, low * 0.5);
        #endif
        if (uSpec > 0.0) {
          vec3 H2 = normalize(uLightDir + V);
          col += vec3(uSpec) * step(0.94, dot(N, H2));
        }
        float fr = 1.0 - max(dot(N, V), 0.0);
        float rim = step(0.66, fr) * step(-0.1, dot(N, vec3(-uLightDir.x, 0.55, -uLightDir.z)));
        col = mix(col, uRimColor, rim * uRim);
        col = mix(col, base, uEmissive);
        outColor = vec4(heroGrade(col, vWP + N * 0.02), 1.0);
        outNormal = gbuf(N, vZ, uEdge);
      }
    `,
  });
  return mat;
}

/* ------------------------------------------------------------------ */
/* Inverted hull outline with constant screen-space width.             */
/* Writes edge = 0 so the Sobel pass never doubles the silhouette.     */
/* ------------------------------------------------------------------ */
export function outlineMaterial(color = 0x1a0b2e, width = 2.0, opts: { hair?: boolean; cloth?: ClothUniforms } = {}) {
  const defines: Record<string, string> = {};
  if (opts.hair) defines.HAIR = '';
  if (opts.cloth) defines.CLOTH = '';
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    defines,
    side: THREE.BackSide,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uWidth: { value: width },
      uRes: shared.uRes,
      uPR: shared.uPR,
      uTime: shared.uTime,
      uFade: { value: 1 },
      uSway: { value: new THREE.Vector3() },
      ...(opts.cloth ?? {}),
    },
    vertexShader: /* glsl */ `
      #include <common>
      #include <skinning_pars_vertex>
      uniform vec2 uRes; uniform float uPR, uWidth, uTime;
      uniform vec3 uSway;
      #ifdef HAIR
      attribute float aSway;
      #endif
      #ifdef CLOTH
      ${'CLOTH_PARS'}
      #endif
      attribute float aInk;
      varying float vZ;
      void main() {
        vec3 transformed = position;
        vec3 objectNormal = normal;
        #ifdef CLOTH
          transformed += clothOffset(position);
        #endif
        #ifdef USE_SKINNING
          #include <skinbase_vertex>
          #include <skinnormal_vertex>
          #include <skinning_vertex>
        #endif
        #ifdef HAIR
          transformed += (uSway + vec3(sin(uTime*7.0+position.y*40.0), cos(uTime*6.0+position.x*50.0), 0.0)*0.004) * aSway;
        #endif
        #ifdef USE_INSTANCING
          transformed = (instanceMatrix * vec4(transformed, 1.0)).xyz;
          objectNormal = mat3(instanceMatrix) * objectNormal;
        #endif
        vec4 mv = modelViewMatrix * vec4(transformed, 1.0);
        vZ = -mv.z;
        vec4 clip = projectionMatrix * mv;
        vec3 vn = normalize(normalMatrix * objectNormal);
        vec2 dir = (projectionMatrix * vec4(vn, 0.0)).xy * uRes;
        float l = length(dir);
        dir = l > 1e-5 ? dir / l : vec2(0.0);
        float w = uWidth * uPR * clamp(5.5 / max(vZ, 0.1), 0.55, 1.25);
        clip.xy += dir * (w * 2.0 / uRes) * clip.w;
        gl_Position = clip;
      }
    `.replace('CLOTH_PARS', CLOTH_GLSL),
    fragmentShader: /* glsl */ `
      ${G_OUT}
      uniform vec3 uColor; uniform float uFade;
      varying float vZ;
      void main() {
        if (uFade < 0.999) discard;
        outColor = vec4(uColor, 1.0);
        outNormal = vec4(0.5, 0.5, 1.0, 0.0);
      }
    `,
  });
}

/* cloth flutter for shirt hem and shorts */
export interface ClothUniforms {
  uDrag: { value: THREE.Vector3 };
  uHem: { value: THREE.Vector4 }; // shirt hem y, shorts hem y, amplitude, phase
}
export const CLOTH_GLSL = /* glsl */ `
uniform vec3 uDrag; uniform vec4 uHem;
vec3 clothOffset(vec3 p) {
  if (abs(p.x) > 0.3) return vec3(0.0);
  float a = exp(-pow((p.y - uHem.x) / 0.07, 2.0));
  float b = exp(-pow((p.y - uHem.y) / 0.06, 2.0));
  float w = a + b;
  float f = sin(uHem.w + p.x * 38.0 + p.z * 29.0 + p.y * 17.0);
  return (uDrag * 1.0 + vec3(f * 0.006, f * 0.004, f * 0.008) * uHem.z) * w;
}
`;

