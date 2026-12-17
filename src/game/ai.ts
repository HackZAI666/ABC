import type { Game } from './Game';
import { Human, Vehicle, CIVIL } from './actors';
import type { Edge } from './roads';
import { clamp, damp, angDiff, rand, pick, chance } from './util';
import { fireWeapon, explodeVehicle, hurtVehicle, hurtHuman } from './combat';
import { sound } from './audio';
import type { WId } from './weapons';
import { WEAPONS } from './weapons';

// ======================== helpers ========================
function projectS(e: Edge, x: number, z: number, hint: number) {
  let best = 1e9,
    bs = hint;
  for (let i = 0; i < e.pts.length - 1; i++) {
    if (e.cum[i + 1] < hint - 45 || e.cum[i] > hint + 45) continue;
    const a = e.pts[i],
      b = e.pts[i + 1];
    const dx = b.x - a.x,
      dz = b.z - a.z;
    const l2 = dx * dx + dz * dz || 1;
    const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / l2, 0, 1);
    const d = Math.hypot(x - (a.x + dx * t), z - (a.z + dz * t));
    if (d < best) {
      best = d;
      bs = e.cum[i] + t * Math.sqrt(l2);
    }
  }
  return bs;
}

function pickNext(g: Game, v: { edge: number; dir: number; nextEdge: number; nextDir: number }) {
  const net = g.world.net;
  const e = net.edges[v.edge];
  const nodeId = v.dir > 0 ? e.b : e.a;
  const node = net.nodes[nodeId];
  const cands = node.edges.filter((id) => id !== e.id);
  if (!cands.length) {
    v.nextEdge = e.id;
    v.nextDir = -v.dir;
    return;
  }
  // prefer straight
  const ex = v.dir > 0 ? e.pts[e.pts.length - 1].x - e.pts[e.pts.length - 2].x : e.pts[0].x - e.pts[1].x;
  const ez = v.dir > 0 ? e.pts[e.pts.length - 1].z - e.pts[e.pts.length - 2].z : e.pts[0].z - e.pts[1].z;
  let bestId = cands[0],
    bestScore = -9;
  for (const id of cands) {
    const ne = net.edges[id];
    const startsHere = ne.a === nodeId;
    const nx = startsHere ? ne.pts[1].x - ne.pts[0].x : ne.pts[ne.pts.length - 2].x - ne.pts[ne.pts.length - 1].x;
    const nz = startsHere ? ne.pts[1].z - ne.pts[0].z : ne.pts[ne.pts.length - 2].z - ne.pts[ne.pts.length - 1].z;
    const dot = (ex * nx + ez * nz) / (Math.hypot(ex, ez) * Math.hypot(nx, nz) || 1);
    const score = dot * 0.6 + Math.random() * 1.1;
    if (score > bestScore) {
      bestScore = score;
      bestId = id;
    }
  }
  const ne = net.edges[bestId];
  v.nextEdge = bestId;
  v.nextDir = ne.a === nodeId ? 1 : -1;
}

/** distance to nearest obstacle in front of vehicle (999 if none) */
function obstacleAhead(g: Game, v: Vehicle, range: number): number {
  const c = Math.cos(v.heading),
    s = Math.sin(v.heading);
  let best = 999;
  const hw = v.spec.wid / 2 + 0.7;
  for (const o of g.vehicles) {
    if (o === v || o.cat !== 'car') continue;
    const dx = o.x - v.x,
      dz = o.z - v.z;
    if (Math.abs(dx) > range + 6 || Math.abs(dz) > range + 6) continue;
    const lx = dx * c - dz * s,
      lz = dx * s + dz * c;
    const half = o.spec.wid / 2 + hw - 0.2;
    if (lz > 0 && lz < range + o.spec.len / 2 && Math.abs(lx) < half) best = Math.min(best, lz - o.spec.len / 2 - v.spec.len / 2);
  }
  for (const h of g.humans) {
    if (h.veh) continue;
    const dx = h.x - v.x,
      dz = h.z - v.z;
    if (Math.abs(dx) > range + 3 || Math.abs(dz) > range + 3) continue;
    const lx = dx * c - dz * s,
      lz = dx * s + dz * c;
    if (lz > 0 && lz < range && Math.abs(lx) < hw + 0.3) best = Math.min(best, lz - v.spec.len / 2);
  }
  return best;
}

function steerTo(v: Vehicle, tx: number, tz: number) {
  const ang = Math.atan2(tx - v.x, tz - v.z);
  return angDiff(v.heading, ang);
}

const CRUISE: Record<string, number> = { strip: 14, main: 16, street: 11.5, free: 22 };

