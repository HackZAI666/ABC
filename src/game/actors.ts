import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clamp, damp, pick, rand } from './util';
import type { WId } from './weapons';
import { WEAPONS } from './weapons';

// ======================= HUMANS =======================
export type HKind = 'player' | 'ped' | 'cop' | 'enemy' | 'npc';
const SHIRTS = [0xc0392b, 0x2980b9, 0x27ae60, 0xf1c40f, 0x8e44ad, 0xecf0f1, 0xe67e22, 0x16a085, 0xff6fa5, 0x34495e, 0xd35400];
const PANTS = [0x2c3e50, 0x3b3b3b, 0x5d4a37, 0x1f2f4a, 0x7f8c8d, 0xb7a58a, 0x222222];
const SKINS = [0xf1c9a5, 0xe0ac82, 0xc68642, 0x8d5524, 0xffdbac, 0x6b4423];
const HAIRS = [0x201510, 0x4a2c17, 0xc9a24a, 0x111111, 0x7a3a1a, 0xb0b0b0, 0x8a1c1c];

export class Human {
  static next = 1;
  id = Human.next++;
  kind: HKind;
  x = 0;
  y = 0;
  z = 0;
  vx = 0;
  vy = 0;
  vz = 0;
  heading = 0;
  hp = 100;
  armor = 0;
  alive = true;
  female = false;
  shirt = 0;
  pants = 0;
  skin = 0;
  hair = 0;
  name = '';
  weapon: WId | null = null;
  walk = 0;
  aiming = false;
  aimPitch = 0;
  state = 'walk';
  timer = 0;
  veh: Vehicle | null = null;
  seat: 'driver' | 'pass' = 'driver';
  lying = 0;
  airborne = false;
  edge = -1;
  dir = 1;
  s = 0;
  off = 0;
  fireCd = 0;
  punchT = 0;
  stun = 0;
  tag: string | null = null;
  isTarget = false;
  hostile = false;
  dead = 0;
  sprint = false;
  jumpAnim = 0;
  ammoLeft = 999;
  speedMul = 1;
  noLoot = false;
  threat: Human | null = null;
  lastDamager: string = '';
  patience = 0;
  keep = false;
  strafe = 0;
  strafeT = 0;
  exitT = 0;
  scale = 1;
  hitCd = 0;
  px = 0;
  pz = 0;
  path: { x: number; z: number }[] = [];
  pathI = 0;
  pathT = 0;
  los = false;
  losT = 0;
  shots = 0;
  alert = false;
  home: { x: number; z: number } | null = null;

  constructor(kind: HKind, female = Math.random() < 0.5) {
    this.kind = kind;
    this.female = female;
    this.randomize();
  }
  randomize() {
    this.shirt = pick(SHIRTS);
    this.pants = pick(PANTS);
    this.skin = pick(SKINS);
    this.hair = pick(HAIRS);
    this.scale = rand(0.95, 1.06);
  }
}

const PARTS = ['torso', 'head', 'hair', 'armL', 'armR', 'legL', 'legR', 'gun'] as const;

export class HumanRenderer {
  meshes: THREE.InstancedMesh[] = [];
  max: number;
  private B = new THREE.Matrix4();
  private L = new THREE.Matrix4();
  private M = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private q2 = new THREE.Quaternion();
  private e = new THREE.Euler();
  private p = new THREE.Vector3();
  private s = new THREE.Vector3();
  private c = new THREE.Color();
  private Y = new THREE.Vector3(0, 1, 0);
  private X = new THREE.Vector3(1, 0, 0);

