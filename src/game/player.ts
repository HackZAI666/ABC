import type { Game } from './Game';
import type { Human, Vehicle } from './actors';
import { WEAPONS, WHEEL } from './weapons';
import type { WId } from './weapons';
import { input } from './input';
import { sound } from './audio';
import { clamp, damp, angDiff, rand } from './util';
import { raycast, fireWeapon, hurtHuman, ragdoll } from './combat';
import { crime } from './ai';

export function giveWeapon(g: Game, id: WId, ammo: number) {
  const ws = g.weapons[id];
  const w = WEAPONS[id];
  ws.have = true;
  if (id === 'fists') return;
  ws.reserve = Math.min(w.maxAmmo, ws.reserve + ammo);
  if (ws.mag === 0 && ws.reserve > 0) {
    const n = Math.min(w.mag, ws.reserve);
    ws.mag = n;
    ws.reserve -= n;
  }
}

export function switchWeapon(g: Game, id: WId) {
  if (!g.weapons[id].have || g.curW === id) return;
  g.curW = id;
  g.reloading = false;
  sound.ui();
}

function startReload(g: Game) {
  const w = WEAPONS[g.curW];
  const ws = g.weapons[g.curW];
  if (g.reloading || w.mag === 0 || ws.mag >= w.mag || ws.reserve <= 0) return;
  g.reloading = true;
  g.reloadT = w.reload;
  if (w.reload > 0) sound.reload();
}

export function enterExit(g: Game) {
  const p = g.player;
  if (g.pveh) {
    const v = g.pveh;
    if (v.cat === 'car' && v.speed > 14) {
      g.toast('Slow down first', '#ffaa55');
      return;
    }
    if (v.cat !== 'car' && (v.y > 2.5 || (v.cat === 'plane' && v.spd > 18) || (v.cat === 'heli' && v.speed > 8))) {
      g.toast('Land first', '#ffaa55');
      return;
    }
    // choose exit side
    for (const side of [1, -1, 2.6, -2.6]) {
      const ex = v.wx(side * ((v.cat === 'car' ? v.spec.wid : 2.2) / 2 + 0.9), 0),
        ez = v.wz(side * ((v.cat === 'car' ? v.spec.wid : 2.2) / 2 + 0.9), 0);
      if (g.world.query(ex, ez, 0.6, []).every((c) => c.h < 0.5 || Math.hypot(c.x - ex, c.z - ez) > 2) || side === -2.6) {
        p.x = ex;
        p.z = ez;
        break;
      }
    }
    p.y = 0;
    p.veh = null;
    v.driver = null;
    g.pveh = null;
    v.mode = 'parked';
    v.throttleIn = 0;
    p.state = 'walk';
    p.vx = p.vz = 0;
    g.camYaw = v.heading;
    g.camOff = 0;
    sound.ui();
    g.missions.onExitVehicle(v);
    return;
  }
  const v = g.nearestVehicle(p.x, p.z, 3.6, (q) => !q.wreck && q.hp > -1);
  if (!v) return;
  if (v.cat !== 'car') {
    // aircraft: must be close to body
    if (Math.hypot(v.x - p.x, v.z - p.z) > 5.5 || v.y > 1) return;
  }
  if (v.driver && v.driver !== p) {
    const d = v.driver;
    v.driver = null;
    d.veh = null;
    d.x = v.wx(2.4, 0);
    d.z = v.wz(2.4, 0);
    d.y = 0;
    d.state = d.kind === 'cop' || d.kind === 'enemy' ? 'attack' : 'flee';
    d.threat = p;
    d.timer = 12;
    ragdoll(d, 1, 2, 1, 1.4);
    d.state = d.kind === 'ped' ? 'flee' : 'attack';
    crime(g, d.kind === 'cop' ? 'copHit' : 'carjack', p.x, p.z);
    if (d.kind === 'ped') g.toast('Carjacked!', '#ffaa55');
  } else if (!v.owned && !v.mission && v.tag !== 'starter' && v.tag !== 'spot') crime(g, 'carjack', p.x, p.z);
  g.seat(p, v, 'driver');
  g.pveh = v;
  v.mode = 'player';
  v.sirenOn = v.sirenOn && v.type === 'police' && false;
  if (v.cat === 'car') {
    v.cruise = 1;
  }
  g.camOff = 0;
  g.camYaw = v.heading;
  sound.ui();
  g.missions.onEnterVehicle(v);
}