function laneDrive(g: Game, v: Vehicle, dt: number, speedMul: number) {
  const net = g.world.net;
  let e = net.edges[v.edge];
  if (!e) {
    const n = net.nearest(v.x, v.z, 60);
    if (!n) {
      v.mode = 'idle';
      return;
    }
    v.edge = n.edge.id;
    e = n.edge;
    v.dir = Math.sin(v.heading) * n.tx + Math.cos(v.heading) * n.tz >= 0 ? 1 : -1;
    v.s = n.s;
    v.nextEdge = -1;
  }
  v.s = projectS(e, v.x, v.z, v.s);
  const remaining = v.dir > 0 ? e.len - v.s : v.s;
  const sp = Math.abs(v.vf);
  const look = 7 + sp * 0.8;
  if (v.nextEdge < 0 && remaining < look + 6) pickNext(g, v);
  let tx: number, tz: number, dx: number, dz: number;
  let off = e.w * 0.24;
  if (remaining < look && v.nextEdge >= 0) {
    const ne = net.edges[v.nextEdge];
    const spill = look - remaining;
    const ns = v.nextDir > 0 ? spill : ne.len - spill;
    const p = net.sample(ne, ns);
    dx = p.tx * v.nextDir;
    dz = p.tz * v.nextDir;
    off = ne.w * 0.24;
    tx = p.x;
    tz = p.z;
  } else {
    const p = net.sample(e, v.s + v.dir * look);
    dx = p.tx * v.dir;
    dz = p.tz * v.dir;
    tx = p.x;
    tz = p.z;
  }
  tx += -dz * off;
  tz += dx * off;
  if (remaining < 3 && v.nextEdge >= 0) {
    v.edge = v.nextEdge;
    v.dir = v.nextDir;
    const ne = net.edges[v.edge];
    v.s = v.dir > 0 ? 0 : ne.len;
    v.nextEdge = -1;
    e = ne;
  }
  const diff = steerTo(v, tx, tz);
  let cruise = (CRUISE[e.kind] || 12) * v.cruise * speedMul;
  cruise *= 1 - clamp(Math.abs(diff) * 0.9, 0, 0.65);
  if (remaining < 16) cruise = Math.min(cruise, 8);
  const obs = obstacleAhead(g, v, 7 + sp * 1.1);
  if (obs < 900) {
    const stop = 2.5 + sp * 0.35;
    cruise = obs < stop ? 0 : Math.min(cruise, ((obs - stop) / 8) * cruise + 1);
    if (obs < stop && sp < 0.5) {
      v.blocked += dt;
      if (v.blocked > 3 && Math.floor(v.blocked * 2) % 6 === 0 && v.horn <= 0) {
        v.horn = 1;
        if (Math.hypot(v.x - g.fx2, v.z - g.fz2) < 80) sound.horn();
      }
    }
  } else v.blocked = Math.max(0, v.blocked - dt);
  driveToSpeed(g, v, dt, cruise, diff);
}

function driveToSpeed(_g: Game, v: Vehicle, dt: number, target: number, diff: number) {
  v.horn -= dt;
  // unstick
  if (v.revT > 0) {
    v.revT -= dt;
    v.stepCar(dt, -1, -clamp(diff * 2, -1, 1), false, false);
    return;
  }
  const steer = clamp(diff * 2.4, -1, 1);
  const vf = v.vf;
  const thr = clamp((target - vf) * 0.7, -1, 1);
  v.throttleIn = thr;
  v.stepCar(dt, thr, steer, vf > target + 4, false);
  if (Math.abs(v.vf) < 0.4 && target > 2) {
    v.stuck += dt;
    if (v.stuck > 4.5) {
      v.stuck = 0;
      v.revT = 1.4;
    }
  } else v.stuck = 0;
}

function followPath(g: Game, v: Vehicle, dt: number, target: number) {
  const path = v.path;
  if (!path.length) {
    v.stepCar(dt, 0, 0, true, false);
    return;
  }
  while (v.pathI < path.length - 1 && Math.hypot(path[v.pathI].x - v.x, path[v.pathI].z - v.z) < 9) v.pathI++;
  let i = v.pathI;
  const look = 8 + Math.abs(v.vf) * 0.5;
  while (i < path.length - 1 && Math.hypot(path[i].x - v.x, path[i].z - v.z) < look) i++;
  const p = path[i];
  const diff = steerTo(v, p.x, p.z);
  let t = target * (1 - clamp(Math.abs(diff) * 0.7, 0, 0.7));
  const obs = obstacleAhead(g, v, 6 + Math.abs(v.vf));
  if (obs < 5) t = Math.min(t, obs < 2.5 ? 0 : 5);
  driveToSpeed(g, v, dt, t, diff);
}

// ======================== vehicle AI ========================
function ejectDriver(g: Game, v: Vehicle, flee = true) {
  const h = v.driver;
  if (!h) return;
  v.driver = null;
  h.veh = null;
  h.x = v.wx(2.0, 0);
  h.z = v.wz(2.0, 0);
  h.y = 0;
  h.state = flee ? 'flee' : 'walk';
  h.timer = 10;
  h.threat = g.player;
  h.edge = -1;
  if (v.mode === 'lane' || v.mode === 'flee') v.mode = 'idle';
}

function updateVehicleAI(g: Game, v: Vehicle, dt: number) {
  // burning
  if (v.burning > 0 && !v.exploded) {
    v.burning += dt;
    v.hp -= 25 * dt;
    if (v.burning > v.burnT) explodeVehicle(g, v, v.lastDamager === 'player' ? 'player' : 'enemy');
    if (v.driver && v.driver !== g.player && v.burning > 0.6 && v.driver.kind === 'ped') ejectDriver(g, v);
  }
  if (v === g.pveh) return;
  if (v.horn > 0) v.horn -= dt;
  if (v.wreck) {
    return;
  }
  if (v.cat !== 'car') {
    if (v.driver && v.driver.kind === 'cop' && v.mode === 'copheli') return copHeli(g, v, dt);
    // unattended aircraft: settle
    v.vx = damp(v.vx, 0, 1.5, dt);
    v.vz = damp(v.vz, 0, 1.5, dt);
    if (v.cat === 'plane') {
      v.spd = damp(v.spd, 0, 1, dt);
      v.thr = 0;
    }
    if (v.cat === 'heli') {
      v.rotor = damp(v.rotor, 0, 0.3, dt);
      v.rotorAng += dt * 40 * v.rotor;
      if (v.y > 0) {
        v.vy = -2;
        v.y = Math.max(0, v.y + v.vy * dt);
      }
    }
    if (v.cat === 'plane') v.rotorAng += dt * 2 * v.spd * 0.1;
    return;
  }
  const d = v.driver;
  if (v.hp <= 0 || !d) {
    // coast
    v.stepCar(dt, 0, 0, Math.abs(v.vf) > 0.2, false);
    return;
  }
  if (v.hp < 260 && d.kind === 'ped') ejectDriver(g, v);
  if (v.aggro > 0) v.aggro -= dt;
  switch (v.mode) {
    case 'lane':
      laneDrive(g, v, dt, 1);
      break;
    case 'flee':
      v.fleeT += dt;
      laneDrive(g, v, dt, 1.55);
      if (v.fleeT > 14) {
        v.fleeT = 0;
        v.mode = 'lane';
      }
      break;
    case 'goto': {
      v.pathT -= dt;
      const dd = Math.hypot(v.destX - v.x, v.destZ - v.z);
      if (v.pathT <= 0) {
        v.pathT = 2;
        const r = g.world.net.route(v.x, v.z, v.destX, v.destZ);
        if (r) {
          v.path = r;
          v.pathI = 0;
        }
      }
      followPath(g, v, dt, v.spec.maxSpeed * 0.78 * v.speedMul);
      if (dd < 20) {
        v.mode = 'idle';
      }
      break;
    }
    case 'chase':
      chaseDrive(g, v, dt);
      break;
    case 'parked':
    case 'idle':
    default:
      v.stepCar(dt, 0, 0, true, false);
  }
  if (d) {
    d.x = v.x;
  }
}