  constructor(scene: THREE.Scene, max: number) {
    this.max = max;
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0 });
    const gunMat = new THREE.MeshStandardMaterial({ color: 0x222226, roughness: 0.4, metalness: 0.7 });
    for (const name of PARTS) {
      const g = new THREE.BoxGeometry(1, 1, 1);
      if (name === 'armL' || name === 'armR' || name === 'legL' || name === 'legR') g.translate(0, -0.5, 0);
      if (name === 'gun') g.translate(0, -0.5, 0);
      const m = new THREE.InstancedMesh(g, name === 'gun' ? gunMat : mat, max);
      m.castShadow = true;
      m.frustumCulled = false;
      m.count = 0;
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
      scene.add(m);
      this.meshes.push(m);
    }
  }

  private put(i: number, part: number, px: number, py: number, pz: number, rx: number, rz: number, sx: number, sy: number, sz: number, color: number) {
    this.p.set(px, py, pz);
    this.q2.setFromEuler(this.e.set(rx, 0, rz));
    this.s.set(sx, sy, sz);
    this.L.compose(this.p, this.q2, this.s);
    this.M.multiplyMatrices(this.B, this.L);
    const m = this.meshes[part];
    m.setMatrixAt(i, this.M);
    m.setColorAt(i, this.c.setHex(color));
  }

  render(list: Human[], t: number) {
    let n = 0;
    for (const h of list) {
      if (n >= this.max) break;
      const i = n++;
      const sc = h.scale;
      const lying = h.lying;
      this.q.setFromAxisAngle(this.Y, h.heading);
      if (lying > 0.001) {
        this.q2.setFromAxisAngle(this.X, -lying * 1.52);
        this.q.multiply(this.q2);
      }
      const sitting = !!h.veh;
      this.p.set(h.x, h.y + lying * 0.16, h.z);
      this.s.set(sc, sc, sc);
      this.B.compose(this.p, this.q, this.s);
      const sp = Math.hypot(h.vx, h.vz);
      const amp = clamp(sp / 4.5, 0, 1) * 0.95;
      const ph = h.walk;
      let aL = -Math.sin(ph) * amp * 0.8,
        aR = Math.sin(ph) * amp * 0.8;
      let lL = Math.sin(ph) * amp,
        lR = -Math.sin(ph) * amp;
      let rzL = 0.06,
        rzR = -0.06;
      const w = h.weapon && h.alive ? WEAPONS[h.weapon] : null;
      let tilt = 0;
      const armed = !!w && w.id !== 'fists' && (h.aiming || h.state === 'attack' || h.fireCd > 0.001 || h.kind === 'cop' || h.kind === 'enemy' || sitting === false);
      if (armed && w) {
        const two = w.len > 0.5;
        const ap = h.aimPitch;
        if (h.aiming || h.state === 'attack' || h.fireCd > 0.2 * w.rate) {
          aR = -1.5 + ap;
          aL = two ? -1.35 + ap : aL;
          rzL = two ? -0.35 : rzL;
        } else {
          aR = -0.35;
          aL = two ? -0.4 : aL;
          rzL = two ? -0.3 : rzL;
        }
      }
      if (h.punchT > 0) {
        aR = -1.5 * Math.sin((1 - h.punchT / 0.3) * 3.14);
        tilt = 0.1;
      }
      if (h.airborne && h.alive && !sitting && lying < 0.1) {
        aL = aR = -2.6;
        lL = -0.3;
        lR = 0.4;
      }
      let hipY = 0.88,
        torsoY = 1.17,
        headY = 1.6,
        hairY = 1.77;
      if (sitting) {
        lL = lR = -1.45;
        aL = aR = -0.9;
        rzL = rzR = 0.1;
        h.walk = 0;
      }
      void t;
      const bob = sitting ? 0 : Math.abs(Math.sin(ph)) * amp * 0.05;
      const sw = 0.31;
      const fem = h.female;
      this.put(i, 0, 0, torsoY + bob, 0, tilt, 0, fem ? 0.4 : 0.48, 0.58, 0.26, h.shirt);
      this.put(i, 1, 0, headY + bob, 0.01, tilt * 0.5, 0, 0.23, 0.26, 0.25, h.skin);
      if (fem) this.put(i, 2, 0, 1.62 + bob, -0.05, 0, 0, 0.28, 0.4, 0.28, h.hair);
      else this.put(i, 2, 0, hairY + bob, -0.01, 0, 0, 0.255, 0.1, 0.27, h.hair);
      this.put(i, 3, sw, 1.43 + bob, 0, aL, rzL, 0.13, 0.58, 0.13, h.shirt);
      this.put(i, 4, -sw, 1.43 + bob, 0, aR, rzR, 0.13, 0.58, 0.13, h.shirt);
      this.put(i, 5, 0.11, hipY, 0, lL, 0, 0.2, 0.86, 0.22, h.pants);
      this.put(i, 6, -0.11, hipY, 0, lR, 0, 0.2, 0.86, 0.22, h.pants);
      // gun in right hand (extends along arm)
      if (w && w.len > 0 && h.alive && armed) {
        this.p.set(-sw, 1.43 + bob, 0);
        this.q2.setFromEuler(this.e.set(aR, 0, rzR));
        this.s.set(1, 1, 1);
        this.L.compose(this.p, this.q2, this.s);
        // move to hand and orient along arm direction
        const hand = new THREE.Matrix4().makeTranslation(0, -0.5, 0);
        const sc2 = new THREE.Matrix4().makeScale(0.07, w.len, 0.1);
        this.L.multiply(hand).multiply(sc2);
        this.M.multiplyMatrices(this.B, this.L);
        this.meshes[7].setMatrixAt(i, this.M);
        this.meshes[7].setColorAt(i, this.c.setHex(0x333338));
      } else {
        this.M.makeScale(0, 0, 0);
        this.meshes[7].setMatrixAt(i, this.M);
      }
    }
    for (const m of this.meshes) {
      m.count = n;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }
}

