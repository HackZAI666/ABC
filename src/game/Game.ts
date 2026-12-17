import * as THREE from 'three';
import { World } from './world';
import { Fx } from './fx';
import { Human, HumanRenderer, Vehicle, VSPEC } from './actors';
import { WEAPONS, WHEEL } from './weapons';
import type { WId } from './weapons';
import { input, attachInput } from './input';
import { sound } from './audio';
import { clamp, damp, fmtMoney, angDiff, load, save, submitScore, rand, pick } from './util';
import { updatePlayer, enterExit, switchWeapon, giveWeapon } from './player';
import { updateAI, spawnAmbient, updateWanted, setWanted } from './ai';
import { collideAll, updateProjectiles, updatePickups, initCombat, explode, killHuman } from './combat';
import { MissionSys } from './missions';
import { MapDraw } from './mapdraw';
import { PROPERTIES, SHOP_ITEMS } from './poi';
import type { P } from './roads';

export type DeviceMode = 'auto' | 'mobile' | 'desktop';
const DEVICE_KEY = 'neonMirage.deviceMode.v1';

export function detectMobileDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  const touchCapable = 'ontouchstart' in window || (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0);
  const mobileUA = typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(navigator.userAgent);
  return coarse || mobileUA || (touchCapable && innerWidth <= 1024);
}

export interface UIState {
  mode: string;
  hp: number;
  armor: number;
  cash: number;
  score: number;
  weapon: { id: string; name: string; mag: number; reserve: number; melee: boolean };
  wanted: number;
  flash: boolean;
  mission: { id: string; title: string; story: string; color: string; obj: string; timer: number } | null;
  sub: { who: string; text: string; color?: string } | null;
  banner: { kind: string; title: string; sub?: string; amount?: number; color?: string } | null;
  prompt: string | null;
  wheel: { open: boolean; index: number } | null;
  dialog: { kind: string; title: string; lines?: string[]; options: { id: string; label: string; sub?: string; disabled?: boolean }[] } | null;
  time: string;
  area: string;
  veh: { name: string; speed: number; hp: number; air: boolean; alt: number; kind: string } | null;
  toasts: { id: number; text: string; color?: string }[];
  letterbox: boolean;
  hint: string;
  fps: number;
  touch: boolean;
  deviceMode: DeviceMode;
  detectedMobile: boolean;
  boundary: boolean;
  lock: { x: number; y: number } | null;
  scope: boolean;
  aiming: boolean;
  radio: string;
  gps: string;
  name: string;
  wantedCool: number;
  hasSave: boolean;
  quality: string;
  hurt: number;
  owned: boolean[];
  pickups: number;
}

export interface Blip {
  x: number;
  z: number;
  color: string;
  label?: string;
  shape?: 'circle' | 'square' | 'tri' | 'icon' | 'star';
  icon?: string;
  flash?: boolean;
  big?: boolean;
  rot?: number;
}

export interface SaveData {
  female: boolean;
  cash: number;
  score: number;
  kills: number;
  done: string[];
  props: string[];
  x: number;
  z: number;
  hour: number;
  weapons: Record<string, { have: boolean; mag: number; reserve: number }>;
  hp: number;
  armor: number;
  runId: string;
  missionsDone: number;
  stamp: string;
  playtime: number;
}
export const SAVE_KEY = 'neonMirage.save.v1';

export class Game {
  container: HTMLElement;
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  world: World;
  fx: Fx;
  hr: HumanRenderer;
  mobile: boolean;
  mode: 'title' | 'play' | 'paused' | 'dead' | 'busted' | 'cut' | 'dialog' | 'map' = 'title';
  humans: Human[] = [];
  vehicles: Vehicle[] = [];
  player!: Human;
  pveh: Vehicle | null = null;
  female = false;
  mapDraw: MapDraw;
  missions: MissionSys;

  // camera
  camYaw = 0;
  camPitch = 0.25;
  camOff = 0;
  camIdle = 0;
  camPos = new THREE.Vector3();
  camLook = new THREE.Vector3();
  camAimBlend = 0;
  shake = 0;
  fov = 70;
  titleAng = 0;
  cut: { shots: CutShot[]; i: number; t: number; onDone: () => void } | null = null;

  // economy / stats
  cash = 500;
  score = 0;
  kills = 0;
  playtime = 0;
  runId = 'run-' + Date.now();
  missionsDone = 0;
  vehiclesDestroyed = 0;
  // weapons
  weapons: Record<WId, { have: boolean; mag: number; reserve: number }> = {} as never;
  curW: WId = 'fists';
  reloadT = 0;
  reloading = false;
  wheelOpen = false;
  wheelIndex = 0;
  wheelIdle = 0;
  lockTarget: Human | null = null;
  lastShotT = 0;
  recoil = 0;
  // wanted
  wanted = 0;
  heat = 0;
  seenT = 0;
  coolT = 0;
  lastSeen: P = { x: 0, z: 0 };
  searchR = 100;
  copSeen = false;
  bustT = 0;
  // events for ped reactions
  events: { x: number; z: number; t: number; r: number }[] = [];
  // pickups / projectiles
  pickups: import('./combat').Pickup[] = [];
  projs: import('./combat').Proj[] = [];
  // gps
  waypoint: P | null = null;
  gpsTarget: P | null = null;
  route: P[] = [];
  routeT = 0;
  // time
  timeScale = 1;
  ts = 1;
  props = new Set<string>();
  done = new Set<string>();
  incomeT = 0;
  aircraftSpots: { type: string; x: number; z: number; h: number; respawn: number }[] = [];
  // ui
  ui: UIState;
  listeners = new Set<() => void>();
  toasts: { id: number; text: string; color?: string; t: number }[] = [];
  toastId = 1;
  banner: UIState['banner'] = null;
  bannerT = 0;
  sub: UIState['sub'] = null;
  subT = 0;
  dialogState: UIState['dialog'] = null;
  dialogCtx: { kind: string; id?: string } | null = null;
  uiT = 0;
  fpsAcc = 0;
  fpsN = 0;
  fps = 60;
  slowFrames = 0;
  pixelRatio = 1;
  maxPR = 1;
  quality = 'high';
  last = 0;
  elapsed = 0;
  deadT = 0;
  hint = '';
  lock2d: { x: number; y: number } | null = null;
  boundaryWarn = false;
  radioName = 'NEON FM 98.7';
  stepT = 0;
  safeUnlockT = 0;
  tmpV = new THREE.Vector3();
  wasPaused = false;
  hurt = 0;
  spawnTimer = 0;
  copSpawnT = 0;
  playerAiming = false;
  deviceMode: DeviceMode = 'auto';
  detectedMobile = false;
  fireLatch = false;

