import * as THREE from 'three';
import type { Game, Blip, CutShot } from './Game';
import { Human, Vehicle } from './actors';
import { PROPERTIES, STORIES } from './poi';
import { sound } from './audio';
import { clamp, rand, pick, fmtMoney } from './util';
import type { WId } from './weapons';
import { giveWeapon } from './player';
import { spawnEnemy } from './ai';
import { pushOut } from './combat';

type Line = [string, string];
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Step = { k: string; [key: string]: any };
export interface MDef {
  id: string;
  title: string;
  giver: string;
  female?: boolean;
  look?: number;
  start: string;
  intro: Line[];
  steps: Step[];
  reward: number;
  outro?: Line[];
  req?: string;
  story: string;
  enc?: boolean;
}

const go = (at: string, text: string, o: object = {}): Step => ({ k: 'goto', at, text, ...o });
const car = (type: string, at: string, text: string, o: object = {}): Step => ({ k: 'car', type, at, text, ...o });
const drive = (to: string, text: string, o: object = {}): Step => ({ k: 'drive', to, text, ...o });
const kill = (foes: object[], text: string, o: object = {}): Step => ({ k: 'kill', foes, text, ...o });
const chase = (type: string, from: string, to: string, text: string, o: object = {}): Step => ({ k: 'chase', type, from, to, text, ...o });
const destroy = (cars: object[], text: string, o: object = {}): Step => ({ k: 'destroy', cars, text, ...o });
const lose = (stars: number, text: string): Step => ({ k: 'lose', stars, text });
const talk = (lines: Line[]): Step => ({ k: 'talk', lines });
const give = (w: WId, ammo: number): Step => ({ k: 'give', w, ammo });
const wanted = (n: number): Step => ({ k: 'wanted', n });

const mk = (id: string, title: string, giver: string, start: string, intro: Line[], steps: Step[], reward: number, o: Partial<MDef> = {}): MDef => ({ id, story: id[0], title, giver, start, intro, steps, reward, ...o });