// ======================= VEHICLES =======================
export interface VSpec {
  name: string;
  cat: 'car' | 'plane' | 'heli';
  len: number;
  wid: number;
  hgt: number;
  cabinL: number;
  cabinH: number;
  cabinZ: number;
  maxSpeed: number;
  accel: number;
  brake: number;
  hp: number;
  mass: number;
  colors: number[];
  style?: string;
}
export const VSPEC: Record<string, VSpec> = {
  sedan: { name: 'Intruder', cat: 'car', len: 4.7, wid: 1.9, hgt: 1.45, cabinL: 0.5, cabinH: 0.4, cabinZ: -0.05, maxSpeed: 38, accel: 9, brake: 18, hp: 1000, mass: 1400, colors: [0x8d9aa8, 0x2f3e5a, 0x7a1f1f, 0xcfcfcf, 0x1d1d22, 0x2f5a3c, 0x8a7a5a] },
  sports: { name: 'Vigor GT', cat: 'car', len: 4.4, wid: 1.95, hgt: 1.2, cabinL: 0.42, cabinH: 0.36, cabinZ: -0.08, maxSpeed: 54, accel: 15, brake: 24, hp: 900, mass: 1250, colors: [0xd62828, 0xf2c200, 0x1d6fd6, 0xe8e8e8, 0x111111, 0xff6a00], style: 'sports' },
  muscle: { name: 'Stallion', cat: 'car', len: 4.9, wid: 1.95, hgt: 1.32, cabinL: 0.42, cabinH: 0.38, cabinZ: -0.12, maxSpeed: 47, accel: 13.5, brake: 20, hp: 1100, mass: 1600, colors: [0x1b1b1b, 0xb11f1f, 0xe8e8e8, 0x2d4aa8, 0xd68a00], style: 'muscle' },
  suv: { name: 'Cavalier', cat: 'car', len: 4.8, wid: 2.0, hgt: 1.85, cabinL: 0.62, cabinH: 0.42, cabinZ: -0.1, maxSpeed: 39, accel: 9, brake: 17, hp: 1300, mass: 2100, colors: [0x1d1d22, 0xcfcfcf, 0x4a4f2a, 0x6a1a1a, 0x23406a] },
  van: { name: 'Hauler', cat: 'car', len: 5.1, wid: 2.0, hgt: 2.2, cabinL: 0.78, cabinH: 0.5, cabinZ: -0.04, maxSpeed: 33, accel: 7.5, brake: 15, hp: 1300, mass: 2400, colors: [0xe8e8e8, 0x8a8a8a, 0x2c5a8a, 0xb8860b], style: 'van' },
  taxi: { name: 'Cabbie', cat: 'car', len: 4.7, wid: 1.9, hgt: 1.45, cabinL: 0.5, cabinH: 0.4, cabinZ: -0.05, maxSpeed: 38, accel: 9, brake: 18, hp: 1000, mass: 1400, colors: [0xf2b705], style: 'taxi' },
  police: { name: 'Patrol', cat: 'car', len: 4.8, wid: 1.95, hgt: 1.45, cabinL: 0.5, cabinH: 0.4, cabinZ: -0.05, maxSpeed: 46, accel: 12.5, brake: 22, hp: 1300, mass: 1600, colors: [0xf2f2f2], style: 'police' },
  limo: { name: 'Majestic', cat: 'car', len: 7.2, wid: 2.0, hgt: 1.5, cabinL: 0.7, cabinH: 0.38, cabinZ: -0.02, maxSpeed: 35, accel: 7, brake: 14, hp: 1200, mass: 2500, colors: [0x0e0e12, 0xf2f2f2] },
  plane: { name: 'Skylark', cat: 'plane', len: 8, wid: 11, hgt: 2.6, cabinL: 0, cabinH: 0, cabinZ: 0, maxSpeed: 75, accel: 0, brake: 0, hp: 800, mass: 1200, colors: [0xf2f2f2] },
  heli1: { name: 'Maverick', cat: 'heli', len: 8.5, wid: 2.2, hgt: 3, cabinL: 0, cabinH: 0, cabinZ: 0, maxSpeed: 42, accel: 0, brake: 0, hp: 800, mass: 1500, colors: [0xd62828, 0x1d6fd6, 0xf2f2f2] },
  heli2: { name: 'Warhawk', cat: 'heli', len: 10, wid: 3, hgt: 3.4, cabinL: 0, cabinH: 0, cabinZ: 0, maxSpeed: 55, accel: 0, brake: 0, hp: 1800, mass: 3500, colors: [0x4b5640] },
};
export const CIVIL = ['sedan', 'sedan', 'sedan', 'sports', 'muscle', 'suv', 'suv', 'van', 'taxi', 'taxi'];