  constructor(container: HTMLElement) {
    this.container = container;
    this.detectedMobile = detectMobileDevice();
    this.deviceMode = load<DeviceMode>(DEVICE_KEY, 'auto');
    if (this.deviceMode !== 'auto' && this.deviceMode !== 'mobile' && this.deviceMode !== 'desktop') {
      this.deviceMode = 'auto';
    }
    const useTouch = this.deviceMode === 'mobile' ? true : this.deviceMode === 'desktop' ? false : this.detectedMobile;
    this.mobile = useTouch;
    input.touchMode = useTouch;
    this.maxPR = this.mobile ? 1.25 : Math.min(devicePixelRatio || 1, 1.75);
    this.pixelRatio = this.maxPR;
    this.renderer = new THREE.WebGLRenderer({ antialias: !this.mobile, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(innerWidth, innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = !this.mobile;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:block;touch-action:none';
    container.appendChild(this.renderer.domElement);
    this.camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.4, 2600);
    this.world = new World(this.scene, this.mobile, !this.mobile);
    this.fx = new Fx(this.scene);
    this.hr = new HumanRenderer(this.scene, this.mobile ? 110 : 190);
    this.mapDraw = new MapDraw(this);
    this.missions = new MissionSys(this);
    attachInput(this.renderer.domElement);
    initCombat(this);
    for (const w of WHEEL) this.weapons[w] = { have: w === 'fists', mag: 0, reserve: 0 };
    this.ui = this.makeUI();
    window.addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.mode === 'play') this.pause();
    });
    document.addEventListener('pointerlockchange', () => {
      if (!document.pointerLockElement && this.mode === 'play' && !input.touchMode) this.pause();
    });
    this.player = new Human('player');
    this.player.keep = true;
    this.camPos.set(60, 60, 500);
    this.world.setTime(17.6);
    this.populate(true);
    this.last = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }

  setDeviceMode(mode: DeviceMode) {
    this.deviceMode = mode;
    save(DEVICE_KEY, mode);
    const useTouch = mode === 'mobile' ? true : mode === 'desktop' ? false : this.detectedMobile;
    input.touchMode = useTouch;
    input.reset();
    if (useTouch && document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    this.ui.deviceMode = mode;
    this.ui.touch = useTouch;
    this.toast(
      mode === 'mobile' ? '操作模式：手机（摇杆 + 按钮）' : mode === 'desktop' ? '操作模式：电脑（键鼠）' : `自动检测：${useTouch ? '手机触控' : '电脑键鼠'}`,
      '#38e8ff'
    );
    this.pushUI();
  }

  resize() {
    this.renderer.setSize(innerWidth, innerHeight);
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
    this.fx.setScale(innerHeight * this.pixelRatio * 0.5 / Math.tan((this.camera.fov * Math.PI) / 360));
  }

  requestRespawn() {
    input.tap('RespawnBtn');
  }

  hasSave() {
    return !!load<SaveData | null>(SAVE_KEY, null);
  }

  // ---------------- lifecycle ----------------
  start(female: boolean, loadSave: boolean) {
    sound.init();
    for (const h of this.humans) h.veh = null;
    for (const v of this.vehicles) this.scene.remove(v.group);
    this.humans = [];
    this.vehicles = [];
    this.pickups.forEach((p) => this.scene.remove(p.mesh));
    this.pickups = [];
    this.projs.forEach((p) => this.scene.remove(p.mesh));
    this.projs = [];
    this.missions.reset();
    this.done.clear();
    this.props.clear();
    this.female = female;
    this.cash = 500;
    this.score = 0;
    this.kills = 0;
    this.playtime = 0;
    this.missionsDone = 0;
    this.runId = 'run-' + Date.now();
    this.wanted = 0;
    this.heat = 0;
    this.pveh = null;
    this.waypoint = null;
    this.gpsTarget = null;
    this.route = [];
    this.deadT = 0;
    this.banner = null;
    this.sub = null;
    this.timeScale = 1;
    this.ts = 1;
    for (const w of WHEEL) this.weapons[w] = { have: w === 'fists', mag: 0, reserve: 0 };
    this.curW = 'fists';
    const p = new Human('player', female);
    p.name = female ? 'Marina Vale' : 'Marco Vale';
    p.shirt = female ? 0xff3da6 : 0x1f1f26;
    p.pants = 0x23283a;
    p.hair = female ? 0x201510 : 0x1a1210;
    p.skin = 0xe0ac82;
    p.keep = true;
    this.player = p;
    this.humans.push(p);
    const sv = load<SaveData | null>(SAVE_KEY, null);
    let sx = this.world.poi.spawn.x,
      sz = this.world.poi.spawn.z;
    let isNew = true;
    if (loadSave && sv) {
      isNew = false;
      this.female = sv.female;
      p.female = sv.female;
      p.shirt = sv.female ? 0xff3da6 : 0x1f1f26;
      p.name = sv.female ? 'Marina Vale' : 'Marco Vale';
      this.cash = sv.cash;
      this.score = sv.score;
      this.kills = sv.kills;
      sv.done.forEach((d) => this.done.add(d));
      sv.props.forEach((d) => this.props.add(d));
      this.missionsDone = sv.missionsDone;
      this.playtime = sv.playtime;
      this.runId = sv.runId;
      this.world.setTime(sv.hour);
      for (const k of Object.keys(sv.weapons)) this.weapons[k as WId] = sv.weapons[k];
      p.hp = sv.hp;
      p.armor = sv.armor;
      sx = sv.x;
      sz = sv.z;
    } else {
      this.world.setTime(17.6);
      p.hp = 100;
      giveWeapon(this, 'pistol', 60);
    }
    p.x = sx;
    p.z = sz;
    p.y = 0;
    p.heading = Math.PI;
    this.camYaw = Math.PI;
    this.camPitch = 0.25;
    this.camOff = 0;
    this.curW = this.weapons.pistol.have ? 'pistol' : 'fists';
    this.spawnAircraft();
    if (isNew) {
      const v = this.spawnVehicleAt('sports', sx + 6, sz - 6, 1.2, 0xd62828);
      v.mode = 'parked';
      v.tag = 'starter';
      v.keep = true;
    }
    this.populate(true);
    this.missions.refresh();
    this.mode = 'play';
    input.reset();
    input.enabled = true;
    this.ui.touch = input.touchMode;
    if (isNew) this.playIntro();
    else this.toast('Game loaded', '#7fd8ff');
    this.resize();
    this.pushUI();
    if (!input.touchMode) this.renderer.domElement.requestPointerLock?.();
  }

  populate(initial: boolean) {
    const n = initial ? 60 : 1;
    for (let i = 0; i < n; i++) spawnAmbient(this, 0.5, true);
  }

  spawnAircraft() {
    this.aircraftSpots = [
      { type: 'plane', x: 540, z: 775, h: Math.PI / 2, respawn: 0 },
      { type: 'plane', x: 640, z: 775, h: Math.PI / 2, respawn: 0 },
      { type: 'heli1', x: 410, z: 762, h: Math.PI / 2, respawn: 0 },
      { type: 'heli1', x: 440, z: 762, h: Math.PI / 2, respawn: 0 },
      { type: 'heli2', x: 785, z: 762, h: Math.PI / 2, respawn: 0 },
    ];
    for (const s of this.aircraftSpots) {
      const v = this.spawnVehicleAt(s.type, s.x, s.z, s.h);
      v.keep = true;
      v.tag = 'spot';
    }
  }

  pause() {
    if (this.mode !== 'play') return;
    this.mode = 'paused';
    input.reset();
    if (document.pointerLockElement) document.exitPointerLock();
    this.pushUI();
  }
  resume() {
    if (this.mode !== 'paused' && this.mode !== 'map') return;
    this.mode = 'play';
    input.reset();
    if (!input.touchMode) this.renderer.domElement.requestPointerLock?.();
    this.pushUI();
  }
  openMap(on: boolean) {
    if (on && this.mode === 'play') {
      this.mode = 'map';
      if (document.pointerLockElement) document.exitPointerLock();
      input.reset();
    } else if (!on && this.mode === 'map') {
      this.mode = 'play';
      if (!input.touchMode) this.renderer.domElement.requestPointerLock?.();
    }
    this.pushUI();
  }
  quitToTitle() {
    this.recordScore();
    this.mode = 'title';
    this.missions.reset();
    for (const v of this.vehicles) this.scene.remove(v.group);
    this.vehicles = [];
    this.humans = [];
    this.pveh = null;
    this.wanted = 0;
    if (document.pointerLockElement) document.exitPointerLock();
    this.populate(true);
    this.pushUI();
  }
  recordScore() {
    if (this.score <= 0 && this.missionsDone === 0) return;
    submitScore({
      id: this.runId,
      name: this.player ? this.player.name : 'Player',
      score: Math.round(this.score),
      missions: this.missionsDone,
      kills: this.kills,
      cash: Math.round(this.cash),
      date: new Date().toLocaleDateString(),
    });
  }
  addScore(n: number) {
    this.score += n;
  }
  addCash(n: number) {
    this.cash += n;
    if (n > 0) this.score += n * 0.5;
  }

  saveGame() {
    const p = this.player;
    const d: SaveData = {
      female: this.female,
      cash: this.cash,
      score: this.score,
      kills: this.kills,
      done: [...this.done],
      props: [...this.props],
      x: p.x,
      z: p.z,
      hour: this.world.hour,
      weapons: this.weapons,
      hp: p.hp,
      armor: p.armor,
      runId: this.runId,
      missionsDone: this.missionsDone,
      stamp: new Date().toLocaleString(),
      playtime: this.playtime,
    };
    save(SAVE_KEY, d);
    this.recordScore();
    this.toast('Game saved', '#7fd8ff');
    sound.pickup();
  }

  // ---------------- spawning ----------------
  spawnHuman(kind: Human['kind'], x: number, z: number, opts: Partial<Human> = {}) {
    const h = new Human(kind);
    h.x = x;
    h.z = z;
    Object.assign(h, opts);
    this.humans.push(h);
    return h;
  }
  spawnVehicleAt(type: string, x: number, z: number, heading: number, color?: number) {
    const v = new Vehicle(type, color);
    v.x = x;
    v.z = z;
    v.heading = heading;
    this.vehicles.push(v);
    this.scene.add(v.group);
    v.updateVisual(0, 0);
    return v;
  }
  poiPos(key: string): P {
    const p = this.world.poi[key];
    return p ? { x: p.x, z: p.z } : { x: 0, z: 0 };
  }
  /** spawn vehicle parked at kerb next to a POI */
  spawnVehicleAtPoi(type: string, key: string, color?: number) {
    const p = this.world.poi[key];
    if (VSPEC[type].cat !== 'car') {
      const v = this.spawnVehicleAt(type, p.x, p.z, Math.PI / 2, color);
      return v;
    }
    const exact = p.rx === p.x && p.rz === p.z;
    if (exact) return this.spawnVehicleAt(type, p.x, p.z, Math.atan2(p.tx, p.tz), color);
    const px = p.rx + p.nx * 4.2,
      pz = p.rz + p.nz * 4.2;
    return this.spawnVehicleAt(type, px, pz, Math.atan2(p.tx, p.tz), color);
  }
  removeVehicle(v: Vehicle) {
    const i = this.vehicles.indexOf(v);
    if (i >= 0) this.vehicles.splice(i, 1);
    this.scene.remove(v.group);
    if (v.driver) v.driver.veh = null;
    if (v.passenger) v.passenger.veh = null;
    if (this.pveh === v) this.pveh = null;
  }
  removeHuman(h: Human) {
    const i = this.humans.indexOf(h);
    if (i >= 0) this.humans.splice(i, 1);
    if (h.veh) {
      if (h.veh.driver === h) h.veh.driver = null;
      if (h.veh.passenger === h) h.veh.passenger = null;
    }
    if (this.lockTarget === h) this.lockTarget = null;
  }
  seat(h: Human, v: Vehicle, seat: 'driver' | 'pass') {
    h.veh = v;
    h.seat = seat;
    if (seat === 'driver') v.driver = h;
    else v.passenger = h;
    h.state = 'drive';
    this.placeInVehicle(h);
  }
  seatOffset(v: Vehicle, seat: 'driver' | 'pass') {
    const sgn = seat === 'driver' ? 1 : -1;
    if (v.cat === 'car') return { lx: sgn * v.spec.wid * 0.22, lz: v.spec.len * (v.type === 'van' ? 0.2 : 0.06), sy: 0.6 };
    if (v.type === 'plane') return { lx: sgn * 0.45, lz: 0.9, sy: 1.15 };
    if (v.type === 'heli1') return { lx: sgn * 0.4, lz: 1.1, sy: 1.15 };
    return { lx: seat === 'driver' ? 0 : 0, lz: seat === 'driver' ? 2.2 : 1.0, sy: 1.2 };
  }
  placeInVehicle(h: Human) {
    const v = h.veh;
    if (!v) return;
    const o = this.seatOffset(v, h.seat);
    h.x = v.wx(o.lx, o.lz);
    h.z = v.wz(o.lx, o.lz);
    h.y = v.y + o.sy - 0.88;
    h.heading = v.heading;
    h.vx = h.vz = 0;
    h.lying = 0;
  }

  // ---------------- ui ----------------
  makeUI(): UIState {
    return {
      mode: 'title', hp: 100, armor: 0, cash: 0, score: 0,
      weapon: { id: 'fists', name: 'Fists', mag: 0, reserve: 0, melee: true },
      wanted: 0, flash: false, mission: null, sub: null, banner: null, prompt: null, wheel: null, dialog: null,
      time: '12:00', area: '', veh: null, toasts: [], letterbox: false, hint: '', fps: 60, touch: input.touchMode, deviceMode: this.deviceMode, detectedMobile: this.detectedMobile, boundary: false,
      lock: null, scope: false, aiming: false, radio: '', gps: '', name: '', wantedCool: 0, hasSave: false, quality: 'high', hurt: 0, owned: [], pickups: 0,
    };
  }
  toast(text: string, color?: string) {
    this.toasts.push({ id: this.toastId++, text, color, t: 4.5 });
    if (this.toasts.length > 5) this.toasts.shift();
  }
  showBanner(b: UIState['banner'], t = 4) {
    this.banner = b;
    this.bannerT = t;
    this.pushUI();
  }
  say(who: string, text: string, t = 4, color?: string) {
    this.sub = { who, text, color };
    this.subT = t;
  }
  pushUI() {
    const u = this.ui;
    const p = this.player;
    u.mode = this.mode;
    if (p) {
      u.hp = Math.max(0, p.hp);
      u.armor = p.armor;
      u.name = p.name;
    }
    u.cash = this.cash;
    u.score = Math.round(this.score);
    const w = WEAPONS[this.curW];
    const ws = this.weapons[this.curW];
    u.weapon = { id: w.id, name: w.name, mag: ws.mag, reserve: ws.reserve, melee: w.id === 'fists' };
    u.wanted = this.wanted;
    u.flash = this.wanted > 0 && !this.copSeen;
    u.wantedCool = this.wanted > 0 ? clamp(this.coolT / (12 + this.wanted * 3), 0, 1) : 0;
    u.mission = this.missions.uiState();
    u.sub = this.sub;
    u.banner = this.banner;
    u.dialog = this.dialogState;
    u.letterbox = this.mode === 'cut';
    const hr = this.world.hour;
    u.time = String(Math.floor(hr)).padStart(2, '0') + ':' + String(Math.floor((hr % 1) * 60)).padStart(2, '0');
    if (p) u.area = this.world.zoneAt(p.x, p.z).name;
    const v = this.pveh;
    u.veh = v ? { name: v.spec.name, speed: Math.round(v.speed * 3.6), hp: clamp(v.hp / v.maxHp, 0, 1), air: v.cat !== 'car', alt: Math.round(v.y), kind: v.cat } : null;
    u.toasts = this.toasts.map((t) => ({ id: t.id, text: t.text, color: t.color }));
    u.hint = this.hint;
    u.fps = Math.round(this.fps);
    u.touch = input.touchMode;
    u.deviceMode = this.deviceMode;
    u.detectedMobile = this.detectedMobile;
    u.boundary = this.boundaryWarn;
    u.lock = this.lock2d;
    u.wheel = this.wheelOpen ? { open: true, index: this.wheelIndex } : null;
    u.scope = this.curW === 'sniper' && input.aim && !this.pveh && this.mode === 'play';
    u.aiming = (input.aim || input.fire) && !this.pveh && this.mode === 'play';
    u.radio = this.pveh && this.pveh.cat === 'car' ? this.radioName : '';
    u.gps = this.route.length ? this.routeLabel() : '';
    u.hasSave = this.hasSave();
    u.quality = this.quality;
    u.hurt = this.hurt;
    u.owned = WHEEL.map((w) => this.weapons[w].have);
    this.listeners.forEach((l) => l());
  }
  routeLabel() {
    let d = 0;
    for (let i = 1; i < this.route.length; i++) d += Math.hypot(this.route[i].x - this.route[i - 1].x, this.route[i].z - this.route[i - 1].z);
    return d > 1000 ? (d / 1000).toFixed(1) + ' km' : Math.round(d / 10) * 10 + ' m';
  }

  // ---------------- dialogs (safehouse, shop, property) ----------------
  openDialog(kind: string, id?: string) {
    this.dialogCtx = { kind, id };
    this.mode = 'dialog';
    if (document.pointerLockElement) document.exitPointerLock();
    input.reset();
    this.refreshDialog();
  }
  refreshDialog() {
    const c = this.dialogCtx;
    if (!c) return;
    if (c.kind === 'save') {
      this.dialogState = {
        kind: 'save',
        title: 'Safehouse',
        lines: ['Your bed is made. The neon outside buzzes all night.'],
        options: [
          { id: 'save', label: 'Save Game', sub: 'Write progress to this device' },
          { id: 'sleep', label: 'Sleep until morning', sub: 'Skip to 08:00' },
          { id: 'close', label: 'Leave' },
        ],
      };
    } else if (c.kind === 'shop') {
      this.dialogState = {
        kind: 'shop',
        title: 'Gun & Ammo — cash ' + fmtMoney(this.cash),
        options: [
          ...SHOP_ITEMS.map((it) => ({ id: it.id, label: it.name, sub: fmtMoney(it.price) + (it.ammo ? ' · +' + it.ammo + ' rounds' : ''), disabled: this.cash < it.price })),
          { id: 'close', label: 'Leave' },
        ],
      };
    } else if (c.kind === 'property') {
      const pr = PROPERTIES.find((p) => p.id === c.id)!;
      this.dialogState = {
        kind: 'property',
        title: pr.name,
        lines: [pr.blurb, `Price ${fmtMoney(pr.price)} · Income ${fmtMoney(pr.income)}/hour`],
        options: [{ id: 'buy', label: 'Buy ' + fmtMoney(pr.price), disabled: this.cash < pr.price }, { id: 'close', label: 'Not now' }],
      };
    }
    this.pushUI();
  }
  dialogChoose(id: string) {
    const c = this.dialogCtx;
    if (!c) return;
    sound.ui();
    if (id === 'close') return this.closeDialog();
    if (c.kind === 'save') {
      if (id === 'save') {
        this.saveGame();
        this.player.hp = Math.max(this.player.hp, 100);
      }
      if (id === 'sleep') {
        this.world.setTime(8);
        this.player.hp = 100;
        this.toast('You slept until morning. Health restored.', '#aaddff');
      }
      return this.closeDialog();
    }
    if (c.kind === 'shop') {
      const it = SHOP_ITEMS.find((i) => i.id === id)!;
      if (this.cash >= it.price) {
        this.cash -= it.price;
        if (it.id === 'armor') this.player.armor = 100;
        else if (it.id === 'health') this.player.hp = 100;
        else giveWeapon(this, it.id as WId, it.ammo);
        sound.pickup();
        this.toast('Purchased ' + it.name, '#7dff9a');
      }
      return this.refreshDialog();
    }
    if (c.kind === 'property' && id === 'buy') {
      const pr = PROPERTIES.find((p) => p.id === c.id)!;
      if (this.cash >= pr.price) {
        this.cash -= pr.price;
        this.props.add(pr.id);
        this.addScore(pr.price * 0.1);
        this.showBanner({ kind: 'unlock', title: 'PROPERTY PURCHASED', sub: pr.name + ' — safehouse & income unlocked', color: '#7dff9a' }, 4.5);
        sound.fanfare();
      }
      this.closeDialog();
    }
  }
  closeDialog() {
    this.dialogState = null;
    this.dialogCtx = null;
    if (this.mode === 'dialog') {
      this.mode = 'play';
      input.reset();
      if (!input.touchMode) this.renderer.domElement.requestPointerLock?.();
    }
    this.pushUI();
  }

  // ---------------- cutscenes ----------------
  startCut(shots: CutShot[], onDone: () => void) {
    this.mode = 'cut';
    this.cut = { shots, i: 0, t: 0, onDone };
    input.reset();
    if (document.pointerLockElement) document.exitPointerLock();
    this.sub = null;
    this.beginShot();
    this.pushUI();
  }
  beginShot() {
    const c = this.cut;
    if (!c) return;
    const s = c.shots[c.i];
    if (s.text) this.say(s.who || '', s.text, 999, s.color);
    else this.sub = null;
    this.pushUI();
  }
  endCut() {
    const c = this.cut;
    this.cut = null;
    this.sub = null;
    this.mode = 'play';
    input.reset();
    if (!input.touchMode) this.renderer.domElement.requestPointerLock?.();
    c?.onDone();
    this.pushUI();
  }
  updateCut(dt: number) {
    const c = this.cut;
    if (!c) return;
    const s = c.shots[c.i];
    c.t += dt;
    const k = clamp(c.t / s.dur, 0, 1);
    const e = k * k * (3 - 2 * k) * 0.5 + k * 0.5;
    const from = s.from(),
      to = s.to ? s.to() : from;
    const look = s.look();
    this.camPos.set(from.x + (to.x - from.x) * e, from.y + (to.y - from.y) * e, from.z + (to.z - from.z) * e);
    this.camLook.lerp(look, 1 - Math.exp(-8 * dt));
    if (c.t === dt) this.camLook.copy(look);
    if (input.hit('Space') || input.hit('Enter') || input.hit('MouseLeft') || input.hit('NextBtn')) {
      if (c.t > 0.35) c.t = s.dur;
    }
    if (input.hit('Escape')) {
      this.endCut();
      return;
    }
    if (c.t >= s.dur) {
      c.i++;
      c.t = 0;
      if (c.i >= c.shots.length) this.endCut();
      else this.beginShot();
    }
  }
  playIntro() {
    const sx = this.player.x,
      sz = this.player.z;
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    const shots: CutShot[] = [
      { dur: 4.2, from: () => V(sx + 120, 140, sz + 380), to: () => V(sx + 60, 90, sz + 160), look: () => V(0, 30, sz - 120), who: '', text: 'Mirage City. Two million people. One thousand ways to lose everything.' },
      { dur: 4.2, from: () => V(-150, 190, 40), to: () => V(-40, 70, 20), look: () => V(110, 40, -60), who: '', text: 'Everybody comes here chasing the same lie — that tonight, the house might blink.' },
      { dur: 4.4, from: () => V(sx + 24, 14, sz + 24), to: () => V(sx + 9, 3.4, sz + 8), look: () => V(sx, 1.4, sz), who: this.player.name, color: '#ffdd66', text: "Eight hours on a bus and my cousin's already late. Welcome to Vegas, I guess." },
    ];
    this.startCut(shots, () => {
      this.say('', 'Walk into the gold A1 marker, or jack that red Vigor GT with [F].', 7);
      this.toast('Tip: scroll the mouse wheel to open the weapon wheel · M for the map', '#ffcc33');
    });
  }

  // ---------------- main loop ----------------
  loop(now: number) {
    requestAnimationFrame((t) => this.loop(t));
    let dt = (now - this.last) / 1000;
    this.last = now;
    if (dt > 0.1) dt = 0.1;
    dt = Math.min(dt, 0.05);
    this.fpsAcc += dt;
    this.fpsN++;
    if (this.fpsAcc > 1) {
      this.fps = this.fpsN / this.fpsAcc;
      this.fpsAcc = 0;
      this.fpsN = 0;
      this.adapt();
    }
    this.elapsed += dt;
    try {
      this.step(dt);
    } catch (e) {
      console.error(e);
    }
    this.render(dt);
    input.endFrame();
  }

  adapt() {
    if (this.fps < 40) this.slowFrames++;
    else this.slowFrames = Math.max(0, this.slowFrames - 1);
    if (this.slowFrames >= 2 && this.pixelRatio > 0.7) {
      this.pixelRatio = Math.max(0.7, this.pixelRatio - 0.15);
      this.renderer.setPixelRatio(this.pixelRatio);
      this.renderer.setSize(innerWidth, innerHeight);
      this.fx.setScale(innerHeight * this.pixelRatio * 0.5 / Math.tan((this.camera.fov * Math.PI) / 360));
      this.slowFrames = 0;
      if (this.pixelRatio < 0.9 && this.renderer.shadowMap.enabled) {
        this.renderer.shadowMap.enabled = false;
        this.world.sun.castShadow = false;
        this.quality = 'low';
      }
    }
  }

  step(rawDt: number) {
    const m = this.mode;
    // timers that run in all modes
    for (const t of this.toasts) t.t -= rawDt;
    this.toasts = this.toasts.filter((t) => t.t > 0);
    if (this.bannerT > 0) {
      this.bannerT -= rawDt;
      if (this.bannerT <= 0) this.banner = null;
    }
    if (this.subT > 0 && m !== 'cut') {
      this.subT -= rawDt;
      if (this.subT <= 0) this.sub = null;
    }
    this.uiT += rawDt;
    if (m === 'title') {
      this.titleAng += rawDt * 0.05;
      const a = this.titleAng;
      const cx = 30 + Math.sin(a * 0.7) * 40,
        cz = 100 + Math.cos(a * 0.5) * 120;
      this.camPos.set(cx + Math.cos(a) * 160, 58 + Math.sin(a * 2) * 14, cz + Math.sin(a) * 160);
      this.camLook.set(cx, 18, cz);
      this.focus(cx, cz);
      this.world.setTime(this.world.hour + rawDt * 0.02);
      this.simulate(rawDt);
      if (this.uiT > 0.25) {
        this.uiT = 0;
        this.pushUI();
      }
      return;
    }
    if (m === 'paused' || m === 'dialog' || m === 'map') {
      if (m === 'map' && (input.hit('KeyM') || input.hit('Escape'))) this.openMap(false);
      if (m === 'paused' && input.hit('Escape')) this.resume();
      if (m === 'dialog' && input.hit('Escape')) this.closeDialog();
      if (this.uiT > 0.1) {
        this.uiT = 0;
        this.pushUI();
      }
      return;
    }
    // slow-mo on death
    if (m === 'dead' || m === 'busted') {
      this.deadT += rawDt;
      this.ts = damp(this.ts, 0.25, 3, rawDt);
      if ((input.hit('KeyR') || input.hit('Enter') || input.hit('Space') || input.hit('MouseLeft') || input.hit('RespawnBtn')) && this.deadT > 0.8) this.respawn();
    } else this.ts = damp(this.ts, 1, 4, rawDt);
    const dt = rawDt * (m === 'dead' || m === 'busted' ? this.ts : 1);

    if (m === 'cut') {
      this.updateCut(rawDt);
      this.simulate(rawDt, true);
    } else {
      this.playtime += rawDt;
      if (m === 'play') {
        if (input.hit('Escape') || input.hit('KeyP') || input.hit('PauseBtn')) return this.pause();
        if (input.hit('KeyM') || input.hit('MapBtn')) return this.openMap(true);
        if (input.hit('KeyN')) {
          this.quality = this.quality;
        }
      }
      if (m === 'play') updatePlayer(this, dt);
      else if (this.player) {
        // dead: still tick player vs world
        this.player.lying = damp(this.player.lying, 1, 6, dt);
      }
      this.focus(this.player.x, this.player.z);
      this.simulate(dt);
      this.missions.update(dt);
      this.updateCamera(dt);
    }
    // gameplay-hud timers
    if (this.uiT > 0.1) {
      this.uiT = 0;
      this.pushUI();
    }
  }

  fx2 = 0;
  fz2 = 0;
  focus(x: number, z: number) {
    this.fx2 = x;
    this.fz2 = z;
  }

  simulate(dt: number, cutscene = false) {
    const t = this.elapsed;
    this.world.setTime(this.world.hour + (dt * 40) / 3600);
    if (!cutscene) this.incomeT += dt;
    if (this.incomeT > 36 && this.props.size) {
      this.incomeT = 0;
      let inc = 0;
      for (const p of PROPERTIES) if (this.props.has(p.id)) inc += p.income;
      if (inc) {
        this.addCash(inc);
        this.toast('Property income ' + fmtMoney(inc), '#7dff9a');
      }
    }
    updateAI(this, dt);
    spawnAmbient(this, dt, false);
    collideAll(this, dt);
    updateProjectiles(this, dt);
    updatePickups(this, dt);
    if (this.mode !== 'title') updateWanted(this, dt);
    // vehicles visuals + fx
    for (const v of this.vehicles) {
      v.updateVisual(dt, t);
      const d = Math.hypot(v.x - this.fx2, v.z - this.fz2);
      v.group.visible = d < 420;
      if (v.wreck) {
        v.wreckT += dt;
        if (v.cat === 'car' && !v.keep && v.wreckT > 60 && d > 80) v.mode = 'remove';
      }
      if (v.hp < v.maxHp * 0.4 && d < 120) {
        v.smokeT -= dt;
        if (v.smokeT <= 0) {
          v.smokeT = v.burning > 0 ? 0.06 : 0.14;
          const fxp = v.wx(0, v.spec.len * 0.35),
            fzp = v.wz(0, v.spec.len * 0.35);
          this.fx.smoke(fxp, v.y + 1.1, fzp, 1.4, v.burning > 0 ? 0.08 : 0.35);
          if (v.burning > 0 || v.wreck) this.fx.fire(fxp, v.y + 0.9, fzp, 1.6);
        }
      }
    }
    // remove marked
    for (let i = this.vehicles.length - 1; i >= 0; i--) {
      const v = this.vehicles[i];
      if (v.mode === 'remove') {
        if (v.tag === 'spot') {
          const sp = this.aircraftSpots.find((s) => s.type === v.type && Math.hypot(s.x - v.x, s.z - v.z) < 4000);
          if (sp) sp.respawn = 45;
        }
        this.removeVehicle(v);
      }
    }
    for (const s of this.aircraftSpots) {
      if (s.respawn > 0) {
        s.respawn -= dt;
        if (s.respawn <= 0) {
          const near = this.vehicles.find((q) => q.tag === 'spot' && q.type === s.type && Math.hypot(q.x - s.x, q.z - s.z) < 15);
          if (near || Math.hypot(this.fx2 - s.x, this.fz2 - s.z) < 140) s.respawn = 10;
          else {
            const v = this.spawnVehicleAt(s.type, s.x, s.z, s.h);
            v.keep = true;
            v.tag = 'spot';
          }
        }
      }
    }
    // events decay
    for (let i = this.events.length - 1; i >= 0; i--) if (t - this.events[i].t > 3) this.events.splice(i, 1);
    this.fx.update(dt);
    this.world.update(dt, this.fx2, 0, this.fz2);
    // audio
    const pv = this.pveh;
    if (pv && this.mode !== 'title') {
      const air = pv.cat !== 'car';
      const rpm = air ? (pv.cat === 'plane' ? pv.thr : pv.rotor) : clamp(Math.abs(pv.vf) / pv.spec.maxSpeed, 0, 1);
      sound.engine(true, rpm, Math.abs(pv.throttleIn), air);
    } else sound.engine(false, 0, 0);
    this.shake = damp(this.shake, 0, 5, dt);
  }

  respawn() {
    const p = this.player;
    const wasBusted = this.mode === 'busted';
    this.recordScore();
    const key = wasBusted ? 'police' : 'hospital';
    // nearest owned property acts as respawn if not busted
    let pos = this.poiPos(key);
    if (!wasBusted && this.props.size) {
      let best = 1e9;
      for (const pr of PROPERTIES) {
        if (!this.props.has(pr.id)) continue;
        const q = this.poiPos(pr.poi);
        const d = Math.hypot(q.x - p.x, q.z - p.z);
        if (d < best) {
          best = d;
          pos = q;
        }
      }
    }
    const fee = wasBusted ? Math.min(this.cash, 300 + this.wanted * 150) : Math.min(this.cash, 500);
    this.cash -= fee;
    p.hp = 100;
    p.armor = 0;
    p.alive = true;
    p.lying = 0;
    p.state = 'walk';
    p.x = pos.x;
    p.z = pos.z;
    p.y = 0;
    p.vx = p.vz = p.vy = 0;
    p.veh = null;
    this.pveh = null;
    this.wanted = 0;
    this.heat = 0;
    this.coolT = 0;
    for (const w of WHEEL) if (w !== 'fists' && w !== 'pistol') if (!wasBusted || true) this.weapons[w].reserve = Math.floor(this.weapons[w].reserve * (wasBusted ? 0 : 0.5));
    for (const w of WHEEL) if (w !== 'fists' && this.weapons[w].reserve === 0 && this.weapons[w].mag === 0 && w !== 'pistol') this.weapons[w].have = this.weapons[w].have && !wasBusted ? true : this.weapons[w].have && !wasBusted;
    if (!this.weapons.pistol.have) giveWeapon(this, 'pistol', 24);
    else if (this.weapons.pistol.reserve < 24) this.weapons.pistol.reserve = 24;
    this.curW = 'pistol';
    this.mode = 'play';
    this.ts = 1;
    this.banner = null;
    this.deadT = 0;
    this.missions.onPlayerRespawn();
    this.toast(wasBusted ? 'Released from custody. Fine paid: ' + fmtMoney(fee) : 'Discharged from hospital. Bill: ' + fmtMoney(fee), '#ff9a9a');
    this.camYaw = p.heading;
    input.reset();
    if (!input.touchMode) this.renderer.domElement.requestPointerLock?.();
    this.pushUI();
  }

  playerDied(busted: boolean) {
    if (this.mode === 'dead' || this.mode === 'busted') return;
    this.mode = busted ? 'busted' : 'dead';
    this.deadT = 0;
    this.shake = 1;
    const p = this.player;
    if (this.pveh) {
      const v = this.pveh;
      if (v.driver === p) v.driver = null;
      p.veh = null;
      this.pveh = null;
      p.x = v.wx(1.5, 0);
      p.z = v.wz(1.5, 0);
      p.y = 0;
    }
    this.recordScore();
    this.missions.onPlayerDown(busted);
    this.showBanner({ kind: busted ? 'busted' : 'wasted', title: busted ? 'BUSTED' : 'WASTED', sub: 'Press R / Enter / Tap to restart instantly', color: busted ? '#5aa0ff' : '#ff3a3a' }, 999);
    sound.fail();
    if (document.pointerLockElement) document.exitPointerLock();
  }

  // ---------------- camera ----------------
  updateCamera(dt: number) {
    const p = this.player;
    const v = this.pveh;
    const cam = this.camera;
    if (this.mode === 'cut') {
      cam.position.copy(this.camPos);
      cam.lookAt(this.camLook);
      cam.fov = damp(cam.fov, 45, 4, dt);
      cam.updateProjectionMatrix();
      return;
    }
    // mouse / touch look
    const sens = input.touchMode ? 0.0052 : 0.0023;
    const dx = input.lookDX * sens,
      dy = input.lookDY * sens;
    if (this.mode === 'play') {
      if (v) {
        this.camOff -= dx;
        this.camPitch = clamp(this.camPitch + dy * 0.8, -0.1, 0.9);
        if (dx !== 0 || dy !== 0) this.camIdle = 0;
        else this.camIdle += dt;
        if (this.camIdle > 1.3 && !input.down('KeyC')) {
          this.camOff = damp(this.camOff, 0, 2.2, dt);
          this.camPitch = damp(this.camPitch, v.cat === 'car' ? 0.22 : 0.15, 1.5, dt);
        }
        if (input.down('KeyC')) this.camOff = damp(this.camOff, Math.PI, 8, dt);
      } else {
        this.camYaw -= dx;
        this.camPitch = clamp(this.camPitch + dy, -0.9, 1.0);
      }
    }
    let tx = p.x,
      ty = p.y + 1.55,
      tz = p.z;
    let dist = 4.4;
    let height = 0;
    let fovT = 68;
    const aiming = !v && this.mode === 'play' && (input.aim || (input.fire && WEAPONS[this.curW].id !== 'fists'));
    this.camAimBlend = damp(this.camAimBlend, aiming ? 1 : 0, 9, dt);
    let yaw = this.camYaw;
    if (v) {
      const heading = v.heading;
      if (v.cat === 'car') {
        const hSpeed = v.speed;
        yaw = heading + (hSpeed > 1 && v.vf < -1 ? Math.PI : 0) + this.camOff;
        dist = 7.4 + hSpeed * 0.07;
        height = 1.9;
        fovT = 68 + clamp(hSpeed / v.spec.maxSpeed, 0, 1) * 18;
        tx = v.x;
        ty = v.y + 1.4;
        tz = v.z;
      } else {
        yaw = heading + this.camOff;
        dist = v.cat === 'plane' ? 17 : 15;
        height = v.cat === 'plane' ? 4.5 : 3.8;
        fovT = 72 + clamp(v.speed / 60, 0, 1) * 10;
        tx = v.x;
        ty = v.y + 2.2;
        tz = v.z;
      }
      this.camYaw = damp(this.camYaw, yaw, 12, dt);
      // keep camYaw unwrap
      this.camYaw = yaw - angDiff(this.camYaw, yaw) * 0 + angDiff(yaw, this.camYaw) * 0;
      this.camYaw = yaw;
    }
    if (aiming) {
      dist = 2.6;
      fovT = this.curW === 'sniper' ? 24 : 52;
    }
    dist = dist * (1 - this.camAimBlend * 0.0) ;
    const sy = Math.sin(this.camYaw),
      cy = Math.cos(this.camYaw);
    const shoulder = v ? 0 : 0.55 + this.camAimBlend * 0.35;
    const rx = -cy,
      rz = sy; // right vector
    tx += rx * shoulder;
    tz += rz * shoulder;
    const cp = Math.cos(this.camPitch),
      sp = Math.sin(this.camPitch);
    let ox = -sy * cp * dist,
      oy = sp * dist + height,
      oz = -cy * cp * dist;
    // camera collision
    const ex = tx + ox,
      ez = tz + oz;
    const len = Math.hypot(ox, oz);
    if (len > 0.1) {
      const hit = this.world.ray(tx, ty, tz, ox / len, 0, oz / len, len + 0.5);
      if (hit >= 0 && hit < len + 0.4) {
        const k = Math.max(0.35, (hit - 0.4) / len);
        ox *= k;
        oz *= k;
        oy *= Math.max(0.5, k);
      }
    }
    void ex;
    void ez;
    let cx = tx + ox,
      cyv = ty + oy,
      cz = tz + oz;
    cyv = Math.max(cyv, 0.6);
    // smooth camera on foot (not rigid)
    if (this.camPos.lengthSq() < 1 || this.camPos.distanceTo(new THREE.Vector3(cx, cyv, cz)) > 60) this.camPos.set(cx, cyv, cz);
    const k = v ? 1 - Math.exp(-14 * dt) : 1 - Math.exp(-26 * dt);
    this.camPos.x += (cx - this.camPos.x) * k;
    this.camPos.y += (cyv - this.camPos.y) * k;
    this.camPos.z += (cz - this.camPos.z) * k;
    // look target
    const lookDist = 12;
    const lx = tx + sy * cp * lookDist * 0.0 + Math.sin(this.camYaw) * lookDist,
      lz = tz + Math.cos(this.camYaw) * lookDist;
    const ly = ty - Math.sin(this.camPitch) * lookDist * (v ? 0.3 : 1) + (v ? 0 : 0);
    this.camLook.set(lx, ly, lz);
    const shk = this.shake * this.shake;
    cam.position.copy(this.camPos);
    if (shk > 0.0001) {
      cam.position.x += rand(-1, 1) * shk * 0.6;
      cam.position.y += rand(-1, 1) * shk * 0.6;
      cam.position.z += rand(-1, 1) * shk * 0.6;
    }
    cam.lookAt(this.camLook);
    if (shk > 0.0001) cam.rotation.z += rand(-1, 1) * shk * 0.03;
    if (this.mode === 'dead' || this.mode === 'busted') {
      cam.position.y += Math.min(this.deadT * 3, 9);
      cam.lookAt(p.x, p.y + 0.5, p.z);
    }
    this.fov = damp(this.fov, fovT, 6, dt);
    if (Math.abs(cam.fov - this.fov) > 0.05) {
      cam.fov = this.fov;
      cam.updateProjectionMatrix();
      this.fx.setScale(innerHeight * this.pixelRatio * 0.5 / Math.tan((cam.fov * Math.PI) / 360));
    }
  }

  render(dt: number) {
    const cam = this.camera;
    if (this.mode === 'title') {
      cam.position.copy(this.camPos);
      cam.lookAt(this.camLook);
      if (cam.fov !== 62) {
        cam.fov = 62;
        cam.updateProjectionMatrix();
        this.fx.setScale(innerHeight * this.pixelRatio * 0.5 / Math.tan((cam.fov * Math.PI) / 360));
      }
    }
    // gather visible humans
    const list: Human[] = [];
    for (const h of this.humans) {
      if (Math.abs(h.x - cam.position.x) > 230 || Math.abs(h.z - cam.position.z) > 230) continue;
      if (h === this.player && this.mode === 'cut' && false) continue;
      list.push(h);
    }
    this.hr.render(list, this.elapsed);
    this.world.sky.position.copy(cam.position);
    this.renderer.render(this.scene, cam);
    void dt;
  }

  /** Blips for minimap/map */
  getBlips(): Blip[] {
    return this.missions.blips();
  }
  // helpers used by other modules
  nearestVehicle(x: number, z: number, maxD: number, filter?: (v: Vehicle) => boolean) {
    let best: Vehicle | null = null,
      bd = maxD;
    for (const v of this.vehicles) {
      if (filter && !filter(v)) continue;
      const d = Math.hypot(v.x - x, v.z - z) - v.spec.len * 0.4;
      if (d < bd) {
        bd = d;
        best = v;
      }
    }
    return best;
  }
  randomRoadPoint(cx: number, cz: number, rmin: number, rmax: number) {
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * Math.PI * 2,
        r = rand(rmin, rmax);
      const n = this.world.net.nearest(cx + Math.cos(a) * r, cz + Math.sin(a) * r, 80);
      if (n && Math.max(Math.abs(n.px), Math.abs(n.pz)) < 860) return n;
    }
    return null;
  }
  playerWeaponList() {
    return WHEEL.filter((w) => this.weapons[w].have);
  }
  switchWeaponTo(w: WId) {
    switchWeapon(this, w);
  }
  doEnterExit() {
    enterExit(this);
  }
  explodeAt(x: number, y: number, z: number, r = 12, d = 220) {
    explode(this, x, y, z, r, d, 'enemy');
  }
  killIt(h: Human) {
    killHuman(this, h, 'enemy', 0, 0);
  }
  setWanted(n: number) {
    setWanted(this, n);
  }
  randomPick<T>(a: T[]): T {
    return pick(a);
  }
}

export interface CutShot {
  dur: number;
  from: () => THREE.Vector3;
  to?: () => THREE.Vector3;
  look: () => THREE.Vector3;
  who?: string;
  text?: string;
  color?: string;
}
