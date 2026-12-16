import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { SHIP_TYPES, settleDoc, type BaseDoc, type ShipType } from '@astera/rules/base2d';
import { useApi } from '../api/context.js';
import { keys } from '../api/keys.js';
import { GameButton, Glyph, ProgressBar, TroopCard } from '../game-ui/index.js';
import { full } from '../lib/format.js';
import { armyView } from './armyModel.js';
import type { ArmyTab } from './ArmySheet.js';
import { useBaseGame } from './baseGame.js';
import { useShipArt } from './shipSkin.js';

/** The ships at home by kind and level: the most first, then in the Army's order, the higher level first. */
export function homeShips(army: BaseDoc['army']): { ship: ShipType; level: number; count: number }[] {
  const rows = new Map<string, { ship: ShipType; level: number; count: number }>();
  for (const s of army) {
    const key = `${s.ship}:${String(s.level)}`;
    const row = rows.get(key);
    if (row) row.count += 1; else rows.set(key, { ship: s.ship, level: s.level, count: 1 });
  }
  return [...rows.values()].sort((a, b) => b.count - a.count || SHIP_TYPES.indexOf(a.ship) - SHIP_TYPES.indexOf(b.ship) || b.level - a.level);
}

/**
 * THE FLEET AT HOME, ON A BASE (owner 2026-12-09 S3: the old worlds-and-garrison page fell apart on a base, "komple
 * yenilenmeli"; chose two tabs). The hangar's room as the Army counts it, the ships at home as the deploy cards the
 * battle uses (picture, count, level in stars) with their names, and the hurt ones one press from the Repair Yard.
 * A ship card opens the Shipyard, where ships are made.
 */
export function FleetHome({ doc, now, onArmy }: { doc: BaseDoc; now: number; onArmy: (tab: ArmyTab) => void }) {
  const shipArt = useShipArt();
  const { t } = useTranslation();
  const view = armyView(doc, now);
  const rows = homeShips(doc.army);
  return (
    <div className="v2-fhome">
      <div className="v2-fhome__room gk-well">
        <p className="v2-fhome__head">
          <span className="gk-label">{t('base2.army.room')}</span>
          <span className="gk-num">{`${full(view.room.used)} / ${full(view.room.cap)}`}</span>
        </p>
        <ProgressBar value={view.room.used} max={Math.max(1, view.room.cap)} tone={view.room.used >= view.room.cap ? 'warn' : 'self'} />
      </div>
      {rows.length === 0 ? <p className="gk-sub">{t('fleetPage.noShips')}</p> : (
        <ul className="v2-fhome__grid">
          {rows.map((r) => (
            <li key={`${r.ship}:${String(r.level)}`} className="v2-fhome__ship">
              <TroopCard name={t(`base2.ships.${r.ship}`)} art={shipArt(r.ship)} left={r.count} level={r.level}
                levelLabel={t('base2.card.level', { level: r.level })} selected={false} onSelect={() => { onArmy('SHIPYARD'); }} />
              <span className="v2-fhome__name gk-outlined">{t(`base2.ships.${r.ship}`)}</span>
            </li>
          ))}
        </ul>
      )}
      {view.repair.wounded > 0 && (
        <div className="v2-fhome__hurt gk-well">
          <p className="v2-fhome__hurt-text"><Glyph id="damaged" />{t('repairStation.damagedShips', { count: view.repair.wounded })}</p>
          <GameButton size="sm" tone="self" glyph="repair" onPress={() => { onArmy('REPAIR'); }}>{t('base2.army.tabs.REPAIR')}</GameButton>
        </div>
      )}
    </div>
  );
}

/** The Fleet page's At home on a base: the base's own document (shared with the base screen's query). */
export function FleetHomeHost({ now, onClose }: { now: number; onClose: () => void }) {
  const api = useApi();
  const game = useBaseGame();
  const query = useQuery({ queryKey: keys.v2Base, queryFn: () => api.v2Base() });
  if (!query.data || !game) return null;
  const doc = settleDoc(query.data.doc, Math.max(now, query.data.doc.econ.settledAt));
  return <FleetHome doc={doc} now={now} onArmy={(tab) => { onClose(); game.openArmy?.(tab); }} />;
}

