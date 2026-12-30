import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { COMMANDER_HULLS, COMMANDER_HULL_SPECS, commandCenterLevel, type BaseCommand, type BaseDoc, type CommanderHull, type StoredResource } from '@astera/rules/base2d';
import { CostLine, Dialog, GameButton, Glyph, LevelBadge, ProgressBar, StatBar, UnitStage } from '../game-ui/index.js';
import { decimal, full, percent, stock } from '../lib/format.js';
import { STAT_ART } from '../ui/assets.js';
import { Sheet } from '../v2/kit/Sheet.js';
import { CommanderFigure } from './CommanderFigure.js';
import { RisePlates, useRise, useRoll } from './CommanderRise.js';
import { CommanderWon } from './CommanderWon.js';
import { ABILITY_ART, COMMANDER_PORTRAIT } from './commanderRunway.js';
import { beatenBy, beats, commanderBars, sheetState, type CommanderBar, type SheetState } from './commanderView.js';

const RESOURCE_WORD = { ALLOY: 'alloy', CRYSTAL: 'crystal', DEUTERIUM: 'deuterium' } as const satisfies Record<StoredResource, string>;

/** A figure as the player reads it: the ability's power as a percentage, a range and a speed with one decimal. */
const figure = (id: CommanderBar['id'], n: number): string =>
  id === 'ability' ? percent(n) : id === 'hp' || id === 'armor' ? full(Math.round(n)) : decimal(Math.round(n * 10) / 10);

/**
 * THE COMMANDER SHIP'S SHEET (phase 14D, owner 2026-12-29): the ship on the hangar's stage, the three to compare, what
 * the shown one does and whom it beats; under them its figures and its XP. One key at the foot: choose it (once, for
 * good), or raise it. Without a runway the sheet only shows them; `onPad` leads to building one.
 */