function chaseDrive(g: Game, v: Vehicle, dt: number) {
  const tgt = g.pveh ?? g.player;
  const tx = g.pveh ? g.pveh.x : g.player.x,
    tz = g.pveh ? g.pveh.z : g.player.z;
  void tgt;
  const dx = tx - v.x,
    dz = tz - v.z;
  const dist = Math.hypot(dx, dz);
  v.pathT -= dt;
  let direct = false;
  if (dist < 55) {
    const hit = g.world.ray(v.x, 1, v.z, dx / dist, 0, dz / dist, dist);
    direct = hit < 0 || hit > dist - 1;
  }
  if (direct) {
    const diff = steerTo(v, tx, tz);
    let target = v.spec.maxSpeed * 0.92 * v.speedMul;
    if (dist < 14) target = Math.max(8, (g.pveh ? g.pveh.speed : 4) + 4);
    target *= 1 - clamp(Math.abs(diff) * 0.5, 0, 0.6);
    if (Math.abs(diff) > 2.2 && dist < 20) target = 6;
    driveToSpeed(g, v, dt, target, diff);
    v.path = [];
  } else {
    if (v.pathT <= 0 || !v.path.length) {
      v.pathT = 1.4;
      const r = g.world.net.route(v.x, v.z, tx, tz);
      if (r) {
        v.path = r;
        v.pathI = 0;
      }
    }
    followPath(g, v, dt, v.spec.maxSpeed * 0.85 * v.speedMul);
  }
  // dismount near stopped player on foot
  const d = v.driver;
  if (d && !g.pveh && dist < 26 && v.speed < 9 && g.mode === 'play') {
    const cop = d;
    v.driver = null;
    cop.veh = null;
    cop.x = v.wx(2.1, 0);
    cop.z = v.wz(2.1, 0);
    cop.y = 0;
    cop.state = 'attack';
    cop.threat = g.player;
    v.mode = 'idle';
    v.sirenOn = true;
    if (v.passenger) {
      const p = v.passenger;
      v.passenger = null;
      p.veh = null;
      p.x = v.wx(-2.1, 0);
      p.z = v.wz(-2.1, 0);
      p.y = 0;
      p.state = 'attack';
      p.threat = g.player;
    }
  }
}

function copHeli(g: Game, v: Vehicle, dt: number) {
  v.rotor = damp(v.rotor, 1, 0.8, dt);
  v.rotorAng += dt * 40;
  const p = g.pveh ?? g.player;
  const a = g.elapsed * 0.35;
  const tx = p.x + Math.cos(a) * 30,
    tz = p.z + Math.sin(a) * 30;
  v.vx = damp(v.vx, clamp((tx - v.x) * 0.5, -32, 32), 1.4, dt);
  v.vz = damp(v.vz, clamp((tz - v.z) * 0.5, -32, 32), 1.4, dt);
  v.y = damp(v.y, 38, 0.6, dt);
  v.pitch = damp(v.pitch, clamp(Math.hypot(v.vx, v.vz) * 0.01, 0, 0.25), 2, dt);
  v.heading += angDiff(v.heading, Math.atan2(p.x - v.x, p.z - v.z)) * Math.min(1, dt * 1.5);
  v.fireCd -= dt;
  const d = Math.hypot(p.x - v.x, p.z - v.z);
  if (d < 85 && v.fireCd <= 0 && g.mode === 'play') {
    v.fireCd = 0.18;
    const oy = v.y + 1,
      tyy = (g.pveh ? g.pveh.y + 1 : 1.2);
    const dx = p.x - v.x,
      dz = p.z - v.z,
      dy = tyy - oy;
    fireWeapon(g, v.driver!, 'rifle', v.x, oy, v.z, dx, dy, dz, 5, 'cop');
  }
  sound.sirenVol(0.5);
}