interface CarGeo {
  paint: THREE.BufferGeometry;
  detail: THREE.BufferGeometry;
  lights: THREE.BufferGeometry;
  wheel: THREE.BufferGeometry;
  wr: number;
}
const CARGEO: Record<string, CarGeo> = {};
function cbox(w: number, h: number, d: number, x: number, y: number, z: number, color = 0xffffff) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  const n = g.attributes.position.count;
  const c = new THREE.Color(color);
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    a[i * 3] = c.r;
    a[i * 3 + 1] = c.g;
    a[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
function carGeo(type: string): CarGeo {
  if (CARGEO[type]) return CARGEO[type];
  const s = VSPEC[type];
  const L = s.len,
    W = s.wid,
    H = s.hgt;
  const wr = type === 'van' || type === 'suv' ? 0.4 : 0.34;
  const y0 = 0.3;
  const lowH = H * (type === 'van' ? 0.52 : 0.4);
  const cabinH = H * s.cabinH;
  const cl = L * s.cabinL;
  const glass = 0x16212c;
  const paint: THREE.BufferGeometry[] = [];
  const detail: THREE.BufferGeometry[] = [];
  const lights: THREE.BufferGeometry[] = [];
  paint.push(cbox(W, lowH, L, 0, y0 + lowH / 2, 0));
  if (s.style === 'van') {
    paint.push(cbox(W * 0.98, cabinH * 1.1, cl, 0, y0 + lowH + cabinH * 0.55, -L * 0.1));
  }
  const cy = y0 + lowH + cabinH / 2;
  const cz = L * s.cabinZ;
  if (s.style !== 'van') {
    detail.push(cbox(W * 0.9, cabinH, cl, 0, cy, cz, glass));
    paint.push(cbox(W * 0.88, 0.07, cl * 0.94, 0, y0 + lowH + cabinH + 0.03, cz));
    // pillars
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) paint.push(cbox(0.08, cabinH, 0.1, sx * W * 0.44, cy, cz + sz * cl * 0.48));
  } else {
    detail.push(cbox(W * 1.0, cabinH * 0.5, 0.12, 0, y0 + lowH + cabinH * 0.7, L * 0.38 - 0.1, glass));
    detail.push(cbox(W * 1.0, cabinH * 0.45, cl * 0.25, 0, y0 + lowH + cabinH * 0.75, -L * 0.1 + cl * 0.3, glass));
  }
  detail.push(cbox(W * 1.02, 0.2, 0.2, 0, y0 + 0.15, L / 2, 0x1a1a1a));
  detail.push(cbox(W * 1.02, 0.2, 0.2, 0, y0 + 0.15, -L / 2, 0x1a1a1a));
  detail.push(cbox(W * 0.5, 0.18, 0.05, 0, y0 + 0.5, L / 2 + 0.02, 0x2a2a2e));
  for (const sx of [-1, 1]) {
    lights.push(cbox(0.4, 0.17, 0.08, sx * W * 0.35, y0 + lowH * 0.72, L / 2 + 0.02, 0xfff2c0));
    lights.push(cbox(0.4, 0.15, 0.08, sx * W * 0.35, y0 + lowH * 0.72, -L / 2 - 0.02, 0xff2020));
  }
  if (s.style === 'sports') {
    detail.push(cbox(W * 0.9, 0.07, 0.5, 0, y0 + lowH + 0.28, -L / 2 + 0.2, 0x111111));
    detail.push(cbox(0.06, 0.25, 0.1, W * 0.3, y0 + lowH + 0.15, -L / 2 + 0.25, 0x111111));
    detail.push(cbox(0.06, 0.25, 0.1, -W * 0.3, y0 + lowH + 0.15, -L / 2 + 0.25, 0x111111));
  }
  if (s.style === 'muscle') detail.push(cbox(0.7, 0.14, 1.0, 0, y0 + lowH + 0.05, L * 0.28, 0x111111));
  if (s.style === 'taxi') lights.push(cbox(0.9, 0.22, 0.3, 0, y0 + lowH + cabinH + 0.17, cz, 0xfff0a0));
  if (s.style === 'police') {
    for (const sx of [-1, 1]) detail.push(cbox(0.03, lowH * 0.55, L * 0.5, sx * (W / 2 + 0.01), y0 + lowH * 0.45, 0, 0x151519));
    detail.push(cbox(W * 0.9, 0.18, L * 0.12, 0, y0 + lowH + 0.1, L * 0.22, 0x151519));
  }
  if (s.style === 'van' || type === 'suv') detail.push(cbox(W * 0.7, 0.1, 0.1, 0, y0 + lowH + cabinH * 1.2, cz, 0x333333));
  const wg = new THREE.CylinderGeometry(wr, wr, 0.28, 14);
  wg.rotateZ(Math.PI / 2);
  const tire: THREE.BufferGeometry[] = [wg];
  const out: CarGeo = { paint: mergeGeometries(paint)!, detail: mergeGeometries(detail)!, lights: mergeGeometries(lights)!, wheel: tire[0], wr };
  CARGEO[type] = out;
  return out;
}

const paintMats = new Map<string, THREE.MeshStandardMaterial>();
const detailMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.5 });
const lightMat = new THREE.MeshBasicMaterial({ vertexColors: true });
const wheelMat = new THREE.MeshStandardMaterial({ color: 0x15151a, roughness: 0.9 });
const rimMat = new THREE.MeshStandardMaterial({ color: 0xbfc4cc, roughness: 0.3, metalness: 0.8 });
void paintMats;
void rimMat;

