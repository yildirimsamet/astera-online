import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SHIP_TYPES, layoutOf, researchLevel, settleDoc, trainLockedAt, type ArmyShip, type BaseDoc, type ShipType } from '@astera/rules/base2d';
import { ApiError } from '../api/client.js';
import { useApi } from '../api/context.js';
import type { BaseViewWire } from '../api/v2Schemas.js';
import { ActionTile, EmptyState, GameButton, ResourceHud, SectionTag, type HudResource } from '../game-ui/index.js';
import { full, stock } from '../lib/format.js';
import { useNow } from '../lib/time.js';
import { LoadingScreen } from '../shell/LoadingScreen.js';
import { RESOURCE_ART, V2_ART } from '../ui/assets.js';
import { Sheet } from '../v2/kit/Sheet.js';
import { hangarFleet, readyArmy } from './armyModel.js';
import { itemArt } from './art.js';
import { BaseLook, LookShut } from './BaseLook.js';
import { sceneItems } from './baseView.js';
import { HangarFleet } from './HangarFleet.js';
import { STORE, hudOf, layoutMoment } from './hudModel.js';
import { ParkedFleet } from './ParkedFleet.js';
import { parkedShips, type ArmyCounts, type Yard } from './parkedModel.js';
import { ShipChips } from './ShipChips.js';
import { OwnSkins } from './shipSkin.js';
import { TreeScreen } from './TreeScreen.js';

/**
 * A CLAN MATE'S BASE (owner 2026-12-26): "Klan dostlarımın gezegenini inceleyebilmeliyim. Sonda yollamama gerek yok. Üssünü
 * görebilmeliyim, filosunu, kaynaklarını, araştırmalarını vs görebilmeliyim." The base as it stands now, walked round like
 * one's own: the stores on the bar, the fleet and the research a press away. Read only; its traps and hidden guns stay out.
 */
export interface VisitTarget { planetId: string; title: string }

const visitKey = (planetId: string) => ['v2', 'visit', planetId] as const;
/** How often an open visit asks again: ships leave and come home meanwhile. */
const FRESH_MS = 15_000;
const TONE = { alloy: 'alloy', crystal: 'crystal', deuterium: 'deut' } as const satisfies Record<keyof typeof STORE, HudResource['tone']>;
const LABEL = { alloy: 'statusBar.alloyLabel', crystal: 'statusBar.crystalLabel', deuterium: 'statusBar.deuteriumLabel' } as const;
/** Nothing is trained or lands here: the parked fleet only stands. */
const NO_YARDS: readonly Yard[] = [];
/** Their ships as the game paints them, not in the skins the visitor wears. */
const PLAIN = {};

export function VisitScreen({ target, onClose }: { target: VisitTarget; onClose: () => void }) {
  const { t } = useTranslation();
  const api = useApi();
  const view = useQuery({ queryKey: visitKey(target.planetId), queryFn: () => api.v2ClanBase(target.planetId), refetchInterval: FRESH_MS, retry: false });
  // A mate who leaves the clan while the visit is open shuts it.
  if (view.error instanceof ApiError && view.error.code === 'NOT_CLANMATE') return <LookShut why={t('base2.refuse.NOT_CLANMATE')} onClose={onClose} />;
  if (view.data) return <Visit view={view.data} title={target.title} onClose={onClose} />;
  if (!view.isError) return <div className="v2-base"><LoadingScreen caption={t('base2.scout.loading')} /></div>;
  return (
    <LookShut why={t('base2.scout.unreachable')} onClose={onClose}>
      <GameButton tone="action" onPress={() => { void view.refetch(); }}>{t('base2.retry')}</GameButton>
    </LookShut>
  );
}

