import { clamp } from './util';

export interface P {
  x: number;
  z: number;
}
export interface RoadDef {
  name: string;
  w: number;
  kind: 'strip' | 'main' | 'street' | 'free';
  pts: number[][];
  closed?: boolean;
}

export const WORLD = 900; // half-size of playable map

export const ROAD_DEFS: RoadDef[] = [
  { name: 'Gilded Strip', kind: 'strip', w: 26, pts: [[90, 860], [60, 700], [48, 560], [20, 400], [-5, 200], [-18, 0], [-8, -200], [18, -380], [34, -480], [30, -512]] },
  { name: 'Desert Freeway', kind: 'free', w: 24, pts: [[-180, 900], [-235, 700], [-225, 500], [-215, 300], [-255, 60], [-295, -200], [-300, -400], [-290, -580], [-190, -760], [-90, -890]] },
  { name: 'Flamingo Rd', kind: 'main', w: 20, pts: [[-830, 300], [-520, 270], [-250, 250], [0, 250], [260, 230], [520, 260], [830, 300]] },
  { name: 'Tropicana Ave', kind: 'main', w: 20, pts: [[-830, 520], [-500, 500], [-230, 520], [40, 540], [300, 510], [560, 540], [830, 500]] },
  { name: 'Sahara Ave', kind: 'main', w: 20, pts: [[-835, -240], [-500, -270], [-260, -300], [6, -300], [240, -320], [520, -280], [835, -300]] },
  { name: 'Spring Mountain Rd', kind: 'main', w: 18, pts: [[-840, -60], [-520, -40], [-250, -10], [-20, 6], [260, 20], [560, -20], [840, 10]] },
  { name: 'Fremont Loop', kind: 'main', w: 18, closed: true, pts: [[30, -770], [160, -725], [225, -640], [160, -555], [30, -510], [-100, -555], [-165, -640], [-100, -725]] },
  { name: 'Fremont St', kind: 'street', w: 16, pts: [[-430, -665], [-200, -648], [30, -640], [260, -645], [430, -665], [700, -720], [835, -735]] },
  { name: 'North Main', kind: 'street', w: 14, pts: [[32, -775], [50, -840], [70, -895]] },
  { name: 'Boulder Hwy', kind: 'main', w: 18, pts: [[170, -552], [330, -430], [470, -290], [600, -80], [690, 100], [780, 300], [835, 520]] },
  { name: 'Charleston Blvd', kind: 'main', w: 18, pts: [[-102, -553], [-260, -450], [-420, -370], [-560, -250], [-650, -130], [-690, -45]] },
  { name: 'Palm Crescent', kind: 'street', w: 12, pts: [[-520, 272], [-610, 380], [-560, 470], [-430, 506]] },
  { name: 'Verde Way', kind: 'street', w: 12, pts: [[-500, -270], [-425, -160], [-385, -60], [-365, 60], [-385, 160], [-400, 262]] },
  { name: 'Oasis Blvd', kind: 'street', w: 14, pts: [[-10, -210], [-120, -170], [-230, -150], [-292, -190]] },
  { name: 'Sunrise Ave', kind: 'street', w: 14, pts: [[24, 396], [150, 398], [280, 372], [420, 420], [545, 500], [560, 538]] },
  { name: 'Eastern Ave', kind: 'main', w: 16, pts: [[246, -325], [300, -170], [285, 20], [315, 140], [290, 250], [300, 372], [300, 508], [305, 600], [302, 688]] },
  { name: 'Desert Ridge Dr', kind: 'street', w: 12, pts: [[522, 262], [620, 330], [650, 430], [585, 532]] },
  { name: 'Terminal Dr', kind: 'main', w: 16, pts: [[52, 625], [170, 672], [300, 690], [450, 690], [590, 690]] },
  { name: 'Casino Center Blvd', kind: 'street', w: 14, pts: [[-25, -890], [-40, -770], [-48, -640], [-42, -520], [-60, -400], [-62, -306]] },
  { name: 'Industrial Way', kind: 'street', w: 14, pts: [[434, -668], [505, -560], [565, -455], [505, -340], [512, -285]] },
  { name: 'Rancho Dr', kind: 'street', w: 12, pts: [[-436, -668], [-485, -545], [-425, -440], [-422, -372]] },
  { name: 'Western Beltway', kind: 'main', w: 16, pts: [[-770, -700], [-830, -500], [-838, -240], [-842, -60], [-822, 300], [-832, 520], [-780, 700]] },
  { name: 'Eastern Beltway', kind: 'main', w: 16, pts: [[770, -720], [830, -500], [838, -300], [840, 10], [838, 300], [836, 500], [800, 660]] },
  { name: 'Sandstone Loop', kind: 'street', w: 11, closed: true, pts: [[-540, 200], [-600, 150], [-660, 190], [-640, 250], [-580, 252]] },
  { name: 'Sandstone Link', kind: 'street', w: 11, pts: [[-542, 202], [-470, 190], [-395, 215]] },
  { name: 'Sunset Cres', kind: 'street', w: 12, pts: [[330, 132], [400, 60], [470, 90], [490, 170], [430, 238]] },
  { name: 'Cactus Way', kind: 'street', w: 12, pts: [[-300, -330], [-360, -250], [-430, -180], [-420, -100]] },
  { name: 'Quarry Rd', kind: 'street', w: 12, pts: [[566, -24], [660, -60], [740, -150], [790, -275]] },
  { name: 'Dry Lake Rd', kind: 'street', w: 12, pts: [[-652, -134], [-700, -300], [-690, -480], [-650, -600]] },
  { name: 'Mesa Dr', kind: 'street', w: 12, pts: [[320, 390], [380, 330], [450, 310], [520, 262]] },
  { name: 'Lakeview Dr', kind: 'street', w: 12, pts: [[-232, 520], [-300, 590], [-380, 600], [-470, 560], [-500, 502]] },
];