export class Vehicle {
  static next = 1;
  id = Vehicle.next++;
  type: string;
  spec: VSpec;
  cat: 'car' | 'plane' | 'heli';
  x = 0;
  y = 0;
  z = 0;
  heading = 0;
  pitch = 0;
  roll = 0;
  vx = 0;
  vz = 0;
  vy = 0;
  vf = 0;
  yawRate = 0;
  steer = 0;
  throttleIn = 0;
  spd = 0; // plane forward speed
  thr = 0; // plane throttle
  rotor = 0;
  rotorAng = 0;
  hp: number;
  maxHp: number;
  burning = 0;
  exploded = false;
  wreck = false;
  wreckT = 0;
  driver: Human | null = null;
  passenger: Human | null = null;
  group = new THREE.Group();
  wheels: THREE.Mesh[] = [];
  pivots: THREE.Group[] = [];
  paintMat: THREE.MeshStandardMaterial;
  color: number;
  circles: number[] = [];
  radius: number;
  mode = 'parked'; // parked|lane|chase|goto|flee|player|idle
  edge = -1;
  dir = 1;
  s = 0;
  path: { x: number; z: number }[] = [];
  pathI = 0;
  pathT = 0;
  tag: string | null = null;
  isTarget = false;
  lights = false;
  lightA?: THREE.Mesh;
  lightB?: THREE.Mesh;
  horn = 0;
  stuck = 0;
  aggro = 0;
  speedMul = 1;
  lastHit = 0;
  destX = 0;
  destZ = 0;
  targetH: Human | null = null;
  lastDamager = '';
  fireCd = 0;
  smokeT = 0;
  cruise = 0;
  locked = false;
  owned = false;
  sirenOn = false;
  keep = false;
  bodyDark = 0;
  mission = false;
  crashT = 0;
  burnT = 3;
  nextEdge = -1;
  nextDir = 1;
  blocked = 0;
  revT = 0;
  fleeT = 0;

