import * as THREE from 'three';
import type { Game } from './Game';
import type { Human, Vehicle } from './actors';
import { Vehicle as VehicleCls } from './actors';
import type { Col } from './world';
import { WEAPONS } from './weapons';
import type { WId } from './weapons';
import { sound } from './audio';
import { clamp, rand, angDiff } from './util';
import { crime } from './ai';
import { giveWeapon } from './player';

export interface Pickup {
  x: number;
  z: number;
  type: 'cash' | 'health' | 'armor' | 'weapon';
  amt: number;
  wid?: WId;
  mesh: THREE.Mesh;
  t: number;
  respawn: number;
  base: boolean;
  ttl: number;
}
export interface Proj {
  kind: 'rocket' | 'grenade';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  by: string;
  mesh: THREE.Mesh;
}
export interface Hit {
  t: number;
  kind: 'none' | 'static' | 'ground' | 'human' | 'veh';
  h?: Human;
  v?: Vehicle;
  nx: number;
  nz: number;
  head: boolean;
}

let boxGeo: THREE.BoxGeometry;
let sphGeo: THREE.SphereGeometry;
const mats: Record<string, THREE.Material> = {};

export function initCombat(g: Game) {
  boxGeo = new THREE.BoxGeometry(1, 1, 1);
  sphGeo = new THREE.SphereGeometry(1, 8, 6);
  mats.cash = new THREE.MeshBasicMaterial({ color: 0x4dff7a });
  mats.health = new THREE.MeshBasicMaterial({ color: 0xff3a5a });
  mats.armor = new THREE.MeshBasicMaterial({ color: 0x4aa8ff });
  mats.weapon = new THREE.MeshBasicMaterial({ color: 0xffc94a });
  mats.rocket = new THREE.MeshStandardMaterial({ color: 0x555a4a });
  mats.gren = new THREE.MeshStandardMaterial({ color: 0x2f4a2a });
  // static pickups
  const spots: [string, 'health' | 'armor'][] = [['hospital', 'health'], ['police', 'armor'], ['motel', 'health'], ['gun1', 'armor'], ['flamingo', 'health'], ['downtown', 'armor'], ['terminal', 'health']];
  for (const [k, t] of spots) {
    const p = g.world.poi[k];
    if (!p) continue;
    addPickup(g, p.x + p.tx * 3, p.z + p.tz * 3, t, t === 'health' ? 50 : 100, undefined, true);
  }
  for (let i = 0; i < 14; i++) {
    const n = g.randomRoadPoint(rand(-500, 500), rand(-600, 600), 0, 100);
    if (!n) continue;
    const side = Math.random() < 0.5 ? -1 : 1;
    addPickup(g, n.px - n.tz * side * (n.edge.w / 2 + 2.6), n.pz + n.tx * side * (n.edge.w / 2 + 2.6), i % 3 === 0 ? 'armor' : 'health', i % 3 === 0 ? 100 : 50, undefined, true);
  }
}

export function addPickup(g: Game, x: number, z: number, type: Pickup['type'], amt: number, wid?: WId, base = false) {
  const m = new THREE.Mesh(type === 'cash' ? boxGeo : type === 'weapon' ? boxGeo : sphGeo, mats[type]);
  if (type === 'cash') m.scale.set(0.5, 0.12, 0.3);
  else if (type === 'weapon') m.scale.set(0.6, 0.22, 0.25);
  else m.scale.setScalar(0.4);
  m.position.set(x, 0.9, z);
  g.scene.add(m);
  const p: Pickup = { x, z, type, amt, wid, mesh: m, t: Math.random() * 6, respawn: 0, base, ttl: base ? 1e9 : 60 };
  g.pickups.push(p);
  return p;
}
export function dropCash(g: Game, x: number, z: number, amt: number) {
  addPickup(g, x + rand(-0.6, 0.6), z + rand(-0.6, 0.6), 'cash', amt);
}

