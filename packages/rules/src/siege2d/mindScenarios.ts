import type { ShipType } from '../base2d/ships.js';
import { shipLevelStats } from '../base2d/ships.js';
import type { FleetShip } from './drops.js';
import { createField, formationPlaces, type FieldPlace, type FieldState, type Formation } from './field.js';

/**
 * THE FLEET MIND'S SCENARIO LIBRARY (docs/savas-zekasi-plani-2026-12-16.md F0b). Each scenario sets one job or one
 * piece of teamwork in front of the fleet mind, small enough to watch in the AI lab and to judge in a gate test. The
 * attacker stands at the bottom (y 37–64), the home fleet at the top (y 0–27), both in public field coordinates.
 */
export interface ScenarioShip {
  ship: ShipType; x: number; y: number;
  /** Share of its hit points already lost. */
  hurt?: number;
}
export type ScenarioSide = { ships: readonly ScenarioShip[] } | { comp: Partial<Record<ShipType, number>>; formation: Formation };
export interface MindScenario {
  id: string;
  /** What the lab shows as the scenario's name. */
  title: string;
  /** What to watch: the behaviour the scenario puts to the test. */
  watch: string;
  attack: ScenarioSide;
  defence: ScenarioSide;
}

const row = (ship: ShipType, y: number, xs: readonly number[], hurt?: number): ScenarioShip[] =>
  xs.map((x) => ({ ship, x, y, ...(hurt === undefined ? {} : { hurt }) }));

