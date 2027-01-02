import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import i18n from '../src/i18n/index.js';
import type { CommanderHull } from '@astera/rules/base2d';
import { MEYDAN, sampleKm5Base, sampleShips } from '@astera/rules/siege2d';
import { base2 as de } from '../src/i18n/locales/de/base2.js';
import { base2 as en } from '../src/i18n/locales/en/base2.js';
import { base2 as tr } from '../src/i18n/locales/tr/base2.js';
import { BattleHud, battlePick, foeLine, scoutHud, type BattleHudProps } from '../src/v2base/BattleHud.js';
import { ABILITY_ART } from '../src/v2base/commanderRunway.js';
import { COMMANDER_CARD, beginBattle, cancelSide, chooseSide, chooseType, confirmSide, placeAt, scoutSession } from '../src/v2base/liveRaid.js';
import { Hush } from '../src/v2base/dropFeel.js';
import { dropPoint } from '../src/v2base/baseView.js';
import { fleetReport } from '../src/v2base/outcome.js';
import { commitWhole } from './wholeFleet.js';

/**
 * THE BATTLE'S SCREEN (owner 2026-12-03, 7). One layout for the live raid, the practice and the replay: the haul top
 * left, the clock top centre, the score above the rack on the right, the way out above it on the left.
 */
const base: BattleHudProps = {
  clock: { label: 'Savaş bitişi', value: '2 dk 57 sn' }, score: { percent: 16, stars: 0 }, haul: { title: 'Ganimet', amounts: { ALLOY: 1200, CRYSTAL: 0, DEUTERIUM: 5 } },
  tray: [{ ship: 'SWARM', left: 2, level: 1 }, { ship: 'SHIELD', left: 0, level: 3 }], selected: 'SWARM', onSelect: () => undefined,
  word: null, hint: null, out: { label: 'Savaşı bitir', ask: true, onOut: () => undefined },
};

