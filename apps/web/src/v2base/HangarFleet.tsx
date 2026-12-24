import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ArmyShip, ModuleId, ShipType } from '@astera/rules/base2d';
import { EmptyState, SectionTag, ShipCard } from '../game-ui/index.js';
import { hangarFleet, partSlots, type ArmyView } from './armyModel.js';
import { PartDialog, usePartViews } from './PartDialog.js';
import { itemArt } from './art.js';
import { useShipCards } from './shipCards.js';
import { ShipInfoSheet } from './ShipInfoSheet.js';

/**
 * THE FLEET AT HAND, at the foot of a Fleet Hangar's sheet (owner 2026-12-15: "o anda elimdeki filoyu gösteren section,
 * gemi kartlarından"). A card a ship type, as the Shipyard shows it: how many, its level, its figures; the footer says how
 * many are hurt, or that all are ready. A tap opens the ship's information. Under it, the parts the type wears; a part
 * tells what it does (fitting is the workshop's).
 */
export function HangarFleet({ army, view }: { army: readonly ArmyShip[]; view?: Pick<ArmyView, 'workshop' | 'lift'> }) {
  const { t } = useTranslation();
  const { cardOf, figures } = useShipCards();
  const [about, setAbout] = useState<{ ship: ShipType; level: number } | null>(null);
  const [part, setPart] = useState<{ module: ModuleId; level: number } | null>(null);
  const { views } = usePartViews();
  const rows = hangarFleet(army);
  const room = rows.reduce((n, r) => n + r.room, 0);
  return (
    <>
      <SectionTag as="h3" aside={rows.length > 0 ? <span className="gk-num">{t('base2.info.fleetRoom', { n: room })}</span> : undefined}>{t('base2.info.fleet')}</SectionTag>
      {rows.length === 0
        ? <EmptyState art={itemArt('SHIPYARD')} title={t('base2.info.fleetEmpty')} body={t('base2.info.fleetEmptyBody')} />
        : (
          <div className="gk-army-grid gk-army-grid--cards">
            {rows.map((r) => {
              const open = () => { setAbout({ ship: r.ship, level: r.level }); };
              return (
                <ShipCard key={r.ship} {...cardOf(r.ship, r.level, figures(r.ship, r.level, 'TRAIN', view?.lift(r.ship)), { label: t('base2.info.of', { name: t(`base2.ships.${r.ship}`) }), onPress: open })}
                  count={r.count} state="ready" {...(view ? { parts: views(partSlots(view.workshop, r.ship), (module, level) => { setPart({ module, level }); }) } : {})} footer={{ kind: 'note', text: r.hurt > 0 ? t('base2.info.fleetHurt', { count: r.hurt }) : t('base2.info.fleetReady') }} onPress={open} />
              );
            })}
          </div>
        )}
      {part && <PartDialog module={part.module} level={part.level} onClose={() => { setPart(null); }} />}
      {about && <ShipInfoSheet ship={about.ship} level={about.level} {...(view ? { lift: view.lift(about.ship) } : {})} onClose={() => { setAbout(null); }} />}
    </>
  );
}