// ======================== human AI ========================
function integrate(h: Human, dt: number) {
  h.x += h.vx * dt;
  h.z += h.vz * dt;
  if (h.airborne || h.y > 0) {
    h.vy -= 22 * dt;
    h.y += h.vy * dt;
    if (h.y <= 0) {
      h.y = 0;
      h.vy = 0;
      h.airborne = false;
    }
  }
}
function moveTo(h: Human, dt: number, tx: number, tz: number, speed: number, face = true) {
  const dx = tx - h.x,
    dz = tz - h.z;
  const d = Math.hypot(dx, dz);
  const dvx = d > 0.1 ? (dx / d) * speed : 0,
    dvz = d > 0.1 ? (dz / d) * speed : 0;
  h.vx = damp(h.vx, dvx, 9, dt);
  h.vz = damp(h.vz, dvz, 9, dt);
  const sp = Math.hypot(h.vx, h.vz);
  if (face && sp > 0.4) h.heading += angDiff(h.heading, Math.atan2(h.vx, h.vz)) * Math.min(1, 12 * dt);
  h.walk += sp * dt * 2.4;
}
function faceTo(h: Human, tx: number, tz: number, dt: number, rate = 12) {
  h.heading += angDiff(h.heading, Math.atan2(tx - h.x, tz - h.z)) * Math.min(1, rate * dt);
}

function walkSidewalk(g: Game, h: Human, dt: number, speed: number) {
  const net = g.world.net;
  let e = net.edges[h.edge];
  if (!e) {
    const n = net.nearest(h.x, h.z, 40);
    if (!n) {
      h.state = 'idle';
      h.timer = 3;
      return;
    }
    e = n.edge;
    h.edge = e.id;
    h.s = n.s;
    h.dir = chance(0.5) ? 1 : -1;
    // which side of the road are we on (relative to travel direction)
    const rx = -n.tz * h.dir,
      rz = n.tx * h.dir;
    h.off = (h.x - n.px) * rx + (h.z - n.pz) * rz >= 0 ? 1 : -1;
  }
  h.s = projectS(e, h.x, h.z, h.s);
  const look = 2.2;
  let s2 = h.s + h.dir * look;
  if (s2 < 0 || s2 > e.len) {
    // at end: choose next edge
    const nodeId = h.dir > 0 ? e.b : e.a;
    const node = net.nodes[nodeId];
    const c = node.edges.filter((id) => id !== e.id);
    const remaining = h.dir > 0 ? e.len - h.s : h.s;
    if (remaining < 1.8) {
      if (c.length) {
        const ne = net.edges[pick(c)];
        h.edge = ne.id;
        h.dir = ne.a === nodeId ? 1 : -1;
        h.s = h.dir > 0 ? 0 : ne.len;
      } else h.dir = -h.dir;
      return;
    }
    s2 = clamp(s2, 0, e.len);
  }
  const p = net.sample(e, s2);
  const tdx = p.tx * h.dir,
    tdz = p.tz * h.dir;
  const off = (e.w / 2 + 2.4) * h.off;
  const tx = p.x + -tdz * off,
    tz = p.z + tdx * off;
  moveTo(h, dt, tx, tz, speed);
}

function sightLine(g: Game, a: { x: number; z: number; y?: number }, bx: number, bz: number, by = 1.2) {
  const dx = bx - a.x,
    dz = bz - a.z;
  const d = Math.hypot(dx, dz);
  if (d < 1) return true;
  const hit = g.world.ray(a.x, 1.4, a.z, dx / d, (by - 1.4) / d, dz / d, d);
  return hit < 0;
}

function standUp(h: Human, dt: number) {
  h.lying = damp(h.lying, 0, 7, dt);
}