export interface Road {
  id: number;
  def: RoadDef;
  pts: P[];
  half: number;
}
export interface Edge {
  id: number;
  a: number;
  b: number;
  pts: P[];
  cum: number[];
  len: number;
  road: number;
  w: number;
  kind: string;
}
export interface GNode {
  id: number;
  x: number;
  z: number;
  edges: number[];
}
interface Seg {
  e: number;
  i: number;
  ax: number;
  az: number;
  bx: number;
  bz: number;
}
export interface Near {
  edge: Edge;
  i: number;
  s: number;
  px: number;
  pz: number;
  tx: number;
  tz: number;
  d: number;
}

const CELL = 48;
const key = (x: number, z: number) => Math.round(x * 4) + ',' + Math.round(z * 4);

function sampleSpline(pts: number[][], closed: boolean, step: number): P[] {
  const n = pts.length;
  const out: P[] = [];
  const get = (i: number) => {
    if (closed) return pts[((i % n) + n) % n];
    return pts[clamp(i, 0, n - 1)];
  };
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const p0 = get(i - 1),
      p1 = get(i),
      p2 = get(i + 1),
      p3 = get(i + 2);
    const d = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const k = Math.max(1, Math.ceil(d / step));
    for (let j = 0; j < k; j++) {
      const t = j / k,
        t2 = t * t,
        t3 = t2 * t;
      const f = (a: number, b: number, c: number, e: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - e) * t2 + (-a + 3 * b - 3 * c + e) * t3);
      out.push({ x: f(p0[0], p1[0], p2[0], p3[0]), z: f(p0[1], p1[1], p2[1], p3[1]) });
    }
  }
  if (closed) out.push({ x: out[0].x, z: out[0].z });
  else out.push({ x: pts[n - 1][0], z: pts[n - 1][1] });
  return out;
}

function segInt(a: P, b: P, c: P, d: P) {
  const rx = b.x - a.x,
    rz = b.z - a.z,
    sx = d.x - c.x,
    sz = d.z - c.z;
  const den = rx * sz - rz * sx;
  if (Math.abs(den) < 1e-9) return null;
  const qx = c.x - a.x,
    qz = c.z - a.z;
  const t = (qx * sz - qz * sx) / den;
  const u = (qx * rz - qz * rx) / den;
  if (t > 0.002 && t < 0.998 && u > 0.002 && u < 0.998) return { t, u, x: a.x + rx * t, z: a.z + rz * t };
  return null;
}

