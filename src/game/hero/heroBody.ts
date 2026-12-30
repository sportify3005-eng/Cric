/**
 * A football hero wearing cricket kit, retargeted onto the cricket rig.
 * The cricket solver stays the single source of motion: every hero bone is derived from its matrices
 * (position at the cricket joint, rest-pose correction from the hero's A-pose, stretch along the bone only).
 */
import * as THREE from "three";
import type { Hero, Team } from "./heroes";
import { TEAMS as HERO_TEAMS } from "./heroes";
import { ARM_A, B as H, bodyMaterial, buildBodyGeometry, buildHands, makeRig, type HandShape, type Rig } from "./body";
import { faceMaterial, hairGeometry, headGeometry, paintFace, type Expression } from "./head";
import type { ClipName } from "./pose";
import { outlineMaterial, ROW, shared, toonMaterial, type ClothUniforms } from "./materials";
import { B, LEN } from "../players/rig";
import { FootballClips } from "./celebrate";
import { LAYER_CAST } from "../render/pipeline";

export interface HeroKit { shirt: number; trim: number; pants: number; cap: number; accent: number }

const L_TWIST = 19, R_TWIST = 20;
const HI_CELL = 0.0145, LO_CELL = 0.025;
export const HEAD_Y = 0.113;

/* ---------------- casting ---------------- */
const ALL = [...HERO_TEAMS[0].heroes, ...HERO_TEAMS[1].heroes];
const byId = (id: string) => ALL.find((h) => h.id === id)!;
/** batting order -> hero, one list per cricket side; the sixth slot is that side's keeper */
const CAST = [
  ["rai", "kai", "juno", "goro", "atlas", "dozan", "nico", "pip", "ren", "viktor", "kai"],
  ["ren", "nico", "pip", "atlas", "goro", "viktor", "kai", "juno", "rai", "dozan", "nico"],
];
export function heroFor(team: number, idx: number, keeper: boolean): Hero {
  const h = byId(keeper ? (team ? "viktor" : "dozan") : CAST[team][idx % 11]);
  // cricket proportions: keep each silhouette, but inside the width the bat clearance is solved for
  return { ...h, shoulders: THREE.MathUtils.clamp(h.shoulders, 0.92, 1.1), bulk: THREE.MathUtils.clamp(h.bulk, 0.92, 1.08) };
}

/* ---------------- geometry caches ---------------- */
const cache = new Map<string, THREE.BufferGeometry>();
const cached = (key: string, make: () => THREE.BufferGeometry) => {
  let g = cache.get(key);
  if (!g) cache.set(key, (g = make()));
  return g;
};

/** hand the lower forearm over to a twist bone so pronation is spread instead of pinching the wrist */
function twistWeights(g: THREE.BufferGeometry) {
  const si = g.getAttribute("skinIndex"), sw = g.getAttribute("skinWeight"), part = g.getAttribute("aPart");
  for (let v = 0; v < si.count; v++) {
    const f = THREE.MathUtils.smoothstep((part.getY(v) - 0.29) / 0.26, 0.3, 0.95);
    if (f <= 0) continue;
    for (let k = 0; k < 4; k++) {
      const bone = si.getComponent(v, k), w = sw.getComponent(v, k);
      if ((bone !== H.lFore && bone !== H.rFore) || w <= 0) continue;
      const tw = bone === H.lFore ? L_TWIST : R_TWIST;
      let free = -1;
      for (let j = 0; j < 4; j++) if (sw.getComponent(v, j) === 0) free = j;
      if (free >= 0) {
        si.setComponent(v, free, tw);
        sw.setComponent(v, free, w * f);
        sw.setComponent(v, k, w * (1 - f));
      } else if (f > 0.5) si.setComponent(v, k, tw);
      break;
    }
  }
  return g;
}

/** Fit hair under a helmet: anything outside the shell above the brim is pressed inside; tails stay free. */
function underHelmet(src: THREE.BufferGeometry) {
  const g = src.clone();
  const p = g.getAttribute("position") as THREE.BufferAttribute;
  const cy = 0.042, rx = 0.108, ry = 0.096, rz = 0.118;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (y > cy - 0.012) {
      const yy = Math.max(0, y - cy);
      const k = Math.hypot(x / rx, yy / ry, (z + 0.01) / rz);
      if (k > 0.95) {
        const f = 0.95 / k;
        x *= f; y = y > cy ? cy + yy * f : y; z = (z + 0.01) * f - 0.01;
      }
    } else if (y > -0.05) {
      x = THREE.MathUtils.clamp(x, -0.1, 0.1);
      z = Math.min(z, 0.1);
    }
    p.setXYZ(i, x, y, z);
  }
  return g;
}