export const MIND_SCENARIOS: readonly MindScenario[] = [
  {
    id: 'heal-share', title: 'Onarımcılar paylaşır',
    watch: 'Üç tamirci üç yaralı Zırhlı\'yı paylaşır; hepsi aynı gemiye koşmaz, hasta değiştirip durmaz.',
    attack: { ships: [...row('BULWARK', 40, [16, 24, 32], 0.5), ...row('REPAIR', 50, [18, 24, 30])] },
    defence: { ships: [...row('SWARM', 22, [14, 24, 34]), ...row('SNIPER', 10, [20, 28])] },
  },
  {
    id: 'heal-far', title: 'Uzaktaki yaralı',
    watch: 'Tamirciler sahanın öbür ucundaki yaralı Zırhlı\'ya gider; yanlarındaki sağlam gemide beklemez.',
    attack: { ships: [...row('REPAIR', 52, [8, 12]), { ship: 'BULWARK', x: 40, y: 40, hurt: 0.6 }, { ship: 'SHIELD', x: 10, y: 41 }] },
    defence: { ships: row('SWARM', 22, [38, 44]) },
  },
  {
    id: 'heal-idle', title: 'Yaralı yokken tamirci',
    watch: 'Kimse yaralı değilken tamirciler ön hattın arkasında hazır bekler; sağlam bir geminin dibine yapışmaz.',
    attack: { ships: [...row('BULWARK', 40, [20, 28]), ...row('SNIPER', 54, [16, 32]), ...row('REPAIR', 50, [22, 26])] },
    defence: { ships: [{ ship: 'SNIPER', x: 24, y: 4 }] },
  },
  {
    id: 'guard-cover', title: 'Muhafız kubbesi en değerli kümede',
    watch: 'Muhafız kubbesini arka hattın en değerli kümesinin yanına kurar, ateşi kovalamaz (owner B, 2026-12-17); dışarıdan gelen atış kubbenin kenarında durur. Bedeli: kubbe dışında tek kalan Nişancı yalnız kalabilir.',
    attack: { ships: [{ ship: 'GUARDIAN', x: 24, y: 44 }, { ship: 'SHIELD', x: 24, y: 40 }, ...row('SNIPER', 54, [14, 34]), { ship: 'REPAIR', x: 24, y: 57 }] },
    defence: { ships: [...row('ASSASSIN', 20, [6, 42]), ...row('HUNTER', 22, [18, 30])] },
  },
  {
    id: 'peel', title: 'Arka hatta dalana dönülür',
    watch: 'Suikastçılar ve Avcılar arka hattaki Nişancılara dalınca ön hattaki gemiler dönüp dalanları vurur.',
    attack: { ships: [...row('BULWARK', 40, [18, 30]), { ship: 'SWARM', x: 24, y: 41 }, ...row('SNIPER', 54, [14, 24, 34]), { ship: 'REPAIR', x: 24, y: 58 }] },
    defence: { ships: [...row('ASSASSIN', 20, [6, 42]), ...row('HUNTER', 22, [16, 32]), { ship: 'SHIELD', x: 24, y: 20 }] },
  },
  {
    id: 'shield-cover', title: 'Kalkan topları karşılar',
    watch: 'Kalkanlar bariyerlerini düşman uzun toplarına çevirip kendi Nişancılarına gelen atışı keser.',
    attack: { ships: [...row('SHIELD', 40, [20, 28]), ...row('SNIPER', 54, [16, 24, 32])] },
    defence: { ships: [...row('SNIPER', 8, [12, 20, 28, 36]), { ship: 'LANCER', x: 24, y: 6 }] },
  },
  {
    id: 'sniper-angle', title: 'Nişancı açık zırhlıyı seçer',
    watch: 'Nişancılar bariyerin örtmediği zırhlıyı seçer; Zırhlı örtülüyken atış Kalkan\'a gider ve bariyeri yıpratır (Kalkan > Nişancı).',
    attack: { ships: row('SNIPER', 56, [12, 20, 28, 36]) },
    defence: { ships: [...row('SHIELD', 24, [20, 28]), { ship: 'BULWARK', x: 24, y: 22 }, ...row('SNIPER', 10, [18, 30])] },
  },
  {
    id: 'swarm-overflow', title: 'Sürü taşar',
    watch: 'Her tanka en çok beş dron kilitlenir; fazlası kanattan dolanıp arka hattaki Nişancı ve tamirciye vurur.',
    attack: { ships: row('SWARM', 42, [12, 20, 28, 36]) },
    defence: { ships: [...row('BULWARK', 24, [20, 28]), ...row('SNIPER', 10, [14, 24, 34]), { ship: 'REPAIR', x: 24, y: 6 }] },
  },
  {
    id: 'hunter-light', title: 'Avcı hafifi avlar',
    watch: 'Avcılar Zırhlı\'yı bırakıp Sürü dronlarına, Nişancılara ve tamirciye gider.',
    attack: { ships: row('HUNTER', 42, [16, 24, 32]) },
    defence: { ships: [{ ship: 'BULWARK', x: 24, y: 24 }, ...row('SWARM', 23, [14, 34]), ...row('SNIPER', 10, [18, 30]), { ship: 'REPAIR', x: 24, y: 8 }] },
  },
  {
    id: 'shred-combo', title: 'Aşındırıcı + Sürü',
    watch: 'Aşındırıcılar Sürü\'nün vurduğu Zırhlı\'nın zırhını kırar; Sürü kırılan gemiye yüklenir.',
    attack: { ships: [...row('SHREDDER', 50, [18, 30]), ...row('SWARM', 41, [14, 24, 34])] },
    defence: { ships: [...row('BULWARK', 24, [16, 24, 32]), { ship: 'SNIPER', x: 24, y: 10 }] },
  },
  {
    id: 'emp-shield', title: 'EMP kalkanı susturur',
    watch: 'EMP\'ler kalkanları ve alaycı tankları susturur; Nişancılar bariyer inince ateş eder.',
    attack: { ships: [...row('EMP', 50, [18, 30]), ...row('SNIPER', 56, [14, 24, 34]), { ship: 'BULWARK', x: 24, y: 40 }] },
    defence: { ships: [...row('SHIELD', 24, [16, 24, 32]), ...row('SNIPER', 10, [20, 28])] },
  },
  {
    id: 'bomber-cluster', title: 'Bombacı kümeyi vurur',
    watch: 'Bombacılar mermiyi kümenin varış anındaki yerine atar; patlama başına birden çok gemi vurulur.',
    attack: { ships: [...row('BOMBER', 52, [16, 24, 32]), ...row('BULWARK', 40, [20, 28])] },
    defence: { ships: [...row('SWARM', 22, [12, 20, 28, 36]), { ship: 'BULWARK', x: 24, y: 25 }] },
  },
  {
    id: 'vortex-dive', title: 'Girdap dalışı keser',
    watch: 'Girdaplar kuyuyu arka hatta dalan Avcı ve Suikastçıların üstüne açar.',
    attack: { ships: [...row('VORTEX', 50, [18, 30]), ...row('SNIPER', 56, [14, 24, 34]), { ship: 'SHIELD', x: 24, y: 41 }] },
    defence: { ships: [...row('HUNTER', 22, [10, 24, 38]), { ship: 'ASSASSIN', x: 40, y: 18 }] },
  },
  {
    id: 'lancer-line', title: 'Mızrak hattı deler',
    watch: 'Mızrakçılar en çok gemiyi aynı çizgide yakaladıkları açıdan atar.',
    attack: { ships: [...row('LANCER', 58, [20, 28]), { ship: 'SHIELD', x: 24, y: 42 }] },
    defence: { ships: [...row('BULWARK', 24, [12, 20, 28, 36]), ...row('SNIPER', 12, [20, 28])] },
  },
  {
    id: 'assassin-split', title: 'Suikastçılar dağılır',
    watch: 'Üç Suikastçı aynı tamirciye yığılmaz; arka hattaki hedefleri paylaşır.',
    attack: { ships: [...row('ASSASSIN', 42, [6, 24, 42]), { ship: 'SHIELD', x: 24, y: 40 }] },
    defence: { ships: [{ ship: 'SHIELD', x: 24, y: 24 }, { ship: 'BULWARK', x: 16, y: 24 }, ...row('SNIPER', 8, [14, 34]), ...row('REPAIR', 6, [20, 28])] },
  },
  {
    id: 'no-lone-dive', title: 'Hızlılar yalnız dalmaz',
    watch: 'Sürü ve Avcılar tankların önünden kopup tek başına ölmez; filo birlikte vurur.',
    attack: { ships: [...row('SWARM', 40, [20, 28]), ...row('HUNTER', 41, [16, 32]), ...row('BULWARK', 44, [20, 28]), { ship: 'REPAIR', x: 24, y: 54 }] },
    defence: { ships: [...row('BULWARK', 24, [20, 28]), ...row('SNIPER', 10, [14, 24, 34]), { ship: 'SHIELD', x: 24, y: 22 }, { ship: 'REPAIR', x: 24, y: 6 }] },
  },
  {
    id: 'wall', title: 'Duvar dibi',
    watch: 'Duvara yaslı başlayan filolar duvarda takılmaz, yığılmaz, titremez.',
    attack: { ships: [...row('BULWARK', 40, [3, 7]), ...row('SNIPER', 56, [3, 7]), { ship: 'REPAIR', x: 3, y: 50 }] },
    defence: { ships: [...row('SWARM', 22, [44]), ...row('SHIELD', 24, [41]), ...row('SNIPER', 8, [41, 45])] },
  },
  {
    id: 'mirror-late', title: 'Ayna: geç oyun filosu',
    watch: 'Aynı filo iki yanda: her gemi işini yapar, akış düzgün, iki taraf simetrik.',
    attack: { comp: { BULWARK: 1, SHIELD: 2, ASSASSIN: 2, HUNTER: 2, LANCER: 2, VORTEX: 1, BOMBER: 1, GUARDIAN: 2, REPAIR: 2, EMP: 1, SHREDDER: 1 }, formation: 'STANDARD' },
    defence: { comp: { BULWARK: 1, SHIELD: 2, ASSASSIN: 2, HUNTER: 2, LANCER: 2, VORTEX: 1, BOMBER: 1, GUARDIAN: 2, REPAIR: 2, EMP: 1, SHREDDER: 1 }, formation: 'STANDARD' },
  },
];

function laid(side: ScenarioSide, team: 'ATTACK' | 'DEFENSE'): { fleet: FleetShip[]; places: FieldPlace[] } {
  if ('comp' in side) {
    const fleet = Object.entries(side.comp).flatMap(([ship, n]) => Array.from({ length: n }, () => ({ ship: ship as ShipType, level: 1, hpLost: 0 })));
    return { fleet, places: formationPlaces(fleet, side.formation, team) };
  }
  return {
    fleet: side.ships.map((s) => ({ ship: s.ship, level: 1, hpLost: (s.hurt ?? 0) * shipLevelStats(s.ship, 1).hp })),
    places: side.ships.map((s) => ({ x: s.x, y: s.y })),
  };
}

/** The field a scenario sets up (the same every time for one seed). */
export function mindScenarioField(sc: MindScenario, seed: number, options: { trace?: boolean } = {}): FieldState {
  const a = laid(sc.attack, 'ATTACK'), d = laid(sc.defence, 'DEFENSE');
  return createField({ seed, attack: a, defence: { fleet: d.fleet, formation: 'STANDARD', places: d.places }, ...(options.trace ? { trace: true } : {}) });
}
