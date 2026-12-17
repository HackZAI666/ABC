import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoadNet, ROAD_DEFS, WORLD } from './roads';
import type { P } from './roads';
import { POI_DEFS } from './poi';
import { clamp, mulberry32, smooth, TAU } from './util';
import { buildLandmarks } from './landmarks';

export interface Col {
  kind: 0 | 1; // 0 box 1 circle
  x: number;
  z: number;
  hx: number;
  hz: number;
  c: number;
  s: number;
  r: number;
  h: number;
  stamp: number;
}
export interface BRec {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  rot: number;
  color: number;
}
export interface PoiPos {
  x: number;
  z: number;
  rx: number;
  rz: number;
  tx: number;
  tz: number;
  nx: number;
  nz: number;
}
export interface Label {
  name: string;
  x: number;
  z: number;
  big?: boolean;
}

const CG = 32;

export function makeCanvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat = false) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
export function signTex(text: string, fg = '#fff', bg = 'rgba(10,10,30,0.85)', w = 512, h = 128, border = '') {
  return makeCanvasTex(w, h, (g) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    if (border) {
      g.strokeStyle = border;
      g.lineWidth = 6;
      g.strokeRect(5, 5, w - 10, h - 10);
    }
    g.fillStyle = fg;
    g.shadowColor = fg;
    g.shadowBlur = 14;
    g.font = `bold ${Math.floor(h * 0.55)}px Impact, "Arial Black", sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2 + 3, w - 24);
  });
}

function roadTex(lanes: number, doubleYellow: boolean, edge: boolean) {
  return makeCanvasTex(
    256,
    256,
    (g) => {
      g.fillStyle = '#3a3b42';
      g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 2600; i++) {
        const v = 40 + Math.random() * 40;
        g.fillStyle = `rgba(${v},${v},${v + 4},0.35)`;
        g.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 2, 1 + Math.random() * 2);
      }
      // tire wear in lanes
      g.fillStyle = 'rgba(0,0,0,0.12)';
      for (let l = 0; l < lanes * 2; l++) {
        const cx = ((l + 0.5) / (lanes * 2)) * 256;
        g.fillRect(cx - 18, 0, 8, 256);
        g.fillRect(cx + 10, 0, 8, 256);
      }
      g.fillStyle = '#e8e8e8';
      if (edge) {
        g.fillRect(9, 0, 3, 256);
        g.fillRect(244, 0, 3, 256);
      }
      for (let k = 1; k < lanes; k++)
        for (const side of [-1, 1]) {
          const x = 128 + (side * k * 128) / lanes;
          for (const y0 of [0, 128]) g.fillRect(x - 1.5, y0, 3, 44);
        }
      g.fillStyle = '#e8b923';
      if (doubleYellow) {
        g.fillRect(122, 0, 3, 256);
        g.fillRect(131, 0, 3, 256);
      } else {
        for (const y0 of [0, 128]) g.fillRect(126.5, y0, 3, 60);
      }
    },
    true
  );
}

function ribbon(pts: P[], hw: number, y: number, vScale: number): THREE.BufferGeometry {
  const n = pts.length;
  const pos: number[] = [],
    uv: number[] = [],
    idx: number[] = [];
  let cum = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)],
      b = pts[Math.min(n - 1, i + 1)];
    let tx = b.x - a.x,
      tz = b.z - a.z;
    const l = Math.hypot(tx, tz) || 1;
    tx /= l;
    tz /= l;
    const nx = -tz,
      nz = tx;
    if (i > 0) cum += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
    pos.push(pts[i].x + nx * hw, y, pts[i].z + nz * hw, pts[i].x - nx * hw, y, pts[i].z - nz * hw);
    uv.push(0, cum / vScale, 1, cum / vScale);
    if (i < n - 1) {
      const k = i * 2;
      idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const nor = new Float32Array(pos.length);
  for (let i = 1; i < nor.length; i += 3) nor[i] = 1;
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

export class World {
  scene: THREE.Scene;
  net: RoadNet;
  group = new THREE.Group();
  cols = new Map<string, Col[]>();
  stamp = 0;
  poi: Record<string, PoiPos> = {};
  buildings: BRec[] = [];
  labels: Label[] = [];
  keepClear: { x: number; z: number; r: number }[] = [];
  nightU = { value: 0 };
  neon: { m: THREE.MeshStandardMaterial | THREE.MeshBasicMaterial; base: number; night: number }[] = [];
  anim: ((t: number, dt: number) => void)[] = [];
  buildingMat!: THREE.MeshStandardMaterial;
  sun: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  skyMat!: THREE.ShaderMaterial;
  sky!: THREE.Mesh;
  hour = 17.6;
  night = 0;
  day = 1;
  mobile: boolean;
  volcano = { x: 130, y: 30, z: -230 };
  lampHeads!: THREE.MeshBasicMaterial;
  lampGlow!: THREE.MeshBasicMaterial;
  elapsed = 0;
  brecs: BRec[] = [];
  stripRoad: P[] = [];

  constructor(scene: THREE.Scene, mobile: boolean, shadows: boolean) {
    this.scene = scene;
    this.mobile = mobile;
    this.net = new RoadNet(ROAD_DEFS);
    this.stripRoad = this.net.roads[0].pts;
    scene.add(this.group);
    scene.fog = new THREE.Fog(0xaab8c8, 80, mobile ? 650 : 950);

    this.hemi = new THREE.HemisphereLight(0xbcd4ff, 0x8a7550, 0.8);
    scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffffff, 2.5);
    this.sun.castShadow = shadows;
    if (shadows) {
      const sc = this.sun.shadow.camera;
      sc.left = sc.bottom = -80;
      sc.right = sc.top = 80;
      sc.near = 10;
      sc.far = 500;
      this.sun.shadow.mapSize.set(2048, 2048);
      this.sun.shadow.bias = -0.0005;
      this.sun.shadow.normalBias = 0.6;
    }
    scene.add(this.sun, this.sun.target);

    this.makeSky();
    this.makePois();
    this.makeGround();
    this.makeRoads();
    this.makeBuildingMat();
    buildLandmarks(this);
    this.genBuildings();
    this.finishBuildings();
    this.makeStreetFurniture();
    this.setTime(this.hour);
  }

  // ---------- collision ----------
  addCol(c: Omit<Col, 'stamp'>) {
    const col = { ...c, stamp: 0 } as Col;
    const r = c.kind === 0 ? Math.hypot(c.hx, c.hz) : c.r;
    const x0 = Math.floor((c.x - r) / CG),
      x1 = Math.floor((c.x + r) / CG),
      z0 = Math.floor((c.z - r) / CG),
      z1 = Math.floor((c.z + r) / CG);
    for (let i = x0; i <= x1; i++)
      for (let j = z0; j <= z1; j++) {
        const k = i + ',' + j;
        let a = this.cols.get(k);
        if (!a) this.cols.set(k, (a = []));
        a.push(col);
      }
    return col;
  }
  addBoxCol(x: number, z: number, w: number, d: number, h: number, rot: number) {
    return this.addCol({ kind: 0, x, z, hx: w / 2, hz: d / 2, c: Math.cos(rot), s: Math.sin(rot), r: 0, h });
  }
  addCircCol(x: number, z: number, r: number, h: number) {
    return this.addCol({ kind: 1, x, z, hx: 0, hz: 0, c: 1, s: 0, r, h });
  }
  query(x: number, z: number, r: number, out: Col[]) {
    out.length = 0;
    this.stamp++;
    const x0 = Math.floor((x - r) / CG),
      x1 = Math.floor((x + r) / CG),
      z0 = Math.floor((z - r) / CG),
      z1 = Math.floor((z + r) / CG);
    for (let i = x0; i <= x1; i++)
      for (let j = z0; j <= z1; j++) {
        const a = this.cols.get(i + ',' + j);
        if (!a) continue;
        for (const c of a) if (c.stamp !== this.stamp) {
          c.stamp = this.stamp;
          out.push(c);
        }
      }
    return out;
  }
  private tmp: Col[] = [];
  /** ray vs static colliders. returns distance t or -1; normal in nrm */
  ray(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxD: number, nrm?: { x: number; z: number }) {
    let best = maxD + 1,
      bnx = 0,
      bnz = 0;
    const steps = Math.ceil(maxD / 20);
    const seen = new Set<Col>();
    for (let k = 0; k <= steps; k++) {
      const t = Math.min(maxD, k * 20);
      this.query(ox + dx * t, oz + dz * t, 26, this.tmp);
      for (const c of this.tmp) {
        if (seen.has(c)) continue;
        seen.add(c);
        let tt = -1,
          nx = 0,
          nz = 0;
        if (c.kind === 1) {
          const fx = ox - c.x,
            fz = oz - c.z;
          const a = dx * dx + dz * dz;
          if (a < 1e-9) continue;
          const b = fx * dx + fz * dz,
            cc = fx * fx + fz * fz - c.r * c.r;
          const disc = b * b - a * cc;
          if (disc < 0) continue;
          const t0 = (-b - Math.sqrt(disc)) / a;
          if (t0 >= 0) {
            tt = t0;
            const px = ox + dx * t0 - c.x,
              pz = oz + dz * t0 - c.z;
            const l = Math.hypot(px, pz) || 1;
            nx = px / l;
            nz = pz / l;
          } else if (cc < 0) {
            tt = 0;
          }
        } else {
          const fx = ox - c.x,
            fz = oz - c.z;
          const lox = fx * c.c + fz * c.s,
            loz = -fx * c.s + fz * c.c;
          const ldx = dx * c.c + dz * c.s,
            ldz = -dx * c.s + dz * c.c;
          let tmin = 0,
            tmax = maxD,
            axis = 0,
            sgn = 1;
          let ok = true;
          for (let ax = 0; ax < 2; ax++) {
            const o = ax === 0 ? lox : loz,
              d = ax === 0 ? ldx : ldz,
              h = ax === 0 ? c.hx : c.hz;
            if (Math.abs(d) < 1e-9) {
              if (Math.abs(o) > h) {
                ok = false;
                break;
              }
            } else {
              let t1 = (-h - o) / d,
                t2 = (h - o) / d;
              let sg = -1;
              if (t1 > t2) {
                const q = t1;
                t1 = t2;
                t2 = q;
                sg = 1;
              }
              if (t1 > tmin) {
                tmin = t1;
                axis = ax;
                sgn = sg;
              }
              if (t2 < tmax) tmax = t2;
              if (tmin > tmax) {
                ok = false;
                break;
              }
            }
          }
          if (!ok) continue;
          tt = tmin;
          const nlx = axis === 0 ? sgn : 0,
            nlz = axis === 1 ? sgn : 0;
          nx = nlx * c.c - nlz * c.s;
          nz = nlx * c.s + nlz * c.c;
        }
        if (tt < 0 || tt >= best) continue;
        const y = oy + dy * tt;
        if (y > c.h || y < -0.5) continue;
        best = tt;
        bnx = nx;
        bnz = nz;
      }
    }
    if (best > maxD) return -1;
    if (nrm) {
      nrm.x = bnx;
      nrm.z = bnz;
    }
    return best;
  }

  // ---------- zones ----------
  stripDist(x: number, z: number) {
    let best = 9999;
    for (const p of this.stripRoad) {
      const d = Math.abs(p.x - x) + Math.abs(p.z - z);
      if (d < best) best = d;
    }
    return best;
  }
  zoneAt(x: number, z: number): { name: string; dens: number; kind: string } {
    if (x > 330 && z > 690) return { name: 'McCarran Airfield', dens: 0.15, kind: 'airport' };
    if (Math.max(Math.abs(x), Math.abs(z)) > 760) return { name: 'Mojave Desert', dens: 0.05, kind: 'desert' };
    const dDT = Math.hypot(x - 30, z + 640);
    if (dDT < 290) return { name: 'Downtown', dens: 1, kind: 'downtown' };
    if (z > -500 && z < 700 && this.stripDist(x, z) < 190) return { name: 'The Gilded Strip', dens: 0.85, kind: 'strip' };
    if (x < -200) return { name: z < -100 ? 'Rancho Heights' : 'Westside', dens: 0.35, kind: 'resid' };
    if (x > 330 && z < -150) return { name: 'Eastside Industrial', dens: 0.18, kind: 'industrial' };
    if (x > 330) return { name: 'Paradise Hills', dens: 0.3, kind: 'resid' };
    return { name: 'Midtown', dens: 0.4, kind: 'resid' };
  }

  // ---------- sky ----------
  makeSky() {
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        top: { value: new THREE.Color() },
        hor: { value: new THREE.Color() },
        sunDir: { value: new THREE.Vector3(0, 1, 0) },
        night: { value: 0 },
        sunCol: { value: new THREE.Color(1, 0.9, 0.7) },
      },
      vertexShader: 'varying vec3 vP; void main(){ vP=position; vec4 p=modelViewMatrix*vec4(position,1.0); gl_Position=p.xyww; }',
      fragmentShader: `varying vec3 vP; uniform vec3 top; uniform vec3 hor; uniform vec3 sunDir; uniform float night; uniform vec3 sunCol;
      float h(vec3 p){ return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453); }
      void main(){ vec3 d=normalize(vP); float e=clamp(d.y,0.0,1.0);
        vec3 c=mix(hor,top,pow(e,0.55));
        float s=max(dot(d,normalize(sunDir)),0.0);
        c+=sunCol*(pow(s,600.0)*3.0+pow(s,12.0)*0.35+pow(s,3.0)*0.12);
        vec3 q=floor(d*260.0); float st=step(0.9965,h(q))*night*smoothstep(0.02,0.3,d.y);
        c+=vec3(st);
        gl_FragColor=vec4(c,1.0); }`,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1500, 24, 16), this.skyMat);
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -10;
    this.scene.add(this.sky);
  }

  setTime(h: number) {
    this.hour = ((h % 24) + 24) % 24;
    const ang = ((this.hour - 6) / 24) * TAU;
    const sd = new THREE.Vector3(Math.cos(ang) * 0.85, Math.sin(ang), 0.5).normalize();
    const elev = sd.y;
    this.day = smooth(-0.1, 0.22, elev);
    this.night = 1 - this.day;
    const tw = Math.exp(-Math.pow(elev / 0.2, 2));
    const top = new THREE.Color().setRGB(0.012, 0.02, 0.06).lerp(new THREE.Color(0.2, 0.42, 0.85), this.day);
    const hor = new THREE.Color().setRGB(0.03, 0.04, 0.1).lerp(new THREE.Color(0.7, 0.82, 0.95), this.day).lerp(new THREE.Color(1, 0.5, 0.28), tw * 0.8);
    const u = this.skyMat.uniforms;
    u.top.value.copy(top);
    u.hor.value.copy(hor);
    u.sunDir.value.copy(sd);
    u.night.value = this.night;
    u.sunCol.value.setRGB(1, 0.85 - tw * 0.3, 0.6 - tw * 0.3).multiplyScalar(elev > -0.05 ? 1 : 0);
    (this.scene.fog as THREE.Fog).color.copy(hor).multiplyScalar(0.92);
    this.sunDir = sd;
    const moon = elev < 0;
    this.lightDir = moon ? sd.clone().negate().add(new THREE.Vector3(0, 0.3, 0)).normalize() : sd;
    this.sun.color.setRGB(1, 0.93 - tw * 0.25, 0.85 - tw * 0.45);
    if (moon) this.sun.color.setRGB(0.55, 0.65, 1);
    this.sun.intensity = moon ? 0.35 * this.night : 3.3 * smooth(-0.05, 0.2, elev) + 0.6;
    this.hemi.color.copy(top).lerp(new THREE.Color(0.6, 0.7, 1), 0.4);
    this.hemi.groundColor.setRGB(0.35, 0.28, 0.2).multiplyScalar(0.4 + 0.6 * this.day);
    this.hemi.intensity = 0.3 + 0.85 * this.day;
    this.nightU.value = this.night;
    for (const n of this.neon) {
      const m = n.m as THREE.MeshStandardMaterial;
      if ('emissiveIntensity' in m) m.emissiveIntensity = n.base + n.night * this.night;
    }
    if (this.lampHeads) {
      this.lampHeads.color.setRGB(0.7, 0.7, 0.68).lerp(new THREE.Color(1, 0.88, 0.55), this.night);
      this.lampGlow.opacity = this.night * 0.55;
    }
  }
  sunDir = new THREE.Vector3(0, 1, 0);
  lightDir = new THREE.Vector3(0, 1, 0);

  update(dt: number, fx: number, fy: number, fz: number) {
    this.elapsed += dt;
    this.sun.target.position.set(fx, 0, fz);
    this.sun.position.set(fx + this.lightDir.x * 220, fy + this.lightDir.y * 220 + 10, fz + this.lightDir.z * 220);
    for (const a of this.anim) a(this.elapsed, dt);
  }

  // ---------- POIs ----------
  makePois() {
    for (const [k, v] of Object.entries(POI_DEFS)) {
      const n = this.net.nearest(v[0], v[1], 160);
      let rx = v[0],
        rz = v[1],
        tx = 1,
        tz = 0,
        nx = 0,
        nz = 1;
      let x = v[0],
        z = v[1];
      if (n) {
        rx = n.px;
        rz = n.pz;
        tx = n.tx;
        tz = n.tz;
        const lx = -tz,
          lz = tx;
        const side = (v[0] - n.px) * lx + (v[1] - n.pz) * lz >= 0 ? 1 : -1;
        nx = lx * side;
        nz = lz * side;
        if (!v[2]) {
          x = n.px + nx * (n.edge.w / 2 + 3.5);
          z = n.pz + nz * (n.edge.w / 2 + 3.5);
        }
      }
      this.poi[k] = { x, z, rx, rz, tx, tz, nx, nz };
      this.keepClear.push({ x, z, r: v[2] ? 22 : 17 });
    }
  }

  // ---------- ground ----------
  makeGround() {
    const SZ = 4600,
      SEG = 230;
    const g = new THREE.PlaneGeometry(SZ, SZ, SEG, SEG);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position as THREE.BufferAttribute;
    const col = new Float32Array(p.count * 3);
    const noise = (x: number, z: number) => {
      const f = (a: number, b: number) => Math.sin(a * 0.011 + Math.sin(b * 0.007) * 2) * Math.cos(b * 0.013 + Math.cos(a * 0.009) * 2);
      return 0.5 + 0.5 * (f(x, z) * 0.55 + f(x * 2.3 + 100, z * 2.1) * 0.3 + f(x * 5.1, z * 4.7 + 50) * 0.15);
    };
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        z = p.getZ(i);
      const m = Math.max(Math.abs(x), Math.abs(z));
      const e = smooth(880, 1100, m);
      const hh = e * (90 + 260 * Math.pow(noise(x, z), 1.5)) + smooth(1100, 1700, m) * 220;
      p.setY(i, hh);
      const n = noise(x * 1.7, z * 1.7);
      const rock = clamp(hh / 220, 0, 1);
      const sand = [0.86 + n * 0.1, 0.72 + n * 0.08, 0.5 + n * 0.06];
      const rk = [0.5 + n * 0.18, 0.34 + n * 0.1, 0.26 + n * 0.08];
      col[i * 3] = sand[0] + (rk[0] - sand[0]) * rock;
      col[i * 3 + 1] = sand[1] + (rk[1] - sand[1]) * rock;
      col[i * 3 + 2] = sand[2] + (rk[2] - sand[2]) * rock;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (SZ / 14), uv.getY(i) * (SZ / 14));
    const tex = makeCanvasTex(
      256,
      256,
      (c) => {
        c.fillStyle = '#e8d8b4';
        c.fillRect(0, 0, 256, 256);
        for (let i = 0; i < 5000; i++) {
          const v = 170 + Math.random() * 70;
          c.fillStyle = `rgba(${v},${v - 22},${v - 62},0.35)`;
          c.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 3, 1 + Math.random() * 3);
        }
      },
      true
    );
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, roughness: 1, metalness: 0 }));
    m.receiveShadow = true;
    this.group.add(m);
  }

  // ---------- roads ----------
  makeRoads() {
    const geos: Record<string, THREE.BufferGeometry[]> = { strip: [], main: [], street: [], free: [] };
    const side: THREE.BufferGeometry[] = [];
    const yOf: Record<string, number> = { strip: 0.075, free: 0.07, main: 0.065, street: 0.055 };
    for (const r of this.net.roads) {
      geos[r.def.kind].push(ribbon(r.pts, r.half, yOf[r.def.kind], 24));
      side.push(ribbon(r.pts, r.half + 4.2, 0.035, 10));
    }
    const mk = (k: string, lanes: number, dbl: boolean, edge: boolean) => {
      if (!geos[k].length) return;
      const m = new THREE.Mesh(mergeGeometries(geos[k])!, new THREE.MeshStandardMaterial({ map: roadTex(lanes, dbl, edge), roughness: 0.92, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      m.receiveShadow = true;
      this.group.add(m);
    };
    mk('strip', 3, true, true);
    mk('free', 2, true, true);
    mk('main', 2, true, true);
    mk('street', 1, true, true);
    const sm = new THREE.Mesh(mergeGeometries(side)!, new THREE.MeshStandardMaterial({ color: 0xa8a49a, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
    sm.receiveShadow = true;
    this.group.add(sm);
  }

  // ---------- buildings ----------
  makeBuildingMat() {
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0.05 });
    const nightU = this.nightU;
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uNight = nightU;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWPos; varying vec3 vWNrm; varying float vSeed;')
        .replace(
          '#include <project_vertex>',
          `#include <project_vertex>
          mat4 imx = instanceMatrix;
          vWPos = (modelMatrix * imx * vec4(transformed,1.0)).xyz;
          vWNrm = normalize(mat3(modelMatrix) * mat3(imx) * objectNormal);
          vSeed = imx[3].x*0.173 + imx[3].z*0.311;`
        );
      sh.fragmentShader = sh.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uNight; varying vec3 vWPos; varying vec3 vWNrm; varying float vSeed;
          float gWin=0.0; float gLit=0.0;
          float h21(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          { float wall = 1.0 - step(0.5, abs(vWNrm.y));
            vec2 tn = normalize(vec2(-vWNrm.z, vWNrm.x) + vec2(1e-4));
            float u = dot(vWPos.xz, tn)/3.4; float v = vWPos.y/3.6;
            vec2 cl = vec2(fract(u), fract(v));
            float m = step(0.16,cl.x)*step(cl.x,0.84)*step(0.22,cl.y)*step(cl.y,0.8)*step(2.4,vWPos.y)*wall;
            float rn = h21(vec2(floor(u)+vSeed, floor(v)*1.37+vSeed*0.61));
            gWin = m; gLit = m*step(0.5,rn)*(0.55+0.45*rn);
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*0.16+vec3(0.03,0.05,0.08), m);
            diffuseColor.rgb *= mix(1.0, 0.7, step(0.5, vWNrm.y)); }`
        )
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.1, gWin);')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.0,0.8,0.5)*gLit*uNight*1.6;');
    };
    this.buildingMat = m;
  }

  /** register a building: collider + instanced render */
  addBuilding(x: number, z: number, w: number, d: number, h: number, rot: number, color: number, tier = true) {
    this.brecs.push({ x, z, w, d, h, rot, color });
    this.buildings.push({ x, z, w, d, h, rot, color });
    this.addBoxCol(x, z, w, d, h, rot);
    if (tier && h > 46 && w > 14) {
      this.brecs.push({ x, z, w: w * 0.68, d: d * 0.68, h: h * 1.3, rot, color });
    }
  }

  genBuildings() {
    const rng = mulberry32(20241);
    const placed: { x: number; z: number; r: number }[] = [];
    const hash = new Map<string, { x: number; z: number; r: number }[]>();
    const addP = (b: { x: number; z: number; r: number }) => {
      placed.push(b);
      const k = Math.floor(b.x / 48) + ',' + Math.floor(b.z / 48);
      if (!hash.has(k)) hash.set(k, []);
      hash.get(k)!.push(b);
    };
    for (const b of this.brecs) addP({ x: b.x, z: b.z, r: Math.hypot(b.w, b.d) / 2 });
    const overlaps = (x: number, z: number, r: number) => {
      const cx = Math.floor(x / 48),
        cz = Math.floor(z / 48);
      for (let i = cx - 2; i <= cx + 2; i++)
        for (let j = cz - 2; j <= cz + 2; j++) {
          const a = hash.get(i + ',' + j);
          if (a) for (const b of a) if (Math.hypot(b.x - x, b.z - z) < (b.r + r) * 0.78) return true;
        }
      return false;
    };
    const pal: Record<string, number[]> = {
      downtown: [0x8a98ad, 0x6f7f96, 0xb7b2a6, 0x9aa6a0, 0x5d6b7d, 0xc9c3b5, 0x7a8a9a],
      strip: [0xe0c28a, 0xd9a0a0, 0xc9b08f, 0xe8d8b0, 0xb98fbf, 0x9fc4c8, 0xe6b07a],
      resid: [0xe8d5b5, 0xd6e0c4, 0xe6c9c0, 0xc9d6e2, 0xf0e4c8, 0xd9b99b],
      industrial: [0x9ea3a8, 0x8b9aa0, 0xb0a999, 0xa6a090],
      desert: [0xcdb68f, 0xbfa57a],
      airport: [0xcfd3d6],
    };
    const step = 24;
    const keep = this.keepClear;
    for (let gx = -860; gx <= 860; gx += step)
      for (let gz = -860; gz <= 860; gz += step) {
        const x = gx + (rng() - 0.5) * step * 0.7,
          z = gz + (rng() - 0.5) * step * 0.7;
        if (x > 320 && z > 680) continue;
        const zn = this.zoneAt(x, z);
        if (rng() > zn.dens * 1.15) continue;
        let w: number, d: number, h: number;
        const dDT = Math.hypot(x - 30, z + 640);
        switch (zn.kind) {
          case 'downtown':
            w = 16 + rng() * 14;
            d = 16 + rng() * 14;
            h = 16 + Math.pow(rng(), 1.4) * 95 * clamp(1.15 - dDT / 330, 0.15, 1);
            break;
          case 'strip':
            w = 22 + rng() * 22;
            d = 22 + rng() * 22;
            h = 20 + rng() * 45;
            break;
          case 'industrial':
            w = 26 + rng() * 22;
            d = 20 + rng() * 20;
            h = 7 + rng() * 8;
            break;
          case 'desert':
            w = 8 + rng() * 6;
            d = 8 + rng() * 6;
            h = 3.5 + rng() * 2;
            break;
          default:
            w = 9 + rng() * 5;
            d = 9 + rng() * 5;
            h = 4 + rng() * 3.5;
        }
        const r = Math.hypot(w, d) / 2;
        let bad = false;
        for (const k of keep) if (Math.hypot(k.x - x, k.z - z) < k.r + r) {
          bad = true;
          break;
        }
        if (bad) continue;
        const n = this.net.nearest(x, z, 70);
        let tx = 1,
          tz = 0;
        if (n) {
          tx = n.tx;
          tz = n.tz;
        }
        const c = tx,
          s = tz;
        // clearance check on 9 points
        const pts = [
          [0, 0],
          [w / 2, d / 2],
          [-w / 2, d / 2],
          [w / 2, -d / 2],
          [-w / 2, -d / 2],
          [w / 2, 0],
          [-w / 2, 0],
          [0, d / 2],
          [0, -d / 2],
        ];
        for (const [lx, lz] of pts) {
          const wx = x + lx * c - lz * s,
            wz = z + lx * s + lz * c;
          if (this.net.clearance(wx, wz) < 4.5) {
            bad = true;
            break;
          }
        }
        if (bad || overlaps(x, z, r)) continue;
        addP({ x, z, r });
        const col = pal[zn.kind] || pal.resid;
        this.addBuilding(x, z, w, d, h, Math.atan2(-tz, tx), col[Math.floor(rng() * col.length)]);
        if (zn.kind === 'strip' || zn.kind === 'downtown') this.neonTrim(x, z, w, d, h, Math.atan2(-tz, tx), rng);
      }
  }

  trimGeos: { g: THREE.BufferGeometry; col: THREE.Color }[] = [];
  neonTrim(x: number, z: number, w: number, d: number, h: number, rot: number, rng: () => number) {
    if (rng() > 0.35) return;
    const cols = [0xff3da6, 0x38e8ff, 0xffd23d, 0x7c5cff, 0x3dff9a];
    const color = new THREE.Color(cols[Math.floor(rng() * cols.length)]);
    const g = new THREE.BoxGeometry(w + 0.5, 0.7, d + 0.5);
    g.translate(0, h - 0.4, 0);
    g.rotateY(rot);
    g.translate(x, 0, z);
    const n = g.attributes.position.count;
    const ca = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      ca[i * 3] = color.r;
      ca[i * 3 + 1] = color.g;
      ca[i * 3 + 2] = color.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(ca, 3));
    this.trimGeos.push({ g, col: color });
  }

  finishBuildings() {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const im = new THREE.InstancedMesh(geo, this.buildingMat, this.brecs.length);
    const o = new THREE.Object3D();
    const col = new THREE.Color();
    let tierBase = 0;
    this.brecs.forEach((b, i) => {
      o.position.set(b.x, b.h / 2, b.z);
      o.rotation.set(0, b.rot, 0);
      o.scale.set(b.w, b.h, b.d);
      // tiers sit on top of previous record (h*1.3 flag): detect by same x,z as previous with taller h
      const prev = this.brecs[i - 1];
      if (prev && prev.x === b.x && prev.z === b.z && b.h > prev.h && b.w < prev.w) {
        const th = prev.h * 0.3;
        o.position.y = prev.h + th / 2;
        o.scale.set(b.w, th, b.d);
        tierBase++;
      }
      o.updateMatrix();
      im.setMatrixAt(i, o.matrix);
      col.setHex(b.color);
      im.setColorAt(i, col);
    });
    void tierBase;
    im.castShadow = true;
    im.receiveShadow = true;
    im.frustumCulled = false;
    this.group.add(im);
    if (this.trimGeos.length) {
      const m = new THREE.Mesh(mergeGeometries(this.trimGeos.map((t) => t.g))!, new THREE.MeshBasicMaterial({ vertexColors: true }));
      this.group.add(m);
    }
    // POI signs
    this.anim.push(() => {});
  }

  // ---------- street furniture ----------
  makeStreetFurniture() {
    const rng = mulberry32(77);
    const palms: { x: number; z: number; h: number; r: number }[] = [];
    const lamps: { x: number; z: number; rot: number }[] = [];
    const J = this.net.junctions;
    const nearJ = (x: number, z: number, r: number) => {
      for (const j of J) if (Math.abs(j.x - x) < r && Math.abs(j.z - z) < r && Math.hypot(j.x - x, j.z - z) < r) return true;
      return false;
    };
    for (const e of this.net.edges) {
      const step = e.kind === 'strip' ? 24 : e.kind === 'street' ? 44 : 32;
      let k = 0;
      for (let s = 14; s < e.len - 14; s += step, k++) {
        const p = this.net.sample(e, s);
        const nx = -p.tz,
          nz = p.tx;
        for (const side of [-1, 1]) {
          if (e.kind === 'free' && k % 2) continue;
          const palm = e.kind !== 'street' && e.kind !== 'free' && (k + (side > 0 ? 1 : 0)) % 2 === 0;
          const off = e.w / 2 + (palm ? 2.4 : 1.5);
          const x = p.x + nx * side * off,
            z = p.z + nz * side * off;
          if (nearJ(x, z, 26) || this.net.clearance(x, z) < 0.8) continue;
          if (Math.max(Math.abs(x), Math.abs(z)) > 870) continue;
          let blocked = false;
          const cols = this.query(x, z, 3, []);
          for (const c of cols) if (c.kind === 0 && Math.abs((x - c.x) * c.c + (z - c.z) * c.s) < c.hx + 2 && Math.abs(-(x - c.x) * c.s + (z - c.z) * c.c) < c.hz + 2) blocked = true;
          if (blocked) continue;
          if (palm) palms.push({ x, z, h: 8 + rng() * 5, r: rng() * TAU });
          else lamps.push({ x, z, rot: Math.atan2(-nx * side, -nz * side) });
        }
      }
    }
    // palms
    const trunk = new THREE.CylinderGeometry(0.22, 0.38, 1, 6);
    trunk.translate(0, 0.5, 0);
    const leaves: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 8; i++) {
      const lg = new THREE.BoxGeometry(0.7, 0.06, 3.4);
      lg.translate(0, 0, 1.7);
      lg.rotateX(0.5);
      lg.rotateY((i / 8) * TAU);
      leaves.push(lg);
    }
    const crown = mergeGeometries(leaves)!;
    const tm = new THREE.InstancedMesh(trunk, new THREE.MeshStandardMaterial({ color: 0x7a5a3a, roughness: 1 }), palms.length);
    const cm = new THREE.InstancedMesh(crown, new THREE.MeshStandardMaterial({ color: 0x2f7a3a, roughness: 0.9, side: THREE.DoubleSide }), palms.length);
    const o = new THREE.Object3D();
    palms.forEach((p, i) => {
      o.position.set(p.x, 0, p.z);
      o.rotation.set(0, p.r, 0);
      o.scale.set(1, p.h, 1);
      o.updateMatrix();
      tm.setMatrixAt(i, o.matrix);
      o.position.set(p.x, p.h, p.z);
      o.scale.set(1, 1, 1);
      o.updateMatrix();
      cm.setMatrixAt(i, o.matrix);
      this.addCircCol(p.x, p.z, 0.45, p.h);
    });
    tm.castShadow = cm.castShadow = true;
    tm.frustumCulled = cm.frustumCulled = false;
    this.group.add(tm, cm);
    // lamps
    const pole = new THREE.CylinderGeometry(0.1, 0.16, 8.5, 6);
    pole.translate(0, 4.25, 0);
    const arm = new THREE.BoxGeometry(0.12, 0.12, 2.2);
    arm.translate(0, 8.4, 1.0);
    const poleG = mergeGeometries([pole, arm])!;
    const head = new THREE.BoxGeometry(0.5, 0.18, 0.9);
    head.translate(0, 8.3, 2.0);
    const pm = new THREE.InstancedMesh(poleG, new THREE.MeshStandardMaterial({ color: 0x4a4e55, roughness: 0.6, metalness: 0.4 }), lamps.length);
    this.lampHeads = new THREE.MeshBasicMaterial({ color: 0xbbbbbb });
    const hm = new THREE.InstancedMesh(head, this.lampHeads, lamps.length);
    const glowG = new THREE.PlaneGeometry(16, 16);
    glowG.rotateX(-Math.PI / 2);
    glowG.translate(0, 0.12, 2.0);
    const gtex = makeCanvasTex(64, 64, (g) => {
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,220,150,1)');
      gr.addColorStop(1, 'rgba(255,200,120,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, 64, 64);
    });
    this.lampGlow = new THREE.MeshBasicMaterial({ map: gtex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: true });
    const gm = new THREE.InstancedMesh(glowG, this.lampGlow, lamps.length);
    lamps.forEach((l, i) => {
      o.position.set(l.x, 0, l.z);
      o.rotation.set(0, l.rot, 0);
      o.scale.set(1, 1, 1);
      o.updateMatrix();
      pm.setMatrixAt(i, o.matrix);
      hm.setMatrixAt(i, o.matrix);
      gm.setMatrixAt(i, o.matrix);
    });
    pm.frustumCulled = hm.frustumCulled = gm.frustumCulled = false;
    this.group.add(pm, hm, gm);
    // desert shrubs & rocks
    const shrubGeo = new THREE.IcosahedronGeometry(1, 0);
    const sm = new THREE.InstancedMesh(shrubGeo, new THREE.MeshStandardMaterial({ color: 0x6f7a45, roughness: 1, flatShading: true }), 700);
    const rm = new THREE.InstancedMesh(shrubGeo, new THREE.MeshStandardMaterial({ color: 0x8a6a52, roughness: 1, flatShading: true }), 260);
    let si = 0,
      ri = 0;
    for (let t = 0; t < 4000 && (si < 700 || ri < 260); t++) {
      const x = (rng() - 0.5) * 1800,
        z = (rng() - 0.5) * 1800;
      if (this.net.clearance(x, z) < 9) continue;
      if (this.zoneAt(x, z).kind !== 'desert' && rng() > 0.25) continue;
      if (this.query(x, z, 6, []).length) continue;
      if (x > 330 && z > 680) continue;
      if (rng() < 0.7 && si < 700) {
        const s = 0.5 + rng() * 0.9;
        o.position.set(x, s * 0.4, z);
        o.scale.set(s * 1.3, s * 0.8, s * 1.3);
        o.rotation.set(0, rng() * 6, 0);
        o.updateMatrix();
        sm.setMatrixAt(si++, o.matrix);
      } else if (ri < 260) {
        const s = 0.8 + rng() * 2.4;
        o.position.set(x, s * 0.35, z);
        o.scale.set(s, s * 0.7, s * 0.9);
        o.rotation.set(rng(), rng() * 6, rng());
        o.updateMatrix();
        rm.setMatrixAt(ri++, o.matrix);
        if (s > 1.8) this.addCircCol(x, z, s * 0.8, s * 0.7);
      }
    }
    sm.count = si;
    rm.count = ri;
    sm.frustumCulled = rm.frustumCulled = false;
    this.group.add(sm, rm);
  }

  /** nearest drivable lane point & heading near (x,z) */
  roadPoint(x: number, z: number, r = 200) {
    const n = this.net.nearest(x, z, r);
    if (!n) return null;
    return n;
  }
}

export { WORLD };