/* ---------------- retarget maths ---------------- */
const mS = new THREE.Matrix4(), mR = new THREE.Matrix4(), mT = new THREE.Matrix4(), mC = new THREE.Matrix4();
const pa = new THREE.Vector3(), pb = new THREE.Vector3(), pc = new THREE.Vector3(), ax = new THREE.Vector3();
const ARM_FIX = [new THREE.Matrix4().makeRotationZ(-ARM_A), new THREE.Matrix4().makeRotationZ(ARM_A)];
/** hero hand (fingers down the A-pose arm, thumb forward) -> cricket hand (wrist +z, handle axis +y) */
const HAND_FIX = [1, -1].map((s) => {
  const a = new THREE.Vector3(-s * Math.sin(ARM_A), Math.cos(ARM_A), 0), b = new THREE.Vector3(0, 0, 1);
  const from = new THREE.Matrix4().makeBasis(a, b, a.clone().cross(b));
  const a2 = new THREE.Vector3(0, 0, 1), b2 = new THREE.Vector3(0, 1, 0);
  const to = new THREE.Matrix4().makeBasis(a2, b2, a2.clone().cross(b2));
  return to.multiply(from.transpose());
});
const rotationOf = (m: THREE.Matrix4, out: THREE.Matrix4) => out.copy(m).setPosition(0, 0, 0);

export class HeroBody {
  readonly hero: Hero;
  readonly rig: Rig;
  readonly bones: THREE.Bone[] = [];
  readonly headGroup = new THREE.Group();
  private mats: THREE.ShaderMaterial[] = [];
  private full: THREE.Object3D[] = [];
  private lowMesh: THREE.SkinnedMesh[] = [];
  private handMeshes: THREE.SkinnedMesh[] = [];
  private handShape: HandShape = "relax";
  private faceMat: THREE.ShaderMaterial;
  private faces = new Map<string, THREE.Texture>();
  private faceKey = "";
  private cloth: ClothUniforms = { uDrag: { value: new THREE.Vector3() }, uHem: { value: new THREE.Vector4() } };
  private heroTeam: Team;
  expression: Expression = "focus";
  /** football clip or running gait to play over the cricket pose this frame */
  clip:
    | { name: ClipName; t: number; weight?: number }
    | { gait: true; speed: number; phase: number; dx?: number; dz?: number; weight?: number }
    | null = null;
  private clips: FootballClips | null = null;

