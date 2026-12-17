import * as THREE from 'three';
import { rand } from './util';

class Particles {
  points: THREE.Points;
  n: number;
  pos: Float32Array;
  col: Float32Array;
  siz: Float32Array;
  vx: Float32Array;
  vy: Float32Array;
  vz: Float32Array;
  life: Float32Array;
  max: Float32Array;
  grav: Float32Array;
  drag: Float32Array;
  grow: Float32Array;
  base: Float32Array;
  rgb: Float32Array;
  a0: Float32Array;
  head = 0;
  mat: THREE.ShaderMaterial;
  constructor(n: number, additive: boolean) {
    this.n = n;
    this.pos = new Float32Array(n * 3);
    this.col = new Float32Array(n * 4);
    this.siz = new Float32Array(n);
    this.vx = new Float32Array(n);
    this.vy = new Float32Array(n);
    this.vz = new Float32Array(n);
    this.life = new Float32Array(n);
    this.max = new Float32Array(n).fill(1);
    this.grav = new Float32Array(n);
    this.drag = new Float32Array(n);
    this.grow = new Float32Array(n);
    this.base = new Float32Array(n);
    this.rgb = new Float32Array(n * 3);
    this.a0 = new Float32Array(n);
    for (let i = 0; i < n; i++) this.pos[i * 3 + 1] = -999;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.siz, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uScale: { value: 600 } },
      vertexShader: `attribute float aSize; attribute vec4 aColor; varying vec4 vC; uniform float uScale;
        void main(){ vC=aColor; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=clamp(aSize*uScale/max(-mv.z,0.5),0.0,256.0); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `varying vec4 vC; void main(){ float d=length(gl_PointCoord-0.5)*2.0; float a=smoothstep(1.0,0.15,d); gl_FragColor=vec4(vC.rgb, vC.a*a); if(gl_FragColor.a<0.01) discard; }`,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
  }
  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, r: number, g: number, b: number, a = 1, grav = 0, drag = 0, grow = 0) {
    const i = this.head;
    this.head = (this.head + 1) % this.n;
    this.pos[i * 3] = x;
    this.pos[i * 3 + 1] = y;
    this.pos[i * 3 + 2] = z;
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.vz[i] = vz;
    this.life[i] = life;
    this.max[i] = life;
    this.base[i] = size;
    this.rgb[i * 3] = r;
    this.rgb[i * 3 + 1] = g;
    this.rgb[i * 3 + 2] = b;
    this.a0[i] = a;
    this.grav[i] = grav;
    this.drag[i] = drag;
    this.grow[i] = grow;
  }
  update(dt: number) {
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) {
        if (this.siz[i] !== 0) {
          this.siz[i] = 0;
          this.pos[i * 3 + 1] = -999;
        }
        continue;
      }
      this.life[i] -= dt;
      const dr = Math.exp(-this.drag[i] * dt);
      this.vx[i] *= dr;
      this.vz[i] *= dr;
      this.vy[i] = this.vy[i] * dr - this.grav[i] * dt;
      this.pos[i * 3] += this.vx[i] * dt;
      this.pos[i * 3 + 1] += this.vy[i] * dt;
      this.pos[i * 3 + 2] += this.vz[i] * dt;
      if (this.pos[i * 3 + 1] < 0.05 && this.grav[i] > 0) {
        this.pos[i * 3 + 1] = 0.05;
        this.vy[i] *= -0.3;
        this.vx[i] *= 0.6;
        this.vz[i] *= 0.6;
      }
      const t = 1 - this.life[i] / this.max[i];
      this.siz[i] = this.base[i] * (1 + this.grow[i] * t);
      this.col[i * 4] = this.rgb[i * 3];
      this.col[i * 4 + 1] = this.rgb[i * 3 + 1];
      this.col[i * 4 + 2] = this.rgb[i * 3 + 2];
      this.col[i * 4 + 3] = this.a0[i] * (1 - t) * Math.min(1, t * 12 + 0.2);
    }
    const g = this.points.geometry;
    (g.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (g.attributes.aColor as THREE.BufferAttribute).needsUpdate = true;
    (g.attributes.aSize as THREE.BufferAttribute).needsUpdate = true;
  }
}

export class Fx {
  add: Particles;
  norm: Particles;
  tracers: THREE.LineSegments;
  tpos: Float32Array;
  tcol: Float32Array;
  tlife: Float32Array;
  tmax: Float32Array;
  tcolor: Float32Array;
  th = 0;
  shocks: { m: THREE.Mesh; t: number; size: number }[] = [];
  flash: THREE.PointLight;
  flashT = 0;
  boomLight: THREE.PointLight;
  boomT = 0;

  constructor(scene: THREE.Scene) {
    this.add = new Particles(1800, true);
    this.norm = new Particles(2200, false);
    scene.add(this.norm.points, this.add.points);
    const N = 40;
    this.tpos = new Float32Array(N * 6);
    this.tcol = new Float32Array(N * 6);
    this.tlife = new Float32Array(N);
    this.tmax = new Float32Array(N).fill(0.1);
    this.tcolor = new Float32Array(N * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.tpos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.tcol, 3).setUsage(THREE.DynamicDrawUsage));
    this.tracers = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    this.tracers.frustumCulled = false;
    scene.add(this.tracers);
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 32), new THREE.MeshBasicMaterial({ color: 0xffc080, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      scene.add(m);
      this.shocks.push({ m, t: 0, size: 1 });
    }
    this.flash = new THREE.PointLight(0xffc870, 0, 22, 2);
    this.boomLight = new THREE.PointLight(0xff8a30, 0, 90, 1.6);
    scene.add(this.flash, this.boomLight);
  }

  setScale(s: number) {
    this.add.mat.uniforms.uScale.value = s;
    this.norm.mat.uniforms.uScale.value = s;
  }

  update(dt: number) {
    this.add.update(dt);
    this.norm.update(dt);
    for (let i = 0; i < this.tlife.length; i++) {
      if (this.tlife[i] > 0) {
        this.tlife[i] -= dt;
        const k = Math.max(0, this.tlife[i] / this.tmax[i]);
        for (let v = 0; v < 2; v++) {
          this.tcol[i * 6 + v * 3] = this.tcolor[i * 3] * k;
          this.tcol[i * 6 + v * 3 + 1] = this.tcolor[i * 3 + 1] * k;
          this.tcol[i * 6 + v * 3 + 2] = this.tcolor[i * 3 + 2] * k;
        }
        if (this.tlife[i] <= 0) this.tpos.fill(0, i * 6, i * 6 + 6);
      }
    }
    (this.tracers.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.tracers.geometry.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    for (const s of this.shocks) {
      if (s.t > 0) {
        s.t -= dt;
        const k = 1 - Math.max(0, s.t) / 0.6;
        s.m.scale.setScalar(1 + k * s.size);
        (s.m.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.7;
        if (s.t <= 0) s.m.visible = false;
      }
    }
    if (this.flashT > 0) {
      this.flashT -= dt;
      this.flash.intensity = this.flashT > 0 ? 40 : 0;
    }
    if (this.boomT > 0) {
      this.boomT -= dt;
      this.boomLight.intensity = Math.max(0, this.boomT) * 900;
    }
  }

  tracer(ax: number, ay: number, az: number, bx: number, by: number, bz: number, r = 1, g = 0.85, b = 0.5) {
    const i = this.th;
    this.th = (this.th + 1) % this.tlife.length;
    this.tpos.set([ax, ay, az, bx, by, bz], i * 6);
    this.tcolor[i * 3] = r;
    this.tcolor[i * 3 + 1] = g;
    this.tcolor[i * 3 + 2] = b;
    this.tlife[i] = this.tmax[i] = 0.09;
  }
  muzzle(x: number, y: number, z: number, dx: number, dz: number, big = 1) {
    this.flash.position.set(x, y, z);
    this.flashT = 0.05;
    this.add.emit(x, y, z, 0, 0, 0, 0.06, 1.4 * big, 1, 0.8, 0.4, 1);
    for (let i = 0; i < 3; i++) this.add.emit(x, y, z, dx * rand(4, 9) + rand(-1, 1), rand(-0.5, 1), dz * rand(4, 9) + rand(-1, 1), 0.1, 0.5, 1, 0.7, 0.3, 1);
  }
  spark(x: number, y: number, z: number, nx: number, nz: number, n = 6) {
    for (let i = 0; i < n; i++) this.add.emit(x, y, z, nx * rand(1, 5) + rand(-3, 3), rand(0.5, 5), nz * rand(1, 5) + rand(-3, 3), rand(0.15, 0.4), rand(0.12, 0.25), 1, rand(0.6, 0.9), 0.3, 1, 14);
    this.norm.emit(x, y, z, nx, 0.5, nz, 0.5, 0.5, 0.7, 0.7, 0.7, 0.35, -0.5, 1, 1.5);
  }
  blood(x: number, y: number, z: number, dx: number, dz: number, n = 8) {
    for (let i = 0; i < n; i++) this.norm.emit(x, y, z, dx * rand(1, 4) + rand(-1.5, 1.5), rand(0.5, 3.5), dz * rand(1, 4) + rand(-1.5, 1.5), rand(0.3, 0.7), rand(0.1, 0.22), 0.65, 0.03, 0.03, 0.95, 12);
  }
  dust(x: number, y: number, z: number, n = 4, size = 1.2, c = 0.72) {
    for (let i = 0; i < n; i++) this.norm.emit(x + rand(-0.3, 0.3), y, z + rand(-0.3, 0.3), rand(-1, 1), rand(0.3, 1.2), rand(-1, 1), rand(0.5, 1.1), size, c, c * 0.92, c * 0.8, 0.4, -0.4, 1.5, 1.8);
  }
  smoke(x: number, y: number, z: number, size = 1.6, dark = 0.2) {
    this.norm.emit(x + rand(-0.2, 0.2), y, z + rand(-0.2, 0.2), rand(-0.4, 0.4), rand(1.5, 3), rand(-0.4, 0.4), rand(1.2, 2.2), size, dark, dark, dark, 0.55, -0.6, 0.6, 2.5);
  }
  fire(x: number, y: number, z: number, size = 1.4) {
    this.add.emit(x + rand(-0.3, 0.3), y, z + rand(-0.3, 0.3), rand(-0.5, 0.5), rand(1.5, 3.5), rand(-0.5, 0.5), rand(0.3, 0.6), size, 1, rand(0.35, 0.65), 0.1, 0.9, -0.3, 0.5, -0.4);
  }
  shock(x: number, y: number, z: number, size: number) {
    const s = this.shocks.find((q) => q.t <= 0) || this.shocks[0];
    s.m.position.set(x, y + 0.2, z);
    s.m.visible = true;
    s.t = 0.6;
    s.size = size;
    s.m.scale.setScalar(1);
  }
  explosion(x: number, y: number, z: number, scale = 1) {
    for (let i = 0; i < 26 * scale; i++) {
      const a = Math.random() * 6.28,
        s = rand(2, 10) * scale;
      this.add.emit(x, y + 0.6, z, Math.cos(a) * s, rand(1, 9) * scale, Math.sin(a) * s, rand(0.35, 0.8), rand(3, 6) * scale, 1, rand(0.4, 0.8), rand(0.05, 0.25), 0.9, 0, 2.5, 0.6);
    }
    for (let i = 0; i < 22 * scale; i++) {
      const a = Math.random() * 6.28,
        s = rand(1, 7) * scale;
      this.norm.emit(x, y + 1, z, Math.cos(a) * s, rand(2, 9) * scale, Math.sin(a) * s, rand(1.5, 3.2), rand(3.5, 7) * scale, 0.12, 0.11, 0.1, 0.7, -0.5, 1.2, 1.6);
    }
    for (let i = 0; i < 20 * scale; i++) {
      const a = Math.random() * 6.28,
        s = rand(5, 18) * scale;
      this.norm.emit(x, y + 0.8, z, Math.cos(a) * s, rand(4, 16) * scale, Math.sin(a) * s, rand(0.8, 1.6), rand(0.18, 0.4), 0.15, 0.12, 0.1, 1, 22, 0.1, 0);
    }
    this.shock(x, y, z, 14 * scale);
    this.boomLight.position.set(x, y + 3, z);
    this.boomT = 0.35;
  }
  confetti(x: number, y: number, z: number) {
    for (let i = 0; i < 40; i++) this.norm.emit(x, y, z, rand(-5, 5), rand(4, 11), rand(-5, 5), rand(1, 2), 0.35, Math.random(), Math.random(), Math.random(), 1, 9, 1, 0);
  }
}
