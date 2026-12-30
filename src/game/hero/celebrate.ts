/**
 * The football game's hero animation clips and speed-matched running gait, played on the football
 * skeleton (same FK arms / IK legs as character.ts) and blended over the cricket pose.
 */
import * as THREE from "three";
import { ARM_A, B, makeBones, type Rig } from "./body";
import { CLIPS, gait, I, makePose, sampleClip, type ClipName, type Pose } from "./pose";

const Xa = new THREE.Vector3(1, 0, 0), Ya = new THREE.Vector3(0, 1, 0), Za = new THREE.Vector3(0, 0, 1);
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion(), qHip = new THREE.Quaternion();
const qT = new THREE.Quaternion(), qS = new THREE.Quaternion(), qF = new THREE.Quaternion();
const m4 = new THREE.Matrix4(), eu = new THREE.Euler();
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3(), v5 = new THREE.Vector3();
const bx = new THREE.Vector3(), by = new THREE.Vector3(), bz = new THREE.Vector3();
const pA = new THREE.Vector3(), pB = new THREE.Vector3(), sA = new THREE.Vector3(), sB = new THREE.Vector3();

function orient(dir: THREE.Vector3, pole: THREE.Vector3, out: THREE.Quaternion) {
  by.copy(dir).negate().normalize();
  bz.copy(pole).addScaledVector(by, -pole.dot(by)).normalize();
  bx.crossVectors(by, bz);
  return out.setFromRotationMatrix(m4.makeBasis(bx, by, bz));
}

export class FootballClips {
  private root = new THREE.Group();
  private bones: THREE.Bone[];
  private pose = makePose();
  constructor(private rig: Rig) {
    this.bones = makeBones(rig);
    this.root.add(this.bones[B.hips]);
    // normalise to the cricket rig's height so feet and hands stay on the same scale
    this.root.scale.setScalar(1.82 / (1.82 + rig.dh));
  }

  private applyPose(p: Pose, out: THREE.Bone[], w: number) {
    const rig = this.rig, b = this.bones, J = rig.joints;
    const hips = b[B.hips];
    hips.position.set(p[I.hx], rig.hipY + p[I.hy] + p[I.by] + p[I.wy], p[I.hz]);
    hips.quaternion.setFromEuler(eu.set(p[I.hp], p[I.hyaw], p[I.hr], "YXZ"));
    qHip.copy(hips.quaternion);
    b[B.spine].quaternion.setFromEuler(eu.set(p[I.sp] * 0.5, p[I.sy] * 0.45, p[I.sr] * 0.5, "YXZ"));
    b[B.chest].quaternion.setFromEuler(eu.set(p[I.sp] * 0.5, p[I.sy] * 0.55, p[I.sr] * 0.5, "YXZ"));
    const lookP = p[I.np] - (p[I.hp] + p[I.sp]) * 0.55, lookY = p[I.ny] - (p[I.hyaw] + p[I.sy]) * 0.75;
    b[B.neck].quaternion.setFromEuler(eu.set(lookP * 0.45, lookY * 0.45, 0, "YXZ"));
    b[B.head].quaternion.setFromEuler(eu.set(lookP * 0.55, lookY * 0.55, -p[I.hr] * 0.5, "YXZ"));
    for (const s of [1, -1]) {
      const up = s > 0 ? B.lUpper : B.rUpper;
      const sw = p[s > 0 ? I.las : I.ras], ab = p[s > 0 ? I.laa : I.raa], el = p[s > 0 ? I.lel : I.rel], tw = p[s > 0 ? I.lat : I.rat];
      q1.setFromAxisAngle(Za, s * (ab - ARM_A));
      q2.setFromAxisAngle(Xa, -sw).multiply(q1);
      v1.set(s * Math.sin(ARM_A), -Math.cos(ARM_A), 0);
      v2.copy(v1).applyQuaternion(q2);
      q3.setFromAxisAngle(v2, -s * tw).multiply(q2);
      const elev = Math.acos(THREE.MathUtils.clamp(-v2.y, -1, 1));
      const lift = s * THREE.MathUtils.clamp((elev - 1.25) * 0.36, 0, 0.55);
      b[up - 1].quaternion.setFromAxisAngle(Za, lift);
      b[up].quaternion.setFromAxisAngle(Za, -lift).multiply(q3);
      v2.crossVectors(v1, Za).normalize();
      b[up + 1].quaternion.setFromAxisAngle(v2, el);
      b[up + 2].quaternion.setFromAxisAngle(v2, el * 0.08);
    }
    for (const s of [1, -1]) {
      const L = s > 0, th = L ? B.lThigh : B.rThigh;
      v1.set(J[th][0] - J[B.hips][0], J[th][1] - J[B.hips][1], 0).applyQuaternion(qHip).add(hips.position);
      v2.set(s * (0.098 + p[L ? I.lfx : I.rfx]), rig.ankle + p[L ? I.lfy : I.rfy], p[L ? I.lfz : I.rfz]);
      v3.copy(v2).sub(v1);
      let len = v3.length();
      v3.divideScalar(len || 1);
      len = THREE.MathUtils.clamp(len, 0.16, rig.thigh + rig.shin - 0.002);
      const cosA = THREE.MathUtils.clamp((rig.thigh ** 2 + len ** 2 - rig.shin ** 2) / (2 * rig.thigh * len), -1, 1);
      const yaw = p[I.hyaw] * 0.6;
      v4.set(Math.sin(yaw) + s * 0.1, 0, Math.cos(yaw));
      v5.copy(v4).addScaledVector(v3, -v4.dot(v3)).normalize();
      v5.multiplyScalar(Math.sqrt(1 - cosA * cosA)).addScaledVector(v3, cosA);
      orient(v5, v4, qT);
      v5.multiplyScalar(rig.thigh).add(v1);
      v2.copy(v1).addScaledVector(v3, len).sub(v5).normalize();
      orient(v2, v4, qS);
      b[th].quaternion.copy(qHip).invert().multiply(qT);
      b[th + 1].quaternion.copy(qT).invert().multiply(qS);
      qF.setFromAxisAngle(Ya, yaw + s * 0.1).multiply(q1.setFromAxisAngle(Xa, p[L ? I.lfp : I.rfp]));
      b[th + 2].quaternion.copy(qS).invert().multiply(qF);
    }
    this.root.updateMatrixWorld(true);
    const weight = THREE.MathUtils.clamp(w, 0, 1);
    for (let i = 0; i < out.length; i++) {
      // twist bones follow their forearm
      const src = b[i] ?? b[i === 19 ? B.lFore : B.rFore];
      src.matrixWorld.decompose(pB, q2, sB);
      out[i].matrix.decompose(pA, q1, sA);
      out[i].matrix.compose(pA.lerp(pB, weight), q1.slerp(q2, weight), sA.lerp(sB, weight));
    }
  }

  blend(name: ClipName, t: number, out: THREE.Bone[], weight?: number) {
    const p = sampleClip(CLIPS[name], t, this.pose);
    const w = weight ?? THREE.MathUtils.smoothstep(t, 0, 0.28);
    this.applyPose(p, out, w);
  }

  blendGait(speed: number, phase: number, dx: number, dz: number, out: THREE.Bone[], weight = 1) {
    const p = makePose();
    gait(p, speed, ((phase % 1) + 1) % 1, dx, dz, false);
    this.applyPose(p, out, weight);
  }
}