function updateHuman(g: Game, h: Human, dt: number) {
  if (h === g.player) return;
  h.fireCd -= dt;
  if (h.punchT > 0) h.punchT -= dt;
  if (h.veh) {
    const v = h.veh;
    g.placeInVehicle(h);
    h.walk = 0;
    if (v.wreck) {
      h.veh = null;
    }
    return;
  }
  const p = g.player;
  const dxp = p.x - h.x,
    dzp = p.z - h.z;
  const dP = Math.hypot(dxp, dzp);
  if (h.state === 'down') {
    h.lying = damp(h.lying, 1, 12, dt);
    integrate(h, dt);
    if (!h.airborne) {
      h.vx = damp(h.vx, 0, 5, dt);
      h.vz = damp(h.vz, 0, 5, dt);
    }
    h.dead += dt;
    return;
  }
  if (h.state === 'ragdoll') {
    h.lying = damp(h.lying, 1, 14, dt);
    integrate(h, dt);
    if (!h.airborne) {
      h.vx = damp(h.vx, 0, 6, dt);
      h.vz = damp(h.vz, 0, 6, dt);
      h.stun -= dt;
      if (h.stun <= 0) {
        h.state = h.kind === 'ped' ? 'flee' : 'attack';
        h.timer = 8;
        h.threat = p;
      }
    }
    return;
  }
  standUp(h, dt);
  integrate(h, dt);
  if (h.stun > 0) {
    h.stun -= dt;
    h.vx *= 0.8;
    h.vz *= 0.8;
    return;
  }
  h.timer -= dt;
  h.aiming = false;

  // ---------- civilians ----------
  if (h.kind === 'ped' || h.kind === 'npc') {
    // reactions
    h.patience -= dt;
    if (h.patience <= 0 && h.state !== 'flee' && h.state !== 'fight') {
      h.patience = 0.3;
      for (const ev of g.events) {
        if (g.elapsed - ev.t < 2.5 && Math.hypot(ev.x - h.x, ev.z - h.z) < ev.r * 0.5 && h.kind === 'ped') {
          h.state = 'flee';
          h.timer = rand(6, 10);
          h.px = ev.x;
          h.pz = ev.z;
          break;
        }
      }
      if (h.state !== 'flee') {
        for (const v of g.vehicles) {
          if (v.cat !== 'car' || v.speed < 6) continue;
          const dx = h.x - v.x,
            dz = h.z - v.z;
          if (Math.abs(dx) > 16 || Math.abs(dz) > 16) continue;
          const dd = Math.hypot(dx, dz);
          if (dd < 13 && (v.vx * dx + v.vz * dz) / (dd * v.speed) > 0.6) {
            h.state = 'flee';
            h.timer = 4;
            h.px = v.x;
            h.pz = v.z;
            break;
          }
        }
      }
      if (h.state !== 'flee' && g.mode === 'play' && g.curW !== 'fists' && !g.pveh && g.playerAiming && dP < 12) {
        h.state = 'flee';
        h.timer = 6;
        h.px = p.x;
        h.pz = p.z;
      }
    }
    switch (h.state) {
      case 'walk':
        walkSidewalk(g, h, dt, 1.25 * h.speedMul + (h.id % 5) * 0.05);
        if (h.timer < -rand(10, 25) && chance(0.02)) {
          h.state = 'idle';
          h.timer = rand(2, 6);
        }
        break;
      case 'idle':
        h.vx = damp(h.vx, 0, 8, dt);
        h.vz = damp(h.vz, 0, 8, dt);
        if (h.timer <= 0) {
          h.state = 'walk';
          h.timer = 0;
        }
        break;
      case 'stand':
        h.vx = damp(h.vx, 0, 8, dt);
        h.vz = damp(h.vz, 0, 8, dt);
        if (h.threat && h.tag) faceTo(h, h.threat.x, h.threat.z, dt);
        break;
      case 'flee': {
        const tx = h.threat ? h.threat.x : h.px,
          tz = h.threat ? h.threat.z : h.pz;
        const dx = h.x - tx,
          dz = h.z - tz;
        const dd = Math.hypot(dx, dz) || 1;
        moveTo(h, dt, h.x + (dx / dd) * 10, h.z + (dz / dd) * 10, 5.2);
        if (h.timer <= 0) {
          h.state = 'walk';
          h.edge = -1;
          h.threat = null;
        }
        break;
      }
      case 'fight':
        faceTo(h, p.x, p.z, dt);
        if (dP > 1.2) moveTo(h, dt, p.x, p.z, 4);
        else {
          h.vx *= 0.8;
          h.vz *= 0.8;
          if (h.fireCd <= 0) {
            h.fireCd = 0.8;
            h.punchT = 0.3;
            if (g.mode === 'play' && !g.pveh) {
              hurtHuman(g, p, 6, 'npc', dxp, dzp);
            }
          }
        }
        if (h.timer <= 0) h.state = 'flee';
        break;
      case 'follow':
        break;
      default:
        h.state = 'walk';
    }
    return;
  }

  // ---------- armed humans (cops / enemies) ----------
  if (h.kind === 'cop' || h.kind === 'enemy') {
    const target: { x: number; z: number; y: number; alive: boolean } | null = g.mode === 'play' || g.mode === 'cut' ? p : null;
    if (!target || !p.alive) {
      h.vx = damp(h.vx, 0, 8, dt);
      h.vz = damp(h.vz, 0, 8, dt);
      return;
    }
    const px = g.pveh ? g.pveh.x : p.x,
      pz = g.pveh ? g.pveh.z : p.z;
    const dx = px - h.x,
      dz = pz - h.z;
    const d = Math.hypot(dx, dz);
    h.losT -= dt;
    if (h.losT <= 0) {
      h.losT = 0.25;
      h.los = d < 90 && sightLine(g, h, px, pz, g.pveh ? 1.2 : 1.2);
    }
    if (h.state === 'stand' || h.state === 'walk' || h.state === 'idle') {
      h.vx = damp(h.vx, 0, 8, dt);
      h.vz = damp(h.vz, 0, 8, dt);
      if ((h.los && d < 38) || h.alert) {
        h.state = 'attack';
        h.threat = p;
        // alert friends
        for (const o of g.humans) if (o.kind === h.kind && o.state === 'stand' && Math.hypot(o.x - h.x, o.z - h.z) < 25) o.alert = true;
      }
      if (h.state !== 'attack') return;
    }
    if (h.state === 'attack') {
      const w: WId = h.weapon || 'pistol';
      const wd = WEAPONS[w];
      const prefer = w === 'shotgun' ? 9 : w === 'pistol' ? 16 : 20;
      if (!h.los && d > 8) {
        // path along roads toward player
        h.pathT -= dt;
        if (h.pathT <= 0 || !h.path.length) {
          h.pathT = 2;
          const r = g.world.net.route(h.x, h.z, px, pz);
          if (r) {
            h.path = r;
            h.pathI = 0;
          }
        }
        while (h.pathI < h.path.length - 1 && Math.hypot(h.path[h.pathI].x - h.x, h.path[h.pathI].z - h.z) < 2.5) h.pathI++;
        const tp = h.path[h.pathI] || { x: px, z: pz };
        moveTo(h, dt, tp.x, tp.z, 5.4 * h.speedMul);
      } else {
        h.strafeT -= dt;
        if (h.strafeT <= 0) {
          h.strafeT = rand(0.8, 2);
          h.strafe = pick([-1, 0, 1]);
        }
        const nx = dx / (d || 1),
          nz = dz / (d || 1);
        let vx = 0,
          vz = 0;
        if (d > prefer + 4) {
          vx += nx * 4.6;
          vz += nz * 4.6;
        } else if (d < prefer - 5) {
          vx -= nx * 3;
          vz -= nz * 3;
        }
        vx += -nz * h.strafe * 2.2;
        vz += nx * h.strafe * 2.2;
        h.vx = damp(h.vx, vx, 7, dt);
        h.vz = damp(h.vz, vz, 7, dt);
        h.walk += Math.hypot(h.vx, h.vz) * dt * 2.4;
        faceTo(h, px, pz, dt, 14);
        h.aiming = true;
        h.aimPitch = 0;
        if (h.los && h.fireCd <= 0 && d < wd.range * 0.6) {
          h.fireCd = wd.rate * (wd.auto ? 1.4 : 1.6) + rand(0.15, 0.5);
          h.shots++;
          if (h.shots % 8 === 0) h.fireCd += 0.9;
          const ty = g.pveh ? g.pveh.y + 1.1 : p.y + 1.1;
          const acc = h.kind === 'cop' ? 3.4 : 3;
          fireWeapon(g, h, w, h.x + Math.sin(h.heading) * 0.5, h.y + 1.35, h.z + Math.cos(h.heading) * 0.5, px - h.x, ty - (h.y + 1.35), pz - h.z, acc + d * 0.03, h.kind === 'cop' ? 'cop' : 'enemy');
          // damage player if hit is registered by raycast (humans & vehicles); handled in fireWeapon via ray hits on player Human
          if (g.pveh && g.pveh.driver === p) {
            // bullets hit the car
          }
        }
      }
    }
    return;
  }
}

