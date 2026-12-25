import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { settleDoc, type CapsuleCounts } from '@astera/rules/base2d';
import { GameButton, Glyph, LevelStars, SectionTag, type GlyphId } from '../game-ui/index.js';
import { serverNow } from '../lib/clock.js';
import { Sheet } from '../v2/kit/Sheet.js';
import { hangarFleet } from './armyModel.js';
import { useBaseGame } from './baseGame.js';
import { useV2Base } from './baseQuery.js';
import { CapsulePicks, capsulesGoing } from './CapsulePicks.js';
import { useShipArt } from './shipSkin.js';

/** Whoever starts a friendly battle has seen the base's traps: no raid on it for this long (the server's `FRIENDLY_BLOCK_MS`). */
const BLOCK_HOURS = 24;

/** A FRIENDLY BATTLE over a clan mate's base (C3): the whole home fleet as it will fly, capsules to take as copies, and what it costs. */
export function FriendlySheet({ mate, onClose }: { mate: { playerId: string; name: string }; onClose: () => void }) {
  const { t } = useTranslation();
  const shipArt = useShipArt();
  const game = useBaseGame();
  const base = useV2Base().data;
  const doc = base && settleDoc(base.doc, Math.max(serverNow(), base.doc.econ.settledAt));
  const [chosen, setChosen] = useState<CapsuleCounts>({});
  const ready = doc?.capsules ?? {};
  const fleet = doc ? hangarFleet(doc.army) : [];
  const facts: readonly [GlyphId, string][] = [
    ['check', t('base2.friendly.lost')], ['shield', t('base2.friendly.free')], ['lock', t('base2.friendly.block', { hours: BLOCK_HOURS })],
  ];
  return (
    <Sheet kit={{ tone: 'self' }} eyebrow={t('base2.friendly.title')} title={mate.name} detents={['fit']} placement="page" onClose={onClose}
      footer={(
        <GameButton tone="action" size="lg" wide named glyph="target" disabledReason={!doc ? t('base2.loading') : fleet.length === 0 ? t('base2.refuse.NO_SHIPS') : null}
          onPress={() => { onClose(); game?.fight?.({ kind: 'FRIENDLY', playerId: mate.playerId, name: mate.name, capsules: capsulesGoing(ready, chosen) }); }}>
          {t('base2.friendly.start')}
        </GameButton>
      )}>
      <div className="v2-friendly">
        {fleet.length > 0 && (
          <>
            <SectionTag>{t('base2.friendly.fleet')}</SectionTag>
            <ul className="v2-friendly__fleet">
              {fleet.map(({ ship, level, count }) => (
                <li key={ship} aria-label={`${t(`base2.ships.${ship}`)} ×${String(count)}`}>
                  <img src={shipArt(ship)} alt="" draggable={false} /><b className="gk-num">{`×${String(count)}`}</b><LevelStars level={level} />
                </li>
              ))}
            </ul>
          </>
        )}
        <ul className="v2-friendly__facts">
          {facts.map(([glyph, said]) => <li key={glyph} className="gk-inote"><Glyph id={glyph} />{said}</li>)}
        </ul>
        <CapsulePicks ready={ready} chosen={chosen} tree={doc?.tree} note={<p className="gk-sub">{t('base2.friendly.copies')}</p>} onChange={(c, n) => { setChosen((was) => ({ ...was, [c]: n })); }} />
      </div>
    </Sheet>
  );
}
