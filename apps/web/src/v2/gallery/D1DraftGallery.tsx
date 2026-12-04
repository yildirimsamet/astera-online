/**
 * D1 DRAFT (owner 2026-12-04): the info, upgrade and Lab screens rebuilt from the new kit parts, for the owner to
 * judge before the game's sheets switch. Development only: `v2-gallery.html?view=d1-draft&lng=tr`. Every number
 * comes from the rules (`shipStats`, `infoOf`, `researchStep`, `levelsOf`); the base state is a fixed example.
 */
import '../../game-ui/game-ui.css';
import { SHIPS, SHIP_TYPES, levelsOf, researchStep, type CocResource, type ShipType } from '@astera/rules/base2d';
import { useTranslation } from 'react-i18next';
import { Banner, Dialog, FactGrid, GameButton, LevelBadge, ListRow, PortraitTile, SheetFrame, Slider, StatBar, TextField, Toggle, UnitStage, type Fact, type StatHue } from '../../game-ui/index.js';
import { useState, type CSSProperties } from 'react';
import { compact, upTo } from '../../lib/format.js';
import { duration } from '../../lib/time.js';
import { RESOURCE_ART, STAT_ART } from '../../ui/assets.js';
import { itemArt } from '../../v2base/art.js';
import { STAT_GLYPH, figureOf, infoOf, type StatId } from '../../v2base/infoModel.js';
import { shipArt } from '../../v2base/kitModels.js';
import { shipStats, shipTraits, type ShipStat } from '../../v2base/shipInfo.js';
import { StarField } from '../kit/StarField.js';

const PAY: Record<CocResource, string> = { ALLOY: RESOURCE_ART.alloy, CRYSTAL: RESOURCE_ART.crystal, DEUTERIUM: RESOURCE_ART.deuterium, GEMS: RESOURCE_ART.crystal };
const noop = (): void => undefined;
const LEVEL = { color: 'var(--gk-action)' } as const;

/** The example base the draft is drawn for. */
const KM = 6;
const LAB = 4;
const HELD: Record<CocResource, number> = { ALLOY: 900_000, CRYSTAL: 400_000, DEUTERIUM: 2_000, GEMS: 0 };
const RESEARCHED: Partial<Record<ShipType, number>> = { SWARM: 3, SNIPER: 3, SHIELD: 2, BOMBER: 2, HUNTER: 1, REPAIR: 1, GUARDIAN: 1, ASSASSIN: 1, LANCER: 1 };
const RUNNING: { ship: ShipType; left: number } = { ship: 'BOMBER', left: 3 * 60 + 12 };

/** The figures that grow with a level are bars; the ones that never change are facts. */
const GROWS: readonly ShipStat['id'][] = ['hp', 'dps', 'heal'];
const SHIP_HUE: Record<ShipStat['id'], StatHue> = { hp: 'hp', dps: 'dps', heal: 'heal', range: 'range', splash: 'splash', speed: 'speed', housing: 'housing' };

function Upgrade({ cost, resource, seconds, short }: { cost: number; resource: CocResource; seconds: number; short: boolean }) {
  return (
    <GameButton tone="action" size="lg" wide heavy onPress={noop}
      cost={<span className="inline-flex items-center gap-1"><img src={PAY[resource]} alt="" width={18} height={18} />{compact(cost)}</span>}
      detail={duration(seconds / 60)}
      {...(short ? { disabledReason: 'Yetersiz kaynak' } : {})}>
      Yükselt
    </GameButton>
  );
}