export const MISSIONS: MDef[] = [
  // ---------- A: THE HOUSE ALWAYS WINS ----------
  mk('A1', 'Fresh Off the Bus', 'Sal Benedetto', 'benedetto', [
    ['Sal Benedetto', '{P}! Cugino! Look at you. Taller, uglier, bus-station tan.'],
    ['P', 'Sal. Your message said it was urgent.'],
    ['Sal Benedetto', "Urgent? I owe Vincent Cross eighty grand and my lot's empty. Take my Vigor — drive me to the Pink Flamingo. I gotta smile at some people."],
  ], [
    car('sports', 'benedetto', "Get into Sal's Vigor GT.", { pass: 'Sal Benedetto' }),
    drive('flamingo', 'Drive Sal to the Pink Flamingo.', { chat: [[3, 'Sal Benedetto', 'Easy on the gas, cuz. Cops love this stretch.'], [12, 'Sal Benedetto', 'This town runs on three things: money, neon, and favors owed.']] }),
    talk([['Sal Benedetto', "Pull up front. ...Cross's boys are watching. You and me are about to get rich, or very dead."]]),
  ], 500, { outro: [['Sal Benedetto', 'Come by the lot later. I got work for you.']] }),
  mk('A2', 'Collection Day', 'Sal Benedetto', 'flamingo', [
    ['Sal Benedetto', "Lenny 'Two-Fingers' Park has been skimming my take. He runs the car wash on the west side."],
    ['P', 'Skimming how much?'],
    ['Sal Benedetto', 'Enough to matter. Be... persuasive.'],
  ], [
    kill([{ at: 'carwash', n: 1, w: 'pistol', name: "Lenny 'Two-Fingers' Park", boss: true }, { at: 'carwash', n: 2, w: 'pistol' }], "Take out Lenny 'Two-Fingers' Park and his men at the car wash."),
  ], 1200, { req: 'A1' }),
  mk('A3', 'Hot Wheels', 'Sal Benedetto', 'benedetto', [
    ['Sal Benedetto', "Delroy Finch swiped my Stallion. Technically it's in his garage on Eastern. Technically it's still mine."],
    ['P', 'So we steal it back.'],
    ['Sal Benedetto', "We reclaim it. Loudly. Cops may take an interest."],
  ], [
    car('muscle', 'garage', "Take the Stallion from Delroy's garage."),
    wanted(2),
    lose(2, 'The cops are on you. Lose them.'),
    drive('benedetto', 'Bring the Stallion back to Benedetto Auto.'),
  ], 2000, { req: 'A2' }),
  mk('A4', 'Marked Cards', 'Sal Benedetto', 'imperium', [
    ['Sal Benedetto', 'Ray Calloway, card mechanic. He cleaned out Vincent Cross for six figures and now he hides near Paris Lumière.'],
    ['P', 'Guards?'],
    ['Sal Benedetto', 'Three. With machine pistols. Cross will wipe half my debt if Ray stops breathing.'],
  ], [
    kill([{ at: 'paris', n: 1, w: 'smg', name: 'Ray Calloway', boss: true }, { at: 'paris', n: 3, w: 'smg' }], 'Eliminate Ray Calloway and his guards near Paris Lumière.'),
    lose(0, 'Lose any police attention.'),
  ], 3500, { req: 'A3' }),
  mk('A5', 'All In', 'Sal Benedetto', 'benedetto', [
    ['Sal Benedetto', "Cross just called. He knows about Ray. He's cleaning house — starting with me."],
    ['P', "Then we don't wait to be cleaned."],
    ['Sal Benedetto', "The Golden Horse. His guards, then him. Don't let that limo reach the airport, {P}."],
  ], [
    kill([{ at: 'goldenhorse', n: 6, w: 'smg' }], 'Clear Vincent Cross’s guards outside the Golden Horse.'),
    chase('limo', 'goldenhorse', 'terminal', "Stop Vincent Cross's limo before it reaches the airport.", { driverName: 'Vincent Cross' }),
    talk([['P', 'The house always wins, Vincent. Unless the house is on fire.']]),
  ], 10000, { req: 'A4', outro: [['Sal Benedetto', "You're a legend, cugino. The Strip's ours."]] }),

  // ---------- B: DUST & ROTORS ----------
  mk('B1', 'First Flight', 'Jo Okafor', 'hangar', [
    ['Jo Okafor', "You Sal's cousin? Josephine Okafor. Jo. Nobody calls me Captain."],
    ['P', "I've never flown."],
    ['Jo Okafor', 'Perfect. No bad habits. The Skylark is fueled. Dry Lake and back. Shift for throttle, pull back at thirty-ish.'],
  ], [
    car('plane', 'hangar', 'Get into the Skylark.'),
    go('drylake', 'Fly to the Dry Lake.', { air: true, r: 90 }),
    go('runway', 'Land back at the airfield.', { ground: true, r: 55 }),
  ], 1500, { female: true, look: 0xc8a24a }),
  mk('B2', 'Chopper Chic', 'Jo Okafor', 'helipad', [
    ['Jo Okafor', 'A client wants the view from the Imperium rooftop. News chopper Maverick will do.'],
    ['P', 'Rotors scare me less than the ground does.'],
    ['Jo Okafor', 'W and S tilt, A and D yaw, Shift lifts. Try not to hug a skyscraper.'],
  ], [
    car('heli1', 'helipad', 'Climb into the Maverick.'),
    go('imperium', 'Fly over the Imperium casino.', { air: true, r: 60 }),
    go('helipad', 'Land back at the helipad.', { ground: true, r: 25 }),
  ], 2200, { req: 'B1', female: true, look: 0xc8a24a }),
  mk('B3', 'Hot Cargo', 'Jo Okafor', 'hangar', [
    ['Jo Okafor', 'Dmitri Volkov has crates that need to be at the Quarry strip before sunrise. I did not hear what is in them.'],
    ['P', 'And I did not ask.'],
  ], [
    car('plane', 'hangar', 'Get into the Skylark.'),
    go('quarry', 'Fly to the Quarry.', { air: true, r: 110 }),
    go('runway', 'Fly back and land.', { ground: true, r: 60 }),
  ], 3000, { req: 'B2', female: true, look: 0xc8a24a }),
  mk('B4', 'Warhawk', 'Jo Okafor', 'milhangar', [
    ['Jo Okafor', "Volkov double-crossed us. Three of his trucks are moving product. The Warhawk is in the military hangar. Don't ask how I have the keys."],
    ['P', 'Guns on a helicopter. Finally, a good idea.'],
  ], [
    car('heli2', 'milhangar', 'Take the Warhawk gunship.'),
    destroy([{ type: 'suv', at: 'yard' }, { type: 'suv', at: 'industrial2' }, { type: 'van', at: 'boulder' }], "Destroy Volkov's three vehicles. Left click fires the cannon."),
    go('milhangar', 'Return the Warhawk to the hangar.', { ground: true, r: 40 }),
  ], 6000, { req: 'B3', female: true, look: 0xc8a24a }),

  // ---------- C: NEON NIGHTS ----------
  mk('C1', 'VIP Treatment', 'Candy Vasquez', 'club', [
    ['Candy Vasquez', "{P}, darling. Candy Vasquez — I own Eclipse. Tonight's VIP is Mr. Hoshino, a very rich man who hates waiting."],
    ['P', 'Where to?'],
    ['Candy Vasquez', 'Pharaoh Palace. The limo is out front. Drive like he is made of glass.'],
  ], [
    car('limo', 'club', 'Get in the limo.', { pass: 'Mr. Hoshino' }),
    drive('pyramid', 'Drive Mr. Hoshino to the Pharaoh Palace.', { time: 160, chat: [[4, 'Mr. Hoshino', 'I have three meetings. You are making me late.'], [14, 'Mr. Hoshino', 'Smooth. Keep it smooth.']] }),
  ], 1000, { req: 'A1', female: true, look: 0xff44cc }),
  mk('C2', 'Bad Neighbors', 'Candy Vasquez', 'club', [
    ['Candy Vasquez', "Los Lobos set up a shop on Sandstone Loop. They shake down my girls. Their boss, Hector 'El Lobo' Salas, drinks there."],
    ['P', 'Message received.'],
  ], [
    kill([{ at: 'lobos', n: 1, w: 'smg', name: "Hector 'El Lobo' Salas", boss: true }, { at: 'lobos', n: 5, w: 'pistol' }], 'Wipe out Los Lobos on Sandstone Loop.'),
  ], 2500, { req: 'C1', female: true, look: 0xff44cc }),
  mk('C3', 'Rat Race', 'Candy Vasquez', 'bar', [
    ['Candy Vasquez', "Tommy 'Tiny' Walsh sold my guest list to the Lobos. He's about to run."],
    ['P', "Then I'll be fast."],
  ], [
    chase('sedan', 'bar', 'quarry', "Chase down Tommy 'Tiny' Walsh.", { driverName: "Tommy 'Tiny' Walsh" }),
  ], 3000, { req: 'C2', female: true, look: 0xff44cc }),
  mk('C4', 'Burn Notice', 'Candy Vasquez', 'club', [
    ['Candy Vasquez', 'The Lobos are throwing a party at Club Nocturne tonight. Their cars are parked out front. I would hate for them to be late to their own funerals.'],
    ['P', 'Subtle.'],
    ['Candy Vasquez', 'Never was. Take this.'],
  ], [
    give('rpg', 4),
    destroy([{ type: 'muscle', at: 'eastclub' }, { type: 'muscle', at: 'eastclub' }, { type: 'sports', at: 'eastclub' }], 'Blow up the three Lobos cars outside Club Nocturne.'),
  ], 4000, { req: 'C3', female: true, look: 0xff44cc }),

  // ---------- D: DESERT DOGS ----------
  mk('D1', 'Dry Run', 'Col. Hank Bastrop', 'carwash', [
    ['Col. Hank Bastrop', "Colonel Hank Bastrop, retired. I'm told you're reliable, {P}."],
    ['P', "I'm told a lot of things."],
    ['Col. Hank Bastrop', "Van's out back. Quarry. Don't open it. Don't bend it. Don't be late."],
  ], [
    car('van', 'carwash', 'Take the Hauler van.'),
    drive('quarry', 'Deliver the van to the Quarry.', { time: 190 }),
  ], 1800, { req: 'A2' }),
  mk('D2', 'Sandstorm', 'Col. Hank Bastrop', 'drylake', [
    ['Col. Hank Bastrop', 'A rival militia has set up at the old camp. Eight men. I want them gone before the next dust storm.'],
    ['P', 'Eight? Alone?'],
    ['Col. Hank Bastrop', 'Take this rifle. Eight is a small number.'],
  ], [
    give('rifle', 120),
    kill([{ at: 'camp', n: 8, w: 'rifle', r: 16 }], 'Wipe out the militia camp.'),
  ], 3500, { req: 'D1' }),
  mk('D3', 'Long Shot', 'Col. Hank Bastrop', 'quarry', [
    ['Col. Hank Bastrop', 'Wendell Pruitt kept ledgers he should have burned. He sits in the industrial yard with two guards.'],
    ['P', "You want him quiet."],
    ['Col. Hank Bastrop', 'Permanently. From a distance. You will find the sniper rifle useful.'],
  ], [
    give('sniper', 15),
    kill([{ at: 'yard', n: 1, w: 'pistol', name: 'Wendell Pruitt', boss: true }, { at: 'yard', n: 2, w: 'smg' }], 'Eliminate Wendell Pruitt at the industrial yard.'),
  ], 3000, { req: 'D2' }),
  mk('D4', 'Final Order', 'Maj. Dina Cho', 'drylake', [
    ['Maj. Dina Cho', "Major Dina Cho, Army CID. Bastrop sold half an armory to Volkov. He's leaving town in an SUV."],
    ['P', 'He hired me.'],
    ['Maj. Dina Cho', "Then you know exactly how he thinks. Stop that SUV."],
  ], [
    chase('suv', 'camp', 'south_end', "Stop Colonel Bastrop's SUV.", { driverName: 'Col. Hank Bastrop' }),
  ], 6000, { req: 'D3', female: true, look: 0x2a4a2a }),

  // ---------- E: STREET JUSTICE ----------
  mk('E1', 'Off the Books', 'Det. Imani Boyd', 'police', [
    ['Det. Imani Boyd', "Detective Imani Boyd. I can't touch the dealers at the industrial yard. My captain's on their payroll."],
    ['P', 'And I can.'],
    ['Det. Imani Boyd', "You can, and you never met me."],
  ], [
    kill([{ at: 'yard', n: 3, w: 'pistol' }], 'Clear out the dealers at the industrial yard.'),
  ], 1500, { req: 'A1', female: true, look: 0x3a8bff }),
  mk('E2', 'Evidence Locker', 'Det. Imani Boyd', 'police', [
    ['Det. Imani Boyd', 'An evidence bag is in a safe in the Golden Horse manager’s office. Captain Kowalski wants it gone. I want it in my hands.'],
    ['P', 'Stealing from the mob, with cops watching.'],
    ['Det. Imani Boyd', 'Welcome to Mirage City.'],
  ], [
    go('goldenhorse', 'Retrieve the evidence bag at the Golden Horse.'),
    wanted(3),
    lose(3, 'Lose the cops.'),
    go('police', 'Deliver the evidence to Det. Boyd.'),
  ], 3000, { req: 'E1', female: true, look: 0x3a8bff }),
  mk('E3', 'Dirty Laundry', 'Det. Imani Boyd', 'fremont_w', [
    ['Det. Imani Boyd', 'Two of Kowalski’s detectives are moving laundered cash. Their cruiser is parked by the Fremont underpass.'],
    ['P', 'A police car chase where I am the good guy?'],
    ['Det. Imani Boyd', "Don't get used to it."],
  ], [
    chase('police', 'fremont_w', 'rancho', 'Chase the corrupt cruiser.', { driverName: 'Det. Lyle Marsh' }),
  ], 3500, { req: 'E2', female: true, look: 0x3a8bff }),
  mk('E4', 'Badge of Honor', 'Det. Imani Boyd', 'police', [
    ['Det. Imani Boyd', 'Captain Rudy Kowalski is at the industrial lot with five men. It ends tonight.'],
    ['P', 'Back-up?'],
    ['Det. Imani Boyd', 'You are the back-up.'],
  ], [
    kill([{ at: 'industrial2', n: 5, w: 'rifle' }, { at: 'industrial2', n: 1, w: 'shotgun', name: 'Capt. Rudy Kowalski', boss: true }], 'Take down Captain Rudy Kowalski and his men.'),
  ], 7000, { req: 'E3', female: true, look: 0x3a8bff }),

  // ---------- F: CONTRACTS ----------
  mk('F1', 'Last Call', 'Mr. Smith', 'gun1', [
    ['Mr. Smith', 'You do not know me. Jimmy "Dice" Romano has been very loud at the Westside bar. Make him quiet.'],
  ], [
    kill([{ at: 'bar', n: 1, w: 'pistol', name: 'Jimmy "Dice" Romano', boss: true }], 'Eliminate Jimmy "Dice" Romano at the bar.'),
  ], 800, { look: 0x555555 }),
  mk('F2', 'Hit & Run', 'Mr. Smith', 'paris', [
    ['Mr. Smith', 'Bernie Katz is standing by the Sky Wheel. Pedestrians have accidents all the time.'],
  ], [
    kill([{ at: 'wheel', n: 1, w: 'fists', name: 'Bernie Katz', boss: true }], 'Run Bernie Katz down — or use any method you like.'),
  ], 900, { req: 'F1', look: 0x555555 }),
  mk('F3', 'Roof Job', 'Mr. Smith', 'skyneedle', [
    ['Mr. Smith', 'Dr. Aurelio Finch collects lava rocks at Ember Isle. He knows too much geology. Or something.'],
  ], [
    kill([{ at: 'ember', n: 1, w: 'pistol', name: 'Dr. Aurelio Finch', boss: true }], 'Eliminate Dr. Aurelio Finch at Ember Isle.'),
  ], 1100, { req: 'F2', look: 0x555555 }),
  mk('F4', 'Wedding Crashers', 'Mr. Smith', 'mesa', [
    ['Mr. Smith', 'A groom named Gordon Pike is about to marry into the wrong family. The chapel is on the Strip. Be quick.'],
  ], [
    kill([{ at: 'chapel', n: 1, w: 'pistol', name: 'Gordon Pike', boss: true }, { at: 'chapel', n: 2, w: 'smg' }], 'Crash the wedding and eliminate Gordon Pike.'),
  ], 1300, { req: 'F3', look: 0x555555 }),
  mk('F5', 'Pit Stop', 'Mr. Smith', 'eastclub', [
    ['Mr. Smith', 'A courier in a Vigor GT is leaving Camelot Keep with an envelope. The envelope never arrives.'],
  ], [
    chase('sports', 'camelot', 'orb', 'Stop the courier before he reaches the Orb.', { driverName: 'The Courier' }),
  ], 1600, { req: 'F4', look: 0x555555 }),
  mk('F6', 'Final Invoice', 'Mr. Smith', 'downtown', [
    ['Mr. Smith', "{P}. You've been very productive. Too productive. Do you know what happens to productive contractors?"],
    ['P', 'They get paid.'],
    ['Mr. Smith', 'They become liabilities. Gentlemen — if you please.'],
  ], [
    kill([{ at: 'downtown', n: 4, w: 'smg', r: 14 }, { at: 'downtown', n: 1, w: 'pistol', name: 'Mr. Smith', boss: true, r: 14 }], 'Survive. Kill Mr. Smith and his men.'),
  ], 5000, { req: 'F5', look: 0x555555 }),
];