export function CommanderSheet({ doc, held, onCommand, onPad, onChosen, onClose }: {
  doc: BaseDoc;
  held: Readonly<Record<StoredResource, number>>;
  onCommand: (cmd: BaseCommand) => void;
  onPad?: (() => void) | undefined;
  /** The choice's moment is over: back to the runway, where the ship now stands. */
  onChosen?: (() => void) | undefined;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const own = doc.commander ?? null;
  const [hull, setHull] = useState<CommanderHull>(own?.hull ?? 'AKINCI');
  const [asking, setAsking] = useState(false);
  /** Chosen on this sheet: its moment plays once the base holds the ship, so a refused choice has none. */
  const [chosen, setChosen] = useState<CommanderHull | null>(null);
  const state = sheetState(doc, held, hull);
  const level = own?.level ?? 1;
  const rise = useRise(level), stage = useRef<HTMLDivElement>(null), rising = own?.hull === hull ? rise.phase : null;
  /** The level the sheet still shows: the old one, until the new plate has struck. */
  const shown = rise.from !== null && rising === 'strike' ? rise.from : level;
  // The key is at the sheet's foot: on a small screen the stage may have scrolled away.
  useEffect(() => { const el = stage.current; if (rising === 'strike' && el && 'scrollIntoView' in el) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [rising]);
  const name = (h: CommanderHull) => t(`base2.commander.hulls.${h}.name`);
  const spec = COMMANDER_HULL_SPECS[hull];

  return (
    <Sheet kit={{ tone: 'self', meta: t('base2.commander.level', { level: shown }) }} title={t('base2.commander.title')} detents={['fit']} placement="page"
      onClose={onClose} footer={<Foot state={state} name={name(hull)} own={own ? name(own.hull) : ''} held={held} onChoose={() => { setAsking(true); }}
        onPromote={() => { rise.ask(); onCommand({ kind: 'PROMOTE_COMMANDER' }); }} onPad={onPad} />}>
      <div className="gk gk-cship">
        <div ref={stage} className="gk-crise" data-rise={rising ?? undefined} onClick={rise.skip}>
          <UnitStage key={hull} art={COMMANDER_PORTRAIT[hull]} label={name(hull)} figure={<CommanderFigure hull={hull} struck={rising === 'count'} />}>
            {(!own || own.hull === hull) && rising !== 'strike' && rising !== 'count' && <LevelBadge level={level} />}
            {state.kind === 'MINE' && state.away && <span className="gk-cship__away">{t('base2.commander.away')}</span>}
          </UnitStage>
          {rising !== null && rise.from !== null && <RisePlates from={rise.from} to={level} />}
        </div>
        <div className="gk-cship__tabs" role="tablist" aria-label={t('base2.commander.title')}>
          {COMMANDER_HULLS.map((h) => (
            <button key={h} type="button" role="tab" aria-selected={h === hull} className="gk-cship__tab" data-own={own?.hull === h || undefined} data-dim={(own !== null && own.hull !== h) || undefined}
              onClick={() => { setHull(h); }}>
              <img src={COMMANDER_PORTRAIT[h]} alt="" draggable={false} />
              <span><b>{name(h)}</b><small>{t(`base2.commander.hulls.${h}.kind`)}</small></span>
              {own?.hull === h && <Glyph id="check" />}
            </button>
          ))}
        </div>
        <p className="gk-cship__role">{t(`base2.commander.hulls.${hull}.role`)}</p>
        <div className="gk-cship__ability">
          <img src={ABILITY_ART[hull]} alt="" draggable={false} />
          <div>
            <p className="gk-cship__name"><b>{t(`base2.commander.hulls.${hull}.ability.name`)}</b><small>{t('base2.commander.every', { s: spec.activeCdS })}</small></p>
            <p className="gk-sub m-0">{t(`base2.commander.hulls.${hull}.ability.text`)}</p>
          </div>
        </div>
        <div className="gk-cship__edge">
          <Rival tone="good" word={t('base2.commander.beats')} hull={beats(hull)} name={name(beats(hull))} />
          <Rival tone="bad" word={t('base2.commander.losesTo')} hull={beatenBy(hull)} name={name(beatenBy(hull))} />
        </div>
        <p className="gk-sub m-0">{t('base2.commander.edgeNote')}</p>
        <Bars {...(rise.from !== null && (rising === 'strike' || rising === 'count')
          ? { bars: commanderBars(hull, rise.from, level), rolling: rising === 'count' }
          : { bars: commanderBars(hull, level, state.kind === 'MINE' ? state.promotion?.next ?? null : null) })} />
        {state.kind === 'MINE' && (state.xp
          ? <ProgressBar value={state.xp.now} max={state.xp.need} tone="deut" text={t('base2.commander.xp', { now: full(state.xp.now), need: full(state.xp.need) })} label={t('base2.commander.title')} />
          : <p className="gk-label m-0">{t('base2.commander.xpMaxed', { km: commandCenterLevel(doc.econ) })}</p>)}
        <p className="gk-sub m-0">{t('base2.commander.xpHow')}</p>
      </div>
      {asking && (
        <Dialog ribbon={t('base2.commander.confirm.title')} onBack={() => { setAsking(false); }} actions={<>
          <GameButton tone="ghost" wide onPress={() => { setAsking(false); }}>{t('base2.commander.confirm.no')}</GameButton>
          <GameButton tone="action" wide glyph="check" onPress={() => { setAsking(false); setChosen(hull); onCommand({ kind: 'SELECT_COMMANDER', hull }); }}>{t('base2.commander.confirm.yes')}</GameButton>
        </>}>
          <div className="gk-cship__ask"><img src={COMMANDER_PORTRAIT[hull]} alt="" draggable={false} /><p>{t('base2.commander.confirm.text', { name: name(hull) })}</p></div>
        </Dialog>
      )}
      {chosen !== null && own?.hull === chosen && <CommanderWon hull={chosen} onDone={onChosen ?? onClose} />}
    </Sheet>
  );
}

/** The way from the runway's sheet to the ship's. */
export function CommanderDoor({ onOpen }: { onOpen: () => void }) {
  const { t } = useTranslation();
  return <GameButton tone="self" wide onPress={onOpen}>{t('base2.commander.open')}</GameButton>;
}

function Rival({ tone, word, hull, name }: { tone: 'good' | 'bad'; word: string; hull: CommanderHull; name: string }) {
  return <div className="gk-cship__rival" data-tone={tone}><span><small>{word}</small><b>{name}</b></span><img src={COMMANDER_PORTRAIT[hull]} alt="" draggable={false} /></div>;
}

/** `rolling`: the level was just gained, and each figure runs over its next piece to the new one. */
function Bars({ bars: at, rolling = false }: { bars: readonly CommanderBar[]; rolling?: boolean }) {
  const { t } = useTranslation();
  const rolled = useRoll(rolling);
  const bars = rolling ? at.map((b) => (b.next === null || rolled === 1 ? { ...b, now: b.next ?? b.now, next: null } : { ...b, now: b.now + (b.next - b.now) * rolled })) : at;
  return (
    <div className="gk-cship__bars" data-rolling={rolling || undefined}>
      {bars.map((b) => (
        <StatBar key={b.id} hue={b.hue} art={b.id === 'armor' ? '/assets/v2base/tree/HULL_PLATE.webp' : b.id === 'ability' ? '/assets/v2base/parts/power-core.webp' : STAT_ART[b.hue]}
          label={t(`base2.commander.stats.${b.id}`)} value={figure(b.id, b.now)} {...(b.next === null ? {} : { gain: `+${figure(b.id, b.next - b.now)}` })} now={b.now} next={b.next ?? b.now} max={b.max} />
      ))}
    </div>
  );
}

function Foot({ state, name, own, held, onChoose, onPromote, onPad }: {
  state: SheetState; name: string; own: string; held: Readonly<Record<StoredResource, number>>; onChoose: () => void; onPromote: () => void; onPad: (() => void) | undefined;
}): ReactNode {
  const { t } = useTranslation();
  if (state.kind === 'NO_PAD') {
    if (state.needsKm !== null) return <p className="gk-cship__say">{`${t('base2.commander.noPad')} ${t('base2.shop.needsKm', { km: state.needsKm })}`}</p>;
    if (state.building || !onPad) return <p className="gk-cship__say">{t(state.building ? 'base2.commander.padRising' : 'base2.commander.noPad')}</p>;
    return <><p className="gk-cship__say">{t('base2.commander.noPad')}</p><GameButton tone="action" wide heavy onPress={onPad}>{t('base2.commander.buildPad')}</GameButton></>;
  }
  if (state.kind === 'CHOOSE') return <GameButton tone="action" wide heavy onPress={onChoose}>{t('base2.commander.choose', { name })}</GameButton>;
  if (state.kind === 'OTHER') return <p className="gk-cship__say">{t('base2.commander.other', { name: own })}</p>;
  if (!state.promotion) return null;
  const { next, cost, short } = state.promotion;
  const missing = (['ALLOY', 'CRYSTAL', 'DEUTERIUM'] as const).flatMap((r) => (short[r] === undefined ? [] : [`${stock(short[r])} ${t(`vocabulary.resource.${RESOURCE_WORD[r]}`)}`]));
  const refused = state.away ? t('base2.refuse.COMMANDER_AWAY') : short.XP !== undefined ? t('base2.commander.needXp', { xp: full(short.XP) }) : missing.length > 0 ? t('base2.commander.missing', { what: missing.join(', ') }) : null;
  return (
    <div className="grid gap-1">
      <CostLine cost={{ alloy: cost.ALLOY, crystal: cost.CRYSTAL, deuterium: cost.DEUTERIUM }} held={{ alloy: held.ALLOY, crystal: held.CRYSTAL, deuterium: held.DEUTERIUM }} />
      <GameButton tone={refused === null ? 'action' : 'ghost'} wide heavy glyph={refused === null ? 'up' : 'lock'} disabledReason={refused} onPress={onPromote}>
        {t('base2.commander.promote', { next })}
      </GameButton>
    </div>
  );
}
