import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { layoutOf, settleDoc } from '@astera/rules/base2d';
import { useApi } from '../api/context.js';
import { keys } from '../api/keys.js';
import { Banner, GameButton, ResourceHud, StatusChip, type HudResource } from '../game-ui/index.js';
import { haptic } from '../lib/haptics.js';
import { playSound } from '../lib/sound.js';
import { full, stock as figure } from '../lib/format.js';
import { countdown } from '../lib/time.js';
import { LoadingScreen } from '../shell/LoadingScreen.js';
import { RESOURCE_ART, V2_ART } from '../ui/assets.js';
import { BaseScene } from './BaseScene.js';
import { BuildingCard } from './BuildingCard.js';
import { itemAt, sceneItems } from './baseView.js';
import { cardOf } from './cardModel.js';
import { refusalKey } from './names.js';
import { useBaseCommand, type Refusal } from './useBaseCommand.js';
import { hudOf, layoutMoment, serverClock } from './hudModel.js';
import './v2base.css';

/**
 * THE v2 GAME (notebook §10.7, step 4.3). The commander's base fills the screen; the bar above
 * holds the three stores and gems, and the line under it the Command Center, trophies, free
 * builder drones and the shield. The phone settles the base each second (EN-21).
 */
const PILL = {
  ALLOY: { art: RESOURCE_ART.alloy, tone: 'alloy', label: 'statusBar.alloyLabel' },
  CRYSTAL: { art: RESOURCE_ART.crystal, tone: 'crystal', label: 'statusBar.crystalLabel' },
  DEUTERIUM: { art: RESOURCE_ART.deuterium, tone: 'deut', label: 'statusBar.deuteriumLabel' },
} as const;

export function V2Shell() {
  const api = useApi();
  const { t } = useTranslation();
  const query = useQuery({ queryKey: keys.v2Base, queryFn: () => api.v2Base() });
  const { data, dataUpdatedAt } = query;
  const clock = useMemo(() => (data ? serverClock(data.serverNow, dataUpdatedAt) : null), [data, dataUpdatedAt]);
  const [local, setLocal] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => { setLocal(Date.now()); }, 1000);
    return () => { window.clearInterval(timer); };
  }, []);
  const now = clock ? clock(local) : 0;
  const moment = data ? layoutMoment(data.doc, now) : 0;
  const items = useMemo(() => (data ? sceneItems(layoutOf(settleDoc(data.doc, moment))) : []), [data, moment]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  const onRefused = useCallback((r: Refusal) => {
    playSound('refuse');
    haptic('warn');
    setRefusal(r);
  }, []);
  const send = useBaseCommand(onRefused);
  useEffect(() => {
    if (!refusal) return;
    const timer = window.setTimeout(() => { setRefusal(null); }, 2600);
    return () => { window.clearTimeout(timer); };
  }, [refusal]);

  if (!data) {
    if (!query.isError) return <LoadingScreen caption={t('base2.loading')} />;
    return (
      <div className="v2-shell v2-shell--message">
        <Banner tone="warn" glyph="warn" title={t('base2.unreachable')}
          action={<GameButton tone="action" onPress={() => { void query.refetch(); }}>{t('base2.retry')}</GameButton>} />
      </div>
    );
  }

  const hud = hudOf(data, now);
  const settled = settleDoc(data.doc, Math.max(now, data.doc.econ.settledAt));
  const card = selectedId === null ? null : cardOf(settled, selectedId, now);
  const selected = card ? items.find((i) => i.id === card.id) ?? null : null;
  const pills: HudResource[] = [
    ...hud.resources.map((r): HudResource => ({
      id: r.id, art: PILL[r.id].art, amount: figure(r.amount), tone: PILL[r.id].tone,
      store: r.cap > 0 ? Math.min(1, r.amount / r.cap) : 0,
      label: t(r.amount >= r.cap ? 'meter.full' : 'meter.reading', { resource: t(PILL[r.id].label), value: full(r.amount), cap: full(r.cap) }),
    })),
    { id: 'GEMS', art: V2_ART.gem, amount: full(hud.gems), tone: 'gem', label: t('base2.gems', { value: full(hud.gems) }) },
  ];
  return (
    <div className="v2-shell">
      <BaseScene items={items} selected={selected} onTapTile={({ tx, ty }) => {
        const hit = itemAt(items, tx, ty);
        if (hit) { playSound('tap'); haptic('tap'); }
        setSelectedId(hit?.id ?? null);
      }} />
      <header className="gk-hudbar v2-shell__bar">
        <div className="min-w-0 flex-1"><ResourceHud items={pills} /></div>
      </header>
      <div className="v2-shell__chips">
        <StatusChip glyph="home" tone="self" label={t('base2.km', { level: hud.km })} value={String(hud.km)} />
        <StatusChip glyph="star" tone="info" label={t('base2.trophies', { value: full(hud.trophies) })} value={full(hud.trophies)} />
        <StatusChip glyph="repair" tone={hud.builders.idle > 0 ? 'good' : 'warn'}
          label={t('base2.builders', { idle: hud.builders.idle, total: hud.builders.total })} value={`${String(hud.builders.idle)}/${String(hud.builders.total)}`} />
        {hud.shieldLeftMs > 0 && (
          <StatusChip glyph="shield" tone="good" label={t('base2.shield', { time: countdown(hud.shieldLeftMs) })} value={countdown(hud.shieldLeftMs)} />
        )}
      </div>
      {refusal && (
        <div className="v2-shell__toast">
          <Banner variant="toast" tone="warn" glyph="warn" title={t(`base2.refuse.${refusalKey(refusal.code)}`, { km: refusal.params?.km ?? '' })} />
        </div>
      )}
      {card && (
        <div className="v2-shell__card">
          <BuildingCard card={card} now={now} held={settled.econ.resources} gems={settled.econ.gems}
            onCommand={(cmd) => {
              if (send(cmd) && cmd.kind === 'COLLECT') playSound('cargo');
            }}
            onClose={() => { setSelectedId(null); }} />
        </div>
      )}
    </div>
  );
}