// -------- random encounters ("Strangers & Freaks") --------
interface EncDef {
  title: string;
  giver: string;
  female?: boolean;
  intro: Line[];
  steps: Step[];
  reward: number;
}
const ENCOUNTERS: EncDef[] = [
  { title: 'The Runaway Groom', giver: 'Tony Bellini', intro: [['Tony Bellini', "Please! I'm getting married in ten minutes and my ride flaked. The chapel is on the other side of the Strip!"]], steps: [{ k: 'escort', who: 'Tony Bellini', text: 'Pull up next to Tony in a car.' }, drive('@there', 'Drive Tony to the Little Pink Chapel.', { time: 130 })], reward: 700 },
  { title: 'Purse Snatcher', giver: 'Mrs. Alvarez', female: true, intro: [['Mrs. Alvarez', 'That boy stole my purse! My late husband’s lucky chips are in there!']], steps: [kill([{ at: '@there', n: 1, w: 'fists', name: 'Purse Snatcher', boss: true, flee: true }], 'Catch the purse snatcher.')], reward: 550 },
  { title: 'Slots of Fury', giver: 'Gus the Gambler', intro: [['Gus the Gambler', "Three guys took my winnings and went to the lot behind the casino. I'll cut you in."]], steps: [kill([{ at: '@there', n: 3, w: 'pistol' }], 'Get the winnings back — take out the thieves.')], reward: 900 },
  { title: 'Hot Pursuit', giver: 'Dolores Park', female: true, intro: [['Dolores Park', 'Somebody just stole my husband’s Vigor right out of the valet! There he goes!']], steps: [chase('sports', '@here', '@there', 'Chase down the car thief.', { driverName: 'Car Thief' })], reward: 800 },
  { title: 'Ex-Wife Exes', giver: 'Marty Finkel', intro: [['Marty Finkel', 'My ex-wife got the house, the dog, and a brand-new muscle car. I want to see the car… less new.']], steps: [destroy([{ type: 'muscle', at: '@there' }], "Blow up Marty's ex-wife's car.")], reward: 1000 },
  { title: 'Overnight Courier', giver: 'Nervous Nick', intro: [['Nervous Nick', 'This envelope has to reach the Chapel in ninety seconds, or I lose my kneecaps. Please. Run!']], steps: [go('@there', 'Deliver the envelope to the marked location.', { time: 100 })], reward: 600 },
  { title: 'Gunrunner Ambush', giver: 'Officer Park', intro: [['Officer Park', "Off-duty and outnumbered. Four armed men camped out near here. Care to help?"]], steps: [kill([{ at: '@there', n: 4, w: 'smg' }], 'Take out the four gunmen.')], reward: 1100 },
  { title: 'The King Has Left the Building', giver: 'The Impersonator', intro: [['The Impersonator', 'Thank you, thank you very much. A rival fan club is after me. Take me to the chapel!']], steps: [{ k: 'escort', who: 'The Impersonator', text: 'Pull up next to the King in a car.' }, drive('@there', 'Drive the King to the Little Pink Chapel.', { time: 130 })], reward: 750 },
];