export function updatePickups(g: Game, dt: number) {
  const p = g.player;
  for (let i = g.pickups.length - 1; i >= 0; i--) {
    const k = g.pickups[i];
    k.t += dt;
    const far = Math.abs(k.x - g.fx2) > 200 || Math.abs(k.z - g.fz2) > 200;
    if (k.respawn > 0) {
      k.respawn -= dt;
      k.mesh.visible = false;
      if (k.respawn <= 0) k.mesh.visible = true;
      continue;
    }
    if (far) {
      k.mesh.visible = false;
      continue;
    }
    k.mesh.visible = true;
    k.mesh.rotation.y = k.t * 2.2;
    k.mesh.position.y = 0.85 + Math.sin(k.t * 3) * 0.12;
    if (!k.base) {
      k.ttl -= dt;
      if (k.ttl <= 0) {
        g.scene.remove(k.mesh);
        g.pickups.splice(i, 1);
        continue;
      }
    }
    if (g.mode !== 'play' || !p.alive) continue;
    const px = g.pveh ? g.pveh.x : p.x,
      pz = g.pveh ? g.pveh.z : p.z;
    const reach = g.pveh ? 3 : 1.6;
    if (Math.hypot(px - k.x, pz - k.z) < reach) {
      let take = true;
      if (k.type === 'health') {
        if (p.hp >= 100) take = false;
        else p.hp = Math.min(100, p.hp + k.amt);
      } else if (k.type === 'armor') {
        if (p.armor >= 100) take = false;
        else p.armor = Math.min(100, p.armor + k.amt);
      } else if (k.type === 'cash') {
        g.addCash(k.amt);
        g.toast('+$' + k.amt, '#7dff9a');
      } else if (k.type === 'weapon' && k.wid) {
        giveWeapon(g, k.wid, k.amt);
        g.toast('Picked up ' + WEAPONS[k.wid].name, '#ffc94a');
      }
      if (take) {
        sound.pickup();
        g.fx.confetti(k.x, 1, k.z);
        if (k.base) k.respawn = 120;
        else {
          g.scene.remove(k.mesh);
          g.pickups.splice(i, 1);
        }
      }
    }
  }
}

