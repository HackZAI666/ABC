// Points of interest. [x, z, exact?]  — non-exact points are snapped to the nearest sidewalk.
export const POI_DEFS: Record<string, [number, number, boolean?]> = {
  motel: [58, 470],
  spawn: [66, 440, true],
  benedetto: [24, 372],
  flamingo: [8, 160],
  imperium: [-30, 105],
  pyramid: [40, 612],
  paris: [-8, 335],
  wheel: [28, 298],
  orb: [140, 4],
  ember: [60, -300],
  skyneedle: [-100, -300],
  camelot: [150, 518],
  downtown: [30, -640],
  goldenhorse: [110, -630],
  hospital: [-132, -580],
  police: [190, -592],
  terminal: [500, 698, true],
  hangar: [640, 768, true],
  helipad: [420, 760, true],
  runway: [400, 810, true],
  milhangar: [775, 768, true],
  drylake: [-650, -598, true],
  camp: [-600, -640, true],
  quarry: [785, -268, true],
  chapel: [62, 255],
  carwash: [-272, 75],
  bar: [-385, 110],
  garage: [292, 70],
  yard: [560, -330],
  gun1: [24, -200],
  gun2: [-395, 150],
  prop_bungalow: [-372, 215],
  prop_penthouse: [14, 55],
  prop_loft: [-58, -560],
  prop_hangar: [585, 705],
  prop_ranch: [-692, -420],
  prop_motel: [430, 330],
  lobos: [-600, 150],
  club: [30, -70],
  eastclub: [470, 100],
  mesa: [380, 335],
  fremont_w: [-300, -655],
  rancho: [-470, -520],
  industrial2: [510, -420],
  lakeview: [-380, 602],
  north_end: [60, -880],
  south_end: [85, 850],
  boulder: [600, -70],
  hotel_roof: [-100, 115, true],
};

export interface PropertyDef {
  id: string;
  name: string;
  poi: string;
  price: number;
  income: number;
  req: string;
  blurb: string;
}
export const PROPERTIES: PropertyDef[] = [
  { id: 'bungalow', name: 'Sunset Bungalow', poi: 'prop_bungalow', price: 8000, income: 40, req: 'A2', blurb: 'A quiet stucco bungalow on the Westside.' },
  { id: 'motel', name: 'Pink Palms Motel', poi: 'prop_motel', price: 12000, income: 90, req: 'C3', blurb: 'Twelve rooms, one neon sign, zero questions.' },
  { id: 'loft', name: 'Downtown Loft', poi: 'prop_loft', price: 25000, income: 140, req: 'E2', blurb: 'Exposed brick above the casinos.' },
  { id: 'ranch', name: 'Desert Ranch', poi: 'prop_ranch', price: 30000, income: 120, req: 'D3', blurb: 'Acres of nothing. Perfect.' },
  { id: 'hangar', name: 'Hangar 9 Office', poi: 'prop_hangar', price: 35000, income: 180, req: 'B3', blurb: 'Your own corner of the airfield.' },
  { id: 'penthouse', name: 'Strip Penthouse', poi: 'prop_penthouse', price: 60000, income: 400, req: 'A5', blurb: 'Top floor. The whole city at your feet.' },
];

export const STORIES: Record<string, { name: string; color: string; hex: number }> = {
  A: { name: 'The House Always Wins', color: '#ffcc33', hex: 0xffcc33 },
  B: { name: 'Dust & Rotors', color: '#33ddff', hex: 0x33ddff },
  C: { name: 'Neon Nights', color: '#ff44cc', hex: 0xff44cc },
  D: { name: 'Desert Dogs', color: '#77ee55', hex: 0x77ee55 },
  E: { name: 'Street Justice', color: '#ff8833', hex: 0xff8833 },
  F: { name: 'Contracts', color: '#ff3344', hex: 0xff3344 },
  '?': { name: 'Random Encounter', color: '#ffffff', hex: 0xffffff },
};

export const SHOP_ITEMS = [
  { id: 'pistol', name: 'Pistol', price: 250, ammo: 36 },
  { id: 'smg', name: 'Micro SMG', price: 800, ammo: 90 },
  { id: 'shotgun', name: 'Pump Shotgun', price: 1100, ammo: 24 },
  { id: 'rifle', name: 'Assault Rifle', price: 2500, ammo: 90 },
  { id: 'sniper', name: 'Sniper Rifle', price: 3500, ammo: 15 },
  { id: 'rpg', name: 'RPG', price: 5000, ammo: 4 },
  { id: 'grenade', name: 'Grenades x5', price: 600, ammo: 5 },
  { id: 'armor', name: 'Body Armor', price: 500, ammo: 0 },
  { id: 'health', name: 'First Aid', price: 200, ammo: 0 },
];
