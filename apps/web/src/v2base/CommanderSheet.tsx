import { useTranslation } from 'react-i18next';
import {
  COMMANDER_HULLS,
  COMMANDER_UNLOCK_KM,
  commandCenterLevel,
  commanderPromotionCost,
  commanderStatsAt,
  isCommanderHullUnlocked,
  maxCommanderLevel,
  xpForNextCommanderLevel,
  type BaseCommand,
  type BaseDoc,
  type CommanderHull,
} from '@astera/rules/base2d';
import { CostLine, GameButton, Plate, ProgressBar, SectionTag } from '../game-ui/index.js';
import { Sheet } from '../v2/kit/Sheet.js';
import { compact } from '../lib/format.js';
import { COMMANDER_PORTRAIT } from './commanderRunway.js';

/**
 * COMMANDER SHIP SHEET (Faz 1.4 — UI-01, SB-14, single-Canvas discipline).
 *
 * Lets KM4+ players pick their first Commander hull (no silent default), freely swap between unlocked hulls
 * (Akıncı KM4, Hisar KM5, Kılavuz KM6), track shared combat XP, preview exact stat deltas, and promote instantly.
 */
export function CommanderSheet({ doc, held, onCommand, onClose }: {
  doc: BaseDoc;
  held: { alloy: number; crystal: number; deuterium: number; gem: number };
  onCommand: (cmd: BaseCommand) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const km = commandCenterLevel(doc.econ);
  const state = doc.commander ?? null;
  const away = doc.commanderAway === true;
  const cap = maxCommanderLevel(km);
  const atCap = state !== null && state.level >= cap;
  const needXp = state !== null ? xpForNextCommanderLevel(state.level) : 0;
  const nextCost = state !== null && !atCap ? commanderPromotionCost(state.level + 1) : null;
  const nowStats = state !== null ? commanderStatsAt(state.hull, state.level) : null;
  const nextStats = state !== null && !atCap ? commanderStatsAt(state.hull, state.level + 1) : null;

  const canAfford = nextCost !== null
    && held.alloy >= nextCost.ALLOY
    && held.crystal >= nextCost.CRYSTAL
    && held.deuterium >= nextCost.DEUTERIUM;
  const promoteRefusal = state === null
    ? null
    : away
      ? t('base2.refuse.COMMANDER_AWAY')
      : atCap
        ? t('base2.commander.xpMaxed', { km })
        : state.xp < needXp
          ? t('base2.refuse.NOT_ENOUGH_XP')
          : !canAfford
            ? t('base2.refuse.NOT_ENOUGH')
            : null;

  const selectHull = (hull: CommanderHull) => {
    if (away || hull === state?.hull || !isCommanderHullUnlocked(hull, km)) return;
    onCommand({ kind: 'SELECT_COMMANDER', hull });
  };

  return (
    <Sheet
      detents={['full']}
      title={t('base2.commander.title')}
      eyebrow={state !== null ? t('base2.commander.levelCap', { level: state.level, cap }) : t('base2.commander.subtitle')}
      onClose={onClose}
      footer={state !== null && !atCap && nextCost && (
        <div className="gk gk-launch__commit">
          <CostLine
            cost={{ alloy: nextCost.ALLOY, crystal: nextCost.CRYSTAL, deuterium: nextCost.DEUTERIUM }}
            held={held}
            time={<span>{t('base2.commander.promoteInstant')}</span>}
          />
          <GameButton
            tone="action"
            heavy
            disabledReason={promoteRefusal}
            onPress={() => { onCommand({ kind: 'PROMOTE_COMMANDER' }); }}
          >
            {t('base2.commander.promote', { next: state.level + 1 })}
          </GameButton>
        </div>
      )}
    >
      <div className="gk" style={{ display: 'grid', gap: 12 }}>
        <p className="gk-sub">{t('base2.commander.subtitle')}</p>

        {state !== null && nowStats !== null && (
          <Plate>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 6 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <img
                  src={COMMANDER_PORTRAIT[state.hull]}
                  alt=""
                  width={48}
                  height={48}
                  draggable={false}
                  style={{ width: 48, height: 48, objectFit: 'contain', flexShrink: 0 }}
                />
                <span className="gk-display">{t(`base2.commander.hulls.${state.hull}.name`)} · {t('base2.commander.level', { level: state.level })}</span>
              </div>
              {away && <span className="gk-label">{t('base2.commander.away')}</span>}
            </div>
            <ProgressBar
              value={atCap ? 1 : Math.min(state.xp, Math.max(1, needXp))}
              max={atCap ? 1 : Math.max(1, needXp)}
              text={atCap ? t('base2.commander.xpMaxed', { km }) : t('base2.commander.xp', { now: compact(state.xp), need: compact(needXp) })}
              label={t('base2.commander.xpGained')}
            />
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 8, marginTop: 10 }}>
              <div>
                <div className="gk-label">{t('base2.commander.stats.hp')}</div>
                <div className="gk-num">{compact(nowStats.hp)}{nextStats ? ` → ${compact(nextStats.hp)}` : ''}</div>
              </div>
              <div>
                <div className="gk-label">{t('base2.commander.stats.dps')}</div>
                <div className="gk-num">{nowStats.dps}{nextStats ? ` → ${nextStats.dps}` : ''}</div>
              </div>
              <div>
                <div className="gk-label">{t('base2.commander.stats.armor')}</div>
                <div className="gk-num">{nowStats.armor}{nextStats ? ` → ${nextStats.armor}` : ''}</div>
              </div>
              <div>
                <div className="gk-label">{t('base2.commander.stats.ability')}</div>
                <div className="gk-num">×{nowStats.abilityScale.toFixed(2)}{nextStats ? ` → ×${nextStats.abilityScale.toFixed(2)}` : ''}</div>
              </div>
            </div>
          </Plate>
        )}

        <SectionTag>{t('base2.commander.freeSwap')}</SectionTag>

        <div style={{ display: 'grid', gap: 8 }}>
          {COMMANDER_HULLS.map((hull) => {
            const unlocked = isCommanderHullUnlocked(hull, km);
            const active = state !== null && hull === state.hull;
            const reqKm = COMMANDER_UNLOCK_KM[hull];
            return (
              <Plate key={hull}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <img
                      src={COMMANDER_PORTRAIT[hull]}
                      alt=""
                      width={44}
                      height={44}
                      draggable={false}
                      style={{
                        width: 44,
                        height: 44,
                        objectFit: 'contain',
                        flexShrink: 0,
                        filter: unlocked ? undefined : 'grayscale(0.9) opacity(0.55)',
                      }}
                    />
                    <div>
                      <div className="gk-display">{t(`base2.commander.hulls.${hull}.name`)}</div>
                      <div className="gk-sub">{t(`base2.commander.hulls.${hull}.role`)}</div>
                    </div>
                  </div>
                  {active ? (
                    <span className="gk-display">{t('base2.commander.selected')}</span>
                  ) : unlocked ? (
                    <GameButton size="sm" tone="action" disabledReason={away ? t('base2.refuse.COMMANDER_AWAY') : null} onPress={() => { selectHull(hull); }}>
                      {t('base2.commander.select')}
                    </GameButton>
                  ) : (
                    <span className="gk-label">{t('base2.commander.lockedKm', { km: reqKm })}</span>
                  )}
                </div>
                <p className="gk-sub" style={{ marginTop: 6 }}>
                  <strong>{t('base2.commander.passive')}:</strong> {t(`base2.commander.hulls.${hull}.passive`)}
                </p>
                <p className="gk-sub" style={{ marginTop: 4 }}>
                  <strong>{t('base2.commander.active')}:</strong> {t(`base2.commander.hulls.${hull}.active`)}
                </p>
              </Plate>
            );
          })}
        </div>
      </div>
    </Sheet>
  );
}
