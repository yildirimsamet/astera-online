import { landFleet, shipCanFight } from './army.js';
import type { ArmyShip, BaseDoc } from './doc.js';
import { equipFleet, type EquippedShip } from './modules.js';
import { SHIPS, SHIP_TYPES, type ShipType } from './ships.js';

/**
 * THE HOME FLEET DEFENDS (owner 2026-12-03). Every ship at home that can fight takes off from the Fleet Hangars when
 * the enemy comes near one; the clan's come out of their own building. The commander's own dead leave wrecks the
 * Repair Yard rebuilds (`rebuildShips`). Own ships wear their type's parts (Faz 3); the clan's lent ships wear none.
 */
export interface Held { buildingId: string; ships: EquippedShip[] }

export function defenders(doc: BaseDoc): Held[] {
  const built = (type: string) => doc.econ.buildings.filter((b) => b.type === type && b.level > 0);
  const hangars = built('FLEET_HANGAR');
  const fit = doc.army.filter(shipCanFight).sort((a, b) => SHIPS[b.ship].housing - SHIPS[a.ship].housing || SHIP_TYPES.indexOf(a.ship) - SHIP_TYPES.indexOf(b.ship));
  const home = hangars.map((h, i): Held => ({ buildingId: h.id, ships: equipFleet(doc, fit.filter((_, k) => k % hangars.length === i)) }));
  // Nothing fills the clan hangar in v2 yet. A guest fights at the level it came with; when clan mates can send ships,
  // the sender's research must come with them too: the battle raises every home ship by the base owner's.
  const clan = built('CLAN_HANGAR').slice(0, 1).map((b): Held => ({ buildingId: b.id, ships: doc.clanHangar }));
  return [...home, ...clan].filter((h) => h.ships.length > 0);
}

const countOf = (ships: readonly ArmyShip[], ship: ShipType): number => ships.filter((s) => s.ship === ship).length;

/** The base after a battle: `sent` took off, `lived` came back down. What joined the army meanwhile is untouched. */
export function afterDefence(doc: BaseDoc, sent: readonly Held[], lived: readonly Held[]): BaseDoc {
  const type = new Map(doc.econ.buildings.map((b) => [b.id, b.type]));
  const back = (id: string): ArmyShip[] => lived.find((h) => h.buildingId === id)?.ships ?? [];
  let army = doc.army;
  let next = doc;
  const wrecks = { ...doc.wrecks };
  for (const { buildingId, ships } of sent) {
    const of = type.get(buildingId);
    const home = back(buildingId);
    if (of === 'CLAN_HANGAR') { next = { ...next, clanHangar: home }; continue; }
    for (const ship of SHIP_TYPES) {
      const dead = countOf(ships, ship) - countOf(home, ship);
      if (dead > 0) wrecks[ship] = (wrecks[ship] ?? 0) + dead;
    }
    for (const s of ships) {
      // Its own entry, or (its level rose meanwhile) the first of its type.
      const same = army.findIndex((a) => a.ship === s.ship && a.hpLost === s.hpLost);
      const at = same >= 0 ? same : army.findIndex((a) => a.ship === s.ship);
      army = army.filter((_, i) => i !== at);
    }
    const level = (s: ArmyShip): number => doc.research[s.ship] ?? s.level;
    next = landFleet({ ...next, army }, home.map((s) => ({ ...s, level: level(s) })));
    army = next.army;
  }
  return { ...next, army, wrecks };
}