function closestOnSeg(px: number, pz: number, a: P, b: P) {
  const dx = b.x - a.x,
    dz = b.z - a.z;
  const l2 = dx * dx + dz * dz || 1;
  const t = clamp(((px - a.x) * dx + (pz - a.z) * dz) / l2, 0, 1);
  return { t, x: a.x + dx * t, z: a.z + dz * t };
}

export class RoadNet {
  roads: Road[] = [];
  nodes: GNode[] = [];
  edges: Edge[] = [];
  grid = new Map<string, Seg[]>();
  junctions: P[] = [];

  constructor(defs: RoadDef[]) {
    defs.forEach((d, i) => {
      this.roads.push({ id: i, def: d, pts: sampleSpline(d.pts, !!d.closed, 16), half: d.w / 2 });
    });
    this.joinRoads();
    this.buildGraph();
    this.buildGrid();
  }

  private joinRoads() {
    const ins: Map<number, { seg: number; t: number; x: number; z: number }[]> = new Map();
    const add = (r: number, seg: number, t: number, x: number, z: number) => {
      if (!ins.has(r)) ins.set(r, []);
      ins.get(r)!.push({ seg, t, x, z });
    };
    // T-junction snapping of dangling ends
    for (const r of this.roads) {
      if (r.def.closed) continue;
      for (const end of [0, r.pts.length - 1]) {
        const p = r.pts[end];
        let best = 28,
          bx = 0,
          bz = 0,
          bi = -1,
          bs = -1,
          bt = 0;
        for (const o of this.roads) {
          if (o === r) continue;
          for (let i = 0; i < o.pts.length - 1; i++) {
            const c = closestOnSeg(p.x, p.z, o.pts[i], o.pts[i + 1]);
            const d = Math.hypot(c.x - p.x, c.z - p.z);
            if (d < best) {
              best = d;
              bx = c.x;
              bz = c.z;
              bi = o.id;
              bs = i;
              bt = c.t;
            }
          }
        }
        if (bi >= 0) {
          const o = this.roads[bi];
          // snap to vertex when close
          const va = o.pts[bs],
            vb = o.pts[bs + 1];
          if (Math.hypot(bx - va.x, bz - va.z) < 3) {
            bx = va.x;
            bz = va.z;
          } else if (Math.hypot(bx - vb.x, bz - vb.z) < 3) {
            bx = vb.x;
            bz = vb.z;
          } else add(bi, bs, bt, bx, bz);
          p.x = bx;
          p.z = bz;
        }
      }
    }
    // crossings
    for (let i = 0; i < this.roads.length; i++) {
      for (let j = i + 1; j < this.roads.length; j++) {
        const A = this.roads[i],
          B = this.roads[j];
        for (let a = 0; a < A.pts.length - 1; a++) {
          const a0 = A.pts[a],
            a1 = A.pts[a + 1];
          const minx = Math.min(a0.x, a1.x) - 1,
            maxx = Math.max(a0.x, a1.x) + 1,
            minz = Math.min(a0.z, a1.z) - 1,
            maxz = Math.max(a0.z, a1.z) + 1;
          for (let b = 0; b < B.pts.length - 1; b++) {
            const b0 = B.pts[b],
              b1 = B.pts[b + 1];
            if (Math.max(b0.x, b1.x) < minx || Math.min(b0.x, b1.x) > maxx || Math.max(b0.z, b1.z) < minz || Math.min(b0.z, b1.z) > maxz) continue;
            const h = segInt(a0, a1, b0, b1);
            if (h) {
              add(i, a, h.t, h.x, h.z);
              add(j, b, h.u, h.x, h.z);
            }
          }
        }
      }
    }
    for (const [rid, list] of ins) {
      const r = this.roads[rid];
      list.sort((p, q) => p.seg - q.seg || p.t - q.t);
      const out: P[] = [];
      let k = 0;
      for (let i = 0; i < r.pts.length; i++) {
        out.push(r.pts[i]);
        while (k < list.length && list[k].seg === i) {
          out.push({ x: list[k].x, z: list[k].z });
          k++;
        }
      }
      r.pts = out;
    }
  }

