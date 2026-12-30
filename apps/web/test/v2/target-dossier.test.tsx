import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Capacitor } from '@capacitor/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FAULT, distance, fleetPace, readPowerRange, travelMinutes } from '@astera/rules';
import type { GalaxyPlanet, IntelView } from '../../src/api/schemas.js';
import { compact } from '../../src/lib/format.js';
import { flightModifiers, reachMinutes } from '../../src/lib/navigation.js';
import { duration } from '../../src/lib/time.js';
import { TargetDossier } from '../../src/v2/hud/TargetDossier.js';
import { planetView } from '../fixtures.js';

/**
 * THE TARGET DOSSIER. Spec E2 (docs/ui-v2/gozlemevi.md), the mock's "Hedef dosyası".
 *
 * Everything known about a world on one page: its power against the wing at home,
 * with the reading's source and age, the haul against the hold, and — on a colony —
 * the loyalty RULE, never the loyalty value. It says nothing it was not sold: no
 * enemy band and no haul where nobody has looked.
 */

const NOW = Date.now();

const world = (over: Partial<GalaxyPlanet> = {}): GalaxyPlanet => ({
  id: 'p2',
  name: 'Kestrel',
  owner: 'VEX',
  kind: 'COLONY',
  position: { x: 300, y: 0, z: 400 },
  coreTier: 2,
  coreLevel: 6,
  intel: 'RESOLVED',
  state: { kind: 'NORMAL' },
  satellites: [],
  shielded: false,
  isSelf: false,
  ...over,
});

const probed: IntelView = {
  watching: [],
  probeReports: [{
    targetPlanetId: 'p2',
    targetName: 'Kestrel',
    targetUsername: 'VEX',
    at: new Date(NOW - 2 * 60 * 60_000),
    accuracy: 0.8,
    detected: false,
    stock: { low: 18_000, high: 24_000 },
    deuteriumStock: { low: 1_000, high: 2_000 },
    defence: { low: 27_000, high: 53_000 },
    fleetSize: { low: 20, high: 40 },
    fleetHome: true,
  }],
  probeCooldowns: [],
  radarLog: [],
  probeCost: { alloy: 25, crystal: 25, deuterium: 0 },
};

const blind: IntelView = { ...probed, probeReports: [] };

const home = planetView({ fleet: { DART: 40, COURIER: 2 } });

const show = (props: Partial<Parameters<typeof TargetDossier>[0]> = {}) => render(
  <TargetDossier target={world()} planet={home} intel={probed} reports={[]} rivalSlot={null} now={NOW} {...props} />,
);

it('compares only home ships that can join the attack, excluding critical hulls', () => {
  const wounded = planetView({ fleet: { DART: 40 }, fleetDamage: [{ hull: 'DART', count: 39, damageBp: 9500 }] });
  show({ planet: wounded });
  const expected = readPowerRange({ fleet: { DART: 1 }, tech: flightModifiers(wounded).tech },
    [{ value: probed.probeReports[0]!.defence }], { low: 0, high: 0 })!;
  expect(screen.getByTestId('ruler-mine')).toHaveTextContent(compact(expected.mine.low));
});

