import * as THREE from 'three';
import type { World } from './world';
import { makeCanvasTex, signTex } from './world';
import { TAU } from './util';

function stat<T extends THREE.Object3D>(o: T, x: number, y: number, z: number, ry = 0): T {
  o.position.set(x, y, z);
  o.rotation.y = ry;
  o.updateMatrix();
  o.matrixAutoUpdate = false;
  return o;
}

export function buildLandmarks(w: World) {
  const G = w.group;
  const neon = (color: number, base = 0.5, night = 2.2, dark = 0.25) => {
    const c = new THREE.Color(color);
    const m = new THREE.MeshStandardMaterial({ color: c.clone().multiplyScalar(dark), emissive: c, emissiveIntensity: base, roughness: 0.4 });
    w.neon.push({ m, base, night });
    return m;
  };
  const std = (color: number, rough = 0.7, metal = 0.1) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
  const add = (m: THREE.Object3D) => {
    G.add(m);
    return m;
  };
  const sign = (text: string, fg: string, wd: number, ht: number, x: number, y: number, z: number, ry: number, bg = 'rgba(8,8,24,0.9)', border = '') => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(wd, ht), new THREE.MeshBasicMaterial({ map: signTex(text, fg, bg, 512, Math.round(512 * (ht / wd)), border), toneMapped: false }));
    stat(m, x, y, z, ry);
    G.add(m);
    return m;
  };
  const clear = (x: number, z: number, r: number) => w.keepClear.push({ x, z, r });
  const label = (name: string, x: number, z: number, big = false) => w.labels.push({ name, x, z, big });
  const shadow = (m: THREE.Mesh) => {
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };

  // ---------- Pharaoh Palace (pyramid) ----------
  {
    const x = -120,
      z = 610;
    clear(x, z, 82);
    const pyr = shadow(new THREE.Mesh(new THREE.ConeGeometry(70, 62, 4), new THREE.MeshStandardMaterial({ color: 0x16222e, roughness: 0.22, metalness: 0.7, emissive: 0x0b3a52, emissiveIntensity: 0.3 })));
    pyr.rotation.y = Math.PI / 4;
    stat(pyr, x, 31, z, Math.PI / 4);
    add(pyr);
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.ConeGeometry(70.3, 62.2, 4)), new THREE.LineBasicMaterial({ color: 0xffc94a }));
    stat(edges, x, 31, z, Math.PI / 4);
    add(edges);
    w.addBoxCol(x, z, 92, 92, 26, 0);
    w.addBoxCol(x, z, 60, 60, 46, 0);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 3.2, 700, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    stat(beam, x, 380, z);
    add(beam);
    sign('PHARAOH PALACE', '#ffd04a', 40, 8, x + 51, 9, z, Math.PI / 2);
    label('Pharaoh Palace', x, z);
  }
  // ---------- Paris Lumiere ----------
  {
    const x = -90,
      z = 335;
    clear(x, z, 48);
    w.addBuilding(x, z + 14, 56, 26, 30, 0, 0xcdbfa6, false);
    w.addBuilding(x - 20, z - 16, 16, 16, 24, 0, 0xcdbfa6, false);
    const tw = new THREE.Mesh(new THREE.CylinderGeometry(2, 14, 104, 4, 9, true), new THREE.MeshBasicMaterial({ color: 0xffb347, wireframe: true, fog: true }));
    stat(tw, x + 8, 82, z - 12, Math.PI / 4);
    add(tw);
    const t2 = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 2.2, 34, 4, 4, true), new THREE.MeshBasicMaterial({ color: 0xffb347, wireframe: true }));
    stat(t2, x + 8, 150, z - 12, Math.PI / 4);
    add(t2);
    w.addCircCol(x + 8, z - 12, 10, 40);
    const plat = new THREE.Mesh(new THREE.BoxGeometry(11, 1.2, 11), neon(0xffb347, 0.6, 1.6));
    stat(plat, x + 8, 100, z - 12);
    add(plat);
    sign('PARIS LUMIÈRE', '#7fd8ff', 34, 7.5, x + 29, 22, z + 14, Math.PI / 2);
    label('Paris Lumière', x, z);
  }
  // ---------- Sky Wheel ----------
  {
    const x = 118,
      z = 310;
    clear(x, z, 56);
    const grp = new THREE.Group();
    grp.position.set(x, 48, z);
    const ringM = neon(0x38e8ff, 0.8, 2.5);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(42, 0.9, 8, 56), ringM);
    ring.rotation.y = Math.PI / 2;
    const wheel = new THREE.Group();
    wheel.add(ring);
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(30, 0.5, 6, 40), ringM);
    ring2.rotation.y = Math.PI / 2;
    wheel.add(ring2);
    const pods: THREE.Mesh[] = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      const sp = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 84), ringM);
      sp.rotation.x = a;
      wheel.add(sp);
      const pod = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.4, 2.6), neon(i % 2 ? 0xff3da6 : 0xffd23d, 0.4, 1.4, 0.5));
      pod.position.set(0, Math.cos(a) * 42, Math.sin(a) * 42);
      wheel.add(pod);
      pods.push(pod);
    }
    grp.add(wheel);
    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.1, 62, 6), std(0xcfd6dd, 0.5, 0.5));
      leg.position.set(s * 5, -17, -18);
      leg.rotation.x = 0.45;
      const leg2 = leg.clone();
      leg2.position.z = 18;
      leg2.rotation.x = -0.45;
      leg.position.set(s * 5, -17, -18);
      leg.rotation.x = -0.36;
      leg2.rotation.x = 0.36;
      grp.add(leg, leg2);
    }
    add(grp);
    w.anim.push((_t, dt) => {
      wheel.rotation.x += dt * 0.06;
      for (const p of pods) p.rotation.x = -wheel.rotation.x;
    });
    w.addBoxCol(x, z - 22, 5, 5, 20, 0);
    w.addBoxCol(x, z + 22, 5, 5, 20, 0);
    sign('SKY WHEEL', '#38e8ff', 22, 5, x - 10, 5, z + 38, 0);
    label('Sky Wheel', x, z);
  }
  // ---------- Imperium ----------
  {
    const x = -100,
      z = 115;
    clear(x, z, 62);
    w.addBuilding(x - 8, z, 36, 36, 96, 0, 0xe9e2d0, false);
    w.addBuilding(x + 12, z + 24, 56, 20, 26, 0, 0xd9cdb0, false);
    w.addBuilding(x + 12, z - 24, 56, 20, 26, 0, 0xd9cdb0, false);
    const dome = shadow(new THREE.Mesh(new THREE.SphereGeometry(13, 20, 10, 0, TAU, 0, Math.PI / 2), neon(0xffc94a, 0.4, 1, 0.9)));
    stat(dome, x - 8, 96, z);
    add(dome);
    const gold = neon(0xffc94a, 0.5, 2.5);
    for (const [px, pz, sx, sz, hh] of [[x - 8, z, 38, 38, 64], [x + 12, z + 24, 58, 22, 20], [x + 12, z - 24, 58, 22, 20]] as number[][]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.9, sz), gold);
      stat(b, px, hh, pz);
      add(b);
    }
    for (let i = 0; i < 6; i++) {
      const c = shadow(new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 14, 10), std(0xf4eede, 0.6)));
      stat(c, x + 41, 7, z - 25 + i * 10);
      add(c);
    }
    sign('IMPERIUM', '#ffd04a', 40, 9, x + 41.2, 17, z, Math.PI / 2);
    label('Imperium Casino', x, z);
  }
  // ---------- Pink Flamingo ----------
  {
    const x = 112,
      z = 125;
    clear(x, z, 58);
    w.addBuilding(x, z - 14, 54, 20, 62, 0, 0xf0b6c8, false);
    w.addBuilding(x, z + 16, 54, 20, 44, 0, 0xf6c9d6, false);
    const pk = neon(0xff3da6, 0.6, 2.8);
    for (const [pz, hh] of [[z - 14, 62], [z + 16, 44]]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(55, 1, 21), pk);
      stat(b, x, hh, pz);
      add(b);
    }
    sign('FLAMINGO', '#ff6ec7', 44, 10, x - 27.3, 24, z, -Math.PI / 2, 'rgba(40,0,30,0.9)', '#ff6ec7');
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.7, 36, 8), std(0x333333));
    stat(pole, x - 40, 18, z + 44);
    add(pole);
    sign('★ FLAMINGO ★', '#ff6ec7', 22, 8, x - 40, 38, z + 44, -Math.PI / 2, 'rgba(40,0,30,0.9)', '#ffd23d');
    label('Pink Flamingo', x, z);
  }
  // ---------- The Orb ----------
  {
    const x = 150,
      z = -90;
    clear(x, z, 48);
    const om = new THREE.MeshStandardMaterial({ color: 0x0a0a18, roughness: 0.25, metalness: 0.3, emissive: 0xff2d95, emissiveIntensity: 1.2 });
    const orb = shadow(new THREE.Mesh(new THREE.SphereGeometry(36, 40, 28), om));
    stat(orb, x, 36, z);
    add(orb);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(24, 30, 6, 24), std(0x222233, 0.4, 0.5));
    stat(base, x, 3, z);
    add(base);
    w.addCircCol(x, z, 30, 50);
    const col = new THREE.Color();
    w.anim.push((t) => {
      col.setHSL((t * 0.08) % 1, 1, 0.55);
      om.emissive.copy(col);
      om.emissiveIntensity = 0.9 + w.night * 1.6;
    });
    label('The Orb', x, z);
  }
  // ---------- Skyneedle ----------
  {
    const x = -140,
      z = -420;
    clear(x, z, 40);
    const shaft = shadow(new THREE.Mesh(new THREE.CylinderGeometry(4, 8, 150, 12), std(0xd6dde4, 0.35, 0.4)));
    stat(shaft, x, 75, z);
    add(shaft);
    const pod = shadow(new THREE.Mesh(new THREE.CylinderGeometry(24, 13, 12, 20), std(0xc7ced6, 0.3, 0.5)));
    stat(pod, x, 152, z);
    add(pod);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(24.2, 0.6, 6, 32), neon(0x38e8ff, 0.8, 2.6));
    ring.rotation.x = Math.PI / 2;
    stat(ring, x, 156, z);
    add(ring);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 2.2, 46, 8), std(0xe0e0e0));
    stat(top, x, 184, z);
    add(top);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(1.6, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff2020 }));
    stat(beacon, x, 208, z);
    add(beacon);
    w.anim.push((t) => {
      (beacon.material as THREE.MeshBasicMaterial).color.setRGB(Math.sin(t * 3) > 0 ? 1 : 0.15, 0.05, 0.05);
    });
    w.addCircCol(x, z, 9, 200);
    w.addBuilding(x + 22, z + 18, 30, 24, 12, 0, 0xb8b0a0, false);
    sign('SKYNEEDLE', '#38e8ff', 22, 5, x, 14, z + 12, 0);
    label('Skyneedle Tower', x, z);
  }
  // ---------- Ember Isle (volcano) ----------
  {
    const x = 130,
      z = -230;
    clear(x, z, 62);
    const lag = new THREE.Mesh(new THREE.CircleGeometry(58, 36), new THREE.MeshStandardMaterial({ color: 0x1b86b8, roughness: 0.08, metalness: 0.3, emissive: 0x053a55, emissiveIntensity: 0.5 }));
    lag.rotation.x = -Math.PI / 2;
    stat(lag, x, 0.12, z);
    lag.matrixAutoUpdate = false;
    lag.rotation.x = -Math.PI / 2;
    lag.updateMatrix();
    add(lag);
    const vol = shadow(new THREE.Mesh(new THREE.ConeGeometry(30, 32, 14, 3, true), new THREE.MeshStandardMaterial({ color: 0x4a3a34, roughness: 1, flatShading: true })));
    stat(vol, x, 16, z);
    add(vol);
    const lava = new THREE.Mesh(new THREE.CylinderGeometry(7, 9, 3, 10), neon(0xff5a14, 1.2, 1.5, 0.3));
    stat(lava, x, 31, z);
    add(lava);
    w.addCircCol(x, z, 24, 30);
    w.volcano = { x, y: 33, z };
    label('Ember Isle', x, z);
  }
  // ---------- Camelot Keep ----------
  {
    const x = 150,
      z = 455;
    clear(x, z, 52);
    const wall = std(0xcfc4aa, 0.9);
    const base = shadow(new THREE.Mesh(new THREE.BoxGeometry(56, 14, 56), wall));
    stat(base, x, 7, z);
    add(base);
    w.addBoxCol(x, z, 56, 56, 14, 0);
    const roofs = [0xc0392b, 0x2a64c8, 0xc0392b, 0x2a64c8];
    [[-28, -28], [28, -28], [-28, 28], [28, 28]].forEach(([dx, dz], i) => {
      const t = shadow(new THREE.Mesh(new THREE.CylinderGeometry(6.5, 7, 34, 12), wall));
      stat(t, x + dx, 17, z + dz);
      add(t);
      const r = shadow(new THREE.Mesh(new THREE.ConeGeometry(8.5, 14, 12), std(roofs[i], 0.5)));
      stat(r, x + dx, 41, z + dz);
      add(r);
      w.addCircCol(x + dx, z + dz, 7, 40);
    });
    const keep = shadow(new THREE.Mesh(new THREE.CylinderGeometry(11, 12, 46, 14), wall));
    stat(keep, x, 37, z);
    add(keep);
    const kr = shadow(new THREE.Mesh(new THREE.ConeGeometry(14, 22, 14), std(0x7a35c8, 0.5)));
    stat(kr, x, 71, z);
    add(kr);
    sign('CAMELOT KEEP', '#ffd04a', 32, 7, x - 28.3, 9, z, -Math.PI / 2, 'rgba(30,10,60,0.9)', '#ffd04a');
    label('Camelot Keep', x, z);
  }
  // ---------- Golden Horse (downtown) ----------
  {
    const x = 110,
      z = -600;
    clear(x, z, 46);
    w.addBuilding(x, z, 52, 46, 104, 0, 0xcaa24a, false);
    const gb = new THREE.Mesh(new THREE.BoxGeometry(53, 1.2, 47), neon(0xffc94a, 0.6, 2.8));
    stat(gb, x, 104, z);
    add(gb);
    const gb2 = new THREE.Mesh(new THREE.BoxGeometry(53, 1.2, 47), neon(0xffc94a, 0.6, 2.8));
    stat(gb2, x, 60, z);
    add(gb2);
    sign('GOLDEN HORSE', '#ffd04a', 40, 9, x, 20, z + 23.2, 0, 'rgba(30,20,0,0.9)', '#ffd04a');
    label('Golden Horse', x, z);
  }
  // ---------- Fremont canopy ----------
  {
    const fr = w.net.roads.find((r) => r.def.name === 'Fremont St')!;
    const pts = fr.pts.filter((p) => p.x > -130 && p.x < 215);
    const keepPts: { x: number; z: number; a: number }[] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const p = pts[i],
        q = pts[i + 1];
      const last = keepPts[keepPts.length - 1];
      if (!last || Math.hypot(p.x - last.x, p.z - last.z) > 13) keepPts.push({ x: p.x, z: p.z, a: Math.atan2(q.x - p.x, q.z - p.z) });
    }
    const arc = new THREE.TorusGeometry(10.5, 0.35, 5, 18, Math.PI);
    const cm = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const im = new THREE.InstancedMesh(arc, cm, keepPts.length);
    const o = new THREE.Object3D();
    const col = new THREE.Color();
    const pal = [0xff3da6, 0x38e8ff, 0xffd23d, 0x7c5cff];
    keepPts.forEach((k, i) => {
      o.position.set(k.x, 0.2, k.z);
      o.rotation.set(0, k.a, 0);
      o.updateMatrix();
      im.setMatrixAt(i, o.matrix);
      im.setColorAt(i, col.setHex(pal[i % 4]));
    });
    im.frustumCulled = false;
    add(im);
    label('Fremont Street', 50, -640);
  }
  // ---------- Welcome sign ----------
  {
    const x = 108,
      z = 768;
    clear(x, z, 24);
    for (const dx of [-17, 17]) {
      const p = shadow(new THREE.Mesh(new THREE.BoxGeometry(2.4, 24, 2.4), std(0x333344, 0.5, 0.4)));
      stat(p, x + dx, 12, z);
      add(p);
      w.addCircCol(x + dx, z, 1.6, 24);
    }
    sign('WELCOME TO FABULOUS', '#ffffff', 36, 7, x, 20, z, 0, 'rgba(10,20,80,0.95)', '#ffd23d');
    sign('MIRAGE CITY ★ NEVADA', '#ffd23d', 36, 7, x, 12.5, z, 0, 'rgba(10,20,80,0.95)', '#ffd23d');
    sign('WELCOME TO FABULOUS', '#ffffff', 36, 7, x, 20, z - 0.2, Math.PI, 'rgba(10,20,80,0.95)');
    sign('MIRAGE CITY ★ NEVADA', '#ffd23d', 36, 7, x, 12.5, z - 0.2, Math.PI, 'rgba(10,20,80,0.95)');
  }
  // ---------- Airport ----------
  {
    clear(600, 780, 260);
    w.keepClear.push({ x: 440, z: 740, r: 90 }, { x: 700, z: 760, r: 120 });
    const asphalt = makeCanvasTex(
      1024,
      128,
      (g) => {
        g.fillStyle = '#2f3036';
        g.fillRect(0, 0, 1024, 128);
        for (let i = 0; i < 3000; i++) {
          const v = 40 + Math.random() * 30;
          g.fillStyle = `rgba(${v},${v},${v},0.4)`;
          g.fillRect(Math.random() * 1024, Math.random() * 128, 2, 2);
        }
        g.fillStyle = '#eee';
        for (let x = 80; x < 960; x += 64) g.fillRect(x, 62, 36, 4);
        for (let i = 0; i < 8; i++) {
          g.fillRect(30, 12 + i * 13, 28, 6);
          g.fillRect(966, 12 + i * 13, 28, 6);
        }
        g.fillRect(6, 4, 1012, 3);
        g.fillRect(6, 121, 1012, 3);
        g.font = 'bold 34px Arial';
        g.textAlign = 'center';
        g.save();
        g.translate(120, 64);
        g.rotate(Math.PI / 2);
        g.fillText('09', 0, 0);
        g.restore();
        g.save();
        g.translate(904, 64);
        g.rotate(-Math.PI / 2);
        g.fillText('27', 0, 0);
        g.restore();
      },
      false
    );
    const rw = new THREE.Mesh(new THREE.PlaneGeometry(480, 36), new THREE.MeshStandardMaterial({ map: asphalt, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    rw.rotation.x = -Math.PI / 2;
    rw.position.set(600, 0.08, 810);
    rw.receiveShadow = true;
    rw.matrixAutoUpdate = false;
    rw.updateMatrix();
    add(rw);
    const apron = new THREE.Mesh(new THREE.PlaneGeometry(440, 62), new THREE.MeshStandardMaterial({ color: 0x8e8e8a, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    apron.rotation.x = -Math.PI / 2;
    apron.position.set(600, 0.06, 762);
    apron.receiveShadow = true;
    apron.matrixAutoUpdate = false;
    apron.updateMatrix();
    add(apron);
    const taxi = new THREE.Mesh(new THREE.PlaneGeometry(440, 12), new THREE.MeshStandardMaterial({ color: 0x3a3b40, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    taxi.rotation.x = -Math.PI / 2;
    taxi.position.set(600, 0.07, 791);
    taxi.matrixAutoUpdate = false;
    taxi.updateMatrix();
    add(taxi);
    // runway lights
    const lg = new THREE.BoxGeometry(0.6, 0.5, 0.6);
    const lm = new THREE.InstancedMesh(lg, new THREE.MeshBasicMaterial({ color: 0xbfe6ff }), 52);
    const o = new THREE.Object3D();
    for (let i = 0; i < 26; i++) for (const s of [-1, 1]) {
      o.position.set(365 + i * 18.4, 0.3, 810 + s * 19.5);
      o.updateMatrix();
      lm.setMatrixAt(i * 2 + (s > 0 ? 1 : 0), o.matrix);
    }
    lm.frustumCulled = false;
    add(lm);
    // terminal
    w.addBuilding(500, 716, 120, 22, 15, 0, 0xcfd7de, false);
    const roofM = new THREE.Mesh(new THREE.BoxGeometry(122, 1, 24), neon(0x38e8ff, 0.4, 1.8));
    stat(roofM, 500, 15, 716);
    add(roofM);
    sign('MCCARRAN FIELD', '#38e8ff', 44, 6, 500, 11, 704.6, 0);
    // tower
    const tw = shadow(new THREE.Mesh(new THREE.CylinderGeometry(3, 4, 36, 10), std(0xdde2e6, 0.6)));
    stat(tw, 430, 18, 716);
    add(tw);
    const cab = new THREE.Mesh(new THREE.CylinderGeometry(6, 4.5, 6, 10), neon(0x7fd8ff, 0.4, 1.4, 0.6));
    stat(cab, 430, 39, 716);
    add(cab);
    w.addCircCol(430, 716, 4.2, 42);
    // hangars
    [660, 705, 750].forEach((hx) => w.addBuilding(hx, 738, 36, 24, 11, 0, 0xb8bec4, false));
    w.addBuilding(795, 738, 40, 26, 12, 0, 0x5d6b4a, false);
    // helipads
    const hp = makeCanvasTex(128, 128, (g) => {
      g.fillStyle = '#4b4f57';
      g.beginPath();
      g.arc(64, 64, 62, 0, TAU);
      g.fill();
      g.strokeStyle = '#ffd23d';
      g.lineWidth = 6;
      g.beginPath();
      g.arc(64, 64, 54, 0, TAU);
      g.stroke();
      g.fillStyle = '#ffd23d';
      g.font = 'bold 76px Arial';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('H', 64, 68);
    });
    for (const px of [410, 440, 785]) {
      const pad = new THREE.Mesh(new THREE.CircleGeometry(9, 24), new THREE.MeshStandardMaterial({ map: hp, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(px, 0.1, 762);
      pad.matrixAutoUpdate = false;
      pad.updateMatrix();
      add(pad);
    }
    label('McCarran Airfield', 600, 760, true);
  }
  // ---------- Desert camp & dry lake & quarry ----------
  {
    const lake = new THREE.Mesh(new THREE.CircleGeometry(70, 28), new THREE.MeshStandardMaterial({ color: 0xe6dcc4, roughness: 1 }));
    lake.rotation.x = -Math.PI / 2;
    lake.position.set(-650, 0.05, -598);
    lake.matrixAutoUpdate = false;
    lake.updateMatrix();
    add(lake);
    label('Dry Lake', -650, -598);
    const cx = -600,
      cz = -640;
    clear(cx, cz, 50);
    const tent = std(0x7a6e4a, 1);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU,
        px = cx + Math.cos(a) * 24,
        pz = cz + Math.sin(a) * 24;
      const t = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0, 4, 3.6, 4), tent));
      stat(t, px, 1.8, pz, a);
      add(t);
      w.addCircCol(px, pz, 3.2, 3.6);
    }
    for (let i = 0; i < 8; i++) {
      const a = i * 0.9 + 0.3,
        px = cx + Math.cos(a) * (8 + (i % 3) * 5),
        pz = cz + Math.sin(a) * (8 + (i % 3) * 5);
      const c = shadow(new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.4, 1.6), std(i % 2 ? 0x6b4a2a : 0x4a5a3a, 0.9)));
      stat(c, px, 0.7, pz, a);
      add(c);
      w.addBoxCol(px, pz, 1.6, 1.6, 1.4, a);
    }
    const fire = new THREE.Mesh(new THREE.SphereGeometry(0.7, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff7a1a }));
    stat(fire, cx, 0.6, cz);
    add(fire);
    const tower = shadow(new THREE.Mesh(new THREE.BoxGeometry(3, 12, 3), std(0x5a4a3a)));
    stat(tower, cx + 30, 6, cz - 10);
    add(tower);
    w.addBoxCol(cx + 30, cz - 10, 3, 3, 12, 0);
    label('Militia Camp', cx, cz);
    // quarry
    const qx = 785,
      qz = -268;
    clear(qx, qz, 40);
    for (let i = 0; i < 5; i++) {
      const a = i * 1.3,
        px = qx + Math.cos(a) * 20,
        pz = qz + Math.sin(a) * 20;
      const p = shadow(new THREE.Mesh(new THREE.ConeGeometry(8 + i, 9 + i, 7), std(0x9a8670, 1)));
      stat(p, px, 4.5 + i * 0.5, pz);
      add(p);
      w.addCircCol(px, pz, 6 + i * 0.6, 8);
    }
    label('Quarry', qx, qz);
  }

  // ---------- POI buildings ----------
  const pb = (key: string, wd: number, dp: number, h: number, color: number, trim?: number) => {
    const p = w.poi[key];
    if (!p) return;
    const cxp = p.x + p.nx * (dp / 2 + 1.8),
      czp = p.z + p.nz * (dp / 2 + 1.8);
    const rot = Math.atan2(-p.tz, p.tx);
    w.addBuilding(cxp, czp, wd, dp, h, rot, color, false);
    if (trim !== undefined) {
      const t = new THREE.Mesh(new THREE.BoxGeometry(wd + 0.4, 0.5, dp + 0.4), neon(trim, 0.6, 2.4));
      stat(t, cxp, h + 0.25, czp, rot);
      add(t);
    }
  };
  pb('hospital', 36, 26, 22, 0xf2f2f2, 0xff3355);
  pb('police', 32, 22, 14, 0x4a6fa5, 0x3a8bff);
  pb('gun1', 16, 11, 5, 0x8a3a2a, 0xff3030);
  pb('gun2', 16, 11, 5, 0x8a3a2a, 0xff3030);
  pb('prop_bungalow', 13, 10, 5, 0xe9c9a0);
  pb('prop_motel', 34, 10, 6, 0xf08cb4, 0xff3da6);
  pb('prop_loft', 22, 22, 30, 0xb5654a);
  pb('prop_ranch', 18, 12, 5, 0xc9a879);
  pb('prop_hangar', 22, 14, 8, 0xaab4be);
  pb('prop_penthouse', 26, 26, 74, 0x4a5a78, 0xffd23d);
  pb('motel', 30, 10, 6, 0x68c8d8, 0x38e8ff);
  pb('benedetto', 20, 12, 5, 0xd0b090, 0xffcc33);
  pb('club', 30, 24, 12, 0x2a1a3a, 0xff44cc);
  pb('carwash', 18, 10, 5, 0x9ab0c0, 0x38e8ff);
  pb('bar', 14, 10, 5, 0x6a3a2a, 0xffaa22);
  pb('garage', 22, 14, 6, 0x8a8f95);
  pb('chapel', 12, 12, 8, 0xffd9e8, 0xff6ec7);
  pb('lobos', 14, 12, 5, 0x6a4a6a);
  pb('eastclub', 24, 16, 8, 0x1a2a4a, 0x7c5cff);
  label('Downtown', 30, -700, true);
  label('The Gilded Strip', 0, 150, true);
  label('Westside', -560, 120, true);
  label('Rancho Heights', -520, -360, true);
  label('Paradise Hills', 520, 400, true);
  label('Eastside Industrial', 560, -300, true);
  label('Mojave Desert', -780, -700, true);
}
