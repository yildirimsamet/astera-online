import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { ShipType } from '@astera/rules/base2d';
import type { ShipLift } from '@astera/rules/siege2d';
import { GameButton, LevelBadge, UnitStage } from '../game-ui/index.js';
import { Sheet } from '../v2/kit/Sheet.js';
import { useShipArt } from './shipSkin.js';
import { ShipFigure } from './ShipFigure.js';
import { StatBlock } from './StatBlock.js';
import { shipView } from './statView.js';
import { shipLineKey } from './shipInfo.js';

/** The research a ship's sheet offers from the Lab: its price line, why it cannot start (if it cannot), the press. */
export interface ResearchOffer { cost: ReactNode; refusal: string | null; onResearch: () => void }

/**
 * A SHIP'S INFORMATION (owner 2026-12-04, K4 + D1): the ship big on its stage, what it is for, its hull and fire as
 * bars (with what the next level adds only when the Lab offers the research), its fixed figures and traits as facts; from the Lab, the research on one press.
 */
export function ShipInfoSheet({ ship, level, lift, research, onClose }: { ship: ShipType; level: number; lift?: ShipLift; research?: ResearchOffer; onClose: () => void }) {
  const shipArt = useShipArt();
  const { t } = useTranslation();
  const name = t(`base2.ships.${ship}`);
  return (
    <Sheet kit={{ tone: 'self', meta: t('base2.card.level', { level }) }} title={name} detents={['fit']} placement="page" onClose={onClose}
      {...(research ? {
        footer: (
          <GameButton tone="action" size="lg" wide heavy onPress={research.onResearch} disabledReason={research.refusal} cost={research.cost}>
            {t('base2.card.upgrade')}
          </GameButton>
        ),
      } : {})}>
      <div className="grid gap-2">
        <UnitStage art={shipArt(ship)} label={name} figure={<ShipFigure ship={ship} />}><LevelBadge level={level} /></UnitStage>
        <p className="gk-sub m-0">{t(shipLineKey(ship))}</p>
        <StatBlock view={shipView(ship, level, t, { ahead: research !== undefined, ...(lift ? { lift } : {}) })} />
      </div>
    </Sheet>
  );
}