describe('the target dossier', () => {
  it('heads the page with the mark, the range and the flight', () => {
    show({ rivalSlot: 0 });
    const target = world();
    const range = Math.round(distance(home.planet.position, target.position));
    const reach = reachMinutes(home.planet.position, target.position, home.fleet, flightModifiers(home), 'combat');
    expect(screen.getByText('Rival 1')).toBeInTheDocument();
    expect(screen.getByText(`Range ${String(range)}`)).toBeInTheDocument();
    expect(screen.getByText(`Earliest ${duration(reach ?? 0)}`)).toBeInTheDocument();
  });

  it('quotes the fastest warship as an earliest arrival despite a faster cargo ship', () => {
    const origin = planetView({ fleet: { DART: 4, RAMPART: 9, COURIER: 2 } });
    show({ planet: origin });
    const minutes = travelMinutes(distance(origin.planet.position, world().position), fleetPace({ DART: 1 }, flightModifiers(origin)));
    expect(screen.getByText(`Earliest ${duration(minutes)}`)).toBeInTheDocument();
  });

  // The sheet one press later says 1 minute: the two never disagree (owner 2026-12-26).
  it('says one minute over an abandoned base while quick first raids are left', () => {
    show({ quickRaids: 2 });
    expect(screen.getByText(`Earliest ${duration(1)}`)).toBeInTheDocument();
    cleanup();
    show({ quickRaids: 0 });
    expect(screen.queryByText(`Earliest ${duration(1)}`)).not.toBeInTheDocument();
  });

  it('does not advertise an attack arrival when only cargo ships are available', () => {
    show({ planet: planetView({ fleet: { COURIER: 2 } }) });
    expect(screen.getByText('Out of reach')).toBeInTheDocument();
    expect(screen.queryByText(/^Earliest /)).not.toBeInTheDocument();
  });

  it('dates the reading by the look that bought it', () => {
    show();
    const look = document.querySelector<HTMLElement>('[data-dossier-look]')!;
    expect(look).toHaveTextContent(/probe/i);
    expect(look.querySelector('[data-age]')).not.toBeNull();
  });

  /** B5 in the dossier: the ratio the probe allows, against what stands home. */
  it('weighs the wing at home against the reading', () => {
    show();
    const ruler = document.querySelector<HTMLElement>('[data-force-ruler]')!;
    expect(within(ruler).getByText('Your wing at home')).toBeInTheDocument();
    expect(ruler.querySelector('[data-part="ratio-band"]')).not.toBeNull();
  });

  it('weighs the haul against the hold, and says when the hold is the wall', () => {
    show();
    const loot = document.querySelector<HTMLElement>('[data-dossier-loot]')!;
    expect(loot.querySelectorAll('[data-cargo-mark]').length).toBeGreaterThan(0);
    // Forty Darts and two Couriers hold far less than eighteen thousand.
    expect(loot).toHaveTextContent(/most of it would stay behind/i);
  });

  /** Spec E2's bans: no defence strip and no haul on a world nobody has looked at. */
  it('draws no enemy band and no haul where nobody has looked', () => {
    show({ intel: blind });
    expect(document.querySelector("[data-dossier-look]")).toHaveTextContent(/no probe has looked inside/i);
    expect(document.querySelector('[data-force-ruler] [data-part="ratio-band"]')).toBeNull();
    expect(document.querySelector('[data-dossier-loot]')).toBeNull();
  });

  it('states the colony rule on a colony — the rule, never their loyalty', () => {
    show();
    const rule = document.querySelector<HTMLElement>('[data-dossier-colony]')!;
    expect(rule).toHaveTextContent(String(FAULT.battleLoyaltyLoss.DECISIVE));
    expect(rule).toHaveTextContent(String(FAULT.battleLoyaltyLoss.PARTIAL));
    expect(rule).toHaveTextContent(/neutral/i);
  });

  it('keeps the colony rule off every other world', () => {
    show({ target: world({ kind: 'CAPITAL' }) });
    expect(document.querySelector('[data-dossier-colony]')).toBeNull();
  });
});

/**
 * THE DOSSIER, CLOSER TO THE MOCK (M2, owner 2026-09-25): the look carries its signal
 * bars; power has one heading; the haul is drawn resource by resource on a line from zero
 * with your hold marked on it; the rival mark lives in the header, where the mock has it.
 */