  constructor(type: string, color?: number) {
    this.type = type;
    this.spec = VSPEC[type];
    this.cat = this.spec.cat;
    this.hp = this.maxHp = this.spec.hp;
    this.color = color ?? pick(this.spec.colors);
    this.paintMat = new THREE.MeshStandardMaterial({ color: this.color, roughness: 0.32, metalness: 0.55 });
    this.radius = this.cat === 'car' ? this.spec.wid / 2 + 0.05 : this.cat === 'plane' ? 3.6 : 2.6;
    const n = this.cat === 'car' ? Math.max(2, Math.round(this.spec.len / 2.1)) : 1;
    const span = this.spec.len / 2 - this.radius;
    for (let i = 0; i < n; i++) this.circles.push(n === 1 ? 0 : -span + (2 * span * i) / (n - 1));
    if (this.cat === 'car') this.buildCar();
    else if (this.cat === 'plane') this.buildPlane();
    else if (type === 'heli1') this.buildHeli1();
    else this.buildHeli2();
    this.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = true;
      }
    });
  }

  private buildCar() {
    const g = carGeo(this.type);
    const s = this.spec;
    const body = new THREE.Mesh(g.paint, this.paintMat);
    const det = new THREE.Mesh(g.detail, detailMat);
    const lit = new THREE.Mesh(g.lights, lightMat);
    this.group.add(body, det, lit);
    const wx = s.wid / 2 - 0.12;
    const zs = [s.len * 0.32, -s.len * 0.3];
    for (const z of zs)
      for (const sx of [-1, 1]) {
        const piv = new THREE.Group();
        piv.position.set(sx * wx, g.wr, z);
        const w = new THREE.Mesh(g.wheel, wheelMat);
        piv.add(w);
        this.group.add(piv);
        this.pivots.push(piv);
        this.wheels.push(w);
      }
    if (s.style === 'police') {
      const mk = (c: number, x: number) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.16, 0.25), new THREE.MeshBasicMaterial({ color: c }));
        m.position.set(x, s.hgt + 0.12, -s.len * 0.05);
        this.group.add(m);
        return m;
      };
      this.lightA = mk(0xff2020, 0.3);
      this.lightB = mk(0x2040ff, -0.3);
    }
  }
  private mat(c: number, r = 0.5, m = 0.2) {
    return new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
  }
  private mesh(geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = this.group) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  }
  rotorGroup?: THREE.Group;
  tailRotor?: THREE.Mesh;
  prop?: THREE.Mesh;
  private buildPlane() {
    const white = this.paintMat;
    const dark = this.mat(0x1a2430, 0.2, 0.6);
    const red = this.mat(0xc0392b, 0.4);
    const fus = new THREE.CylinderGeometry(0.75, 0.45, 6.4, 10);
    fus.rotateX(Math.PI / 2);
    this.mesh(fus, white, 0, 1.45, -0.3);
    const nose = new THREE.CylinderGeometry(0.45, 0.75, 1.2, 10);
    nose.rotateX(Math.PI / 2);
    this.mesh(nose, white, 0, 1.4, 3.5);
    this.mesh(new THREE.BoxGeometry(1.35, 0.7, 1.7), dark, 0, 1.95, 0.9);
    this.mesh(new THREE.BoxGeometry(11, 0.14, 1.7), white, 0, 2.2, 0.8);
    this.mesh(new THREE.BoxGeometry(11.04, 0.15, 0.4), red, 0, 2.2, 0.2);
    this.mesh(new THREE.BoxGeometry(0.14, 1.7, 1.4), white, 0, 2.2, -3.3).rotation.x = -0.25;
    this.mesh(new THREE.BoxGeometry(3.8, 0.12, 0.9), white, 0, 1.55, -3.3);
    this.prop = this.mesh(new THREE.BoxGeometry(0.1, 2.3, 0.14), this.mat(0x222222), 0, 1.4, 4.15);
    this.mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), red, 0, 1.4, 4.15);
    for (const sx of [-1.1, 1.1]) {
      this.mesh(new THREE.BoxGeometry(0.1, 0.9, 0.1), dark, sx, 0.6, 0.7);
      const w = new THREE.CylinderGeometry(0.3, 0.3, 0.16, 10);
      w.rotateZ(Math.PI / 2);
      this.mesh(w, wheelMat, sx, 0.3, 0.7);
    }
    this.mesh(new THREE.BoxGeometry(0.1, 0.6, 0.1), dark, 0, 0.8, 3.0);
    const w = new THREE.CylinderGeometry(0.22, 0.22, 0.12, 10);
    w.rotateZ(Math.PI / 2);
    this.mesh(w, wheelMat, 0, 0.22, 3.0);
  }
  private buildHeli1() {
    const body = this.paintMat;
    const glass = new THREE.MeshStandardMaterial({ color: 0x182838, roughness: 0.1, metalness: 0.8 });
    const b = new THREE.SphereGeometry(1, 14, 10);
    this.mesh(b, body, 0, 1.6, 0.2).scale.set(1.05, 1.0, 2.0);
    this.mesh(b, glass, 0, 1.75, 1.15).scale.set(0.95, 0.8, 1.2);
    const boom = new THREE.CylinderGeometry(0.4, 0.15, 5.2, 8);
    boom.rotateX(Math.PI / 2);
    this.mesh(boom, body, 0, 1.9, -3.6);
    this.mesh(new THREE.BoxGeometry(0.1, 1.2, 0.8), body, 0, 2.4, -5.9);
    this.tailRotor = this.mesh(new THREE.BoxGeometry(0.06, 1.3, 0.14), this.mat(0x222222), 0.15, 2.4, -5.95);
    this.mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.6, 6), this.mat(0x333333), 0, 2.9, 0);
    this.rotorGroup = new THREE.Group();
    this.rotorGroup.position.set(0, 3.25, 0);
    this.rotorGroup.add(new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.05, 0.28), this.mat(0x1a1a1a)));
    this.rotorGroup.add(new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 9.4), this.mat(0x1a1a1a)));
    this.group.add(this.rotorGroup);
    for (const sx of [-1, 1]) {
      const sk = new THREE.CylinderGeometry(0.07, 0.07, 3.4, 6);
      sk.rotateX(Math.PI / 2);
      this.mesh(sk, this.mat(0x222222), sx * 1.05, 0.2, 0.3);
      this.mesh(new THREE.BoxGeometry(0.07, 0.9, 0.07), this.mat(0x222222), sx * 0.95, 0.65, 0.9);
      this.mesh(new THREE.BoxGeometry(0.07, 0.9, 0.07), this.mat(0x222222), sx * 0.95, 0.65, -0.5);
    }
  }
  private buildHeli2() {
    const body = this.paintMat;
    const dark = this.mat(0x2a3020, 0.7);
    const glass = new THREE.MeshStandardMaterial({ color: 0x20303a, roughness: 0.1, metalness: 0.8 });
    this.mesh(new THREE.BoxGeometry(1.7, 1.5, 5.4), body, 0, 1.6, 0);
    const nose = this.mesh(new THREE.BoxGeometry(1.3, 1.1, 2.2), body, 0, 1.5, 3.1);
    nose.rotation.x = 0.0;
    this.mesh(new THREE.BoxGeometry(1.2, 0.7, 1.6), glass, 0, 2.05, 2.5);
    const boom = new THREE.BoxGeometry(0.7, 0.8, 5.5);
    this.mesh(boom, body, 0, 2.0, -4.6);
    this.mesh(new THREE.BoxGeometry(0.12, 1.8, 1.2), body, 0, 2.7, -7);
    this.tailRotor = this.mesh(new THREE.BoxGeometry(0.06, 1.7, 0.16), dark, 0.2, 2.8, -7.05);
    for (const sx of [-1, 1]) {
      this.mesh(new THREE.BoxGeometry(2.4, 0.12, 1.0), body, sx * 1.9, 1.5, 0.2);
      const pod = new THREE.CylinderGeometry(0.25, 0.25, 1.6, 8);
      pod.rotateX(Math.PI / 2);
      this.mesh(pod, dark, sx * 2.6, 1.3, 0.8);
      const w = new THREE.CylinderGeometry(0.28, 0.28, 0.2, 10);
      w.rotateZ(Math.PI / 2);
      this.mesh(w, wheelMat, sx * 0.9, 0.3, 0.6);
    }
    const w = new THREE.CylinderGeometry(0.2, 0.2, 0.18, 10);
    w.rotateZ(Math.PI / 2);
    this.mesh(w, wheelMat, 0, 0.25, 3);
    this.mesh(new THREE.BoxGeometry(0.1, 1.1, 0.1), dark, 0, 0.8, 3);
    this.mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.9, 6), dark, 0, 2.7, 0);
    this.rotorGroup = new THREE.Group();
    this.rotorGroup.position.set(0, 3.2, 0);
    const bm = this.mat(0x15170f);
    this.rotorGroup.add(new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.05, 0.3), bm));
    this.rotorGroup.add(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.05, 10.5), bm));
    this.group.add(this.rotorGroup);
  }

  /** local->world helper */
  wx(lx: number, lz: number) {
    const c = Math.cos(this.heading),
      s = Math.sin(this.heading);
    return this.x + lx * c + lz * s;
  }
  wz(lx: number, lz: number) {
    const c = Math.cos(this.heading),
      s = Math.sin(this.heading);
    return this.z - lx * s + lz * c;
  }
  get speed() {
    return this.cat === 'car' ? Math.hypot(this.vx, this.vz) : this.cat === 'plane' ? this.spd : Math.hypot(this.vx, this.vz);
  }
  get seatY() {
    return this.cat === 'car' ? 0.62 : this.cat === 'plane' ? 0.7 : 0.55;
  }

  // ---- ground vehicle physics ----
  stepCar(dt: number, thr: number, str: number, brk: boolean, hand: boolean) {
    const s = this.spec;
    const fx = Math.sin(this.heading),
      fz = Math.cos(this.heading);
    const rx = -fz,
      rz = fx;
    let vf = this.vx * fx + this.vz * fz;
    let vl = this.vx * rx + this.vz * rz;
    const sp = Math.abs(vf);
    let acc = 0;
    if (this.hp <= 0) thr = 0;
    if (thr > 0) acc = vf >= -0.5 ? thr * s.accel * Math.max(0.05, 1 - Math.pow(sp / s.maxSpeed, 1.7)) : thr * s.brake;
    else if (thr < 0) acc = vf > 0.8 ? thr * s.brake : thr * s.accel * 0.55 * Math.max(0, 1 - sp / (s.maxSpeed * 0.28));
    if (brk) acc = vf > 0 ? -s.brake * 1.1 : acc;
    vf += acc * dt;
    // rolling resistance + drag
    if (thr === 0 && !brk) {
      const r = Math.min(Math.abs(vf), (1.2 + vf * vf * 0.004) * dt);
      vf -= Math.sign(vf) * r;
    }
    if (hand) vf -= Math.sign(vf) * Math.min(Math.abs(vf), 9 * dt);
    const grip = hand ? 1.4 : 7.5 / (1 + sp * 0.012);
    vl *= Math.exp(-grip * dt);
    const maxSt = 0.62 - 0.45 * clamp(sp / (s.maxSpeed * 0.8), 0, 1);
    this.steer = damp(this.steer, str * maxSt, 5.5, dt);
    const wb = s.len * 0.62;
    let yt = (vf * Math.tan(this.steer)) / wb;
    if (hand) yt *= 1.5;
    this.yawRate = damp(this.yawRate, yt, 5, dt);
    this.heading += this.yawRate * dt;
    const nfx = Math.sin(this.heading),
      nfz = Math.cos(this.heading);
    this.vx = nfx * vf + -nfz * vl;
    this.vz = nfz * vf + nfx * vl;
    this.vf = vf;
    // visual tilt
    const latAcc = this.yawRate * vf;
    this.roll = damp(this.roll, clamp(-latAcc * 0.006, -0.12, 0.12), 6, dt);
    this.pitch = damp(this.pitch, clamp(-acc * 0.004, -0.07, 0.07), 5, dt);
  }

  stepPlane(dt: number, pIn: number, rIn: number, yIn: number, tIn: number) {
    const sp = this.spec;
    this.thr = clamp(this.thr + tIn * 0.5 * dt, 0, 1);
    if (this.hp <= 0) this.thr = 0;
    const target = this.thr * sp.maxSpeed;
    this.spd = damp(this.spd, target, target > this.spd ? 0.35 : 0.18, dt);
    if (this.y <= 0.02) {
      // ground roll
      this.roll = damp(this.roll, 0, 5, dt);
      const steer = (-yIn - rIn * 0.6) * 0.5 * clamp(this.spd / 18, 0.0, 1) * (this.spd > 45 ? 0.5 : 1);
      this.heading += steer * dt;
      if (this.thr < 0.02) this.spd = Math.max(0, this.spd - 7 * dt);
      if (this.spd > 29 && pIn > 0) {
        this.pitch += pIn * 0.7 * dt;
      } else this.pitch = damp(this.pitch, 0, 6, dt);
      if (this.pitch > 0.12 && this.spd > 27) {
        this.y = 0.05;
        this.vy = 3;
      }
      this.pitch = clamp(this.pitch, 0, 0.5);
      this.vy = 0;
    } else {
      this.pitch += (pIn * 0.9 - (pIn === 0 ? this.pitch * 0.2 : 0)) * dt;
      this.pitch = clamp(this.pitch, -0.9, 1.0);
      this.roll = damp(this.roll, rIn * 0.95, 2.4, dt);
      this.heading += (-Math.sin(this.roll) * 0.7 * clamp(this.spd / 45, 0.2, 1.2) - yIn * 0.3) * dt;
      if (this.spd < 25) {
        this.pitch -= (25 - this.spd) * 0.025 * dt;
      }
      let vy = Math.sin(this.pitch) * this.spd;
      if (this.spd < 22) vy -= (22 - this.spd) * 0.7;
      this.vy = damp(this.vy, vy, 3, dt);
    }
    const hv = Math.cos(this.pitch) * this.spd;
    this.vx = Math.sin(this.heading) * hv;
    this.vz = Math.cos(this.heading) * hv;
    this.y += this.vy * dt;
    this.rotorAng += dt * (10 + this.spd * 2);
  }

  stepHeli(dt: number, pIn: number, yIn: number, sIn: number, cIn: number, engine: boolean) {
    const sp = this.spec;
    this.rotor = damp(this.rotor, engine && this.hp > 0 ? 1 : 0, engine ? 0.55 : 0.25, dt);
    const power = clamp((this.rotor - 0.6) / 0.4, 0, 1);
    this.pitch = damp(this.pitch, pIn * 0.3, 2.2, dt);
    this.roll = damp(this.roll, sIn * 0.3 + yIn * 0.1, 2.2, dt);
    this.heading += -yIn * 1.5 * dt * (this.y > 0.1 ? 1 : 0.4);
    const fx = Math.sin(this.heading),
      fz = Math.cos(this.heading);
    const rx = -fz,
      rz = fx;
    const air = this.y > 0.5 ? 1 : 0;
    const tvx = (fx * pIn + rx * sIn) * sp.maxSpeed * power * air;
    const tvz = (fz * pIn + rz * sIn) * sp.maxSpeed * power * air;
    this.vx = damp(this.vx, tvx, 0.7, dt);
    this.vz = damp(this.vz, tvz, 0.7, dt);
    const tvy = cIn * 10 * power;
    if (this.y <= 0.02 && cIn <= 0) this.vy = Math.max(this.vy, 0);
    this.vy = damp(this.vy, cIn === 0 ? (power > 0.5 ? 0 : -4) : tvy, 1.8, dt);
    this.y += this.vy * dt;
    this.rotorAng += dt * 40 * this.rotor;
  }

  updateVisual(dt: number, t: number) {
    const g = this.group;
    g.position.set(this.x, this.y, this.z);
    g.rotation.set(this.cat === 'car' ? this.pitch : this.cat === 'plane' ? -this.pitch : this.pitch, this.heading, this.roll, 'YXZ');
    if (this.cat === 'car') {
      const sp = this.vf;
      for (let i = 0; i < 4; i++) {
        this.wheels[i].rotation.x += (sp * dt) / 0.34;
        if (i % 2 === 0 || i < 2) this.pivots[i].rotation.y = i < 2 ? this.steer : 0;
      }
      if (this.lightA && this.lightB) {
        const on = this.sirenOn;
        const k = Math.floor(t * 8) % 2 === 0;
        (this.lightA.material as THREE.MeshBasicMaterial).color.setHex(on && k ? 0xff4040 : 0x400808);
        (this.lightB.material as THREE.MeshBasicMaterial).color.setHex(on && !k ? 0x5070ff : 0x080c40);
      }
    } else {
      if (this.prop) this.prop.rotation.z = this.rotorAng * (this.driver ? 1 : 0.2);
      if (this.rotorGroup) this.rotorGroup.rotation.y = this.rotorAng;
      if (this.tailRotor) this.tailRotor.rotation.x = this.rotorAng * 1.5;
    }
    // damage tint
    const dmg = 1 - clamp(this.hp / this.maxHp, 0, 1);
    const d = this.wreck ? 0.9 : dmg * 0.6;
    if (Math.abs(d - this.bodyDark) > 0.02) {
      this.bodyDark = d;
      this.paintMat.color.setHex(this.color).lerp(new THREE.Color(0x0c0c0c), d);
    }
  }

  dispose(scene: THREE.Scene) {
    scene.remove(this.group);
    this.paintMat.dispose();
  }
}
