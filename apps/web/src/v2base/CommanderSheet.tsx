import { useState } from 'react';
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
import { CostLine, GameButton, Glyph, LevelBadge, ProgressBar, SectionTag, type GlyphId } from '../game-ui/index.js';
import type { CssVars } from '../game-ui/style.js';
import { Sheet } from '../v2/kit/Sheet.js';
import { compact } from '../lib/format.js';
import { COMMANDER_PORTRAIT } from './commanderRunway.js';

const HULL_META: Readonly<Record<CommanderHull, { accent: string; glyph: GlyphId }>> = {
  AKINCI: { accent: '#f5a623', glyph: 'class_skirmisher' },
  HISAR: { accent: '#38bdf8', glyph: 'class_bulwark' },
  KILAVUZ: { accent: '#a855f7', glyph: 'class_support' },
};

/**
 * COMMANDER SHIP HANGAR SHEET (Faz 1.4 — UI-01, SB-14, single-Canvas discipline).
 *
 * Premium gunmetal sci-fi flagship dossier matching `ArmySheet` & `ShipInfoSheet`:
 * - Interactive 3-hull comparison deck (inspect Akıncı / Hisar / Kılavuz stats & skills before picking or swapping)
 * - Chamfered blueprint Hero Showcase Stage with level badge & shared combat XP gauge
 * - 2×2 tactical stat matrix with proportional bars & next-level promotion deltas
 * - Distinct Passive / Active skill callout dossier cards and instant promotion footer.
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

  const [inspected, setInspected] = useState<CommanderHull>(() => state?.hull ?? 'AKINCI');
  const activeHull = state?.hull ?? null;
  const previewLevel = state?.level ?? 1;
  const atCap = state !== null && state.level >= cap;
  const needXp = state !== null ? xpForNextCommanderLevel(state.level) : 0;
  const nextCost = state !== null && !atCap ? commanderPromotionCost(state.level + 1) : null;

  const previewStats = commanderStatsAt(inspected, previewLevel);
  const nextStats = state !== null && !atCap ? commanderStatsAt(inspected, previewLevel + 1) : null;
  const capStats = commanderStatsAt(inspected, Math.max(cap, 10));
  const inspectedUnlocked = isCommanderHullUnlocked(inspected, km);
  const inspectedIsEquipped = activeHull === inspected;
  const meta = HULL_META[inspected];
  const stageVars: CssVars = { '--hull': meta.accent };

  const canAfford = nextCost !== null
    && held.alloy >= nextCost.ALLOY
    && held.crystal >= nextCost.CRYSTAL
    && held.deuterium >= nextCost.DEUTERIUM;
  const promoteReady = state !== null && !away && !atCap && state.xp >= needXp && canAfford;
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
    if (away || hull === activeHull || !isCommanderHullUnlocked(hull, km)) return;
    onCommand({ kind: 'SELECT_COMMANDER', hull });
  };

  const statRows: { id: string; glyph: GlyphId; label: string; value: string; next?: string; pct: number }[] = [
    {
      id: 'hp',
      glyph: 'heart',
      label: t('base2.commander.stats.hp'),
      value: compact(previewStats.hp),
      ...(nextStats ? { next: compact(nextStats.hp) } : {}),
      pct: Math.min(100, (previewStats.hp / Math.max(1, capStats.hp)) * 100),
    },
    {
      id: 'dps',
      glyph: 'attack',
      label: t('base2.commander.stats.dps'),
      value: String(previewStats.dps),
      ...(nextStats ? { next: String(nextStats.dps) } : {}),
      pct: Math.min(100, (previewStats.dps / Math.max(1, capStats.dps)) * 100),
    },
    {
      id: 'armor',
      glyph: 'shield',
      label: t('base2.commander.stats.armor'),
      value: String(previewStats.armor),
      ...(nextStats ? { next: String(nextStats.armor) } : {}),
      pct: Math.min(100, (previewStats.armor / Math.max(1, capStats.armor)) * 100),
    },
    {
      id: 'ability',
      glyph: 'star',
      label: t('base2.commander.stats.ability'),
      value: `×${previewStats.abilityScale.toFixed(2)}`,
      ...(nextStats ? { next: `×${nextStats.abilityScale.toFixed(2)}` } : {}),
      pct: Math.min(100, (previewStats.abilityScale / Math.max(1, capStats.abilityScale)) * 100),
    },
  ];

  const footer = (() => {
    // First-time hull pick OR switching to another unlocked hull
    if (!inspectedIsEquipped && inspectedUnlocked) {
      return (
        <div className="gk gk-cmd-foot">
          <GameButton
            tone={state === null ? 'action' : 'self'}
            size="lg"
            wide
            heavy
            glyph={meta.glyph}
            disabledReason={away ? t('base2.refuse.COMMANDER_AWAY') : null}
            onPress={() => { selectHull(inspected); }}
          >
            {`${t(`base2.commander.hulls.${inspected}.name`)} — ${t('base2.commander.select')}`}
          </GameButton>
        </div>
      );
    }
    if (!inspectedUnlocked) {
      return (
        <div className="gk gk-cmd-foot">
          <GameButton
            tone="steel"
            size="lg"
            wide
            glyph="lock"
            disabledReason={t('base2.commander.lockedKm', { km: COMMANDER_UNLOCK_KM[inspected] })}
            onPress={() => undefined}
          >
            {t('base2.commander.lockedKm', { km: COMMANDER_UNLOCK_KM[inspected] })}
          </GameButton>
        </div>
      );
    }
    if (state !== null && !atCap && nextCost) {
      return (
        <div className="gk gk-cmd-foot">
          <CostLine
            cost={{ alloy: nextCost.ALLOY, crystal: nextCost.CRYSTAL, deuterium: nextCost.DEUTERIUM }}
            held={held}
            time={<span className="gk-cmd-instant"><Glyph id="speed_up" />{t('base2.commander.promoteInstant')}</span>}
          />
          <GameButton
            tone="action"
            size="lg"
            wide
            heavy
            glyph="star"
            disabledReason={promoteRefusal}
            onPress={() => { onCommand({ kind: 'PROMOTE_COMMANDER' }); }}
          >
            {t('base2.commander.promote', { next: state.level + 1 })}
          </GameButton>
        </div>
      );
    }
    return undefined;
  })();

  return (
    <Sheet
      kit={{
        tone: 'self',
        art: COMMANDER_PORTRAIT[inspected],
        ...(state !== null ? { meta: t('base2.commander.levelCap', { level: state.level, cap }) } : {}),
      }}
      detents={['fit']}
      fill
      placement="page"
      title={t('base2.commander.title')}
      onClose={onClose}
      footer={footer}
    >
      <div className="gk gk-cmd" style={stageVars}>
        {/* 3-hull comparison & quick-switch tactical deck */}
        <div className="gk-cmd-deck" role="tablist" aria-label={t('base2.commander.title')}>
          {COMMANDER_HULLS.map((hull) => {
            const unlocked = isCommanderHullUnlocked(hull, km);
            const equipped = activeHull === hull;
            const viewing = inspected === hull;
            const reqKm = COMMANDER_UNLOCK_KM[hull];
            const cardVars: CssVars = { '--hull': HULL_META[hull].accent };
            return (
              <button
                key={hull}
                type="button"
                role="tab"
                aria-selected={viewing}
                className="gk-cmd-card gk-cut"
                style={cardVars}
                data-equipped={equipped ? 'true' : undefined}
                data-locked={!unlocked ? 'true' : undefined}
                onClick={() => { setInspected(hull); }}
              >
                <span className="gk-cmd-card__bar" aria-hidden="true" />
                <img
                  className="gk-cmd-card__art"
                  src={COMMANDER_PORTRAIT[hull]}
                  alt=""
                  width={56}
                  height={56}
                  draggable={false}
                />
                <span className="gk-cmd-card__name gk-display gk-outlined">
                  {t(`base2.commander.hulls.${hull}.name`)}
                </span>
                {equipped ? (
                  <span className="gk-cmd-card__tag gk-cmd-card__tag--on">
                    <Glyph id="check" />{t('base2.commander.selected')}
                  </span>
                ) : !unlocked ? (
                  <span className="gk-cmd-card__tag gk-cmd-card__tag--lock">
                    <Glyph id="lock" />KM {reqKm}
                  </span>
                ) : (
                  <span className="gk-cmd-card__tag">
                    {t(`base2.commander.hulls.${hull}.role`).split('·')[0]?.trim()}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Hero Flagship Hangar Showcase Stage */}
        <section className="gk-cmd-stage gk-cut" data-ready={promoteReady ? 'true' : undefined}>
          <div className="gk-cmd-stage__top">
            <div className="gk-cmd-stage__id">
              <span className="gk-cmd-stage__role">
                <Glyph id={meta.glyph} />
                <span>{t(`base2.commander.hulls.${inspected}.role`)}</span>
              </span>
              <h3 className="gk-cmd-stage__name gk-display gk-outlined">
                {t(`base2.commander.hulls.${inspected}.name`)}
              </h3>
            </div>
            <div className="gk-cmd-stage__badges">
              {away && inspectedIsEquipped && (
                <span className="gk-cmd-pill gk-cmd-pill--warn">{t('base2.commander.away')}</span>
              )}
              {state !== null ? (
                <LevelBadge level={state.level} />
              ) : (
                <span className="gk-cmd-pill">{t('base2.commander.level', { level: 1 })}</span>
              )}
            </div>
          </div>

          <div className="gk-cmd-stage__bay">
            <div className="gk-cmd-stage__ring" aria-hidden="true" />
            <img
              className="gk-cmd-stage__ship"
              src={COMMANDER_PORTRAIT[inspected]}
              alt={t(`base2.commander.hulls.${inspected}.name`)}
              width={136}
              height={136}
              draggable={false}
            />
          </div>

          {state !== null ? (
            <div className="gk-cmd-stage__xp">
              <ProgressBar
                value={atCap ? 1 : Math.min(state.xp, Math.max(1, needXp))}
                max={atCap ? 1 : Math.max(1, needXp)}
                text={atCap
                  ? t('base2.commander.xpMaxed', { km })
                  : t('base2.commander.xp', { now: compact(state.xp), need: compact(needXp) })}
                label={t('base2.commander.xpGained')}
              />
            </div>
          ) : (
            <p className="gk-cmd-stage__sub">{t('base2.commander.subtitle')}</p>
          )}
        </section>

        {/* 2x2 Tactical Stat Matrix with proportional bars & promotion deltas */}
        <div className="gk-cmd-stats">
          {statRows.map((s) => (
            <div key={s.id} className="gk-cmd-stat">
              <div className="gk-cmd-stat__head">
                <span className="gk-cmd-stat__label">
                  <Glyph id={s.glyph} />
                  <span>{s.label}</span>
                </span>
                <span className="gk-cmd-stat__nums gk-num">
                  <strong>{s.value}</strong>
                  {s.next && <em className="gk-cmd-stat__next">→ {s.next}</em>}
                </span>
              </div>
              <div className="gk-cmd-stat__track" aria-hidden="true">
                <span className="gk-cmd-stat__fill" style={{ width: `${s.pct.toFixed(1)}%` }} />
              </div>
            </div>
          ))}
        </div>

        {/* Passive & Active Ability Dossier */}
        <SectionTag>{t('base2.commander.freeSwap')}</SectionTag>
        <div className="gk-cmd-skills">
          <div className="gk-cmd-skill gk-cmd-skill--passive">
            <span className="gk-cmd-skill__badge">
              <Glyph id="shield" />
              <span className="gk-display">{t('base2.commander.passive')}</span>
            </span>
            <p className="gk-cmd-skill__text">{t(`base2.commander.hulls.${inspected}.passive`)}</p>
          </div>
          <div className="gk-cmd-skill gk-cmd-skill--active">
            <span className="gk-cmd-skill__badge">
              <Glyph id="attack_up" />
              <span className="gk-display">{t('base2.commander.active')}</span>
            </span>
            <p className="gk-cmd-skill__text">{t(`base2.commander.hulls.${inspected}.active`)}</p>
          </div>
        </div>
      </div>
    </Sheet>
  );
}
