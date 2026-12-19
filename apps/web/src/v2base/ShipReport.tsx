import { useTranslation } from 'react-i18next';
import type { ShipType } from '@astera/rules/base2d';
import { Dialog, GameButton, RoundButton, StatBar, type GlyphId, type StatHue } from '../game-ui/index.js';
import { full } from '../lib/format.js';
import type { Deeds } from './fieldStory.js';

/**
 * EACH SHIP'S REPORT (owner 2026-12-17: "hangi gemi ne yaptı ne kadar vurdu, ne kadar heal attı"): what a ship type did on
 * the field, opened from its card at the battle's end. Each figure is a bar against the fleet's best, with its share of
 * the fleet's whole (UI clarity: how big, against what). The arrows step to the next type without closing.
 */
type Line = keyof Omit<Deeds, 'kills'>;
const ORDER: readonly Line[] = ['dealt', 'healed', 'blocked', 'absorbed', 'taken'];
const LOOK: Record<Line, { hue: StatHue; glyph: GlyphId }> = {
  dealt: { hue: 'dps', glyph: 'attack' }, healed: { hue: 'heal', glyph: 'repair' }, blocked: { hue: 'range', glyph: 'block' },
  absorbed: { hue: 'storage', glyph: 'shield' }, taken: { hue: 'hp', glyph: 'damaged' },
};

export interface DeedLine { key: Line; value: number; share: number; max: number; best: boolean }

/** A type's lines: its harm always, the rest only when it did them; each against the fleet's best and its share. */
export function deedLines(ship: ShipType, fleet: Partial<Record<ShipType, Deeds>>): DeedLine[] {
  const all = Object.values(fleet);
  const own = fleet[ship];
  return ORDER.flatMap((key) => {
    const value = own?.[key] ?? 0;
    if (key !== 'dealt' && value <= 0) return [];
    const total = all.reduce((n, d) => n + d[key], 0);
    const max = all.reduce((n, d) => Math.max(n, d[key]), 0);
    return [{ key, value, share: total > 0 ? value / total : 0, max, best: value > 0 && value >= max }];
  });
}

export function ShipReport({ list, at, deeds, art, onAt, onClose }: {
  list: readonly { ship: ShipType; used: number; lost: number }[];
  at: number;
  deeds: Partial<Record<ShipType, Deeds>>;
  art: (ship: ShipType) => string;
  onAt: (at: number) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const row = list[at];
  if (!row) return null;
  const lines = deedLines(row.ship, deeds);
  const kills = deeds[row.ship]?.kills ?? 0;
  const step = (by: number) => { onAt((at + by + list.length) % list.length); };
  // Being hit most is no honour: only what it did for the fleet earns the line.
  const best = lines.find((l): l is DeedLine & { key: Exclude<Line, 'taken'> } => l.best && l.key !== 'taken');
  return (
    <Dialog ribbon={t(`base2.ships.${row.ship}`)} onBack={onClose}
      actions={<GameButton tone="ghost" wide onPress={onClose}>{t('base2.army.close')}</GameButton>}>
      <div className="gk-shipreport">
        <div className="gk-shipreport__head">
          {list.length > 1 && <RoundButton small glyph="back" label={t('base2.live.report.prev')} onPress={() => { step(-1); }} />}
          <img className="gk-shipreport__art" src={art(row.ship)} alt="" draggable={false} />
          <div className="gk-shipreport__who">
            <span className="gk-num">{t('base2.live.report.sent', { used: row.used, lost: row.lost })}</span>
            {best && <span className="gk-shipreport__best">{t(`base2.live.report.best.${best.key}`)}</span>}
          </div>
          {list.length > 1 && <RoundButton small glyph="next" label={t('base2.live.report.next')} onPress={() => { step(1); }} />}
        </div>
        {lines.map((l) => (
          <StatBar key={l.key} hue={LOOK[l.key].hue} glyph={LOOK[l.key].glyph} label={t(`base2.live.report.${l.key}`)}
            value={l.key === 'blocked' ? full(l.value) : t('base2.live.report.figure', { value: full(Math.round(l.value)), share: Math.round(l.share * 100) })}
            now={l.value} next={null} max={Math.max(1, l.max)} />
        ))}
        {kills > 0 && <p className="gk-shipreport__kills"><span className="gk-num">{t('base2.live.report.kills', { count: kills })}</span></p>}
        <p className="gk-shipreport__note">{t('base2.live.report.note')}</p>
      </div>
    </Dialog>
  );
}