function findLock(g: Game, range: number): Human | null {
  const cam = g.camera;
  const fwd = cam.getWorldDirection(g.tmpV);
  const fx = fwd.x,
    fz = fwd.z;
  const fl = Math.hypot(fx, fz) || 1;
  let best: Human | null = null,
    bs = 1e9;
  const p = g.player;
  for (const h of g.humans) {
    if (h === p || !h.alive || h.veh) continue;
    const dx = h.x - p.x,
      dz = h.z - p.z;
    const d = Math.hypot(dx, dz);
    if (d > range || d < 0.8) continue;
    const ang = Math.acos(clamp((dx * fx + dz * fz) / (d * fl), -1, 1));
    if (ang > 0.55) continue;
    const prio = h.kind === 'enemy' || h.kind === 'cop' ? -0.25 : 0;
    const score = ang + d * 0.008 + prio;
    if (score < bs) {
      bs = score;
      best = h;
    }
  }
  return best;
}

function toScreen(g: Game, x: number, y: number, z: number) {
  const v = g.tmpV.set(x, y, z).project(g.camera);
  if (v.z > 1) return null;
  return { x: (v.x + 1) / 2, y: (1 - v.y) / 2 };
}

function doFire(g: Game, p: Human, v: Vehicle | null, dt: number) {
  const w = WEAPONS[g.curW];
  const ws = g.weapons[g.curW];
  const fire = input.fire;
  const aim = input.aim;
  p.fireCd -= dt;
  if (g.reloading) {
    g.reloadT -= dt;
    if (g.reloadT <= 0) {
      g.reloading = false;
      const n = Math.min(w.mag - ws.mag, ws.reserve);
      ws.mag += n;
      ws.reserve -= n;
    }
  }
  if (!fire) g.fireLatch = false;
  if (w.id === 'fists') {
    if (fire && !v && p.fireCd <= 0 && !g.fireLatch) {
      g.fireLatch = true;
      p.fireCd = w.rate;
      p.punchT = 0.3;
      sound.hit(0.7);
      const fx = Math.sin(p.heading),
        fz = Math.cos(p.heading);
      for (const h of g.humans) {
        if (h === p || h.veh || !h.alive) continue;
        const dx = h.x - p.x,
          dz = h.z - p.z;
        const d = Math.hypot(dx, dz);
        if (d < 1.9 && (dx * fx + dz * fz) / (d || 1) > 0.3) {
          hurtHuman(g, h, 16, 'player', fx, fz);
          if (h.alive) ragdoll(h, fx * 2.5, 1.5, fz * 2.5, 1.1);
          g.fx.blood(h.x, 1.2, h.z, fx, fz, 4);
          g.shake = Math.max(g.shake, 0.12);
          break;
        }
      }
    }
    return;
  }
  if (!fire && ws.mag === 0 && ws.reserve > 0 && !g.reloading && w.reload === 0) {
    const n = Math.min(w.mag, ws.reserve);
    ws.mag = n;
    ws.reserve -= n;
  }
  if (input.hit('KeyR') || input.hit('ReloadBtn')) startReload(g);
  const ready = fire && p.fireCd <= 0 && !g.reloading && (w.auto || !g.fireLatch);
  if (!ready) return;
  if (ws.mag <= 0) {
    if (ws.reserve > 0) startReload(g);
    else if (!g.fireLatch) {
      g.fireLatch = true;
      sound.ui();
      g.toast('Out of ammo', '#ff8a8a');
    }
    return;
  }
  g.fireLatch = true;
  ws.mag--;
  p.fireCd = w.rate;
  // aim origin & direction
  const cam = g.camera;
  const cd = cam.getWorldDirection(g.tmpV);
  const cdx = cd.x,
    cdy = cd.y,
    cdz = cd.z;
  const hit = raycast(g, cam.position.x, cam.position.y, cam.position.z, cdx, cdy, cdz, 140, p, v);
  let ax = cam.position.x + cdx * hit.t,
    ay = cam.position.y + cdy * hit.t,
    az = cam.position.z + cdz * hit.t;
  if (hit.kind === 'none') {
    ax = cam.position.x + cdx * 70;
    ay = cam.position.y + cdy * 70;
    az = cam.position.z + cdz * 70;
  }
  let spreadMul = aim ? 1 : 2.4;
  if (g.lockTarget && g.lockTarget.alive && aim) {
    const t = g.lockTarget;
    ax = t.x;
    ay = t.y + 1.2;
    az = t.z;
    spreadMul = 0.9;
  }
  const ox = v ? v.wx(v.spec.wid * 0.2, 0.6) : p.x + Math.sin(p.heading) * 0.55 + Math.cos(p.heading) * 0.0,
    oy = v ? v.y + 1.3 : p.y + 1.4,
    oz = v ? v.wz(v.spec.wid * 0.2, 0.6) : p.z + Math.cos(p.heading) * 0.55;
  if (Math.hypot(p.vx, p.vz) > 3) spreadMul *= 1.5;
  if (v) spreadMul *= 2;
  fireWeapon(g, p, g.curW, ox, oy, oz, ax - ox, ay - oy, az - oz, spreadMul + g.recoil * 0.6, 'player');
  p.aimPitch = -Math.asin(clamp((ay - oy) / (Math.hypot(ax - ox, ay - oy, az - oz) || 1), -1, 1));
  // camera kick
  g.camPitch = clamp(g.camPitch - w.kick * 0.5, -0.9, 1);
  if (ws.mag === 0 && ws.reserve > 0 && w.reload > 0) startReload(g);
}