/** (a) A ship's information with its research to the next level. */
function ShipSheet({ ship, level }: { ship: ShipType; level: number }) {
  const { t } = useTranslation();
  const stats = shipStats(ship, level);
  const step = researchStep(ship, level);
  const figure = (s: ShipStat): string =>
    s.id === 'range' || s.id === 'splash' ? t('base2.info.tiles', { n: upTo(s.now, 1) }) : s.id === 'speed' ? t('base2.shipInfo.perSecond', { n: upTo(s.now, 1) }) : compact(s.now);
  const facts: Fact[] = [
    ...stats.filter((s) => !GROWS.includes(s.id)).map((s) => ({ label: t(`base2.shipInfo.stats.${s.id}`), value: figure(s), art: STAT_ART[SHIP_HUE[s.id]] })),
    ...shipTraits(ship, level).map((x) => ({ label: 'Özellik', value: t(`base2.shipInfo.traits.${x.key}`, { n: x.n ?? 0 }), wide: true })),
  ];
  return (
    <SheetFrame title={t(`base2.ships.${ship}`)} meta={<span className="gk-num" style={LEVEL}>{t('base2.card.level', { level })}</span>} onClose={noop}
      footer={step && <Upgrade cost={step.cost} resource={step.resource} seconds={step.seconds} short={HELD[step.resource] < step.cost} />}>
      <div className="grid gap-2">
        <UnitStage art={shipArt(ship)} label={t(`base2.ships.${ship}`)}><LevelBadge level={level} /></UnitStage>
        <p className="gk-sub">{t(`base2.shipInfo.role.${ship}`)}</p>
        <div className="grid gap-1">
          {stats.filter((s) => GROWS.includes(s.id)).map((s) => (
            <StatBar key={s.id} hue={SHIP_HUE[s.id]} art={STAT_ART[SHIP_HUE[s.id]]} label={t(`base2.shipInfo.stats.${s.id}`)} value={compact(s.now)}
              {...(s.next !== null ? { gain: `+${compact(s.next - s.now)}` } : {})} now={s.now} next={s.next} max={s.max} maxed="Azami" />
          ))}
        </div>
        <FactGrid facts={facts} />
      </div>
    </SheetFrame>
  );
}

const BUILDING_HUE: Partial<Record<StatId, StatHue>> = { hp: 'hp', dps: 'dps', damage: 'dps', range: 'range', deadZone: 'range', splash: 'splash', housing: 'housing', perHour: 'storage', holds: 'storage' };

/** (b) A defence's information with its next level. */
function BuildingSheet({ type, level }: { type: 'BASTION'; level: number }) {
  const { t } = useTranslation();
  const info = infoOf(type, level);
  const next = levelsOf(type)[level];
  const grows = info.stats.filter((s) => s.max > s.now || s.next !== null);
  const fixed = info.stats.filter((s) => !grows.includes(s));
  return (
    <SheetFrame title={t(`base2.items.${type}`)} meta={<span className="gk-num" style={LEVEL}>{t('base2.card.level', { level })}</span>} onClose={noop}
      footer={next && <Upgrade cost={next.cost} resource={next.resource} seconds={next.seconds} short={HELD[next.resource] < next.cost} />}>
      <div className="grid gap-2">
        <UnitStage art={itemArt(type, level)} label={t(`base2.items.${type}`)}><LevelBadge level={level} /></UnitStage>
        <div className="grid gap-1">
          {grows.map((s) => {
            const hue = BUILDING_HUE[s.id] ?? 'hp';
            return (
              <StatBar key={s.id} hue={hue} art={STAT_ART[hue]} glyph={STAT_GLYPH[s.id] ?? 'shield'} label={t(`base2.info.stats.${s.id}`)} value={compact(s.now)}
                {...(s.next !== null ? { gain: `+${compact(s.next - s.now)}` } : {})} now={s.now} next={s.next} max={s.max} maxed="Azami" />
            );
          })}
        </div>
        <FactGrid facts={fixed.map((s) => ({ label: t(`base2.info.stats.${s.id}`), value: figureOf(s.id, s.now, t), art: STAT_ART[BUILDING_HUE[s.id] ?? 'range'] }))} />
      </div>
    </SheetFrame>
  );
}

/** (c) The Lab's ships as a wall of pictures. */
function LabGrid() {
  const { t } = useTranslation();
  return (
    <SheetFrame title="Araştırma Laboratuvarı" meta={<span className="gk-num" style={LEVEL}>{t('base2.card.level', { level: LAB })}</span>} onClose={noop}>
      <div className="grid grid-cols-3 gap-1">
        {SHIP_TYPES.map((ship) => {
          const level = RESEARCHED[ship] ?? 1;
          const step = researchStep(ship, level);
          const locked = SHIPS[ship].unlockKm > KM ? `Komuta Merkezi ${String(SHIPS[ship].unlockKm)}`
            : step !== null && step.lab > LAB ? `Laboratuvar ${String(step.lab)}` : null;
          return (
            <PortraitTile key={ship} family="ships" art={shipArt(ship)} name={t(`base2.ships.${ship}`)} onPress={noop}
              {...(locked === null ? { level } : {})} locked={locked}
              {...(RUNNING.ship === ship ? { running: duration(RUNNING.left) } : {})}
              {...(step !== null ? { price: { art: PAY[step.resource], amount: compact(step.cost), short: HELD[step.resource] < step.cost } } : {})} />
          );
        })}
      </div>
    </SheetFrame>
  );
}