  private buildGraph() {
    const occ = new Map<string, number>();
    for (const r of this.roads) for (const p of r.pts) occ.set(key(p.x, p.z), (occ.get(key(p.x, p.z)) || 0) + 1);
    const nodeMap = new Map<string, number>();
    const getNode = (p: P) => {
      const k = key(p.x, p.z);
      let id = nodeMap.get(k);
      if (id === undefined) {
        id = this.nodes.length;
        nodeMap.set(k, id);
        this.nodes.push({ id, x: p.x, z: p.z, edges: [] });
      }
      return id;
    };
    for (const r of this.roads) {
      const last = r.pts.length - 1;
      let start = 0;
      for (let i = 1; i <= last; i++) {
        const p = r.pts[i];
        const isNode = i === last || (occ.get(key(p.x, p.z)) || 0) >= 2;
        if (!isNode) continue;
        const pts = r.pts.slice(start, i + 1);
        if (pts.length >= 2) {
          const cum = [0];
          for (let k = 1; k < pts.length; k++) cum.push(cum[k - 1] + Math.hypot(pts[k].x - pts[k - 1].x, pts[k].z - pts[k - 1].z));
          const len = cum[cum.length - 1];
          if (len > 0.5) {
            const e: Edge = { id: this.edges.length, a: getNode(pts[0]), b: getNode(pts[pts.length - 1]), pts, cum, len, road: r.id, w: r.def.w, kind: r.def.kind };
            this.edges.push(e);
            this.nodes[e.a].edges.push(e.id);
            this.nodes[e.b].edges.push(e.id);
          }
        }
        start = i;
      }
    }
    for (const n of this.nodes) if (n.edges.length >= 3) this.junctions.push({ x: n.x, z: n.z });
  }

  private buildGrid() {
    for (const e of this.edges) {
      for (let i = 0; i < e.pts.length - 1; i++) {
        const a = e.pts[i],
          b = e.pts[i + 1];
        const seg: Seg = { e: e.id, i, ax: a.x, az: a.z, bx: b.x, bz: b.z };
        const x0 = Math.floor((Math.min(a.x, b.x) - 2) / CELL),
          x1 = Math.floor((Math.max(a.x, b.x) + 2) / CELL),
          z0 = Math.floor((Math.min(a.z, b.z) - 2) / CELL),
          z1 = Math.floor((Math.max(a.z, b.z) + 2) / CELL);
        for (let cx = x0; cx <= x1; cx++)
          for (let cz = z0; cz <= z1; cz++) {
            const k = cx + ',' + cz;
            let arr = this.grid.get(k);
            if (!arr) this.grid.set(k, (arr = []));
            arr.push(seg);
          }
      }
    }
  }

  /** distance from point to nearest road edge of the road surface (<=0 means on the road) */
  clearance(x: number, z: number): number {
    let best = 999;
    const cx = Math.floor(x / CELL),
      cz = Math.floor(z / CELL);
    for (let i = cx - 1; i <= cx + 1; i++)
      for (let j = cz - 1; j <= cz + 1; j++) {
        const arr = this.grid.get(i + ',' + j);
        if (!arr) continue;
        for (const s of arr) {
          const dx = s.bx - s.ax,
            dz = s.bz - s.az;
          const l2 = dx * dx + dz * dz || 1;
          const t = clamp(((x - s.ax) * dx + (z - s.az) * dz) / l2, 0, 1);
          const d = Math.hypot(x - (s.ax + dx * t), z - (s.az + dz * t)) - this.edges[s.e].w / 2;
          if (d < best) best = d;
        }
      }
    return best;
  }

  nearest(x: number, z: number, maxR = 60): Near | null {
    let best: Near | null = null;
    const r = Math.ceil(maxR / CELL);
    const cx = Math.floor(x / CELL),
      cz = Math.floor(z / CELL);
    for (let i = cx - r; i <= cx + r; i++)
      for (let j = cz - r; j <= cz + r; j++) {
        const arr = this.grid.get(i + ',' + j);
        if (!arr) continue;
        for (const s of arr) {
          const dx = s.bx - s.ax,
            dz = s.bz - s.az;
          const l2 = dx * dx + dz * dz || 1;
          const t = clamp(((x - s.ax) * dx + (z - s.az) * dz) / l2, 0, 1);
          const px = s.ax + dx * t,
            pz = s.az + dz * t;
          const d = Math.hypot(x - px, z - pz);
          if (d < maxR && (!best || d < best.d)) {
            const e = this.edges[s.e];
            const sl = Math.sqrt(l2);
            best = { edge: e, i: s.i, s: e.cum[s.i] + t * sl, px, pz, tx: dx / sl, tz: dz / sl, d };
          }
        }
      }
    return best;
  }