describe('the target dossier, as the mock draws it', () => {
  it('shows how sharp the look was, in the Telescope’s bars', () => {
    show();
    const look = document.querySelector<HTMLElement>('[data-dossier-look]')!;
    expect(within(look).getByRole('img', { name: /80%/ })).toBeInTheDocument();
  });

  it('heads power once — the ruler carries the heading', () => {
    show();
    const ruler = document.querySelector<HTMLElement>('[data-force-ruler]')!;
    expect(within(ruler).getByText('Power')).toBeInTheDocument();
    expect(screen.queryByText('Armed unit value')).toBeNull();
    expect(screen.getAllByText('Power')).toHaveLength(1);
  });

  it('draws the haul resource by resource, your hold marked on the same line', () => {
    show();
    const rows = [...document.querySelectorAll<HTMLElement>('[data-dossier-loot] [data-loot-row]')];
    expect(rows.map((row) => row.getAttribute('data-loot-row'))).toEqual(['metal', 'deuterium']);
    // Alloy and crystal together: the probe's pile less its deuterium.
    expect(rows[0]).toHaveTextContent(`${compact(16_000)}–${compact(23_000)}`);
    expect(rows[1]).toHaveTextContent(`${compact(1_000)}–${compact(2_000)}`);
    for (const row of rows) {
      expect(row.querySelector('[data-loot-band]')).not.toBeNull();
      expect(row.querySelector('[data-cargo-mark]')).toHaveClass('gk-haul__hold');
    }
  });

  /**
   * THE MOCK'S "OKUNAN DAĞILIM": the probe's class reading as one bar, the counter line
   * under it as its legend. A full split is drawn to its shares; a majority is a floor, so
   * its class gets half and the rest is drawn as unread, never guessed.
   */
  const shaped = (classReading: NonNullable<IntelView['probeReports'][number]['classReading']>): IntelView => ({
    ...probed,
    probeReports: probed.probeReports.map((report) => ({ ...report, classReading })),
  });

  it('draws a full split to its shares, with the counter line as its legend', () => {
    show({ intel: shaped({ kind: 'SHARES', shares: { LANCE: 46, SKIRMISHER: 30, BULWARK: 24 } }) });
    const shape = document.querySelector<HTMLElement>('[data-dossier-shape]')!;
    const parts = [...shape.querySelectorAll<HTMLElement>('[data-share]')];
    expect(parts.map((part) => part.getAttribute('data-share'))).toEqual(['LANCE', 'SKIRMISHER', 'BULWARK']);
    expect(parts.map((part) => part.style.width)).toEqual(['46%', '30%', '24%']);
    expect(shape.querySelector('[data-share-unread]')).toBeNull();
    expect(shape.querySelector('[data-matchup-wall]')).not.toBeNull();
    // Said once: the ruler above no longer carries the line.
    expect(document.querySelector('[data-force-ruler] [data-matchup-wall]')).toBeNull();
  });

  it('draws a majority as a floor, the rest unread', () => {
    show({ intel: shaped({ kind: 'DOMINANT', cls: 'BULWARK' }) });
    const shape = document.querySelector<HTMLElement>('[data-dossier-shape]')!;
    const parts = [...shape.querySelectorAll<HTMLElement>('[data-share]')];
    expect(parts.map((part) => part.getAttribute('data-share'))).toEqual(['BULWARK']);
    expect(parts[0]!.style.width).toBe('50%');
    expect(shape.querySelector('[data-share-unread]')).not.toBeNull();
  });

  /** Combat v3: each class's floor is drawn solid; what the ranges leave open is hatched. */
  it('draws a range reading as its floors, the open part hatched, and the ranges in words', () => {
    show({ intel: shaped({ kind: 'RANGES', shares: { LANCE: { low: 50, high: 70 }, BULWARK: { low: 20, high: 40 }, SKIRMISHER: { low: 0, high: 20 } } }) });
    const shape = document.querySelector<HTMLElement>('[data-dossier-shape]')!;
    const parts = [...shape.querySelectorAll<HTMLElement>('[data-share]')];
    expect(parts.map((part) => part.getAttribute('data-share'))).toEqual(['LANCE', 'BULWARK']);
    expect(parts.map((part) => part.style.width)).toEqual(['50%', '20%']);
    expect(shape.querySelector('[data-share-unread]')).not.toBeNull();
    const wall = shape.querySelector<HTMLElement>('[data-matchup-wall]')!;
    expect(wall).toHaveTextContent('Lance 50–70%');
    expect(wall).toHaveTextContent('Skirmisher 0–20%');
    expect(wall).not.toHaveTextContent(/unread and may counter/i);
  });

  it('draws no bar where the probe could not read the shape — only the sentence', () => {
    show({ intel: shaped({ kind: 'UNREAD' }) });
    const shape = document.querySelector<HTMLElement>('[data-dossier-shape]')!;
    expect(shape.querySelector('[data-share]')).toBeNull();
    expect(shape.querySelector('[data-matchup-wall]')).not.toBeNull();
  });

  /** Nothing that fires has no shape: the ruler already says 0, and an empty heading says nothing. */
  it('keeps the section off a wall with nothing that fires', () => {
    show({ intel: shaped({ kind: 'NONE' }) });
    expect(document.querySelector('[data-dossier-shape]')).toBeNull();
  });

  it('keeps the section off a world nobody has looked at', () => {
    show({ intel: blind });
    expect(document.querySelector('[data-dossier-shape]')).toBeNull();
  });

  it('marks and unmarks the rival from the header', async () => {
    const onToggle = vi.fn();
    const { rerender } = show({ rival: { pending: false, onToggle } });
    await userEvent.setup().click(screen.getByRole('button', { name: 'Mark rival' }));
    expect(onToggle).toHaveBeenCalledTimes(1);
    rerender(<TargetDossier target={world()} planet={home} intel={probed} reports={[]} rivalSlot={0} now={NOW} rival={{ pending: false, onToggle }} />);
    expect(screen.getByRole('button', { name: /Rival 1/ })).toHaveAttribute('aria-pressed', 'true');
  });
});

