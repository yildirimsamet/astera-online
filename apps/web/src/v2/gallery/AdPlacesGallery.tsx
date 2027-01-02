import { settleDoc, starterBase, type BaseDoc, type ShipType } from '@astera/rules/base2d';
import { machinesOf } from '../../v2base/machines.js';
import { BuilderSheet } from '../../v2base/BuilderSheet.js';
import { BuildingActions } from '../../v2base/BuildingActions.js';
import { cardOf } from '../../v2base/cardModel.js';
import { MoreLoot } from '../../v2base/MoreLoot.js';
import { RaidEnd } from '../../v2base/RaidEnd.js';
import { ResourceSheet } from '../../v2base/ResourceSheet.js';
import { outcomeOf } from '../../v2base/outcome.js';
import { GemPrize, ShareDrone } from '../../v2base/share/ShareTrack.js';
import { SHARE_ART } from '../../ui/assets.js';
import '../../v2base/share/share.css';

/**
 * THE WATCH-TO-EARN PRESSES WHERE THEY STAND (owner 2026-12-19), for the camera: open with `&ads=1` so the
 * gallery plays a device that has ads (`main.tsx`).
 */
const NOW = Date.UTC(2026, 11, 19, 12);
const noop = () => undefined;

/** A starter base with its refinery and extractor rising (25 and 50 minutes left), or all at work. */
function busyBase(rising = true): { doc: BaseDoc; upgrading: string } {
  const start = starterBase(NOW);
  const left: Record<string, number> = rising ? { ALLOY_REFINERY: 25 * 60_000, CRYSTAL_EXTRACTOR: 50 * 60_000 } : {};
  const buildings = start.econ.buildings.map((b) => (left[b.type] === undefined ? b : { ...b, upgradeEndsAt: NOW + (left[b.type] ?? 0) }));
  const doc = settleDoc({ ...start, econ: { ...start.econ, buildings, resources: { ALLOY: 400, CRYSTAL: 300, DEUTERIUM: 100 } } }, NOW);
  return { doc, upgrading: buildings.find((b) => b.type === 'ALLOY_REFINERY')?.id ?? '' };
}

export const AD_PLACE_VIEWS = ['ad-builders', 'ad-actions', 'ad-resource', 'ad-raid-end', 'ad-raid-lost'] as const;

/** A raid's end with everything it can hold: loot, the ad, the Commander Ship, the fleet, the story. */
function FullEnd({ won }: { won: boolean }) {
  const sent: [ShipType, number, number][] = [['SWARM', 12, won ? 3 : 12], ['SHIELD', 5, 1], ['SNIPER', 5, 0], ['BOMBER', 5, 2], ['HUNTER', 5, 0], ['GUARDIAN', 3, 0], ['REPAIR', 2, 0]];
  return (
    <RaidEnd outcome={outcomeOf({ stars: won ? 2 : 0, percent: won ? 64 : 44, commandCenterDestroyed: won, ccDamagePct: won ? 100 : 86, loot: { ALLOY: 124_500, CRYSTAL: 86_200, DEUTERIUM: 150 }, trophies: won ? 18 : -9 })}
      fleet={sent.map(([ship, used, lost]) => ({ ship, used, lost }))} hold={{ ALLOY: 155_200, CRYSTAL: 155_200, DEUTERIUM: 222 }} room={{ ALLOY: 900_000, CRYSTAL: 60_000, DEUTERIUM: 900 }} homeMs={72_000}
      commander={{ hull: 'AKINCI', level: 3, hurt: !won, gained: 140, xp: { now: 340, need: 1_000 }, promotable: false }} deeds={{ SWARM: { dealt: 900, taken: 10, healed: 0, blocked: 0, absorbed: 0, kills: 4 } }}
      victoryChest={{ stars: won ? 3 : 2, goal: 3, state: won ? 'claimable' : 'locked' }}
      story={{ top: { ship: 'SWARM', amount: 2_130 }, blocked: 45, deflected: 0, shrapnel: 0, moment: { tick: 240, team: won ? 'DEFENSE' : 'ATTACK', ship: null, lost: 3, overload: true, by: 'SWARM' } }} onWatchMoment={noop}
      more={<MoreLoot raidId="3f2a1b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b" />}
      offer={won && <button type="button" className="share-offer" data-pays><ShareDrone src={SHARE_ART.drone} /><b className="gk-display">Savaşını paylaş</b><GemPrize gems={50} /></button>} onDone={noop} />
  );
}

export function AdPlacesGallery({ view }: { view: typeof AD_PLACE_VIEWS[number] }) {
  const { doc, upgrading } = busyBase();
  const held = { alloy: doc.econ.resources.ALLOY, crystal: doc.econ.resources.CRYSTAL, deuterium: doc.econ.resources.DEUTERIUM, gem: 1240 };
  if (view === 'ad-builders') return <BuilderSheet doc={doc} now={NOW} idle={0} held={held} gems={1240} onCommand={noop} onGo={noop} onClose={noop} />;
  if (view === 'ad-resource') {
    const working = busyBase(false).doc;
    return <ResourceSheet resource="ALLOY" doc={working} now={NOW} machines={machinesOf(working, NOW)} onCollect={noop} onClose={noop} />;
  }
  if (view === 'ad-raid-end' || view === 'ad-raid-lost') return <FullEnd won={view === 'ad-raid-end'} />;
  const card = cardOf(doc, upgrading, NOW);
  return (
    <div style={{ position: 'fixed', insetInline: 0, bottom: 0 }} className="v2-base__acts">
      {card && <BuildingActions card={card} now={NOW} held={doc.econ.resources} gems={1240} row={false} onAction={noop} />}
    </div>
  );
}