  constructor(parent: THREE.Group, hero: Hero, kit: HeroKit, teamIndex: number, tag: string, opts: { name: string; num: number; longSleeve: boolean; helmet: boolean; gloves: boolean }) {
    this.hero = { ...hero, short: opts.name, num: opts.num };
    const rig = (this.rig = makeRig(this.hero));
    this.heroTeam = { id: teamIndex, name: tag, tag, shirt: kit.shirt, accent: kit.accent, shorts: kit.pants, socks: kit.pants, boots: 0xf4f1ea, gkShirt: kit.shirt, gkAccent: kit.accent, mascot: "", heroes: [] };
    const inverses: THREE.Matrix4[] = [];
    for (let i = 0; i <= R_TWIST; i++) {
      const j = rig.joints[i === L_TWIST ? H.lFore : i === R_TWIST ? H.rFore : i];
      const b = new THREE.Bone();
      b.matrixAutoUpdate = false;
      b.matrix.makeTranslation(j[0], j[1], j[2]);
      this.bones.push(b);
      parent.add(b);
      inverses.push(new THREE.Matrix4().makeTranslation(-j[0], -j[1], -j[2]));
    }
    const skeleton = new THREE.Skeleton(this.bones, inverses);
    const add = (mesh: THREE.Mesh, to: THREE.Object3D, cast: boolean) => {
      mesh.frustumCulled = false;
      if (cast) mesh.layers.enable(LAYER_CAST);
      to.add(mesh);
      return mesh;
    };
    const skinned = (g: THREE.BufferGeometry, m: THREE.Material, cast = false) => {
      const mesh = new THREE.SkinnedMesh(g, m);
      mesh.bind(skeleton, new THREE.Matrix4());
      return add(mesh, parent, cast) as THREE.SkinnedMesh;
    };
    const ink = new THREE.Color(0x1c0a30).lerp(new THREE.Color(kit.shirt), 0.12).getHex();
    const hid = this.hero.id;

    const body = bodyMaterial(this.hero, this.heroTeam, rig, false, this.cloth, opts.longSleeve);
    const outline = outlineMaterial(ink, 1.6, { cloth: this.cloth });
    const lo = cached(`${hid}:lo`, () => twistWeights(buildBodyGeometry(this.hero, rig, false, LO_CELL)));
    const hi = cached(`${hid}:hi`, () => twistWeights(buildBodyGeometry(this.hero, rig, false, HI_CELL)));
    this.full.push(skinned(hi, body), skinned(hi, outline));
    this.lowMesh.push(skinned(lo, body), skinned(lo, outline));
    for (const m of this.lowMesh) m.visible = false;
    // the light mesh casts the shadow for both levels of detail
    const caster = skinned(lo, body);
    caster.layers.set(LAYER_CAST);
    this.mats.push(body, outline);

    if (!opts.gloves) {
      const skin = toonMaterial({ vertexColors: true, row: ROW.skin, rim: 0.4, rimColor: 0xffdcb8 });
      const line = outlineMaterial(0x43142a, 0.9);
      const g = this.hands("relax");
      this.handMeshes = [skinned(g, skin, true), skinned(g, line)];
      this.mats.push(skin, line);
    }

    // head, face and hair
    this.headGroup.position.set(0, HEAD_Y, 0.008);
    this.headGroup.scale.setScalar(opts.helmet ? 0.98 : hid === "pip" ? 1.05 : 1);
    this.bones[H.head].add(this.headGroup);
    const hg = cached(`${hid}:head`, () => headGeometry(this.hero.jaw));
    this.faceMat = faceMaterial(this.hero);
    const faceLine = outlineMaterial(0x4a1830, 1.25);
    const hairG = cached(`${hid}:hair:${teamIndex}:${opts.helmet ? "h" : "f"}`, () => {
      const g = hairGeometry(this.hero, this.heroTeam);
      return opts.helmet ? underHelmet(g) : g;
    });
    const hairMat = toonMaterial({ vertexColors: true, hair: true, row: ROW.hair, rim: 0.7, rimColor: this.hero.element2, side: THREE.DoubleSide });
    (hairMat.uniforms.uHi.value as THREE.Color).set(this.hero.hairHi);
    const hairLine = outlineMaterial(new THREE.Color(this.hero.hair).multiplyScalar(0.22).getHex(), 1.25, { hair: true });
    add(new THREE.Mesh(hg, this.faceMat), this.headGroup, true);
    add(new THREE.Mesh(hg, faceLine), this.headGroup, false);
    add(new THREE.Mesh(hairG, hairMat), this.headGroup, true);
    add(new THREE.Mesh(hairG, hairLine), this.headGroup, false);
    this.mats.push(this.faceMat, faceLine, hairMat, hairLine);
    this.cloth.uHem.value.set(rig.joints[H.lThigh][1] + 0.075, 0.16, 0.6, 0);
    this.setFace(false);
  }

  private hands(shape: HandShape) {
    return cached(`${this.hero.id}:hands:${shape}`, () => buildHands(this.hero, this.heroTeam, this.rig, false, [shape, shape]));
  }
  setHands(shape: HandShape) {
    if (shape === this.handShape || !this.handMeshes.length) return;
    this.handShape = shape;
    const g = this.hands(shape);
    for (const m of this.handMeshes) m.geometry = g;
  }

  private setFace(blink: boolean) {
    const key = this.expression + (blink ? "b" : "");
    if (key === this.faceKey) return;
    this.faceKey = key;
    let t = this.faces.get(key);
    if (!t) this.faces.set(key, (t = paintFace(this.hero, this.expression, blink)));
    this.faceMat.uniforms.uFace.value = t;
  }