export function updatePlayer(g: Game, dt: number) {
  const p = g.player;
  g.hurt = Math.max(0, g.hurt - dt * 1.4);
  g.recoil = Math.max(0, g.recoil - dt * 2.5);
  g.hint = '';
  if (!p.alive) return;
  const v = g.pveh;

  // ---- weapon selection (wheel) ----
  const owned = WHEEL.filter((w) => g.weapons[w].have);
  if (!v || v.cat === 'car') {
    if (input.wheel !== 0 && owned.length > 1) {
      if (!g.wheelOpen) {
        g.wheelOpen = true;
        g.wheelIndex = WHEEL.indexOf(g.curW);
      }
      const dir = input.wheel > 0 ? 1 : -1;
      let i = g.wheelIndex;
      for (let k = 0; k < 8; k++) {
        i = (i + dir + 8) % 8;
        if (g.weapons[WHEEL[i]].have) break;
      }
      g.wheelIndex = i;
      g.wheelIdle = 0;
      sound.ui();
    }
    for (let k = 0; k < 8; k++) if (input.hit('Digit' + (k + 1)) && g.weapons[WHEEL[k]].have) switchWeapon(g, WHEEL[k]);
    if (input.hit('WeaponBtn') && owned.length > 1) {
      const i = owned.indexOf(g.curW);
      switchWeapon(g, owned[(i + 1) % owned.length]);
    }
    if (g.wheelOpen) {
      g.wheelIdle += dt;
      if (g.wheelIdle > 0.9 || input.hit('MouseLeft')) {
        g.wheelOpen = false;
        switchWeapon(g, WHEEL[g.wheelIndex]);
        input.left = false;
        g.fireLatch = true;
      }
    }
  }
  if (input.hit('KeyF') || input.hit('Enter') || input.hit('EnterBtn')) enterExit(g);

  g.lock2d = null;
  g.playerAiming = false;
  const camF = g.camYaw;

  if (!g.pveh) {
    // ---------------- ON FOOT ----------------
    const w = WEAPONS[g.curW];
    const aim = input.aim && w.id !== 'fists';
    const firing = input.fire && w.id !== 'fists' && !g.wheelOpen;
    g.playerAiming = aim;
    const ax = input.axisX,
      ay = input.axisY;
    const fwdx = Math.sin(camF),
      fwdz = Math.cos(camF);
    const rx = -Math.cos(camF),
      rz = Math.sin(camF);
    let mx = fwdx * ay + rx * ax,
      mz = fwdz * ay + rz * ax;
    const ml = Math.hypot(mx, mz);
    if (ml > 1) {
      mx /= ml;
      mz /= ml;
    }
    const sprint = input.down('ShiftLeft') || input.down('ShiftRight') || input.down('SprintBtn');
    const base = aim || firing ? 3.4 : sprint ? 8 : 5.2;
    const sp = base * (input.touchMode ? Math.min(1, ml) : 1);
    p.vx = damp(p.vx, mx * sp, 11, dt);
    p.vz = damp(p.vz, mz * sp, 11, dt);
    p.sprint = sprint;
    if (!p.airborne && input.hit('Space') && !aim) {
      p.vy = 7.2;
      p.airborne = true;
    }
    if (input.hit('JumpBtn') && !p.airborne) {
      p.vy = 7.2;
      p.airborne = true;
    }
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    p.vy -= 22 * dt;
    p.y += p.vy * dt;
    if (p.y <= 0) {
      p.y = 0;
      p.vy = 0;
      p.airborne = false;
    }
    const spd = Math.hypot(p.vx, p.vz);
    p.walk += spd * dt * 2.3;
    p.lying = damp(p.lying, 0, 8, dt);
    if (aim || firing || g.lastShotT > 0) {
      p.heading += angDiff(p.heading, camF) * Math.min(1, 16 * dt);
    } else if (spd > 0.6) {
      p.heading += angDiff(p.heading, Math.atan2(p.vx, p.vz)) * Math.min(1, 12 * dt);
    }
    p.aiming = aim || firing;
    p.weapon = g.curW === 'fists' ? null : g.curW;
    if (!p.aiming) p.aimPitch = 0;
    if (aim) {
      if (!g.lockTarget || !g.lockTarget.alive || Math.hypot(g.lockTarget.x - p.x, g.lockTarget.z - p.z) > (w.range > 100 ? 90 : 55)) g.lockTarget = findLock(g, w.range > 100 ? 90 : 50);
      if (g.lockTarget) {
        const s = toScreen(g, g.lockTarget.x, g.lockTarget.y + 1.1, g.lockTarget.z);
        if (s) g.lock2d = s;
      }
    } else g.lockTarget = null;
    doFire(g, p, null, dt);
    if (g.lastShotT > 0) g.lastShotT -= dt;
    if (input.fire && w.id !== 'fists') g.lastShotT = 0.6;
    // hints
    const nv = g.nearestVehicle(p.x, p.z, 3.6, (q) => !q.wreck);
    if (nv) g.hint = (nv.driver ? 'Hold [F] — hijack ' : 'Press [F] — enter ') + nv.spec.name;
    // footsteps
    if (spd > 1 && !p.airborne) {
      g.stepT -= dt * spd;
      if (g.stepT <= 0) {
        g.stepT = 2.2;
        sound.step();
        if (sprint) g.fx.dust(p.x, 0.1, p.z, 1, 0.5, 0.75);
      }
    }
  } else {
    // ---------------- IN VEHICLE ----------------
    const vv = g.pveh!;
    p.aiming = false;
    p.weapon = null;
    p.lying = 0;
    g.lockTarget = null;
    if (vv.cat === 'car') {
      const thr = input.axisY;
      const str = -input.axisX;
      const hand = input.down('Space') || input.down('BrakeBtn');
      vv.throttleIn = thr;
      vv.stepCar(dt, thr, str, false, hand);
      if (input.hit('KeyH') || input.hit('HornBtn')) {
        sound.horn();
        for (const o of g.vehicles) if (o !== vv && o.cat === 'car' && o.driver && o.mode === 'lane' && Math.hypot(o.x - vv.x, o.z - vv.z) < 25) o.blocked = 0;
      }
      // skid fx
      const sl = Math.abs(vv.vx * Math.cos(vv.heading) - vv.vz * Math.sin(vv.heading));
      if (sl > 3.5 && vv.speed > 6) {
        g.fx.dust(vv.wx(0.9, -1.4), 0.2, vv.wz(0.9, -1.4), 1, 0.9, 0.6);
        g.fx.dust(vv.wx(-0.9, -1.4), 0.2, vv.wz(-0.9, -1.4), 1, 0.9, 0.6);
      }
      // drive-by
      g.playerAiming = false;
      const w = WEAPONS[g.curW];
      if ((g.curW === 'pistol' || g.curW === 'smg') && input.fire) doFire(g, p, vv, dt);
      else if (w.id !== 'fists') p.fireCd -= dt;
      // speed warnings
      g.hint = vv.hp < vv.maxHp * 0.3 ? 'Vehicle critical — bail out [F]' : '';
    } else if (vv.cat === 'plane') {
      const rud = (input.down('KeyE') ? 1 : 0) - (input.down('KeyQ') ? 1 : 0);
      const tIn = (input.down('ShiftLeft') || input.down('UpBtn') ? 1 : 0) - (input.down('ControlLeft') || input.down('DownBtn') ? 1 : 0);
      vv.stepPlane(dt, -input.axisY, input.axisX, rud, tIn);
      g.hint = vv.y < 1 ? 'Shift: throttle up · S: pull up at speed · Ctrl: throttle down' : '';
      if (input.down('Space')) vv.spd = Math.max(0, vv.spd - 15 * dt);
    } else {
      const sIn = (input.down('KeyE') ? 1 : 0) - (input.down('KeyQ') ? 1 : 0);
      const cIn = (input.down('ShiftLeft') || input.down('UpBtn') ? 1 : 0) - (input.down('ControlLeft') || input.down('DownBtn') ? 1 : 0);
      vv.stepHeli(dt, input.axisY, input.axisX, sIn, cIn, true);
      g.hint = vv.y < 1 ? 'Hold Shift to lift off · W/S tilt · A/D yaw · Q/E strafe' : '';
      if (vv.type === 'heli2' && input.fire) {
        p.fireCd -= dt;
        if (p.fireCd <= 0) {
          p.fireCd = 0.07;
          const cam = g.camera;
          const cd = cam.getWorldDirection(g.tmpV);
          const cdx = cd.x,
            cdy = cd.y,
            cdz = cd.z;
          const hit = raycast(g, cam.position.x, cam.position.y, cam.position.z, cdx, cdy, cdz, 300, p, vv);
          const t = hit.kind === 'none' ? 200 : hit.t;
          const tx = cam.position.x + cdx * t,
            ty = cam.position.y + cdy * t,
            tz = cam.position.z + cdz * t;
          const sx = vv.wx(vv.fireCd > 0 ? 0.9 : -0.9, 3.4),
            sz = vv.wz(vv.fireCd > 0 ? 0.9 : -0.9, 3.4);
          vv.fireCd = -vv.fireCd || 1;
          fireWeapon(g, p, 'rifle', sx, vv.y + 1.2, sz, tx - sx, ty - (vv.y + 1.2), tz - sz, 1.4, 'player');
        }
      }
    }
    g.placeInVehicle(p);
    if (vv.passenger) g.placeInVehicle(vv.passenger);
    p.walk = 0;
    p.heading = vv.heading;
    if (!g.hint && vv.cat === 'car') g.hint = '';
  }

  // boundary warning
  const px = g.pveh ? g.pveh.x : p.x,
    pz = g.pveh ? g.pveh.z : p.z;
  const edge = Math.max(Math.abs(px), Math.abs(pz));
  g.boundaryWarn = edge > 835;
  if (edge > 878 && g.pveh) {
    const v2 = g.pveh;
    v2.vx -= Math.sign(px) * (Math.abs(px) > Math.abs(pz) ? 8 : 0) * dt;
    v2.vz -= Math.sign(pz) * (Math.abs(pz) >= Math.abs(px) ? 8 : 0) * dt;
    if (v2.cat !== 'car') {
      v2.heading += 1.6 * dt;
    }
  }
  if (g.pveh && g.pveh.cat !== 'car' && g.pveh.y > 380) g.pveh.y = 380;
  void rand;
}
