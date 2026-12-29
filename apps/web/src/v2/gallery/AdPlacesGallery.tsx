import { settleDoc, starterBase, type BaseDoc } from '@astera/rules/base2d';
import { machinesOf } from '../../v2base/machines.js';
import { BuilderSheet } from '../../v2base/BuilderSheet.js';
import { BuildingActions } from '../../v2base/BuildingActions.js';
import { cardOf } from '../../v2base/cardModel.js';
import { ComebackOffer } from '../../v2base/ComebackOffer.js';
import { RaidEnd } from '../../v2base/RaidEnd.js';
import { ResourceSheet } from '../../v2base/ResourceSheet.js';
import { outcomeOf } from '../../v2base/outcome.js';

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

export const AD_PLACE_VIEWS = ['ad-builders', 'ad-actions', 'ad-resource', 'ad-raid-end'] as const;

export function AdPlacesGallery({ view }: { view: typeof AD_PLACE_VIEWS[number] }) {
  const { doc, upgrading } = busyBase();
  const held = { alloy: doc.econ.resources.ALLOY, crystal: doc.econ.resources.CRYSTAL, deuterium: doc.econ.resources.DEUTERIUM, gem: 1240 };
  if (view === 'ad-builders') return <BuilderSheet doc={doc} now={NOW} idle={0} held={held} gems={1240} onCommand={noop} onGo={noop} onClose={noop} />;
  if (view === 'ad-resource') {
    const working = busyBase(false).doc;
    return <ResourceSheet resource="ALLOY" doc={working} now={NOW} machines={machinesOf(working, NOW)} onCollect={noop} onClose={noop} />;
  }
  if (view === 'ad-raid-end') {
    return (
      <RaidEnd outcome={outcomeOf({ stars: 2, percent: 64, loot: { ALLOY: 4_000, CRYSTAL: 2_000 }, trophies: 18 })} fleet={[]} hold={{ ALLOY: 25_000, CRYSTAL: 25_000, DEUTERIUM: 50 }}
        offer={<ComebackOffer raidId="3f2a1b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b" />} onDone={noop} />
    );
  }
  const card = cardOf(doc, upgrading, NOW);
  return (
    <div style={{ position: 'fixed', insetInline: 0, bottom: 0 }} className="v2-base__acts">
      {card && <BuildingActions card={card} now={NOW} held={doc.econ.resources} gems={1240} row={false} onAction={noop} />}
    </div>
  );
}