// ---------------- ray casting ----------------
const NR = { x: 0, z: 0 };
export function raycast(g: Game, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxD: number, ignoreH?: Human | null, ignoreV?: Vehicle | null): Hit {
  const hit: Hit = { t: maxD, kind: 'none', nx: 0, nz: 0, head: false };
  if (dy < -1e-4 && oy > 0) {
    const tg = -oy / dy;
    if (tg < hit.t) {
      hit.t = tg;
      hit.kind = 'ground';
    }
  }
  const ts = g.world.ray(ox, oy, oz, dx, dy, dz, hit.t, NR);
  if (ts >= 0 && ts < hit.t) {
    hit.t = ts;
    hit.kind = 'static';
    hit.nx = NR.x;
    hit.nz = NR.z;
  }
  const d2 = dx * dx + dz * dz;
  if (d2 > 1e-8) {
    for (const h of g.humans) {
      if (h === ignoreH || h.veh) continue;
      const r = h.lying > 0.5 ? 0.75 : 0.42;
      const t0 = ((h.x - ox) * dx + (h.z - oz) * dz) / d2;
      if (t0 < 0 || t0 > hit.t) continue;
      const px = ox + dx * t0 - h.x,
        pz = oz + dz * t0 - h.z;
      const dd = px * px + pz * pz;
      if (dd > r * r) continue;
      const tt = t0 - Math.sqrt((r * r - dd) / d2);
      const y = oy + dy * t0;
      const top = h.lying > 0.5 ? h.y + 0.5 : h.y + 1.85 * h.scale;
      if (y < h.y - 0.05 || y > top) continue;
      if (tt < hit.t) {
        hit.t = Math.max(0, tt);
        hit.kind = 'human';
        hit.h = h;
        hit.head = y > h.y + 1.5 && h.lying < 0.5;
        hit.nx = -dx;
        hit.nz = -dz;
      }
    }
    for (const v of g.vehicles) {
      if (v === ignoreV) continue;
      if (Math.abs(v.x - ox) > hit.t + 8 && Math.abs(v.z - oz) > hit.t + 8) continue;
      const c = Math.cos(v.heading),
        s = Math.sin(v.heading);
      const fx = ox - v.x,
        fz = oz - v.z;
      // local axes: X=(c,-s) (left), Z=(s,c) (forward)
      const lox = fx * c - fz * s,
        loz = fx * s + fz * c;
      const ldx = dx * c - dz * s,
        ldz = dx * s + dz * c;
      const hx = v.cat === 'car' ? v.spec.wid / 2 : v.cat === 'plane' ? 1.0 : 1.2,
        hz = v.cat === 'car' ? v.spec.len / 2 : v.spec.len / 2.2;
      let tmin = 0,
        tmax = hit.t,
        ok = true;
      for (let ax = 0; ax < 2; ax++) {
        const o = ax === 0 ? lox : loz,
          d = ax === 0 ? ldx : ldz,
          hh = ax === 0 ? hx : hz;
        if (Math.abs(d) < 1e-9) {
          if (Math.abs(o) > hh) ok = false;
        } else {
          let t1 = (-hh - o) / d,
            t2 = (hh - o) / d;
          if (t1 > t2) [t1, t2] = [t2, t1];
          tmin = Math.max(tmin, t1);
          tmax = Math.min(tmax, t2);
        }
        if (!ok || tmin > tmax) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      const y = oy + dy * tmin;
      if (y < v.y || y > v.y + v.spec.hgt + 0.3) continue;
      if (tmin < hit.t) {
        hit.t = tmin;
        hit.kind = 'veh';
        hit.v = v;
        hit.h = undefined;
        hit.nx = -dx;
        hit.nz = -dz;
      }
    }
  }
  return hit;
}

// ---------------- shooting ----------------
export function fireWeapon(g: Game, shooter: Human, wid: WId, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, spreadMul = 1, by = 'enemy') {
  const w = WEAPONS[wid];
  const l0 = Math.hypot(dx, dy, dz) || 1;
  dx /= l0;
  dy /= l0;
  dz /= l0;
  if (w.proj) {
    spawnProjectile(g, w.proj, ox + dx * 0.8, oy + dy * 0.8, oz + dz * 0.8, dx, dy, dz, by);
    sound.shot(w.id === 'rpg' ? 'rpg' : 'x', 0.8);
    if (w.id === 'rpg') {
      g.fx.muzzle(ox, oy, oz, dx, dz, 2);
      g.fx.smoke(ox - dx, oy, oz - dz, 2, 0.5);
    }
    return;
  }
  const dist = Math.hypot(ox - g.camera.position.x, oz - g.camera.position.z);
  sound.shot(w.id, clamp(1 - dist / 220, 0.1, 1));
  g.fx.muzzle(ox, oy, oz, dx, dz, wid === 'shotgun' ? 1.6 : 1);
  g.events.push({ x: ox, z: oz, t: g.elapsed, r: 70 });
  for (let i = 0; i < w.pellets; i++) {
    const sp = w.spread * spreadMul;
    // basis
    let ux = dx + rand(-sp, sp),
      uy = dy + rand(-sp, sp) * 0.7,
      uz = dz + rand(-sp, sp);
    const l = Math.hypot(ux, uy, uz);
    ux /= l;
    uy /= l;
    uz /= l;
    const hit = raycast(g, ox, oy, oz, ux, uy, uz, w.range, shooter, shooter.veh);
    const hx = ox + ux * hit.t,
      hy = oy + uy * hit.t,
      hz = oz + uz * hit.t;
    if (i < 2 || w.pellets === 1) g.fx.tracer(ox + ux * 1.2, oy + uy * 1.2, oz + uz * 1.2, hx, hy, hz, 1, 0.85, 0.5);
    if (hit.kind === 'human' && hit.h) {
      g.fx.blood(hx, hy, hz, ux, uz, 7);
      hurtHuman(g, hit.h, w.dmg * (hit.head ? 2.6 : 1) * (by === 'player' ? 1 : 0.45), by, ux, uz, hit.head);
      if (hit.head && hit.h.hp <= 0 && by === 'player') g.toast('HEADSHOT', '#ff6666');
    } else if (hit.kind === 'veh' && hit.v) {
      g.fx.spark(hx, hy, hz, -ux, -uz, 5);
      const v = hit.v;
      hurtVehicle(g, v, w.dmg * (by === 'player' ? 1 : 0.5) * 0.7, by);
      if (v.driver && v.driver !== shooter && Math.random() < 0.25 * (w.pellets === 1 ? 1 : 0.3)) hurtHuman(g, v.driver, w.dmg * 0.6, by, ux, uz, false);
      if (by === 'player' && v.driver && v.driver !== g.player) v.aggro = 8;
    } else if (hit.kind === 'static') {
      g.fx.spark(hx, hy, hz, hit.nx, hit.nz, 4);
    } else if (hit.kind === 'ground') {
      g.fx.dust(hx, 0.1, hz, 2, 0.6);
    }
  }
  if (by === 'player') {
    g.shake = Math.max(g.shake, w.kick * 6 + 0.04);
    g.recoil = Math.min(1, g.recoil + w.kick * 6);
  }
}

export function spawnProjectile(g: Game, kind: 'rocket' | 'grenade', x: number, y: number, z: number, dx: number, dy: number, dz: number, by: string) {
  const m = new THREE.Mesh(kind === 'rocket' ? boxGeo : sphGeo, kind === 'rocket' ? mats.rocket : mats.gren);
  if (kind === 'rocket') m.scale.set(0.16, 0.16, 0.9);
  else m.scale.setScalar(0.12);
  g.scene.add(m);
  const sp = kind === 'rocket' ? 52 : 17;
  g.projs.push({ kind, x, y, z, vx: dx * sp, vy: kind === 'grenade' ? dy * sp + 3 : dy * sp, vz: dz * sp, life: kind === 'rocket' ? 5 : 2.4, by, mesh: m });
}

export function updateProjectiles(g: Game, dt: number) {
  for (let i = g.projs.length - 1; i >= 0; i--) {
    const p = g.projs[i];
    p.life -= dt;
    let boom = p.life <= 0;
    const sp = Math.hypot(p.vx, p.vy, p.vz) || 1;
    const step = sp * dt;
    if (p.kind === 'rocket') {
      const hit = raycast(g, p.x, p.y, p.z, p.vx / sp, p.vy / sp, p.vz / sp, step + 0.6);
      if (hit.kind !== 'none') boom = true;
      g.fx.smoke(p.x, p.y, p.z, 0.9, 0.5);
      g.fx.fire(p.x, p.y, p.z, 0.8);
      p.mesh.lookAt(p.x + p.vx, p.y + p.vy, p.z + p.vz);
    } else {
      p.vy -= 18 * dt;
      const hit = raycast(g, p.x, p.y, p.z, p.vx / sp, p.vy / sp, p.vz / sp, step + 0.15);
      if (hit.kind === 'ground') {
        p.y = 0.15;
        p.vy = Math.abs(p.vy) * 0.35;
        p.vx *= 0.6;
        p.vz *= 0.6;
        if (p.vy < 1) p.vy = 0;
      } else if (hit.kind === 'static' || hit.kind === 'veh' || hit.kind === 'human') {
        const nx = hit.kind === 'static' ? hit.nx : -p.vx / sp,
          nz = hit.kind === 'static' ? hit.nz : -p.vz / sp;
        const dn = p.vx * nx + p.vz * nz;
        p.vx = (p.vx - 1.6 * dn * nx) * 0.5;
        p.vz = (p.vz - 1.6 * dn * nz) * 0.5;
      }
      p.mesh.rotation.x += dt * 8;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    p.mesh.position.set(p.x, p.y, p.z);
    if (p.y < 0.05 && p.kind === 'rocket') boom = true;
    if (boom) {
      explode(g, p.x, Math.max(0.2, p.y), p.z, p.kind === 'rocket' ? 13 : 11, p.kind === 'rocket' ? 260 : 220, p.by);
      g.scene.remove(p.mesh);
      g.projs.splice(i, 1);
    }
  }
}

// ---------------- damage ----------------
export function hurtHuman(g: Game, h: Human, dmg: number, by: string, dx: number, dz: number, head = false) {
  if (!h.alive) return;
  if (h === g.player && g.mode !== 'play') return;
  if (h.armor > 0) {
    const a = Math.min(h.armor, dmg * 0.7);
    h.armor -= a;
    dmg -= a;
  }
  h.hp -= dmg;
  h.lastDamager = by;
  if (h === g.player) {
    g.shake = Math.max(g.shake, 0.35);
    g.hurt = 1;
    sound.hit(1);
    if (h.hp <= 0) killHuman(g, h, by, dx, dz);
    return;
  }
  sound.hit(0.5);
  if (by === 'player') {
    if (h.kind === 'cop') crime(g, 'copHit', h.x, h.z);
    else if (h.kind === 'ped') crime(g, 'assault', h.x, h.z);
  }
  if (h.hp > 0) {
    h.stun = 0.25;
    if (h.kind === 'ped') {
      if (h.state !== 'fight') {
        if (by === 'player' && Math.random() < 0.18 && !h.weapon) {
          h.state = 'fight';
          h.timer = 14;
        } else {
          h.state = 'flee';
          h.timer = 9;
        }
      }
      h.threat = g.player;
    } else if (h.kind === 'cop' || h.kind === 'enemy') {
      h.state = 'attack';
      h.threat = g.player;
    }
  } else killHuman(g, h, by, dx, dz, head);
}

export function killHuman(g: Game, h: Human, by: string, dx: number, dz: number, head = false) {
  if (!h.alive) return;
  h.alive = false;
  h.hp = 0;
  h.state = 'down';
  h.dead = 0;
  h.aiming = false;
  const sp = Math.hypot(dx, dz) || 1;
  if (!h.airborne) {
    h.vx = (dx / sp) * 2.6;
    h.vz = (dz / sp) * 2.6;
  }
  if (h.veh) {
    const v = h.veh;
    if (v.driver === h) v.driver = null;
    if (v.passenger === h) v.passenger = null;
    h.veh = null;
    h.x = v.wx(h.seat === 'driver' ? 2.1 : -2.1, 0);
    h.z = v.wz(h.seat === 'driver' ? 2.1 : -2.1, 0);
    h.y = 0;
    if (v.cat === 'car') v.mode = 'idle';
    if (g.pveh === v) g.pveh = null;
  }
  g.fx.blood(h.x, h.y + 1, h.z, dx / sp, dz / sp, 14);
  if (h === g.player) {
    g.playerDied(false);
    return;
  }
  if (by === 'player') {
    g.kills++;
    g.addScore(h.kind === 'cop' ? 150 : h.kind === 'enemy' ? 60 : 25);
    if (head) g.addScore(30);
    if (h.kind === 'cop') crime(g, 'copKill', h.x, h.z);
    else if ((h.kind === 'ped' || h.kind === 'npc') && !h.tag) crime(g, 'murder', h.x, h.z);
  }
  if (!h.noLoot) {
    if (h.kind === 'ped') {
      if (Math.random() < 0.7) dropCash(g, h.x, h.z, Math.floor(rand(8, 90)));
    } else if (h.kind === 'cop') {
      dropCash(g, h.x, h.z, Math.floor(rand(40, 160)));
      if (h.weapon && Math.random() < 0.5) addPickup(g, h.x + 0.5, h.z, 'weapon', 20, h.weapon);
    } else if (h.kind === 'enemy') {
      dropCash(g, h.x, h.z, Math.floor(rand(30, 200)));
      if (h.weapon && h.weapon !== 'fists' && Math.random() < 0.5) addPickup(g, h.x + 0.5, h.z, 'weapon', 30, h.weapon);
    }
  }
  g.missions.onKill(h);
}

export function ragdoll(h: Human, vx: number, vy: number, vz: number, stun = 2.2) {
  h.vx = vx;
  h.vy = vy;
  h.vz = vz;
  h.airborne = true;
  h.stun = stun;
  if (h.alive) {
    h.state = 'ragdoll';
    h.aiming = false;
  }
}

export function hurtVehicle(g: Game, v: Vehicle, dmg: number, by: string) {
  if (v.wreck) return;
  v.hp -= dmg;
  v.lastDamager = by;
  if (v.hp <= 0 && v.burning <= 0 && !v.exploded) {
    v.burning = 0.01;
    v.burnT = rand(2.2, 4);
    if (v === g.pveh) g.toast('Vehicle on fire — bail out!', '#ff9a40');
  }
}

export function explodeVehicle(g: Game, v: Vehicle, by = 'enemy') {
  if (v.exploded) return;
  v.exploded = true;
  v.wreck = true;
  v.hp = -1;
  v.burning = 0.01;
  v.vy = 7;
  v.yawRate = rand(-2, 2);
  v.roll = rand(-0.2, 0.2);
  v.mode = 'idle';
  v.sirenOn = false;
  const cx = v.x,
    cz = v.z;
  for (const o of [v.driver, v.passenger]) {
    if (!o) continue;
    o.veh = null;
    if (o === g.player) {
      g.pveh = null;
      o.x = cx + 1;
      o.z = cz + 1;
      o.y = 0;
      hurtHuman(g, o, 85, by, 1, 0);
    } else {
      o.x = cx;
      o.z = cz;
      o.y = 0;
      o.hp = 0;
      killHuman(g, o, by === 'player' ? 'player' : 'enemy', 0.5, 0.5);
    }
  }
  v.driver = null;
  v.passenger = null;
  if (by === 'player') {
    g.vehiclesDestroyed++;
    g.addScore(75);
  }
  explode(g, cx, v.y + 0.6, cz, 9, 160, by, v);
  g.missions.onVehicleDestroyed(v);
}

export function explode(g: Game, x: number, y: number, z: number, radius: number, dmg: number, by: string, skip?: Vehicle) {
  const sc = radius / 9;
  g.fx.explosion(x, y, z, sc);
  const dc = Math.hypot(x - g.camera.position.x, z - g.camera.position.z);
  sound.boom(clamp(1 - dc / 350, 0.15, 1));
  g.shake = Math.max(g.shake, clamp(1.3 - dc / 120, 0.1, 1.2));
  g.events.push({ x, z, t: g.elapsed, r: 120 });
  if (by === 'player') crime(g, 'explosion', x, z);
  for (const h of g.humans.slice()) {
    if (h.veh) continue;
    const d = Math.hypot(h.x - x, h.z - z);
    if (d < radius) {
      const f = 1 - d / radius;
      const dx = (h.x - x) / (d || 1),
        dz = (h.z - z) / (d || 1);
      if (h.alive) {
        hurtHuman(g, h, dmg * f * 1.1, by, dx, dz);
        if (h.alive) ragdoll(h, dx * 9 * f + dx, 5 + 6 * f, dz * 9 * f + dz, 2.5);
        else {
          h.airborne = true;
          h.vy = 5 + 6 * f;
          h.vx = dx * 9 * f;
          h.vz = dz * 9 * f;
        }
      } else if (d < radius * 0.7) {
        h.airborne = true;
        h.vy = 4 * f;
        h.vx = dx * 6 * f;
        h.vz = dz * 6 * f;
      }
    }
  }
  for (const v of g.vehicles.slice()) {
    if (v === skip) continue;
    const d = Math.hypot(v.x - x, v.z - z);
    if (d < radius * 1.2) {
      const f = 1 - d / (radius * 1.2);
      if (!v.wreck) {
        hurtVehicle(g, v, dmg * f * 3.4, by);
        if (v.hp <= 0 && !v.exploded && v.burning > 0 && f > 0.6) explodeVehicle(g, v, by);
      }
      if (v.cat === 'car') {
        const dx = (v.x - x) / (d || 1),
          dz = (v.z - z) / (d || 1);
        v.vx += dx * 10 * f;
        v.vz += dz * 10 * f;
        v.vy = Math.max(v.vy, 3.5 * f);
        v.yawRate += rand(-1.5, 1.5) * f;
      }
    }
  }
}

// ---------------- collision ----------------
const PN = { nx: 0, nz: 0, pen: 0 };
export function pushOut(c: Col, x: number, z: number, r: number): typeof PN | null {
  if (c.kind === 1) {
    const dx = x - c.x,
      dz = z - c.z;
    const d = Math.hypot(dx, dz);
    if (d >= c.r + r) return null;
    PN.nx = d > 1e-4 ? dx / d : 1;
    PN.nz = d > 1e-4 ? dz / d : 0;
    PN.pen = c.r + r - d;
    return PN;
  }
  const dx = x - c.x,
    dz = z - c.z;
  const lx = dx * c.c + dz * c.s,
    lz = -dx * c.s + dz * c.c;
  const qx = clamp(lx, -c.hx, c.hx),
    qz = clamp(lz, -c.hz, c.hz);
  const ex = lx - qx,
    ez = lz - qz;
  const d2 = ex * ex + ez * ez;
  if (d2 >= r * r) return null;
  let nlx: number, nlz: number;
  if (d2 > 1e-8) {
    const d = Math.sqrt(d2);
    nlx = ex / d;
    nlz = ez / d;
    PN.pen = r - d;
  } else {
    const px = c.hx - Math.abs(lx),
      pz = c.hz - Math.abs(lz);
    if (px < pz) {
      nlx = Math.sign(lx) || 1;
      nlz = 0;
      PN.pen = px + r;
    } else {
      nlx = 0;
      nlz = Math.sign(lz) || 1;
      PN.pen = pz + r;
    }
  }
  PN.nx = nlx * c.c - nlz * c.s;
  PN.nz = nlx * c.s + nlz * c.c;
  return PN;
}

const tmpCols: Col[] = [];
const B = 884;

function hitFx(g: Game, v: Vehicle, x: number, z: number, impact: number) {
  if (impact < 3) return;
  g.fx.spark(x, v.y + 0.6, z, 0, 0, Math.min(10, impact));
  if (impact > 6) g.fx.dust(x, 0.5, z, 3, 1.4);
  const dc = Math.hypot(v.x - g.camera.position.x, v.z - g.camera.position.z);
  if (v.crashT <= 0) {
    sound.crash(impact * clamp(1 - dc / 150, 0, 1));
    v.crashT = 0.15;
  }
  if (v === g.pveh) g.shake = Math.max(g.shake, clamp(impact / 22, 0.05, 0.9));
}

export function collideAll(g: Game, dt: number) {
  const fx = g.fx2,
    fz = g.fz2;
  const near: Vehicle[] = [];
  for (const v of g.vehicles) {
    v.crashT -= dt;
    if (Math.abs(v.x - fx) > 300 || Math.abs(v.z - fz) > 300) continue;
    near.push(v);
    // integrate position
    if (v.cat === 'car' || v.cat === 'heli' || v.cat === 'plane') {
      if (v.wreck && v.cat === 'car') {
        v.vy -= 22 * dt;
        v.y += v.vy * dt;
        if (v.y <= 0) {
          v.y = 0;
          v.vy = v.vy < -3 ? -v.vy * 0.3 : 0;
          v.vx *= Math.exp(-1.5 * dt);
          v.vz *= Math.exp(-1.5 * dt);
        }
        v.heading += v.yawRate * dt;
        v.yawRate *= Math.exp(-1 * dt);
        v.roll *= Math.exp(-2 * dt);
      } else if (v.cat === 'car' && v.y > 0) {
        v.vy -= 22 * dt;
        v.y = Math.max(0, v.y + v.vy * dt);
        if (v.y === 0) v.vy = 0;
      }
      v.x += v.vx * dt;
      v.z += v.vz * dt;
      if (v.cat === 'car' && v.vf !== undefined && !v.wreck) {
        v.vf = v.vx * Math.sin(v.heading) + v.vz * Math.cos(v.heading);
      }
    }
    // boundaries
    if (Math.abs(v.x) > B) {
      v.x = Math.sign(v.x) * B;
      v.vx *= -0.3;
    }
    if (Math.abs(v.z) > B) {
      v.z = Math.sign(v.z) * B;
      v.vz *= -0.3;
    }
    // vs static
    if (v.cat === 'car') {
      for (const off of v.circles) {
        const cx = v.wx(0, off),
          cz = v.wz(0, off);
        g.world.query(cx, cz, v.radius + 1.5, tmpCols);
        for (const c of tmpCols) {
          if (c.h < 0.4) continue;
          const pn = pushOut(c, cx, cz, v.radius);
          if (!pn) continue;
          const nx = pn.nx,
            nz = pn.nz,
            pen = pn.pen;
          v.x += nx * pen;
          v.z += nz * pn.pen;
          const vn = v.vx * nx + v.vz * nz;
          if (vn < 0) {
            const impact = -vn;
            v.vx -= (1.2 * vn) * nx;
            v.vz -= (1.2 * vn) * nz;
            v.vx *= 0.99;
            v.vz *= 0.99;
            v.yawRate += clamp(vn * off * 0.05 * (nx * Math.cos(v.heading) - nz * Math.sin(v.heading)), -1.2, 1.2);
            if (impact > 2.5) {
              hurtVehicle(g, v, Math.pow(impact - 2, 1.45) * 14, v === g.pveh ? 'crash' : 'crash');
              hitFx(g, v, cx - nx * v.radius, cz - nz * v.radius, impact);
            }
          }
        }
      }
    } else {
      // aircraft vs static
      g.world.query(v.x, v.z, v.radius + 1, tmpCols);
      for (const c of tmpCols) {
        if (c.h < 1) continue;
        const pn = pushOut(c, v.x, v.z, v.radius);
        if (!pn || v.y > c.h + 0.5) continue;
        const sp = v.speed;
        v.x += pn.nx * pn.pen;
        v.z += pn.nz * pn.pen;
        if (sp > 5 || v.y > 2) {
          hurtVehicle(g, v, 200 + sp * 25, v.driver === g.player ? 'crash' : 'crash');
          v.vx = pn.nx * 6;
          v.vz = pn.nz * 6;
          v.spd *= 0.3;
          g.fx.spark(v.x, v.y + 1, v.z, pn.nx, pn.nz, 12);
          sound.crash(20);
          if (v === g.pveh) g.shake = 1;
        }
      }
      // ground crash
      if (v.y <= 0.05 && v.vy < -9 && !v.wreck) {
        hurtVehicle(g, v, 400 + -v.vy * 40, 'crash');
        v.vy = 0;
        g.shake = Math.max(g.shake, v === g.pveh ? 1 : 0.3);
      }
      if (v.y <= 0 && v.cat === 'heli') v.y = 0;
      if (v.y <= 0 && v.cat === 'plane') {
        v.y = 0;
        if (v.vy < 0) v.vy = 0;
      }
    }
  }
  // vehicle vs vehicle
  for (let i = 0; i < near.length; i++) {
    const a = near[i];
    if (a.cat !== 'car') continue;
    for (let j = i + 1; j < near.length; j++) {
      const b = near[j];
      if (b.cat !== 'car') continue;
      const ddx = b.x - a.x,
        ddz = b.z - a.z;
      const rr = (a.spec.len + b.spec.len) / 2 + 0.5;
      if (Math.abs(ddx) > rr || Math.abs(ddz) > rr) continue;
      let best = 0,
        bnx = 0,
        bnz = 0,
        bax = 0,
        baz = 0,
        ao = 0,
        bo = 0;
      for (const oa of a.circles) {
        const ax = a.wx(0, oa),
          az = a.wz(0, oa);
        for (const ob of b.circles) {
          const bx = b.wx(0, ob),
            bz = b.wz(0, ob);
          const dx = ax - bx,
            dz = az - bz;
          const d = Math.hypot(dx, dz);
          const pen = a.radius + b.radius - d;
          if (pen > best) {
            best = pen;
            bnx = d > 1e-4 ? dx / d : 1;
            bnz = d > 1e-4 ? dz / d : 0;
            bax = (ax + bx) / 2;
            baz = (az + bz) / 2;
            ao = oa;
            bo = ob;
          }
        }
      }
      if (best <= 0) continue;
      const ma = a.spec.mass,
        mb = b.spec.mass;
      a.x += bnx * best * (mb / (ma + mb));
      a.z += bnz * best * (mb / (ma + mb));
      b.x -= bnx * best * (ma / (ma + mb));
      b.z -= bnz * best * (ma / (ma + mb));
      const vr = (a.vx - b.vx) * bnx + (a.vz - b.vz) * bnz;
      if (vr < 0) {
        const jn = (-(1.3) * vr) / (1 / ma + 1 / mb);
        a.vx += (jn / ma) * bnx;
        a.vz += (jn / ma) * bnz;
        b.vx -= (jn / mb) * bnx;
        b.vz -= (jn / mb) * bnz;
        const impact = -vr;
        a.yawRate += clamp(impact * ao * 0.03 * (mb / (ma + mb)) * (bnx * Math.cos(a.heading) - bnz * Math.sin(a.heading)), -1.5, 1.5);
        b.yawRate -= clamp(impact * bo * 0.03 * (ma / (ma + mb)) * (bnx * Math.cos(b.heading) - bnz * Math.sin(b.heading)), -1.5, 1.5);
        if (impact > 2.2) {
          const dmgBase = Math.pow(impact - 1.5, 1.4) * 11;
          hurtVehicle(g, a, dmgBase * (mb / (ma + mb)) * 2, b === g.pveh ? 'player' : 'crash');
          hurtVehicle(g, b, dmgBase * (ma / (ma + mb)) * 2, a === g.pveh ? 'player' : 'crash');
          hitFx(g, a, bax, baz, impact);
          if (a === g.pveh || b === g.pveh) {
            const o = a === g.pveh ? b : a;
            if (o.driver && o.cat === 'car' && o.mode === 'lane') {
              o.aggro = Math.random() < 0.3 ? 8 : 0;
              o.mode = 'flee';
            }
            if (impact > 8 && o.driver && o.driver.kind === 'ped') g.events.push({ x: bax, z: baz, t: g.elapsed, r: 40 });
            if (o.driver && o.driver.kind === 'cop') g.heat += 0;
          }
        }
      }
    }
  }
  // vehicles vs humans
  for (const v of near) {
    if (v.cat === 'plane' && v.y > 1) continue;
    if (v.cat === 'heli' && v.y > 2.5) continue;
    const sp = v.speed;
    const c = Math.cos(v.heading),
      s = Math.sin(v.heading);
    const hx = (v.cat === 'car' ? v.spec.wid : 2.2) / 2 + 0.3,
      hz = (v.cat === 'car' ? v.spec.len : v.spec.len * 0.6) / 2 + 0.3;
    for (const h of g.humans) {
      if (h.veh || h.keep && h !== g.player && false) continue;
      const dx = h.x - v.x,
        dz = h.z - v.z;
      if (Math.abs(dx) > hz + 1 || Math.abs(dz) > hz + 1) continue;
      const lx = dx * c - dz * s,
        lz = dx * s + dz * c;
      if (Math.abs(lx) > hx || Math.abs(lz) > hz) continue;
      if (h.y > v.y + 2) continue;
      if (sp > 2.8 && v.cat === 'car') {
        if (h.hitCd && h.hitCd > 0) continue;
        h.hitCd = 0.6;
        const dmg = clamp(sp * 9, 15, 160);
        const nx = v.vx / (sp || 1),
          nz = v.vz / (sp || 1);
        const by = v.driver === g.player ? 'player' : v.driver && v.driver.kind === 'cop' ? 'cop' : 'npc';
        if (h.alive) {
          h.hp -= 0; // handled by hurtHuman
          hurtHuman(g, h, dmg, by, nx, nz);
          ragdoll(h, v.vx * 0.85 + rand(-1, 1), 3 + sp * 0.18, v.vz * 0.85 + rand(-1, 1), 2.4);
          if (!h.alive) {
            h.airborne = true;
            h.vy = 3 + sp * 0.18;
            h.vx = v.vx * 0.85;
            h.vz = v.vz * 0.85;
          }
        } else {
          h.airborne = true;
          h.vy = 2 + sp * 0.1;
          h.vx = v.vx * 0.5;
          h.vz = v.vz * 0.5;
        }
        g.fx.blood(h.x, 1, h.z, nx, nz, 6);
        sound.crash(6);
        if (v === g.pveh) {
          g.shake = Math.max(g.shake, 0.25);
          v.vx *= 0.97;
          v.vz *= 0.97;
        }
        if (h === g.player) g.hurt = 1;
      } else {
        // push out of body
        const px = hx - Math.abs(lx),
          pz = hz - Math.abs(lz);
        if (px < pz) {
          const sgn = Math.sign(lx) || 1;
          h.x += sgn * c * px;
          h.z += -sgn * s * px;
        } else {
          const sgn = Math.sign(lz) || 1;
          h.x += sgn * s * pz;
          h.z += sgn * c * pz;
        }
      }
    }
  }
  // humans vs static / bounds
  for (const h of g.humans) {
    if (h.veh) continue;
    if (h.hitCd && h.hitCd > 0) h.hitCd -= dt;
    if (Math.abs(h.x - fx) > 260 || Math.abs(h.z - fz) > 260) continue;
    g.world.query(h.x, h.z, 1.2, tmpCols);
    for (const c of tmpCols) {
      if (c.h < 0.6 || h.y > c.h) continue;
      const pn = pushOut(c, h.x, h.z, 0.4);
      if (pn) {
        h.x += pn.nx * pn.pen;
        h.z += pn.nz * pn.pen;
        const vn = h.vx * pn.nx + h.vz * pn.nz;
        if (vn < 0) {
          h.vx -= vn * pn.nx * (h.airborne ? 1.4 : 1);
          h.vz -= vn * pn.nz * (h.airborne ? 1.4 : 1);
        }
      }
    }
    h.x = clamp(h.x, -B, B);
    h.z = clamp(h.z, -B, B);
  }
}
void VehicleCls;
void angDiff;