// ======================== update all ========================
export function updateAI(g: Game, dt: number) {
  const fx = g.fx2,
    fz = g.fz2;
  for (const v of g.vehicles) {
    if (Math.abs(v.x - fx) > 330 || Math.abs(v.z - fz) > 330) {
      if (v.keep || v.mission) {
        // freeze far away
        continue;
      }
    }
    updateVehicleAI(g, v, dt);
  }
  for (const h of g.humans.slice()) {
    if (Math.abs(h.x - fx) > 280 && !h.keep) continue;
    updateHuman(g, h, dt);
    if (h.state === 'down' && h !== g.player && h.dead > 25 && !h.keep) {
      if (Math.hypot(h.x - fx, h.z - fz) > 30) g.removeHuman(h);
    }
  }
  // sirens
  let sv = 0;
  for (const v of g.vehicles) if (v.sirenOn && !v.wreck) {
    const d = Math.hypot(v.x - fx, v.z - fz);
    sv = Math.max(sv, clamp(1 - d / 100, 0, 1));
  }
  sound.sirenVol(sv);
}

// ======================== ambient spawner ========================
export function spawnAmbient(g: Game, dt: number, burst: boolean) {
  const world = g.world;
  const fx = g.fx2,
    fz = g.fz2;
  g.spawnTimer = (g.spawnTimer || 0) - dt;
  if (!burst && g.spawnTimer > 0) return;
  g.spawnTimer = 0.12;
  // despawn
  let peds = 0,
    cars = 0;
  for (const h of g.humans.slice()) {
    if (h.kind !== 'ped' || h.keep || h.tag) continue;
    const d = Math.hypot(h.x - fx, h.z - fz);
    if (d > 190 || (h.state === 'down' && d > 90 && h.dead > 8)) {
      g.removeHuman(h);
      continue;
    }
    if (h.state !== 'down' && !h.veh) peds++;
  }
  for (const v of g.vehicles.slice()) {
    if (v.keep || v.mission || v.tag || v.owned) continue;
    const d = Math.hypot(v.x - fx, v.z - fz);
    if (v === g.pveh) continue;
    if (d > 300 || (v.wreck && v.wreckT > 40 && d > 60)) {
      if (v.driver) g.removeHuman(v.driver);
      g.removeVehicle(v);
      continue;
    }
    if (v.cat === 'car' && !v.wreck && (v.driver || v.mode === 'parked') && v.mode !== 'idle' && !v.sirenOn) cars++;
  }
  const mob = g.mobile;
  const maxPeds = mob ? 34 : 64,
    maxCars = mob ? 16 : 30;
  const camF = g.camera.getWorldDirection(g.tmpV);
  const cfx = camF.x,
    cfz = camF.z;
  if (peds < maxPeds) {
    const a = Math.random() * 6.283,
      r = burst ? rand(20, 150) : rand(45, 150);
    const x = fx + Math.cos(a) * r,
      z = fz + Math.sin(a) * r;
    const zn = world.zoneAt(x, z);
    if (Math.random() < zn.dens * 1.1) {
      const n = world.net.nearest(x, z, 40);
      if (n && n.edge.kind !== 'free') {
        const side = chance(0.5) ? 1 : -1;
        const off = n.edge.w / 2 + 2.4;
        const px = n.px + -n.tz * side * off,
          pz = n.pz + n.tx * side * off;
        const behind = ((px - fx) * cfx + (pz - fz) * cfz) / (Math.hypot(px - fx, pz - fz) || 1) < 0.5;
        if (Math.abs(px) < 850 && Math.abs(pz) < 850 && (behind || r > 90 || burst) && Math.hypot(px - fx, pz - fz) > 18) {
          const h = new Human('ped');
          h.x = px;
          h.z = pz;
          h.state = 'walk';
          h.speedMul = rand(0.85, 1.3);
          h.heading = Math.random() * 6.28;
          h.timer = rand(0, 10);
          h.edge = n.edge.id;
          h.s = n.s;
          h.dir = chance(0.5) ? 1 : -1;
          h.off = (px - n.px) * (-n.tz * h.dir) + (pz - n.pz) * (n.tx * h.dir) >= 0 ? 1 : -1;
          if (zn.kind === 'strip' && chance(0.25)) h.shirt = pick([0xff3da6, 0x38e8ff, 0xffd23d, 0xf8f8f8]);
          g.humans.push(h);
        }
      }
    }
  }
  if (cars < maxCars) {
    const a = Math.random() * 6.283,
      r = burst ? rand(50, 260) : rand(110, 270);
    const x = fx + Math.cos(a) * r,
      z = fz + Math.sin(a) * r;
    const zn = world.zoneAt(x, z);
    if (Math.random() < clamp(0.3 + zn.dens * 0.8, 0, 1)) {
      const n = world.net.nearest(x, z, 50);
      if (n && Math.abs(n.px) < 850 && Math.abs(n.pz) < 850) {
        const inView = ((n.px - fx) * cfx + (n.pz - fz) * cfz) / (Math.hypot(n.px - fx, n.pz - fz) || 1) > 0.4;
        if (!inView || r > 190 || burst) {
          let clear = true;
          for (const o of g.vehicles) if (Math.abs(o.x - n.px) < 12 && Math.abs(o.z - n.pz) < 12) clear = false;
          if (clear) {
            const parked = chance(0.3);
            const type = parked ? pick(['sedan', 'sedan', 'sports', 'muscle', 'suv', 'van']) : pick(CIVIL);
            if (parked) {
              const side = chance(0.5) ? 1 : -1;
              const off = n.edge.w / 2 - 1.9;
              const v = g.spawnVehicleAt(type, n.px + -n.tz * side * off, n.pz + n.tx * side * off, Math.atan2(n.tx, n.tz) + (side > 0 ? 0 : 0));
              v.mode = 'parked';
            } else {
              const dir = chance(0.5) ? 1 : -1;
              const off = n.edge.w * 0.24;
              const tdx = n.tx * dir,
                tdz = n.tz * dir;
              const v = g.spawnVehicleAt(type, n.px + -tdz * off, n.pz + tdx * off, Math.atan2(tdx, tdz));
              v.mode = 'lane';
              v.edge = n.edge.id;
              v.dir = dir;
              v.s = n.s;
              v.cruise = rand(0.85, 1.15);
              v.vx = tdx * 9;
              v.vz = tdz * 9;
              v.vf = 9;
              const d = new Human('ped');
              d.state = 'drive';
              g.humans.push(d);
              g.seat(d, v, 'driver');
            }
          }
        }
      }
    }
  }
}