interface Marker {
  kind: 'mission' | 'property' | 'save' | 'shop' | 'enc';
  id: string;
  poi?: string;
  x: number;
  z: number;
  color: number;
  label: string;
  mesh: THREE.Mesh;
  sprite: THREE.Sprite;
  armed: boolean;
}
interface Active {
  def: MDef;
  i: number;
  t: number;
  dest: { x: number; z: number } | null;
  destR: number;
  actors: Human[];
  cars: Vehicle[];
  car: Vehicle | null;
  pass: Human | null;
  giver: Human | null;
  target: Vehicle | null;
  driver: Human | null;
  chatDone: Set<number>;
  timeLeft: number;
  lines: Line[];
  li: number;
  lt: number;
  text: string;
  foes: Human[];
  air: boolean;
  ground: boolean;
  needCar: boolean;
  enc: boolean;
  dyn: Record<string, { x: number; z: number }>;
}

export class MissionSys {
  g: Game;
  active: Active | null = null;
  markers: Marker[] = [];
  group = new THREE.Group();
  objMesh: THREE.Mesh;
  beamGeo = new THREE.CylinderGeometry(1.8, 1.8, 18, 16, 1, true);
  dyn: Record<string, { x: number; z: number }> = {};
  enc: { def: EncDef; marker: Marker; giver: Human; ttl: number } | null = null;
  encT = 25;
  routeT = 0;
  tick = 0;
  warnT = 0;

  constructor(g: Game) {
    this.g = g;
    g.scene.add(this.group);
    this.beamGeo.translate(0, 9, 0);
    this.objMesh = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 400, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xffdd44, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    this.objMesh.position.y = 200;
    this.objMesh.visible = false;
    this.group.add(this.objMesh);
    this.buildMarkers();
  }