  sample(e: Edge, s: number) {
    s = clamp(s, 0, e.len);
    let lo = 0,
      hi = e.cum.length - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (e.cum[m] <= s) lo = m;
      else hi = m;
    }
    const a = e.pts[lo],
      b = e.pts[hi];
    const l = e.cum[hi] - e.cum[lo] || 1;
    const t = (s - e.cum[lo]) / l;
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, tx: (b.x - a.x) / l, tz: (b.z - a.z) / l };
  }

  slice(e: Edge, s0: number, s1: number): P[] {
    const out: P[] = [];
    const p0 = this.sample(e, s0);
    out.push({ x: p0.x, z: p0.z });
    if (s1 >= s0) {
      for (let i = 0; i < e.pts.length; i++) if (e.cum[i] > s0 && e.cum[i] < s1) out.push(e.pts[i]);
    } else {
      for (let i = e.pts.length - 1; i >= 0; i--) if (e.cum[i] < s0 && e.cum[i] > s1) out.push(e.pts[i]);
    }
    const p1 = this.sample(e, s1);
    out.push({ x: p1.x, z: p1.z });
    return out;
  }

  /** Dijkstra route returning polyline from (fx,fz) to (tx,tz) along roads */
  route(fx: number, fz: number, tx: number, tz: number): P[] | null {
    const a = this.nearest(fx, fz, 160),
      b = this.nearest(tx, tz, 160);
    if (!a || !b) return null;
    if (a.edge === b.edge) {
      return [{ x: fx, z: fz }, ...this.slice(a.edge, a.s, b.s), { x: tx, z: tz }];
    }
    const N = this.nodes.length;
    const dist = new Float32Array(N).fill(1e9);
    const prevE = new Int32Array(N).fill(-1);
    const done = new Uint8Array(N);
    dist[a.edge.a] = a.s;
    dist[a.edge.b] = a.edge.len - a.s;
    for (;;) {
      let u = -1,
        bd = 1e9;
      for (let i = 0; i < N; i++) if (!done[i] && dist[i] < bd) {
        bd = dist[i];
        u = i;
      }
      if (u < 0) break;
      done[u] = 1;
      if (done[b.edge.a] && done[b.edge.b]) break;
      for (const eid of this.nodes[u].edges) {
        const e = this.edges[eid];
        const v = e.a === u ? e.b : e.a;
        const nd = bd + e.len;
        if (nd < dist[v]) {
          dist[v] = nd;
          prevE[v] = eid;
        }
      }
    }
    const endViaA = dist[b.edge.a] + b.s,
      endViaB = dist[b.edge.b] + (b.edge.len - b.s);
    if (Math.min(endViaA, endViaB) > 1e8) return null;
    const endNode = endViaA <= endViaB ? b.edge.a : b.edge.b;
    // reconstruct
    const chain: { e: Edge; from: number }[] = [];
    let cur = endNode;
    while (prevE[cur] >= 0) {
      const e = this.edges[prevE[cur]];
      const from = e.a === cur ? e.b : e.a;
      chain.push({ e, from });
      cur = from;
      if (chain.length > 400) break;
    }
    chain.reverse();
    const startNode = cur;
    const out: P[] = [{ x: fx, z: fz }];
    out.push(...this.slice(a.edge, a.s, startNode === a.edge.a ? 0 : a.edge.len));
    for (const c of chain) {
      const fwd = c.e.a === c.from;
      out.push(...(fwd ? c.e.pts : [...c.e.pts].reverse()));
    }
    out.push(...this.slice(b.edge, endNode === b.edge.a ? 0 : b.edge.len, b.s));
    out.push({ x: tx, z: tz });
    return out;
  }
}