describe('the battle screen', () => {
  it('shows the rack with the chosen card, the score and the haul', () => {
    render(<BattleHud {...base} />);
    expect(screen.getByRole('button', { name: /Swarm/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /Shield/ })).toHaveAttribute('data-spent', 'true');
    expect(screen.getByRole('img', { name: /16/ })).toBeInTheDocument();
    expect(within(screen.getByRole('list', { name: 'Ganimet' })).getAllByRole('listitem')).toHaveLength(3);
    expect(screen.getByText('2 dk 57 sn')).toBeInTheDocument();
  });

  /** Phase 14 D2: the key is the ability's own, by name and icon, and says each of its four states in words. */
  it('the ability key says ready, how long it waits, no target, or that the ship is down', () => {
    const hero = { hull: 'KILAVUZ', level: 1, alive: true, hpRatio: 1, cdSeconds: 0, cdTotalSeconds: 24, ready: false, blocked: 'NO_TARGET', far: false, activesUsed: 0, activeSeconds: 0 } as const;
    const onTriggerHero = vi.fn();
    const { rerender } = render(<BattleHud {...base} hero={hero} onTriggerHero={onTriggerHero} />);
    const name = i18n.t('base2.commander.hulls.KILAVUZ.ability.name');
    const key = () => screen.getByRole('button', { name: new RegExp(name) });
    const says = (word: string) => { expect(key()).toHaveTextContent(word); expect(key()).toHaveAccessibleName(`${name}: ${word}`); };
    says(i18n.t('base2.commander.noTarget'));
    // Shut, but it answers: the screen says why and shows the reach (design audit A7).
    expect(key()).toBeEnabled();
    fireEvent.click(key());
    expect(onTriggerHero).toHaveBeenCalledTimes(1);
    rerender(<BattleHud {...base} hero={{ ...hero, far: true }} />);
    says(i18n.t('base2.commander.far'));
    expect(key().querySelector('img')).toHaveAttribute('src', ABILITY_ART.KILAVUZ);
    rerender(<BattleHud {...base} hero={{ ...hero, ready: true, blocked: null }} />);
    says(i18n.t('base2.commander.ready'));
    expect(key()).toBeEnabled();
    rerender(<BattleHud {...base} hero={{ ...hero, blocked: 'COOLDOWN', cdSeconds: 23.4 }} />);
    says(i18n.t('base2.commander.wait', { s: 24 }));
    expect(key()).toBeDisabled();
    rerender(<BattleHud {...base} hero={{ ...hero, blocked: 'NO_SHIP', alive: false, hpRatio: 0 }} />);
    says(i18n.t('base2.commander.down'));
  });
  it('says in every language why the ability is shut, and each word is its own', async () => {
    for (const lang of ['tr', 'en', 'de', 'es', 'fr', 'ja']) {
      await i18n.changeLanguage(lang);
      const words = (['far', 'noTarget', 'farWhy', 'noTargetWhy'] as const).map((k) => i18n.t(`base2.commander.${k}`));
      expect(new Set(words).size).toBe(4);
      for (const w of words) expect(w).not.toContain('base2.');
    }
    await i18n.changeLanguage('tr');
  });
  it('the seconds are written as each language writes them', () => {
    expect([tr, de, en].map((l) => l.commander.wait)).toEqual(['{{s}} sn', '{{s}} Sek.', '{{s}} s']);
  });

  it('the Commander Ship is the first card, with its own name and level', () => {
    const onSelect = vi.fn();
    render(<BattleHud {...base} commander={{ hull: 'HISAR', level: 4, left: 1 }} selected="COMMANDER" onSelect={onSelect} />);
    const cards = document.querySelectorAll('[data-ship-card]');
    expect(cards[0]).toHaveAttribute('data-ship-card', 'COMMANDER');
    expect(cards[0]).toHaveAttribute('aria-pressed', 'true');
    expect(cards[0]).toHaveAccessibleName(new RegExp(`${i18n.t('base2.commander.hulls.HISAR.name')}.*4`));
    fireEvent.click(cards[0]!);
    expect(onSelect).toHaveBeenCalledWith('COMMANDER');
  });

  describe('the enemy\'s Commander Ship before the fight', () => {
    const t = i18n.getFixedT('tr');
    const session = (mine: CommanderHull | null, theirs: CommanderHull | null) => {
      const s = scoutSession({ raidId: 'r', layout: sampleKm5Base(), fleet: sampleShips('SWARM', 1, 1), ...(mine ? { commander: { hull: mine, level: 2 } } : {}),
        defence: { fleet: [], formation: 'STANDARD', ...(theirs ? { commander: { hull: theirs, level: 4 } } : {}) } });
      chooseSide(s, 'S');
      return s;
    };
    const on = { yes: () => undefined, no: () => undefined, attack: null };
    it('is named with its level, and one line says which of the two beats the other', () => {
      expect(foeLine(session('AKINCI', 'HISAR'), t)).toEqual({ name: 'Hisar', level: 'Seviye 4', edge: "Senin Akıncı'nı yener", tone: 'warn' });
      expect(foeLine(session('HISAR', 'AKINCI'), t)).toMatchObject({ name: 'Akıncı', edge: "Hisar'ın onu yener", tone: 'good' });
      expect(foeLine(session('KILAVUZ', 'AKINCI'), t)).toMatchObject({ edge: "Senin Kılavuz'unu yener" });
      expect(foeLine(session('HISAR', 'HISAR'), t)).toMatchObject({ edge: 'Aynı gemi: üstünlük yok', tone: 'even' });
      expect(foeLine(session(null, 'HISAR'), t)).toEqual({ name: 'Hisar', level: 'Seviye 4', edge: null, tone: 'even' });
      expect(foeLine(session('HISAR', null), t)).toBeNull();
    });
    it('is said while a field is asked about and while lining up, never before a field is touched', () => {
      const s = session('AKINCI', 'HISAR');
      expect(scoutHud(s, t, on).foe).toMatchObject({ name: 'Hisar' });
      confirmSide(s);
      expect(scoutHud(s, t, on).foe).toMatchObject({ name: 'Hisar' });
      cancelSide(s);
      expect(scoutHud(session('AKINCI', null), t, on).foe).toBeNull();
      render(<BattleHud {...base} score={null} foe={{ name: 'Hisar', level: 'Seviye 4', edge: "Senin Akıncı'nı yener", tone: 'warn' }} />);
      expect(document.querySelector('[data-foe-ship]')).toHaveTextContent("HisarSeviye 4Senin Akıncı'nı yener");
    });
    it('the line over the cards names my ship in hand, placed or chosen', () => {
      const s = session('AKINCI', null);
      confirmSide(s);
      expect(scoutHud(s, t, on).pickText).toContain('Akıncı');
      expect(scoutHud(s, t, on).plan?.disabled).toBe(true);
      placeAt(s, 20, MEYDAN.depth - 6);
      expect(scoutHud(s, t, on), 'it does not fight alone, and the line says so').toMatchObject({ pickText: t('base2.battle.notAlone'), plan: { disabled: true } });
      chooseType(s, s.fleet[0]!.ship);
      placeAt(s, 30, MEYDAN.depth - 6);
      expect(scoutHud(s, t, on).plan?.disabled).toBe(false);
      commitWhole(s);
      beginBattle(s, { seed: 5, layout: s.layout, garrisons: [{ buildingId: 'h', ships: sampleShips('SWARM', 1, 2) }], formation: 'STANDARD', attackerCommander: { hull: 'AKINCI', level: 2 } });
      chooseType(s, COMMANDER_CARD);
      expect(battlePick(s, t)).toContain('Akıncı');
    });
  });

  it('shows who is winning under the clock, only once there is a battle', () => {
    const { rerender } = render(<BattleHud {...base} />);
    expect(screen.queryByRole('img', { name: /Defence/ })).toBeNull();
    rerender(<BattleHud {...base} force={{ ours: 0.62, theirs: 0.3 }} />);
    expect(screen.getByRole('img', { name: /62.*30/ })).toBeInTheDocument();
    const top = document.querySelector('.v2-battle__top');
    expect(top?.contains(screen.getByRole('img', { name: /62.*30/ }))).toBe(true);
  });

  it('on the field, with no clock yet, still shows who is winning at the top (review A2, 2026-12-15)', () => {
    render(<BattleHud {...base} clock={null} score={null} force={{ ours: 0.7, theirs: 0.45 }} />);
    const bar = screen.getByRole('img', { name: /70.*45/ });
    expect(document.querySelector('.v2-battle__top')?.contains(bar)).toBe(true);
    expect(screen.queryByText('Savaş bitişi')).toBeNull();
  });

  it('says what to do over the keys, never under them (owner 2026-12-22, D10-1: it stood on the last 12 px of the screen)', () => {
    const ask = { ribbon: 'Batı meydanı', note: 'onaylarsan yön kilitlenir', yes: 'Seç', no: 'Geri', onYes: () => undefined, onNo: () => undefined };
    const first = () => document.querySelector('.v2-battle__foot')?.firstElementChild;
    const { rerender } = render(<BattleHud {...base} score={null} pickText="Önce gemi kartını seç" />);
    expect(first()).toHaveTextContent('Önce gemi kartını seç');
    rerender(<BattleHud {...base} tray={[]} ask={ask} />);
    expect(first()).toHaveTextContent('Batı meydanı · onaylarsan yön kilitlenir');
  });

  /** G-23 (visual audit 2026-12-22): on the choice of a field the line lay bare over the rocks, far from the fields. */
  it('choosing a field, the one thing to do stands on a plate at the top, not over the keys', () => {
    render(<BattleHud {...base} score={null} tray={[]} pickText="Saldıracağın meydana dokun" />);
    const brief = document.querySelector('.v2-battle__top .v2-battle__brief');
    expect(brief).toHaveTextContent('Saldıracağın meydana dokun');
    expect(document.querySelector('.v2-battle__foot')).not.toHaveTextContent('Saldıracağın meydana dokun');
  });

  /** G-01: the haul's column, its rocket and the clock lay over the fleet the line-up answers. */
  it('before the battle the haul is one short line; in the battle its column is back', () => {
    const haul = { title: 'Alınabilecek', amounts: { ALLOY: 144_000, CRYSTAL: 143_960, DEUTERIUM: 400 }, fill: 0 };
    const { rerender } = render(<BattleHud {...base} score={null} haul={haul} />);
    const list = () => screen.getByRole('list', { name: 'Alınabilecek' });
    expect(list().closest('.gk-haul')).toHaveAttribute('data-row');
    expect(list()).toHaveTextContent('144K144K400');
    // Spoken whole: the short figure is for the eye.
    expect(within(list()).getAllByRole('listitem')[0]).toHaveAccessibleName(/144,000/);
    rerender(<BattleHud {...base} haul={haul} />);
    expect(list().closest('.gk-haul')).not.toHaveAttribute('data-row');
    expect(document.querySelector('.gk-cargo')).not.toBeNull();
  });

  /** Owner 2026-12-22: "kapsül depo miktarın da yağmalayabileceğin kaynak miktarını belirliyor", told by the picture. */
  it('before the battle the rocket stands beside what fits in it, each amount over all the base has', () => {
    const haul = { title: 'Sığan', amounts: { ALLOY: 25_000, CRYSTAL: 20_000, DEUTERIUM: 0 }, base: { ALLOY: 100_000, CRYSTAL: 20_000, DEUTERIUM: 0 }, fill: 0.9 };
    render(<BattleHud {...base} score={null} haul={haul} />);
    expect(document.querySelector<HTMLElement>('.gk-cargo')?.style.getPropertyValue('--fill')).toBe('90%');
    const [alloy, crystal, deuterium] = within(screen.getByRole('list', { name: 'Sığan' })).getAllByRole('listitem');
    expect(alloy).toHaveTextContent('25K/100K');
    expect(alloy).toHaveAccessibleName(/25,000.*100,000/);
    expect(alloy!.querySelector<HTMLElement>('.gk-haul__fits')?.style.getPropertyValue('--share')).toBe('25%');
    expect(alloy, 'the rocket is what stops it').toHaveAttribute('data-capped');
    expect(crystal!.querySelector<HTMLElement>('.gk-haul__fits')?.style.getPropertyValue('--share')).toBe('100%');
    expect(crystal).not.toHaveAttribute('data-capped');
    expect(deuterium, 'nothing there is nothing held back').not.toHaveAttribute('data-capped');
  });

  it('asks before it ends a battle under way, and goes on when told no', () => {
    const out = vi.fn();
    render(<BattleHud {...base} out={{ label: 'Savaşı bitir', ask: true, onOut: out }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Savaşı bitir' }));
    expect(out).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Keep fighting' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Savaşı bitir' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Savaşı bitir' }));
    expect(out).toHaveBeenCalledTimes(1);
  });

  /** Owner 2026-12-08: the home fleet is seen once a field is touched, so nothing covers the field while it is asked about. */
  it('asks about a touched field at the foot, with the field left in sight', () => {
    const yes = vi.fn(), no = vi.fn();
    render(<BattleHud {...base} out={{ label: 'Geri çekil', ask: false, onOut: () => undefined }}
      ask={{ ribbon: 'Doğu meydanı', note: 'Onaylarsan yön kilitlenir', yes: 'Saldır', no: 'Vazgeç', onYes: yes, onNo: no }} />);
    expect(screen.queryByRole('dialog')).toBeNull();
    const asked = screen.getByRole('group', { name: 'Doğu meydanı: Onaylarsan yön kilitlenir' });
    expect(screen.queryByRole('button', { name: 'Geri çekil' }), 'one way back at a time').toBeNull();
    fireEvent.click(within(asked).getByRole('button', { name: 'Vazgeç' }));
    fireEvent.click(within(asked).getByRole('button', { name: 'Saldır' }));
    expect(no).toHaveBeenCalledTimes(1);
    expect(yes).toHaveBeenCalledTimes(1);
  });

  it('says what giving up costs when the battle gives one (an early quit, owner 2026-12-08)', () => {
    render(<BattleHud {...base} out={{ label: 'Savaşı bitir', ask: true, onOut: () => undefined, note: 'Erken çekilme bedeli' }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Savaşı bitir' }));
    expect(within(screen.getByRole('dialog')).getByText('Erken çekilme bedeli')).toBeInTheDocument();
  });

  it('leaves at once while nothing has been dropped', () => {
    const out = vi.fn();
    render(<BattleHud {...base} score={null} out={{ label: 'Geri çekil', ask: false, onOut: out }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Geri çekil' }));
    expect(out).toHaveBeenCalledTimes(1);
  });
});

describe('the pick line over the band', () => {
  const line = (container: HTMLElement) => container.querySelector('.gk-pickline')?.textContent ?? null;
  it('names the chosen ship with its level and what is left', () => {
    const { container } = render(<BattleHud {...base} />);
    expect(line(container)).toBe(i18n.t('base2.battle.pickShip', { name: i18n.t('base2.ships.SWARM'), level: i18n.t('base2.card.level', { level: 1 }), left: 2 }));
  });
  it('names a chosen capsule with what is left', () => {
    const { container } = render(<BattleHud {...base} selected={null} capsules={[{ capsule: 'RAGE', left: 1 }]} selectedCapsule="RAGE" onSelectCapsule={() => undefined} />);
    expect(line(container)).toBe(i18n.t('base2.battle.pickCapsule', { name: i18n.t('base2.capsules.items.RAGE.name'), left: 1 }));
  });
  /** Design audit A5: over the keys, never under them: what to do, then who the enemy's ship is. */
  it('stands on one plate with the enemy\'s Commander Ship, over the keys', () => {
    const foe = { name: 'Akıncı', level: 'Seviye 9', edge: 'Senin Kılavuz\'unu yener', tone: 'warn' } as const;
    const ask = { ribbon: 'Doğu meydanı', note: 'Onaylarsan yön kilitlenir', yes: 'Saldır', no: 'Vazgeç', onYes: () => undefined, onNo: () => undefined };
    const { container } = render(<BattleHud {...base} foe={foe} ask={ask} />);
    const plate = container.querySelector('.v2-battle__say')!;
    expect(plate.querySelector('.gk-pickline')).toHaveTextContent('Doğu meydanı · Onaylarsan yön kilitlenir');
    expect(plate.querySelector('[data-foe-ship]')).toHaveTextContent('Akıncı');
    expect(plate.compareDocumentPosition(screen.getByRole('button', { name: 'Vazgeç' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
  it('is not there when nothing is chosen', () => {
    const { container } = render(<BattleHud {...base} selected={null} />);
    expect(line(container)).toBeNull();
  });
  it('keeps the way out as a compact key above the band, with the band under it', () => {
    const { container } = render(<BattleHud {...base} />);
    const out = screen.getByRole('button', { name: 'Savaşı bitir' });
    expect(out).toHaveClass('gk-btn--compact');
    const band = container.querySelector('.gk-deckband')!;
    expect(out.compareDocumentPosition(band) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('where a finger drops', () => {
  it('is where it touched, not a tile’s middle, so a held finger lays a line', () => {
    expect(dropPoint(-20.75, 3.2)).toEqual({ x: 0.25, y: 24.2 });
  });

  it('past the field’s edge it is the edge', () => {
    const p = dropPoint(-40, 40);
    expect(p.x).toBeGreaterThanOrEqual(0);
    expect(p.y).toBeLessThan(42);
  });
});

describe('a held finger over a wrong place', () => {
  it('is told why once, again when the reason changes or after a while', () => {
    const hush = new Hush();
    expect(hush.heard('RED_ZONE', 0)).toBe(true);
    expect(hush.heard('RED_ZONE', 130)).toBe(false);
    expect(hush.heard('RED_ZONE', 260)).toBe(false);
    expect(hush.heard('NO_SHIP_LEFT', 390)).toBe(true);
    expect(hush.heard('NO_SHIP_LEFT', 520)).toBe(false);
    expect(hush.heard('NO_SHIP_LEFT', 3000)).toBe(true);
  });

  it('and again at once when it lifts and presses anew', () => {
    const hush = new Hush();
    hush.heard('RED_ZONE', 0);
    expect(hush.heard('RED_ZONE', 700)).toBe(true);
  });
});

describe('what the fleet cost', () => {
  const ship = (s: 'SWARM' | 'SHIELD') => ({ ship: s, level: 1, hpLost: 0 });
  const drop = (s: 'SWARM' | 'SHIELD') => ({ tick: 0, ship: s, x: 1, y: 1 });

  it('counts each kind sent in and those that did not come back', () => {
    const fleet = [ship('SWARM'), ship('SWARM'), ship('SWARM'), ship('SHIELD')];
    expect(fleetReport(fleet, [drop('SWARM'), drop('SWARM'), drop('SHIELD')], [ship('SWARM'), ship('SWARM'), ship('SHIELD')])).toEqual([
      { ship: 'SWARM', used: 2, lost: 1 }, { ship: 'SHIELD', used: 1, lost: 0 },
    ]);
  });

  it('names no kind that never flew', () => {
    expect(fleetReport([ship('SWARM'), ship('SHIELD')], [drop('SWARM')], [ship('SWARM'), ship('SHIELD')])).toEqual([{ ship: 'SWARM', used: 1, lost: 0 }]);
  });
});

/** Owner 2026-12-15: in battle each ship card shows the parts its type wears; a tap on one tells what it does. */
describe('the battle screen: parts on the cards', () => {
  it('shows a card\'s worn parts, and a part opens its information without choosing the card', () => {
    const onSelect = vi.fn();
    render(<BattleHud {...base} selected={null} onSelect={onSelect} tray={[{ ship: 'SWARM', left: 2, level: 1, parts: [{ id: 'POWER_CORE', level: 2 }] }]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Power Core, level 2' }));
    expect(screen.getByRole('dialog', { name: /Power Core/ })).toBeInTheDocument();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('uses calm tone and custom ribbon when evacuating after earning a star or filling cargo (1.4)', () => {
    const onOut = vi.fn();
    render(<BattleHud {...base} score={{ percent: 55, stars: 1 }} out={{ label: 'Tahliye et', ask: true, tone: 'steel', ribbon: 'Filoyu tahliye et?', note: '6 gemi sağ döner.', onOut }} />);
    const btn = screen.getByRole('button', { name: 'Tahliye et' });
    expect(btn.className).not.toContain('gk-btn--danger');
    fireEvent.click(btn);
    const dlg = screen.getByRole('dialog', { name: 'Filoyu tahliye et?' });
    expect(dlg.className).not.toContain('gk-dialog--hostile');
    expect(within(dlg).getByText('6 gemi sağ döner.')).toBeInTheDocument();
  });
});