/**
 * THE BAND AT A GLANCE. D168 · owner report 2026-10-01.
 *
 * Players compared the one tier they could see on a world with their own capital and
 * reported the raid rule as lopsided. The header now sets the caller's own tier — read
 * on every world they hold, never fogged — beside the world's, and one tap opens the
 * rule and the range it gives them. It never states a verdict: the world in front of
 * them may not be its owner's most developed.
 */
/** Bildirim Merkezi under a probe (owner 2026-10-30, decision 8): a reading that can be wrong. */
describe('the Notification Center reading', () => {
  const withCenter = (reading: 'NONE' | 'EMPTY' | 'FEW' | 'PLENTY' | 'UNKNOWN'): IntelView =>
    ({ ...probed, probeReports: [{ ...probed.probeReports[0]!, notificationCenter: reading }] });
  beforeEach(() => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('android');
  });
  afterEach(() => { vi.restoreAllMocks(); });

  it('says whether their phone would be warned', () => {
    const { container } = show({ intel: withCenter('EMPTY') });
    const section = container.querySelector('[data-dossier-center]');
    expect(section).toHaveTextContent('Notification Center');
    expect(section).toHaveTextContent('Wallet empty');
    expect(section).toHaveTextContent('would not go out');
    expect(section).toHaveTextContent('can be wrong');
  });

  it('admits a reading the probe could not take', () => {
    const { container } = show({ intel: withCenter('UNKNOWN') });
    expect(container.querySelector('[data-dossier-center]')).toHaveTextContent('Not read');
  });

  it('draws nothing on a report that never read it', () => {
    const { container } = show();
    expect(container.querySelector('[data-dossier-center]')).toBeNull();
  });

  it('draws nothing on the web, where the center does not exist', () => {
    vi.restoreAllMocks();
    const { container } = show({ intel: withCenter('PLENTY') });
    expect(container.querySelector('[data-dossier-center]')).toBeNull();
  });
});

describe('the development band in the header', () => {
  const commander = world({ coreTier: 6, controller: { kind: 'PLAYER', playerId: 'vex', displayName: 'VEX' } });

  it('sets your tier beside theirs', () => {
    show({ target: commander, ownPeakCore: 12 });
    const chip = document.querySelector<HTMLElement>('[data-dossier-band]')!;
    expect(chip).toHaveTextContent('Tier 6 · you 4');
  });

  it('opens the rule and your range on a tap, and closes it on a second', async () => {
    const user = userEvent.setup();
    show({ target: commander, ownPeakCore: 12 });
    const chip = document.querySelector<HTMLElement>('[data-dossier-band]')!;
    expect(document.querySelector('[data-dossier-band-note]')).toBeNull();
    await user.click(chip);
    expect(chip).toHaveAttribute('aria-expanded', 'true');
    expect(document.querySelector('[data-dossier-band-note]')).toHaveTextContent(/tiers 3–5/);
    await user.click(chip);
    expect(document.querySelector('[data-dossier-band-note]')).toBeNull();
  });

  it('draws nothing for a neutral world — there is no commander to measure', () => {
    show({ target: world({ controller: { kind: 'NEUTRAL', tier: 2 } }), ownPeakCore: 12 });
    expect(document.querySelector('[data-dossier-band]')).toBeNull();
  });

  it('draws nothing while your own worlds have not arrived', () => {
    show({ target: commander, ownPeakCore: null });
    expect(document.querySelector('[data-dossier-band]')).toBeNull();
  });
});