// ======================== wanted / police ========================
export function witnessed(g: Game, x: number, z: number) {
  for (const h of g.humans) {
    if (h.kind !== 'cop' || !h.alive) continue;
    const d = Math.hypot(h.x - x, h.z - z);
    if (d < 70 && sightLine(g, h, x, z, 1.2)) return true;
  }
  for (const v of g.vehicles) {
    if (!v.sirenOn || !v.driver || v.driver.kind !== 'cop') continue;
    const d = Math.hypot(v.x - x, v.z - z);
    if (d < 80 && sightLine(g, v, x, z, 1.2)) return true;
  }
  return false;
}

export function crime(g: Game, kind: string, x: number, z: number) {
  const w = witnessed(g, x, z);
  const civ = () => {
    for (const h of g.humans) if (h.kind === 'ped' && h.alive && Math.hypot(h.x - x, h.z - z) < 35) return chance(0.4);
    return false;
  };
  let stars = 0;
  switch (kind) {
    case 'assault':
      stars = w ? 1 : 0;
      break;
    case 'murder':
      stars = w || civ() ? 1 : 0;
      break;
    case 'copHit':
      stars = 2;
      break;
    case 'copKill':
      stars = 3;
      break;
    case 'carjack':
      stars = w ? 1 : 0;
      break;
    case 'explosion':
      stars = w ? 2 : civ() ? 1 : 0;
      break;
    case 'copCar':
      stars = 2;
      break;
    case 'run':
      stars = w ? 1 : 0;
      break;
  }
  if (stars <= 0) return;
  if (g.wanted < stars) setWanted(g, stars);
  else if (g.wanted > 0 && chance(0.3 + stars * 0.1)) setWanted(g, Math.min(6, g.wanted + 1));
  else if (g.wanted > 0) {
    g.coolT = 0;
    g.lastSeen = { x: g.player.x, z: g.player.z };
  }
}

export function setWanted(g: Game, n: number) {
  n = clamp(Math.round(n), 0, 6);
  if (n === g.wanted) return;
  const up = n > g.wanted;
  g.wanted = n;
  g.coolT = 0;
  g.bustT = 0;
  g.lastSeen = { x: g.player.x, z: g.player.z };
  g.copSeen = true;
  if (n === 0) {
    releaseCops(g);
    g.toast('WANTED LEVEL LOST', '#7fd8ff');
    g.addScore(200);
  } else if (up) {
    g.toast('WANTED LEVEL ' + '★'.repeat(n), '#ff5a5a');
    sound.fail();
    g.addScore(40 * n);
  }
}

function releaseCops(g: Game) {
  for (const v of g.vehicles) {
    if (v.sirenOn && !v.wreck) {
      v.sirenOn = false;
      if (v.driver) v.mode = v.mode === 'copheli' ? 'copheli' : 'lane';
      if (v.mode === 'chase') v.mode = 'lane';
    }
    if (v.mode === 'copheli') {
      v.mode = 'leave';
      v.keep = false;
      v.mission = false;
    }
  }
  for (const h of g.humans) if (h.kind === 'cop' && h.alive && !h.veh) {
    h.state = 'walk';
    h.threat = null;
    h.edge = -1;
    h.keep = false;
  }
}

function spawnCop(g: Game, x: number, z: number, level: number): Human {
  const h = new Human('cop');
  h.x = x;
  h.z = z;
  h.shirt = level >= 5 ? 0x15151a : 0x1f3a6a;
  h.pants = level >= 5 ? 0x15151a : 0x1b2a4a;
  h.hair = 0x222222;
  h.weapon = (['pistol', 'pistol', 'smg', 'shotgun', 'rifle', 'rifle', 'rifle'] as WId[])[level];
  h.state = 'attack';
  h.threat = g.player;
  h.hp = 70 + level * 8;
  h.armor = level >= 4 ? 40 : 0;
  h.speedMul = 1;
  h.noLoot = false;
  g.humans.push(h);
  return h;
}

