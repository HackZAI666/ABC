export type WId = 'fists' | 'pistol' | 'smg' | 'shotgun' | 'rifle' | 'sniper' | 'rpg' | 'grenade';
export interface WDef {
  id: WId;
  name: string;
  dmg: number;
  rate: number;
  mag: number;
  spread: number;
  range: number;
  auto: boolean;
  pellets: number;
  len: number;
  reload: number;
  maxAmmo: number;
  kick: number;
  proj?: 'rocket' | 'grenade';
}
export const WEAPONS: Record<WId, WDef> = {
  fists: { id: 'fists', name: 'Fists', dmg: 14, rate: 0.42, mag: 0, spread: 0, range: 2.2, auto: false, pellets: 1, len: 0, reload: 0, maxAmmo: 0, kick: 0 },
  pistol: { id: 'pistol', name: 'Pistol', dmg: 26, rate: 0.26, mag: 12, spread: 0.018, range: 90, auto: false, pellets: 1, len: 0.28, reload: 1.3, maxAmmo: 180, kick: 0.012 },
  smg: { id: 'smg', name: 'Micro SMG', dmg: 14, rate: 0.07, mag: 30, spread: 0.05, range: 80, auto: true, pellets: 1, len: 0.42, reload: 1.6, maxAmmo: 360, kick: 0.01 },
  shotgun: { id: 'shotgun', name: 'Pump Shotgun', dmg: 13, rate: 0.85, mag: 6, spread: 0.1, range: 38, auto: false, pellets: 8, len: 0.75, reload: 2.2, maxAmmo: 60, kick: 0.05 },
  rifle: { id: 'rifle', name: 'Assault Rifle', dmg: 22, rate: 0.095, mag: 30, spread: 0.03, range: 150, auto: true, pellets: 1, len: 0.8, reload: 1.9, maxAmmo: 300, kick: 0.014 },
  sniper: { id: 'sniper', name: 'Sniper Rifle', dmg: 120, rate: 1.1, mag: 5, spread: 0.002, range: 420, auto: false, pellets: 1, len: 1.0, reload: 2.4, maxAmmo: 30, kick: 0.06 },
  rpg: { id: 'rpg', name: 'RPG', dmg: 300, rate: 1.6, mag: 1, spread: 0, range: 300, auto: false, pellets: 1, len: 0.95, reload: 2.4, maxAmmo: 8, kick: 0.06, proj: 'rocket' },
  grenade: { id: 'grenade', name: 'Grenade', dmg: 200, rate: 0.9, mag: 1, spread: 0, range: 40, auto: false, pellets: 1, len: 0.16, reload: 0, maxAmmo: 10, kick: 0, proj: 'grenade' },
};
export const WHEEL: WId[] = ['fists', 'pistol', 'smg', 'shotgun', 'rifle', 'sniper', 'rpg', 'grenade'];
