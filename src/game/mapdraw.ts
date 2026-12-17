import type { Game, Blip } from './Game';

const S = 1840;
const OFF = 920;

export class MapDraw {
  g: Game;
  base: HTMLCanvasElement;
  constructor(g: Game) {
    this.g = g;
    this.base = document.createElement('canvas');
    this.base.width = this.base.height = S;
    this.render();
  }

  render() {
    const g = this.g;
    const w = g.world;
    const c = this.base.getContext('2d')!;
    c.fillStyle = '#10151f';
    c.fillRect(0, 0, S, S);
    c.save();
    c.translate(OFF, OFF);
    // playable ground
    c.fillStyle = '#1b2233';
    c.fillRect(-900, -900, 1800, 1800);
    // district tints
    const tint = (x: number, z: number, r: number, col: string) => {
      const gr = c.createRadialGradient(x, z, 0, x, z, r);
      gr.addColorStop(0, col);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = gr;
      c.beginPath();
      c.arc(x, z, r, 0, Math.PI * 2);
      c.fill();
    };
    tint(30, -640, 300, 'rgba(80,120,200,0.22)');
    tint(10, 100, 260, 'rgba(190,80,200,0.16)');
    tint(-520, 100, 280, 'rgba(90,160,110,0.10)');
    tint(580, 790, 240, 'rgba(160,170,190,0.15)');
    // buildings
    c.fillStyle = '#2a3350';
    for (const b of w.buildings) {
      c.save();
      c.translate(b.x, b.z);
      c.rotate(-b.rot);
      c.fillRect(-b.w / 2, -b.d / 2, b.w, b.d);
      c.restore();
    }
    // landmarks
    c.fillStyle = '#1c5a8a';
    c.beginPath();
    c.arc(130, -230, 58, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#c9bfa2';
    c.beginPath();
    c.arc(-650, -598, 70, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#4a5268';
    c.fillRect(380, 730, 440, 62);
    c.fillStyle = '#6b748c';
    c.fillRect(360, 792, 480, 36);
    c.fillStyle = '#8b94ad';
    for (let x = 380; x < 820; x += 40) c.fillRect(x, 809, 20, 2);
    // roads
    const col: Record<string, string> = { strip: '#e8c25a', main: '#a7b2d0', street: '#78839f', free: '#e08f40' };
    c.lineCap = 'round';
    c.lineJoin = 'round';
    for (const pass of [0, 1]) {
      for (const r of w.net.roads) {
        c.beginPath();
        r.pts.forEach((p, i) => (i ? c.lineTo(p.x, p.z) : c.moveTo(p.x, p.z)));
        c.lineWidth = pass === 0 ? r.def.w + 5 : r.def.w - 1;
        c.strokeStyle = pass === 0 ? '#070a12' : col[r.def.kind];
        c.stroke();
      }
    }
    // border
    c.strokeStyle = '#ff3355';
    c.lineWidth = 5;
    c.setLineDash([18, 12]);
    c.strokeRect(-885, -885, 1770, 1770);
    c.setLineDash([]);
    c.restore();
  }

  private blip(c: CanvasRenderingContext2D, b: Blip, x: number, y: number, k: number, t: number, edge = false) {
    if (b.flash && Math.floor(t * 3) % 2 === 0) return;
    const r = (b.big ? 8 : 6) * k * (edge ? 0.8 : 1);
    c.save();
    c.translate(x, y);
    c.lineWidth = 2;
    c.strokeStyle = 'rgba(0,0,0,0.85)';
    c.fillStyle = b.color;
    if (b.shape === 'square') {
      c.fillRect(-r, -r, r * 2, r * 2);
      c.strokeRect(-r, -r, r * 2, r * 2);
    } else if (b.shape === 'star') {
      c.rotate(Math.PI / 4);
      c.fillRect(-r, -r, r * 2, r * 2);
      c.strokeRect(-r, -r, r * 2, r * 2);
    } else if (b.shape === 'icon') {
      c.beginPath();
      c.arc(0, 0, r * 1.15, 0, 6.283);
      c.fillStyle = 'rgba(8,10,20,0.9)';
      c.fill();
      c.strokeStyle = b.color;
      c.stroke();
      c.fillStyle = b.color;
      c.font = `bold ${Math.round(r * 1.5)}px sans-serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(b.icon || '•', 0, 1);
    } else {
      c.beginPath();
      c.arc(0, 0, r, 0, 6.283);
      c.fill();
      c.stroke();
      if (b.label) {
        c.fillStyle = '#000';
        c.font = `bold ${Math.round(r * 1.15)}px sans-serif`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(b.label, 0, 1, r * 1.9);
      }
    }
    c.restore();
  }

  mini(c: CanvasRenderingContext2D, size: number) {
    const g = this.g;
    const p = g.player;
    if (!p) return;
    const v = g.pveh;
    const px = v ? v.x : p.x,
      pz = v ? v.z : p.z;
    const yaw = v ? v.heading + (v.cat === 'car' && v.vf < -1 ? 0 : 0) : g.camYaw;
    const R = size / 2;
    const range = 110 + (v ? Math.min(v.speed, 40) * 2.2 : 0);
    const k = R / range;
    const th = yaw - Math.PI;
    c.clearRect(0, 0, size, size);
    c.save();
    c.beginPath();
    c.arc(R, R, R - 2, 0, Math.PI * 2);
    c.clip();
    c.fillStyle = '#0e121b';
    c.fillRect(0, 0, size, size);
    c.save();
    c.translate(R, R);
    c.rotate(th);
    c.scale(k, k);
    c.translate(-px, -pz);
    c.imageSmoothingEnabled = true;
    c.drawImage(this.base, -OFF, -OFF);
    // route
    if (g.route.length > 1) {
      c.beginPath();
      g.route.forEach((q, i) => (i ? c.lineTo(q.x, q.z) : c.moveTo(q.x, q.z)));
      c.strokeStyle = '#ff3b3b';
      c.lineWidth = 5 / k;
      c.lineJoin = 'round';
      c.stroke();
    }
    // search area
    if (g.wanted > 0) {
      c.beginPath();
      c.arc(g.lastSeen.x, g.lastSeen.z, g.searchR, 0, Math.PI * 2);
      const f = Math.floor(g.elapsed * 3) % 2 === 0;
      c.fillStyle = f ? 'rgba(255,60,60,0.12)' : 'rgba(70,110,255,0.14)';
      c.fill();
      c.strokeStyle = f ? 'rgba(255,60,60,0.8)' : 'rgba(80,120,255,0.8)';
      c.lineWidth = 3 / k;
      c.stroke();
    }
    c.restore();
    // blips (screen space)
    const cs = Math.cos(th),
      sn = Math.sin(th);
    for (const b of g.getBlips()) {
      const dx = b.x - px,
        dz = b.z - pz;
      let sx = (dx * cs - dz * sn) * k,
        sy = (dx * sn + dz * cs) * k;
      const d = Math.hypot(sx, sy);
      let edge = false;
      const lim = R - 9;
      if (d > lim) {
        if (b.shape === 'icon' && !b.flash) continue;
        sx = (sx / d) * lim;
        sy = (sy / d) * lim;
        edge = true;
      }
      this.blip(c, b, R + sx, R + sy, 0.95, g.elapsed, edge);
    }
    // player arrow
    c.save();
    c.translate(R, R);
    c.fillStyle = '#fff';
    c.strokeStyle = '#000';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(0, -9);
    c.lineTo(7, 8);
    c.lineTo(0, 4);
    c.lineTo(-7, 8);
    c.closePath();
    c.fill();
    c.stroke();
    c.restore();
    c.restore();
    // ring
    c.lineWidth = 4;
    c.strokeStyle = 'rgba(255,60,200,0.9)';
    c.beginPath();
    c.arc(R, R, R - 2, 0, Math.PI * 2);
    c.stroke();
    c.strokeStyle = 'rgba(0,0,0,0.6)';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(R, R, R - 5, 0, Math.PI * 2);
    c.stroke();
    // north marker
    const nx = Math.sin(-th) * (R - 12),
      ny = -Math.cos(-th) * (R - 12);
    c.fillStyle = '#ff5a5a';
    c.font = 'bold 12px sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('N', R + nx, R + ny);
  }

  full(c: CanvasRenderingContext2D, w: number, h: number, view: { cx: number; cz: number; zoom: number }) {
    const g = this.g;
    c.fillStyle = '#080b12';
    c.fillRect(0, 0, w, h);
    const z = view.zoom;
    c.save();
    c.translate(w / 2, h / 2);
    c.scale(z, z);
    c.translate(-view.cx, -view.cz);
    c.imageSmoothingEnabled = true;
    c.drawImage(this.base, -OFF, -OFF);
    if (g.route.length > 1) {
      c.beginPath();
      g.route.forEach((q, i) => (i ? c.lineTo(q.x, q.z) : c.moveTo(q.x, q.z)));
      c.strokeStyle = '#ff3b3b';
      c.lineWidth = 4 / z;
      c.stroke();
    }
    if (g.wanted > 0) {
      c.beginPath();
      c.arc(g.lastSeen.x, g.lastSeen.z, g.searchR, 0, Math.PI * 2);
      c.fillStyle = 'rgba(255,60,60,0.12)';
      c.fill();
      c.strokeStyle = 'rgba(255,60,60,0.8)';
      c.lineWidth = 2 / z;
      c.stroke();
    }
    // labels
    c.fillStyle = 'rgba(230,240,255,0.55)';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (const l of g.world.labels) {
      if (!l.name) continue;
      c.font = `${l.big ? 'bold ' : ''}${(l.big ? 30 : 15) / Math.max(0.75, Math.min(z, 2))}px sans-serif`;
      if (l.big || z > 0.8) c.fillText(l.name.toUpperCase(), l.x, l.z);
    }
    c.restore();
    const p = g.player;
    const sc = (x: number, zz: number) => ({ x: w / 2 + (x - view.cx) * z, y: h / 2 + (zz - view.cz) * z });
    for (const b of g.getBlips()) {
      const s = sc(b.x, b.z);
      if (s.x < -20 || s.y < -20 || s.x > w + 20 || s.y > h + 20) continue;
      this.blip(c, b, s.x, s.y, 1.4, g.elapsed);
    }
    if (p) {
      const v = g.pveh;
      const s = sc(v ? v.x : p.x, v ? v.z : p.z);
      const hd = v ? v.heading : g.camYaw;
      c.save();
      c.translate(s.x, s.y);
      c.rotate(Math.PI - hd);
      c.fillStyle = '#fff';
      c.strokeStyle = '#000';
      c.lineWidth = 2.5;
      c.beginPath();
      c.moveTo(0, -14);
      c.lineTo(10, 12);
      c.lineTo(0, 6);
      c.lineTo(-10, 12);
      c.closePath();
      c.fill();
      c.stroke();
      c.restore();
    }
  }
  screenToWorld(sx: number, sy: number, w: number, h: number, view: { cx: number; cz: number; zoom: number }) {
    return { x: view.cx + (sx - w / 2) / view.zoom, z: view.cz + (sy - h / 2) / view.zoom };
  }
}