function Visit({ view, title, onClose }: { view: BaseViewWire; title: string; onClose: () => void }) {
  const { t } = useTranslation();
  const now = Math.max(useNow(1_000), view.doc.econ.settledAt);
  const doc = settleDoc(view.doc, now);
  const hud = hudOf(view, now);
  const at = layoutMoment(view.doc, now);
  const items = useMemo(() => sceneItems(layoutOf(settleDoc(view.doc, at))), [view.doc, at]);
  const parked = parkedShips(items, doc.army, readyArmy(doc));
  const counts: ArmyCounts = { army: doc.army.length, training: 0 };
  const [page, setPage] = useState<'FLEET' | 'RESEARCH' | null>(null);
  const shut = () => { setPage(null); };

  const stores = (Object.keys(STORE) as (keyof typeof STORE)[]).flatMap((id): HudResource[] => {
    const held = hud.resources.find((r) => r.id === STORE[id]);
    return held ? [{ id, art: RESOURCE_ART[id], amount: stock(held.amount), tone: TONE[id], label: t('meter.reading', { resource: t(LABEL[id]), value: full(held.amount), cap: full(held.cap) }) }] : [];
  });
  return (
    <BaseLook items={items} title={title} stamp={t('base2.visit.live', { km: hud.km })} rule={<p>{t('dossier.base.gunsNote')}</p>}
      stores={<div className="v2-visit__stores"><ResourceHud items={stores} /></div>}
      ships={<OwnSkins.Provider value={PLAIN}><ParkedFleet parked={parked} counts={counts} yards={NO_YARDS} /></OwnSkins.Provider>}
      onClose={onClose} onBack={page === null ? onClose : shut}>
      <div className="v2-visit__doors">
        <ActionTile art={V2_ART.army} label={t('base2.visit.fleet')} cost={<span className="gk-num">{`×${String(doc.army.length)}`}</span>} onPress={() => { setPage('FLEET'); }} />
        <ActionTile art={V2_ART.research} label={t('base2.visit.research')} onPress={() => { setPage('RESEARCH'); }} />
      </div>
      {page === 'FLEET' && <FleetPage doc={doc} title={title} onClose={shut} />}
      {page === 'RESEARCH' && <TreeScreen doc={doc} now={now} onClose={shut} />}
    </BaseLook>
  );
}

/** Their ships: those at home by type, those out and in repair, and how far each type they can build is researched. */
function FleetPage({ doc, title, onClose }: { doc: BaseDoc; title: string; onClose: () => void }) {
  const { t } = useTranslation();
  const grouped = (ships: readonly ArmyShip[]) => hangarFleet(ships).map(({ ship, count }) => ({ ship, count }));
  const away = SHIP_TYPES.flatMap((ship): { ship: ShipType; count: number }[] => { const count = doc.away?.[ship] ?? 0; return count > 0 ? [{ ship, count }] : []; });
  const mending = grouped(doc.repair?.ships ?? []);
  const levels = SHIP_TYPES.filter((ship) => trainLockedAt(doc, ship) === null).map((ship) => ({ ship, level: researchLevel(doc, ship) }));
  return (
    <Sheet kit={{ tone: 'self', art: V2_ART.army }} eyebrow={title} title={t('base2.visit.fleet')} detents={['fit']} placement="page" onClose={onClose}>
      <div className="v2-visit__fleet">
        {doc.army.length > 0 ? <HangarFleet army={doc.army} /> : <EmptyState art={itemArt('FLEET_HANGAR')} title={t('dossier.base.noFleet')} body="" />}
        {away.length > 0 && <><SectionTag as="h3">{t('base2.visit.away')}</SectionTag><ShipChips label={t('base2.visit.away')} ships={away} /></>}
        {mending.length > 0 && <><SectionTag as="h3">{t('base2.visit.repair')}</SectionTag><ShipChips label={t('base2.visit.repair')} ships={mending} /></>}
        {levels.length > 0 && <><SectionTag as="h3">{t('base2.visit.levels')}</SectionTag><ShipChips label={t('base2.visit.levels')} ships={levels} /></>}
      </div>
    </Sheet>
  );
}