/** (d) Every key the kit draws, in the painted skin: tones by size, and a dead one. */
const TONES = ['action', 'steel', 'self', 'danger', 'ghost'] as const;
function Keys() {
  return (
    <SheetFrame title="Düğmeler" onClose={noop}>
      <div className="grid gap-2">
        {(['lg', 'md', 'sm'] as const).map((size) => (
          <div key={size} className="flex flex-wrap gap-2">
            {TONES.map((tone) => <GameButton key={tone} tone={tone} size={size} onPress={noop}>{tone}</GameButton>)}
          </div>
        ))}
        <GameButton tone="action" size="lg" wide heavy onPress={noop} disabledReason="Yetersiz kristal">Yükselt</GameButton>
        <GameButton tone="steel" size="sm" wide onPress={noop} glyph="clock">Uzun bir düğme yazısı burada duruyor</GameButton>
      </div>
    </SheetFrame>
  );
}

/** (e) The painted forms and notices: a field, a switch, a slider, a warning, list rows, a dialog. */
function Forms() {
  const [name, setName] = useState('');
  const [on, setOn] = useState(true);
  const [off, setOff] = useState(false);
  const [level, setLevel] = useState(60);
  return (
    <SheetFrame title="Formlar" onClose={noop}>
      <div className="grid gap-2">
        <TextField label="Klan adı" value={name} onChange={setName} placeholder="Klan adı veya etiketi ara" />
        <Toggle checked={on} onChange={setOn} label="Titreşim" sub="Dokunuşta kısa titreşim" />
        <Toggle checked={off} onChange={setOff} label="Bildirimler" />
        <Slider label="Ses" value={level} max={100} onChange={setLevel} readout={`%${String(level)}`} />
        <Banner tone="warn" title="Depo sınırı aşılır" body="Ödül eksiksiz eklenir; yer açana dek toplayıcılar kaynak çekemez." />
        <Banner tone="info" title="Bilgi" body="Bir şey öğrendin; işine yarar." />
        <Banner tone="good" title="Tamamlandı" body="Araştırma bitti, gemiler daha güçlü." />
        <Banner tone="hostile" title="Saldırı altındasın" body="Bir filo üssüne iniyor." />
        <Banner tone="info" variant="strip" title="Tek satırlık şerit" />
        <Banner tone="hostile" variant="toast" title="Yetersiz kristal" />
        <Banner tone="warn" variant="strip" title="Depo dolu" />
        <ListRow rank={1} crest="LN" name="ln0999577" sub="Klan yok" value="1.240" onPress={noop} />
        <ListRow rank={4} crest="AB" name="Uzun bir komutan adı burada" sub="Bir klan" value="980" me onPress={noop} />
      </div>
    </SheetFrame>
  );
}

/** (f) A dialog, held inside its box (a transform makes the fixed scrim local). */
function DialogShot() {
  return (
    <div className="relative h-[360px]" style={{ transform: 'translateZ(0)', '--app-h': '360px' } as CSSProperties}>
      <Dialog ribbon="Seviye atladın" tone="good" actions={<GameButton tone="action" wide onPress={noop}>Harika</GameButton>}>
        <p className="text-center">Komuta Merkezi 7 oldu. Yeni binalar açıldı.</p>
      </Dialog>
    </div>
  );
}

export function D1DraftGallery() {
  return (
    <div className="gk gk-skin relative min-h-dvh overflow-auto">
      <StarField className="absolute inset-0" />
      <div className="relative flex flex-wrap items-start gap-4 p-4">
        <div className="relative w-[350px]" data-shot="ship"><ShipSheet ship="BOMBER" level={2} /></div>
        <div className="relative w-[350px]" data-shot="building"><BuildingSheet type="BASTION" level={4} /></div>
        <div className="relative w-[350px]" data-shot="lab"><LabGrid /></div>
        <div className="relative w-[350px]" data-shot="keys"><Keys /></div>
        <div className="relative w-[350px]" data-shot="forms"><Forms /></div>
        <div className="relative w-[350px]" data-shot="dialog"><DialogShot /></div>
      </div>
    </div>
  );
}