  /** Re-derive every hero bone from the solved cricket matrices (also used by replays). */
  update(m: THREE.Matrix4[]) {
    const J = this.rig.joints, b = this.bones;
    const at = (i: number, x: number, y: number, z: number) => b[i].matrix.copy(m[x]).multiply(mT.makeTranslation(0, y, z));
    // torso: cricket joints, hero widths
    at(H.hips, B.pelvis, 0.012, 0);
    at(H.spine, B.spine, 0.025, 0);
    at(H.chest, B.chest, 0, 0);
    at(H.neck, B.neck, -0.012, -0.006);
    at(H.head, B.head, 0, 0);
    for (const s of [1, -1]) {
      const L = s > 0, side = L ? 0 : 1;
      const clav = L ? H.lClav : H.rClav, up = clav + 1, fore = clav + 2, hand = clav + 3, tw = L ? L_TWIST : R_TWIST;
      const cu = m[L ? B.uaL : B.uaR], cf = m[L ? B.faL : B.faR], ch = m[L ? B.handL : B.handR], ct = m[L ? B.twL : B.twR];
      pa.setFromMatrixPosition(cu);
      pb.setFromMatrixPosition(cf);
      pc.setFromMatrixPosition(ch);
      // clavicle follows the chest and protracts with the solved shoulder
      const C = J[H.chest], S = J[up], K = J[clav];
      ax.set(S[0] - C[0], S[1] - C[1], S[2] - C[2]).applyMatrix4(m[B.chest]);
      mC.copy(m[B.chest]).multiply(mT.makeTranslation(K[0] - C[0], K[1] - C[1], K[2] - C[2]));
      b[clav].matrix.copy(mC);
      b[clav].matrix.elements[12] += (pa.x - ax.x) * 0.7;
      b[clav].matrix.elements[13] += (pa.y - ax.y) * 0.7;
      b[clav].matrix.elements[14] += (pa.z - ax.z) * 0.7;
      // upper arm and forearm stretch only along their own length
      b[up].matrix.copy(cu).multiply(mS.makeScale(1, pa.distanceTo(pb) / 0.29, 1)).multiply(ARM_FIX[side]);
      ax.setFromMatrixColumn(cf, 1);
      let wrist = (pb.x - pc.x) * ax.x + (pb.y - pc.y) * ax.y + (pb.z - pc.z) * ax.z;
      wrist = this.handMeshes.length ? THREE.MathUtils.clamp(wrist - 0.048, 0.23, 0.31) : LEN.fa;
      mS.makeScale(1, wrist / 0.26, 1);
      b[fore].matrix.copy(cf).multiply(mS).multiply(ARM_FIX[side]);
      b[tw].matrix.copy(ct).multiply(mS).multiply(ARM_FIX[side]);
      // hand sits on the wrist joint with the cricket hand's orientation
      ax.setFromMatrixColumn(ch, 2);
      rotationOf(ch, mR);
      b[hand].matrix.makeTranslation(pc.x + ax.x * 0.048, pc.y + ax.y * 0.048, pc.z + ax.z * 0.048).multiply(mR).multiply(HAND_FIX[side]);
      // legs
      const th = L ? H.lThigh : H.rThigh;
      const ct0 = m[L ? B.thL : B.thR], cs = m[L ? B.shL : B.shR], cft = m[L ? B.ftL : B.ftR];
      pa.setFromMatrixPosition(ct0);
      pb.setFromMatrixPosition(cs);
      pc.setFromMatrixPosition(cft);
      b[th].matrix.copy(ct0).multiply(mS.makeScale(1, pa.distanceTo(pb) / this.rig.thigh, 1));
      b[th + 1].matrix.copy(cs).multiply(mS.makeScale(1, pb.distanceTo(pc) / this.rig.shin, 1));
      b[th + 2].matrix.copy(cft).multiply(mT.makeTranslation(0, 0.004, 0));
    }
    if (this.clip) {
      const clips = (this.clips ??= new FootballClips(this.rig));
      if ("gait" in this.clip) {
        clips.blendGait(this.clip.speed, this.clip.phase, this.clip.dx ?? 0, this.clip.dz ?? 1, b, this.clip.weight ?? 1);
      } else {
        clips.blend(this.clip.name, this.clip.t, b, this.clip.weight);
      }
      this.clip = null;
    }
    for (const bone of b) bone.matrixWorldNeedsUpdate = true;
  }

  setFade(f: number) {
    for (const m of this.mats) if (m.uniforms.uFade) m.uniforms.uFade.value = f;
  }
  setFar(far: boolean) {
    for (const m of this.full) m.visible = !far;
    for (const m of this.lowMesh) m.visible = far;
  }
  /** blink and shirt flutter */
  secondary(blink: boolean, speed: number) {
    this.setFace(blink);
    const hem = this.cloth.uHem.value;
    hem.z = 0.5 + Math.min(2.5, speed * 0.4);
    hem.w = shared.uTime.value * (6 + speed);
  }
}