export function updateWanted(g: Game, dt: number) {
  const p = g.player;
  if (!p) return;
  // aircraft heli leaving
  for (const v of g.vehicles) if (v.mode === 'leave') {
    v.y += 8 * dt;
    v.rotorAng += dt * 40;
    v.x += 6 * dt;
    if (v.y > 120) {
      if (v.driver) g.removeHuman(v.driver);
      g.removeVehicle(v);
    }
  }
  if (g.wanted <= 0 || g.mode !== 'play') return;
  const px = g.pveh ? g.pveh.x : p.x,
    pz = g.pveh ? g.pveh.z : p.z;
  // sight
  let seen = false;
  for (const h of g.humans) {
    if (h.kind !== 'cop' || !h.alive || h.veh) continue;
    if (Math.hypot(h.x - px, h.z - pz) < 80 && h.los) {
      seen = true;
      break;
    }
  }
  if (!seen)
    for (const v of g.vehicles) {
      if (!v.sirenOn || v.wreck || !v.driver) continue;
      const d = Math.hypot(v.x - px, v.z - pz);
      if (d < (v.cat === 'heli' ? 110 : 70) && (v.cat === 'heli' || sightLine(g, v, px, pz, 1.2))) {
        seen = true;
        break;
      }
    }
  g.copSeen = seen;
  g.searchR = 70 + 45 * g.wanted;
  if (seen) {
    g.lastSeen = { x: px, z: pz };
    g.coolT = 0;
  } else if (Math.hypot(px - g.lastSeen.x, pz - g.lastSeen.z) > g.searchR) {
    g.coolT += dt;
    if (g.coolT > 12 + g.wanted * 3) setWanted(g, 0);
  } else g.coolT = Math.max(0, g.coolT - dt * 0.5);

  // spawn police
  g.copSpawnT = (g.copSpawnT || 0) - dt;
  if (g.copSpawnT <= 0 && g.wanted > 0) {
    g.copSpawnT = 1.6;
    let cars = 0,
      foot = 0,
      heli = 0;
    for (const v of g.vehicles) {
      if (!v.sirenOn || v.wreck) continue;
      if (v.cat === 'heli') heli++;
      else if (v.mode === 'chase') cars++;
    }
    for (const h of g.humans) if (h.kind === 'cop' && h.alive && !h.veh) foot++;
    const wantCars = Math.min(g.mobile ? 3 : 6, g.wanted + (g.wanted >= 3 ? 1 : 0));
    if (cars < wantCars) {
      const n = g.randomRoadPoint(px, pz, 120, 230);
      if (n) {
        const view = g.camera.getWorldDirection(g.tmpV);
        const inView = ((n.px - px) * view.x + (n.pz - pz) * view.z) / (Math.hypot(n.px - px, n.pz - pz) || 1) > 0.5;
        if (!inView || Math.hypot(n.px - px, n.pz - pz) > 190) {
          const dir = chance(0.5) ? 1 : -1;
          const v = g.spawnVehicleAt('police', n.px + -n.tz * dir * n.edge.w * 0.2, n.pz + n.tx * dir * n.edge.w * 0.2, Math.atan2(n.tx * dir, n.tz * dir), g.wanted >= 5 ? 0x15151a : undefined);
          v.mode = 'chase';
          v.sirenOn = true;
          v.speedMul = 0.95 + g.wanted * 0.03;
          v.vx = n.tx * dir * 10;
          v.vz = n.tz * dir * 10;
          v.mission = true;
          const c = spawnCop(g, 0, 0, g.wanted);
          g.seat(c, v, 'driver');
          if (g.wanted >= 2) {
            const c2 = spawnCop(g, 0, 0, g.wanted);
            g.seat(c2, v, 'pass');
          }
          sound.horn();
        }
      }
    }
    if (g.wanted >= 4 && heli < 1 && !g.mobile) {
      const v = g.spawnVehicleAt('heli1', px + 160, pz + 160, 0, 0x1a2a4a);
      v.y = 40;
      v.mode = 'copheli';
      v.sirenOn = true;
      v.mission = true;
      v.rotor = 1;
      const c = spawnCop(g, 0, 0, 4);
      c.state = 'drive';
      g.seat(c, v, 'driver');
    }
    void foot;
  }
  // bust
  const onFoot = !g.pveh;
  let nearCop = false;
  for (const h of g.humans) {
    if (h.kind !== 'cop' || !h.alive || h.veh || h.state === 'ragdoll') continue;
    if (Math.hypot(h.x - px, h.z - pz) < (onFoot ? 1.9 : 3.6)) {
      nearCop = true;
      break;
    }
  }
  const slow = onFoot ? Math.hypot(p.vx, p.vz) < 2.8 : (g.pveh?.speed ?? 0) < 2.5;
  if (nearCop && slow && g.wanted > 0) {
    g.bustT += dt;
    if (g.bustT > 1.4) g.playerDied(true);
  } else g.bustT = Math.max(0, g.bustT - dt * 1.5);
}

// mission helper: spawn armed enemy
export function spawnEnemy(g: Game, x: number, z: number, weapon: WId, opts: Partial<Human> = {}) {
  const h = new Human('enemy');
  h.x = x;
  h.z = z;
  h.weapon = weapon;
  h.state = 'stand';
  h.shirt = pick([0x3a1a1a, 0x1a2a3a, 0x2a2a2a, 0x4a3a1a, 0x5a1a2a]);
  h.pants = 0x222222;
  h.hp = 80;
  h.heading = Math.random() * 6.28;
  Object.assign(h, opts);
  g.humans.push(h);
  return h;
}
void hurtVehicle;