  private label(text: string, color: string) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const x = c.getContext('2d')!;
    x.font = 'bold 84px Impact, "Arial Black", sans-serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.lineWidth = 10;
    x.strokeStyle = 'rgba(0,0,0,0.85)';
    x.strokeText(text, 128, 66, 240);
    x.fillStyle = color;
    x.fillText(text, 128, 66, 240);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false }));
    s.scale.set(7, 3.5, 1);
    s.position.y = 21;
    return s;
  }
  private addMarker(kind: Marker['kind'], id: string, poi: string | null, x: number, z: number, color: number, label: string, labelColor: string) {
    const mesh = new THREE.Mesh(this.beamGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.38, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    mesh.position.set(x, 0, z);
    const sprite = this.label(label, labelColor);
    mesh.add(sprite);
    this.group.add(mesh);
    const m: Marker = { kind, id, poi: poi || undefined, x, z, color, label, mesh, sprite, armed: true };
    this.markers.push(m);
    return m;
  }
  buildMarkers() {
    const g = this.g;
    for (const d of MISSIONS) {
      const p = g.world.poi[d.start];
      const st = STORIES[d.story];
      this.addMarker('mission', d.id, d.start, p.x, p.z, st.hex, d.id, st.color);
    }
    for (const pr of PROPERTIES) {
      const p = g.world.poi[pr.poi];
      this.addMarker('property', pr.id, pr.poi, p.x, p.z, 0x55ff77, '$', '#7dff9a');
    }
    const m = g.world.poi.motel;
    this.addMarker('save', 'motel', 'motel', m.x, m.z, 0x5599ff, 'SAVE', '#8fc0ff');
    for (const pr of PROPERTIES) {
      const p = g.world.poi[pr.poi];
      this.addMarker('save', pr.id, pr.poi, p.x + 3, p.z + 3, 0x5599ff, 'HOME', '#8fc0ff');
    }
    for (const k of ['gun1', 'gun2']) {
      const p = g.world.poi[k];
      this.addMarker('shop', k, k, p.x, p.z, 0xff5555, 'GUNS', '#ff8888');
    }
  }
  reset() {
    this.cleanup();
    this.active = null;
    if (this.enc) this.dropEnc();
    this.encT = 20;
  }
  refresh() {
    /* availability is evaluated every frame */
  }
  firstName() {
    return this.g.player.name.split(' ')[0];
  }
  sub(s: string) {
    return s.replace(/\{P\}/g, this.firstName());
  }

  avail(d: MDef) {
    const g = this.g;
    if (g.done.has(d.id)) return false;
    const idx = d.id[1];
    const prev = d.story + String(Number(idx) - 1);
    if (Number(idx) > 1 && !g.done.has(prev)) return false;
    if (d.req && !g.done.has(d.req)) return false;
    return true;
  }
  isLocked(pr: (typeof PROPERTIES)[number]) {
    return !this.g.done.has(pr.req);
  }

  pos(spec: string): { x: number; z: number } {
    if (spec.startsWith('@')) return (this.active?.dyn || this.dyn)[spec] || this.dyn[spec] || { x: 0, z: 0 };
    return this.g.poiPos(spec);
  }

  // ----------------- UI + blips -----------------
  uiState() {
    const m = this.active;
    if (!m) return null;
    const st = STORIES[m.def.story];
    let obj = m.text;
    if (m.foes.length) {
      const n = m.foes.filter((f) => f.alive).length;
      obj += ` (${n} left)`;
    }
    return { id: m.def.enc ? '?' : m.def.id, title: m.def.title, story: st.name, color: st.color, obj, timer: m.timeLeft > 0 ? Math.ceil(m.timeLeft) : 0 };
  }
  blips(): Blip[] {
    const g = this.g;
    const out: Blip[] = [];
    for (const m of this.markers) {
      if (m.kind === 'mission') {
        const d = MISSIONS.find((q) => q.id === m.id)!;
        if (!this.avail(d) || this.active) continue;
        out.push({ x: m.x, z: m.z, color: STORIES[d.story].color, label: d.id, shape: 'circle' });
      } else if (m.kind === 'property') {
        const pr = PROPERTIES.find((p) => p.id === m.id)!;
        if (g.props.has(pr.id)) continue;
        out.push({ x: m.x, z: m.z, color: this.isLocked(pr) ? '#8a8a8a' : '#55ff77', label: '$', shape: 'square' });
      } else if (m.kind === 'save') {
        if (m.id !== 'motel' && !g.props.has(m.id)) continue;
        out.push({ x: m.x, z: m.z, color: '#6aa8ff', icon: '⌂', shape: 'icon' });
      } else if (m.kind === 'shop') out.push({ x: m.x, z: m.z, color: '#ff6a6a', icon: '✦', shape: 'icon' });
    }
    const w = g.world.poi;
    out.push({ x: w.hospital.x, z: w.hospital.z, color: '#ff4466', icon: '+', shape: 'icon' });
    out.push({ x: w.police.x, z: w.police.z, color: '#4a90ff', icon: '★', shape: 'icon' });
    out.push({ x: w.terminal.x, z: w.terminal.z, color: '#cfe8ff', icon: '✈', shape: 'icon' });
    if (this.enc) out.push({ x: this.enc.marker.x, z: this.enc.marker.z, color: '#ffffff', label: '?', shape: 'circle', flash: true });
    const m = this.active;
    if (m) {
      if (m.dest) out.push({ x: m.dest.x, z: m.dest.z, color: '#ffdd44', shape: 'circle', big: true, label: '' });
      for (const f of m.foes) if (f.alive) out.push({ x: f.x, z: f.z, color: '#ff3b3b', shape: 'circle' });
      if (m.target && !m.target.wreck) out.push({ x: m.target.x, z: m.target.z, color: '#ff3b3b', shape: 'square', big: true });
      for (const c of m.cars) if (c.isTarget && !c.wreck) out.push({ x: c.x, z: c.z, color: '#ff3b3b', shape: 'square' });
      if (m.car && g.pveh !== m.car && !m.car.wreck && (m.needCar || m.dest === null)) out.push({ x: m.car.x, z: m.car.z, color: '#4aa8ff', shape: 'square', big: true });
    }
    if (g.wanted > 0) {
      const f = Math.floor(g.elapsed * 4) % 2 === 0;
      for (const h of g.humans) if (h.kind === 'cop' && h.alive && !h.veh && Math.hypot(h.x - g.player.x, h.z - g.player.z) < 160) out.push({ x: h.x, z: h.z, color: f ? '#4a7bff' : '#ff4a4a', shape: 'circle' });
      for (const v of g.vehicles) if (v.sirenOn && !v.wreck && Math.hypot(v.x - g.player.x, v.z - g.player.z) < 220) out.push({ x: v.x, z: v.z, color: f ? '#4a7bff' : '#ff4a4a', shape: 'square' });
    }
    if (g.waypoint) out.push({ x: g.waypoint.x, z: g.waypoint.z, color: '#ff44ff', shape: 'star', big: true });
    return out;
  }

  // ----------------- trigger / start -----------------
  update(dt: number) {
    const g = this.g;
    const p = g.player;
    this.tick += dt;
    const night = g.world.night;
    void night;
    // marker visuals
    const px = p.x,
      pz = p.z;
    for (const m of this.markers) {
      let show = false;
      if (m.kind === 'mission') {
        const d = MISSIONS.find((q) => q.id === m.id)!;
        show = this.avail(d) && !this.active;
      } else if (m.kind === 'property') show = !g.props.has(m.id);
      else if (m.kind === 'save') show = m.id === 'motel' || g.props.has(m.id);
      else if (m.kind === 'shop') show = true;
      else if (m.kind === 'enc') show = true;
      const d = Math.hypot(m.x - px, m.z - pz);
      m.mesh.visible = show && d < 260;
      if (m.mesh.visible) {
        m.mesh.scale.set(1 + Math.sin(this.tick * 3 + m.x) * 0.06, 1, 1 + Math.sin(this.tick * 3 + m.x) * 0.06);
        m.mesh.rotation.y += dt * 0.8;
      }
      if (show && g.mode === 'play' && !g.pveh && p.alive && !this.active) {
        if (d < 2.6 && m.armed) {
          m.armed = false;
          this.trigger(m);
        } else if (d > 5) m.armed = true;
      }
    }
    if (this.active) this.updateActive(dt);
    this.updateEnc(dt);
    // objective marker
    const a = this.active;
    if (a && a.dest && g.mode !== 'cut') {
      this.objMesh.visible = true;
      this.objMesh.position.x = a.dest.x;
      this.objMesh.position.z = a.dest.z;
      const r = a.destR;
      this.objMesh.scale.set(r, 1, r);
      (this.objMesh.material as THREE.MeshBasicMaterial).opacity = 0.2 + Math.sin(this.tick * 4) * 0.06;
    } else this.objMesh.visible = false;
    // GPS
    this.routeT -= dt;
    if (this.routeT <= 0) {
      this.routeT = 1;
      let tgt: { x: number; z: number } | null = null;
      if (a) {
        if (a.dest) tgt = a.dest;
        else if (a.car && g.pveh !== a.car && a.needCar) tgt = a.car;
        else if (a.target) tgt = a.target;
        else {
          const f = a.foes.find((q) => q.alive);
          if (f) tgt = f;
        }
      }
      if (!tgt && g.waypoint) tgt = g.waypoint;
      g.gpsTarget = tgt;
      const air = g.pveh && g.pveh.cat !== 'car';
      if (tgt && !air && g.mode === 'play') {
        const sx = g.pveh ? g.pveh.x : p.x,
          sz = g.pveh ? g.pveh.z : p.z;
        g.route = g.world.net.route(sx, sz, tgt.x, tgt.z) || [];
      } else g.route = [];
      if (g.waypoint && Math.hypot(g.waypoint.x - px, g.waypoint.z - pz) < 14) {
        g.waypoint = null;
        g.toast('Waypoint reached', '#ff88ff');
      }
    }
  }

  trigger(m: Marker) {
    const g = this.g;
    if (m.kind === 'mission') {
      const d = MISSIONS.find((q) => q.id === m.id)!;
      if (g.wanted > 0) return this.warn('Lose the cops before starting a mission');
      this.start(d, m);
    } else if (m.kind === 'property') {
      const pr = PROPERTIES.find((p) => p.id === m.id)!;
      if (this.isLocked(pr)) {
        const need = MISSIONS.find((q) => q.id === pr.req)!;
        this.warn(`${pr.name} — complete "${need.title}" (${need.id}) to unlock`);
      } else g.openDialog('property', pr.id);
    } else if (m.kind === 'save') {
      if (g.wanted > 0) return this.warn('You cannot rest with the cops after you');
      g.openDialog('save');
    } else if (m.kind === 'shop') {
      g.openDialog('shop');
    } else if (m.kind === 'enc' && this.enc) {
      this.startEnc();
    }
  }
  warn(t: string) {
    if (this.g.elapsed - this.warnT > 3) {
      this.warnT = this.g.elapsed;
      this.g.toast(t, '#ffaa55');
    }
  }

  start(def: MDef, marker?: Marker, enc = false) {
    const g = this.g;
    const p = g.player;
    const poiKey = def.start;
    const bp = enc ? this.dyn['@here'] : g.poiPos(poiKey);
    const st: Active = {
      def, i: -1, t: 0, dest: null, destR: 4, actors: [], cars: [], car: null, pass: null, giver: null, target: null, driver: null,
      chatDone: new Set(), timeLeft: 0, lines: [], li: 0, lt: 0, text: '', foes: [], air: false, ground: false, needCar: false, enc, dyn: this.dyn,
    };
    this.active = st;
    void marker;
    const intro = def.intro;
    const finishIntro = () => {
      if (st.giver && !enc) g.removeHuman(st.giver);
      this.next();
    };
    if (!intro.length) return finishIntro();
    // giver
    let giver: Human | null = enc && this.enc ? this.enc.giver : null;
    if (!giver) {
      giver = g.spawnHuman('npc', bp.x, bp.z, { name: def.giver, female: !!def.female, tag: 'giver', keep: true, state: 'stand' });
      if (def.look !== undefined) giver.shirt = def.look;
      giver.hair = def.female ? 0x2a1a10 : 0x151010;
    }
    st.giver = giver;
    giver.vx = giver.vz = 0;
    giver.noLoot = true;
    // face-off positions
    let dx = p.x - giver.x,
      dz = p.z - giver.z;
    const dl = Math.hypot(dx, dz) || 1;
    dx /= dl;
    dz /= dl;
    p.x = giver.x + dx * 2.1;
    p.z = giver.z + dz * 2.1;
    p.vx = p.vz = 0;
    giver.heading = Math.atan2(dx, dz);
    p.heading = Math.atan2(-dx, -dz);
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    const shots: CutShot[] = [];
    // establishing shot
    shots.push({ dur: 1.8, from: () => V(giver!.x + dx * 6 + dz * 5, 2.4, giver!.z + dz * 6 - dx * 5), to: () => V(giver!.x + dx * 4.5 + dz * 4, 2.0, giver!.z + dz * 4.5 - dx * 4), look: () => V((giver!.x + p.x) / 2, 1.5, (giver!.z + p.z) / 2) });
    intro.forEach(([who, text], idx) => {
      const sp = who === 'P' ? p : giver!;
      const ot = who === 'P' ? giver! : p;
      const side = idx % 2 ? 0.55 : -0.55;
      const wide = idx % 3 === 2;
      const name = who === 'P' ? p.name : who;
      const col = who === 'P' ? '#ffdd66' : STORIES[def.story].color;
      const t = this.sub(text);
      shots.push({
        dur: 1.6 + t.length * 0.045,
        from: () => {
          const fx = Math.sin(sp.heading),
            fz = Math.cos(sp.heading);
          if (wide) return V((sp.x + ot.x) / 2 + -fz * 4.2, 1.9, (sp.z + ot.z) / 2 + fx * 4.2);
          return V(sp.x + fx * 2.1 + -fz * side * 1.2, sp.y + 1.75, sp.z + fz * 2.1 + fx * side * 1.2);
        },
        to: () => {
          const fx = Math.sin(sp.heading),
            fz = Math.cos(sp.heading);
          if (wide) return V((sp.x + ot.x) / 2 + -fz * 3.6, 1.8, (sp.z + ot.z) / 2 + fx * 3.6);
          return V(sp.x + fx * 1.55 + -fz * side * 0.9, sp.y + 1.7, sp.z + fz * 1.55 + fx * side * 0.9);
        },
        look: () => (wide ? V((sp.x + ot.x) / 2, 1.4, (sp.z + ot.z) / 2) : V(sp.x, sp.y + 1.6, sp.z)),
        who: name,
        text: t,
        color: col,
      });
    });
    g.startCut(shots, finishIntro);
  }

  // ----------------- step machine -----------------
  next() {
    const m = this.active;
    if (!m) return;
    m.i++;
    if (m.i >= m.def.steps.length) return this.pass();
    this.enter();
  }
  clearStepState(m: Active) {
    m.dest = null;
    m.foes = [];
    m.target = null;
    m.driver = null;
    m.timeLeft = 0;
    m.needCar = false;
    m.air = false;
    m.ground = false;
    m.chatDone.clear();
  }
  scatter(at: { x: number; z: number }, r: number) {
    const g = this.g;
    for (let t = 0; t < 12; t++) {
      const a = Math.random() * 6.283,
        d = rand(1, r);
      const x = at.x + Math.cos(a) * d,
        z = at.z + Math.sin(a) * d;
      let ok = true;
      for (const c of g.world.query(x, z, 1.5, [])) if (c.h > 0.5 && pushOut(c, x, z, 0.8)) ok = false;
      if (ok) return { x, z };
    }
    return at;
  }
  enter() {
    const g = this.g;
    const m = this.active!;
    const s = m.def.steps[m.i];
    m.t = 0;
    this.clearStepState(m);
    m.text = this.sub(s.text || '');
    if (s.time) m.timeLeft = s.time;
    switch (s.k) {
      case 'goto': {
        m.dest = this.pos(s.at);
        m.destR = s.r || 4;
        m.air = !!s.air;
        m.ground = !!s.ground;
        if (m.air) m.destR = Math.max(m.destR, 40);
        break;
      }
      case 'car': {
        let v: Vehicle;
        const poiKey = s.at as string;
        if (m.enc && poiKey.startsWith('@')) {
          const q = this.pos(poiKey);
          v = g.spawnVehicleAt(s.type, q.x, q.z, 0);
        } else v = g.spawnVehicleAtPoi(s.type, poiKey);
        v.mission = true;
        v.keep = true;
        v.tag = 'm';
        v.mode = 'parked';
        m.car = v;
        m.cars.push(v);
        m.needCar = true;
        if (s.pass) {
          const h = g.spawnHuman('npc', v.x + 3, v.z + 1, { name: s.pass, tag: 'm', keep: true, state: 'stand', noLoot: true, female: false });
          h.shirt = 0x20202a;
          m.pass = h;
          m.actors.push(h);
        }
        break;
      }
      case 'drive': {
        m.dest = this.pos(s.to);
        m.destR = s.r || 9;
        m.needCar = true;
        break;
      }
      case 'escort': {
        m.pass = this.active!.giver || m.pass;
        if (!m.pass) m.pass = this.enc?.giver || null;
        break;
      }
      case 'kill': {
        for (const f of s.foes as { at: string; n?: number; w: WId; name?: string; boss?: boolean; r?: number; flee?: boolean }[]) {
          const at = this.pos(f.at);
          for (let i = 0; i < (f.n || 1); i++) {
            const q = this.scatter(at, f.r || 7);
            const e = spawnEnemy(g, q.x, q.z, f.w, { name: f.name || '', tag: 'm', keep: true, isTarget: !!f.boss });
            if (f.w === 'fists') e.weapon = null;
            if (f.boss) {
              e.hp = 130;
              e.armor = 30;
              e.shirt = 0x111111;
            }
            if (f.flee) {
              e.kind = 'ped';
              e.state = 'flee';
              e.timer = 1e6;
              e.threat = g.player;
              e.speedMul = 1;
              e.noLoot = false;
            }
            m.actors.push(e);
            m.foes.push(e);
          }
        }
        break;
      }
      case 'chase': {
        const from = this.pos(s.from);
        let v: Vehicle;
        if (m.enc) v = g.spawnVehicleAt(s.type, from.x, from.z, 0);
        else v = g.spawnVehicleAtPoi(s.type, s.from);
        const to = this.pos(s.to);
        const rp = g.world.net.nearest(to.x, to.z, 200);
        v.destX = rp ? rp.px : to.x;
        v.destZ = rp ? rp.pz : to.z;
        v.mode = 'goto';
        v.speedMul = s.spd || 0.98;
        v.mission = true;
        v.keep = true;
        v.tag = 'm';
        v.isTarget = true;
        const d = spawnEnemy(g, v.x, v.z, 'pistol', { name: s.driverName || 'Target', tag: 'm', keep: true, isTarget: true });
        d.state = 'drive';
        g.seat(d, v, 'driver');
        d.hp = 90;
        m.target = v;
        m.driver = d;
        m.cars.push(v);
        m.actors.push(d);
        m.foes = [d];
        break;
      }
      case 'destroy': {
        for (const c of s.cars as { type: string; at: string }[]) {
          let v: Vehicle;
          if (m.enc) {
            const q = this.scatter(this.pos(c.at), 8);
            v = g.spawnVehicleAt(c.type, q.x, q.z, rand(0, 6));
          } else {
            v = g.spawnVehicleAtPoi(c.type, c.at);
            v.x += rand(-6, 6);
            v.z += rand(-6, 6);
          }
          v.mission = true;
          v.keep = true;
          v.tag = 'm';
          v.isTarget = true;
          v.mode = 'parked';
          m.cars.push(v);
        }
        break;
      }
      case 'lose':
        if (s.stars > 0 && g.wanted < s.stars) g.setWanted(s.stars);
        break;
      case 'wanted':
        g.setWanted(s.n);
        break;
      case 'talk':
        m.lines = s.lines;
        m.li = 0;
        m.lt = 0;
        this.sayLine(m);
        break;
      case 'give':
        giveWeapon(g, s.w, s.ammo);
        g.toast('Received ' + s.w.toUpperCase(), '#ffc94a');
        break;
      case 'wait':
        break;
    }
    if (m.text) g.say('', m.text, 5, '#ffe9a8');
    sound.ui();
  }
  sayLine(m: Active) {
    const [who, text] = m.lines[m.li];
    const name = who === 'P' ? this.g.player.name : who;
    this.g.say(name, this.sub(text), 3.6, who === 'P' ? '#ffdd66' : STORIES[m.def.story].color);
  }

  updateActive(dt: number) {
    const g = this.g;
    const m = this.active!;
    if (g.mode === 'cut' || m.i < 0) return;
    const s = m.def.steps[m.i];
    if (!s) return;
    const p = g.player;
    m.t += dt;
    if (m.timeLeft > 0 && g.mode === 'play') {
      m.timeLeft -= dt;
      if (m.timeLeft <= 0) return this.fail('You ran out of time');
    }
    // chat
    if (s.chat) {
      (s.chat as [number, string, string][]).forEach((c, i) => {
        if (m.t > c[0] && !m.chatDone.has(i)) {
          m.chatDone.add(i);
          g.say(c[1], this.sub(c[2]), 4, STORIES[m.def.story].color);
        }
      });
    }
    // global failure checks
    if (m.car && m.car.wreck && s.k !== 'goto' && s.k !== 'kill') return this.fail('The vehicle was destroyed');
    if (m.pass && m.car && m.pass.veh === m.car && !m.pass.alive) return this.fail('Your passenger died');
    const pv = g.pveh;
    const ppos = pv ? pv : p;
    const dist = (a: { x: number; z: number }) => Math.hypot(a.x - ppos.x, a.z - ppos.z);
    switch (s.k) {
      case 'goto': {
        if (!m.dest) break;
        const r = pv ? m.destR + 6 : m.destR;
        if (m.air && !(pv && pv.cat !== 'car')) {
          m.text = 'Get in an aircraft first.';
          break;
        }
        m.text = this.sub(s.text);
        if (dist(m.dest) < r) {
          if (m.ground) {
            if (pv && pv.y < 3 && pv.speed < 9) return this.next();
            m.text = 'Land (slow down on the ground) at the marker.';
            break;
          }
          if (s.veh && !pv) break;
          return this.next();
        }
        break;
      }
      case 'car':
        if (pv === m.car) {
          if (m.pass && !m.pass.veh) g.seat(m.pass, m.car!, 'pass');
          return this.next();
        }
        break;
      case 'drive': {
        if (!m.car) return this.next();
        if (pv !== m.car) {
          m.text = 'Get back in the vehicle.';
          m.needCar = true;
          m.dest = null;
          break;
        }
        m.dest = this.pos(s.to);
        m.text = this.sub(s.text);
        if (dist(m.dest) < m.destR + 3) {
          if (m.car.speed > 18 && false) break;
          this.releasePassenger(m);
          return this.next();
        }
        break;
      }
      case 'escort': {
        const who = m.pass;
        if (!who) return this.next();
        if (pv && pv.cat === 'car' && !pv.passenger && Math.hypot(who.x - pv.x, who.z - pv.z) < 9 && pv.speed < 6) {
          g.seat(who, pv, 'pass');
          m.car = pv;
          m.cars.push(pv);
          pv.keep = true;
          return this.next();
        }
        m.dest = { x: who.x, z: who.z };
        m.destR = 6;
        m.text = pv ? 'Pull up next to ' + who.name + '.' : 'Get a car and pull up next to ' + who.name + '.';
        break;
      }
      case 'kill': {
        if (m.target) break;
        const alive = m.foes.filter((f) => f.alive);
        if (alive.length === 0) return this.next();
        // lost target
        if (alive.every((f) => dist(f) > 520)) return this.fail('You abandoned the mission');
        break;
      }
      case 'chase': {
        const v = m.target!,
          d = m.driver!;
        if (!d.alive || v.wreck) {
          return this.next();
        }
        if (dist(v) > 480) return this.fail('The target got away');
        if (v.mode === 'idle' && d.veh === v && Math.hypot(v.x - v.destX, v.z - v.destZ) < 30) {
          // arrived — driver bails out and fights
          v.driver = null;
          d.veh = null;
          d.x = v.wx(2, 0);
          d.z = v.wz(2, 0);
          d.state = 'attack';
          d.threat = p;
          d.alert = true;
          g.toast('The target bailed out!', '#ffcc66');
          m.text = 'Kill the target on foot.';
        }
        break;
      }
      case 'destroy': {
        const left = m.cars.filter((c) => c.isTarget && !c.wreck);
        m.text = this.sub(s.text) + ` (${left.length} left)`;
        if (!left.length) return this.next();
        break;
      }
      case 'lose':
        if (g.wanted === 0) return this.next();
        m.text = s.text;
        break;
      case 'wanted':
        return this.next();
      case 'talk':
        m.lt += dt;
        if (m.lt > 3.4) {
          m.lt = 0;
          m.li++;
          if (m.li >= m.lines.length) return this.next();
          this.sayLine(m);
        }
        break;
      case 'give':
        if (m.t > 0.2) return this.next();
        break;
      case 'wait':
        if (m.t > s.t) return this.next();
        break;
    }
  }

  releasePassenger(m: Active) {
    const g = this.g;
    const h = m.pass;
    const v = m.car;
    if (h && v && h.veh === v) {
      v.passenger = null;
      h.veh = null;
      h.x = v.wx(-2.4, 0);
      h.z = v.wz(-2.4, 0);
      h.y = 0;
      h.state = 'walk';
      h.tag = null;
      h.keep = false;
      h.edge = -1;
      g.fx.confetti(h.x, 1.5, h.z);
    }
  }

  pass() {
    const g = this.g;
    const m = this.active!;
    const d = m.def;
    g.done.add(d.id);
    if (!m.enc) g.missionsDone++;
    const reward = d.reward;
    g.addCash(reward);
    g.addScore(m.enc ? 400 : 1000);
    sound.fanfare();
    g.fx.confetti(g.player.x, 2, g.player.z);
    g.showBanner({ kind: 'passed', title: 'MISSION PASSED', sub: d.title, amount: reward, color: '#ffd23d' }, 5);
    for (const pr of PROPERTIES) if (pr.req === d.id) g.toast('Property unlocked: ' + pr.name, '#7dff9a');
    if (d.outro && d.outro.length) {
      const [who, text] = d.outro[0];
      g.say(who === 'P' ? g.player.name : who, this.sub(text), 5, STORIES[d.story].color);
    }
    const wasEnc = m.enc;
    this.cleanup(true);
    this.active = null;
    if (wasEnc) this.dropEnc();
    g.toast(`+${fmtMoney(reward)}`, '#7dff9a');
    g.pushUI();
  }
  fail(reason: string) {
    const g = this.g;
    const m = this.active;
    if (!m) return;
    sound.fail();
    g.showBanner({ kind: 'failed', title: 'MISSION FAILED', sub: reason, color: '#ff4040' }, 4);
    const wasEnc = m.enc;
    this.cleanup(false);
    this.active = null;
    if (wasEnc) this.dropEnc();
    g.pushUI();
  }
  cleanup(passed = false) {
    const g = this.g;
    const m = this.active;
    if (!m) return;
    this.releasePassenger(m);
    for (const h of m.actors) {
      if (h.alive && !(passed && h === m.pass)) g.removeHuman(h);
      else {
        h.tag = null;
        h.keep = false;
      }
    }
    if (m.giver && m.giver.alive && g.humans.includes(m.giver)) {
      if (m.enc) {
        m.giver.state = 'walk';
        m.giver.tag = null;
        m.giver.keep = false;
      } else g.removeHuman(m.giver);
    }
    for (const v of m.cars) {
      if (v === g.pveh) {
        v.mission = false;
        v.keep = false;
        v.tag = null;
        v.isTarget = false;
        continue;
      }
      v.mission = false;
      v.isTarget = false;
      v.tag = null;
      v.keep = false;
      if (!passed || v.type === 'plane' || v.type.startsWith('heli')) {
        if (Math.hypot(v.x - g.player.x, v.z - g.player.z) > 40 || !passed) {
          if (v.driver) g.removeHuman(v.driver);
          g.removeVehicle(v);
        }
      }
    }
    this.objMesh.visible = false;
  }
  onKill(h: Human) {
    void h;
  }
  onVehicleDestroyed(v: Vehicle) {
    void v;
  }
  onEnterVehicle(v: Vehicle) {
    const m = this.active;
    if (m && m.car === v && m.pass && !m.pass.veh && m.i >= 0) this.g.seat(m.pass, v, 'pass');
  }
  onExitVehicle(v: Vehicle) {
    void v;
  }
  onPlayerDown(busted: boolean) {
    if (this.active) this.fail(busted ? 'You were busted' : 'You died');
  }
  onPlayerRespawn() {}

  // ----------------- random encounters -----------------
  dropEnc() {
    const e = this.enc;
    if (!e) return;
    e.marker.mesh.visible = false;
    this.group.remove(e.marker.mesh);
    this.markers = this.markers.filter((m) => m !== e.marker);
    if (e.giver && !this.active && this.g.humans.includes(e.giver)) this.g.removeHuman(e.giver);
    this.enc = null;
    this.encT = rand(35, 70);
  }
  updateEnc(dt: number) {
    const g = this.g;
    const p = g.player;
    if (g.mode !== 'play') return;
    if (this.enc) {
      this.enc.ttl -= dt;
      const d = Math.hypot(this.enc.marker.x - p.x, this.enc.marker.z - p.z);
      if (!this.active && (this.enc.ttl <= 0 || d > 600)) this.dropEnc();
      return;
    }
    this.encT -= dt;
    if (this.encT > 0 || this.active || g.wanted > 0) return;
    const n = g.randomRoadPoint(p.x, p.z, 110, 300);
    const n2 = n ? g.randomRoadPoint(n.px, n.pz, 170, 320) : null;
    if (!n || !n2 || n.edge.kind === 'free') {
      this.encT = 5;
      return;
    }
    const side = n.tz > 0 ? 1 : -1;
    const hx = n.px + -n.tz * side * (n.edge.w / 2 + 3),
      hz = n.pz + n.tx * side * (n.edge.w / 2 + 3);
    const tx = n2.px + -n2.tz * (n2.edge.w / 2 + 3),
      tz = n2.pz + n2.tx * (n2.edge.w / 2 + 3);
    this.dyn['@here'] = { x: hx, z: hz };
    this.dyn['@there'] = { x: tx, z: tz };
    const def = pick(ENCOUNTERS);
    const giver = g.spawnHuman('npc', hx, hz, { name: def.giver, female: !!def.female, tag: 'enc', keep: true, state: 'stand', noLoot: true });
    giver.shirt = pick([0xf2f2f2, 0xff9a3d, 0x3d9aff]);
    const marker = this.addMarker('enc', 'enc', null, hx, hz, 0xffffff, '?', '#ffffff');
    this.enc = { def, marker, giver, ttl: 200 };
  }
  startEnc() {
    const e = this.enc;
    if (!e) return;
    const def: MDef = {
      id: 'R' + Math.floor(Math.random() * 1e6), story: '?', title: e.def.title, giver: e.def.giver, female: e.def.female, start: '@here', intro: e.def.intro, steps: e.def.steps, reward: e.def.reward,
    } as MDef;
    def.enc = true;
    e.marker.mesh.visible = false;
    this.start(def, e.marker, true);
    const a = this.active;
    if (a) {
      a.enc = true;
      a.def = def;
    }
  }
}

void clamp;
