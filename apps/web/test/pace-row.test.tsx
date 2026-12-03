import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BOOST_PACES, MISSION_PACES } from '@astera/rules';
import { describe, expect, it, vi } from 'vitest';
import { durationPrecise } from '../src/lib/time.js';
import { PaceRow } from '../src/ui/PaceRow.js';

describe('personal-flight speed decision', () => {
  const comparison = { fuel: 750, fullFuel: 1_000, minutes: 40, fullMinutes: 20 };

  it('places exact fuel savings and extra travel time at the speed control', () => {
    const view = render(<PaceRow paces={MISSION_PACES} pace={0.5} onChange={vi.fn()} comparison={comparison} />);
    expect(view.container.querySelector('[data-pace-fuel]')).toHaveTextContent('750');
    // Two deltas on the face (owner, 2026-11-16), each said in full for a screen reader.
    expect(view.container.querySelector('[data-pace-saving]')).toHaveTextContent('−250');
    expect(view.container.querySelector('[data-pace-saving]')).toHaveTextContent('250 deuterium saved');
    expect(view.container.querySelector('[data-pace-time]')).toHaveTextContent('40m');
    expect(view.container.querySelector('[data-pace-delay]')).toHaveTextContent(`+${durationPrecise(20)}`);
    expect(view.container.querySelector('[data-pace-delay]')).toHaveTextContent(`${durationPrecise(20)} later`);
  });

  it('says no saving at full speed, the rocket end lit, and lets the player choose a slower rung', async () => {
    const onChange = vi.fn();
    const view = render(<PaceRow paces={MISSION_PACES} pace={1} onChange={onChange}
      comparison={{ fuel: 1_000, fullFuel: 1_000, minutes: 20, fullMinutes: 20 }} />);
    expect(view.container.querySelector('[data-pace-saving]')).toBeNull();
    expect(view.container.querySelector('[data-pace-throttle]')).toHaveAttribute('data-flat-out');
    await userEvent.setup().click(screen.getByRole('radio', { name: '50%' }));
    expect(onChange).toHaveBeenCalledWith(0.5);
  });

  it('keeps the extra time consistent with the displayed arrival seconds', () => {
    const view = render(<PaceRow paces={MISSION_PACES} pace={0.5} onChange={vi.fn()}
      comparison={{ fuel: 4, fullFuel: 6, minutes: 137 / 60, fullMinutes: 68.5 / 60 }} />);
    // Displayed times are 2m17s and 1m09s: their visible difference is 1m08s.
    expect(view.container.querySelector('[data-pace-delay]')).toHaveTextContent(`${durationPrecise(68 / 60)} later`);
  });

  it('explains zero savings caused by rounding instead of promising a percentage gain', () => {
    const view = render(<PaceRow paces={MISSION_PACES} pace={0.5} onChange={vi.fn()}
      comparison={{ fuel: 2, fullFuel: 2, minutes: 40, fullMinutes: 20 }} />);
    expect(view.container.querySelector('[data-pace-zero-saving]')).toHaveTextContent(/rounding.*no fuel savings/i);
    expect(view.container.querySelector('[data-pace-saving]')).toHaveTextContent('0 deuterium saved');
    expect(view.container).not.toHaveTextContent('25% saved');
  });

  it('recomputes the full-speed comparison when the selection changes', () => {
    const view = render(<PaceRow paces={MISSION_PACES} pace={0.5} onChange={vi.fn()} comparison={comparison} />);
    view.rerender(<PaceRow paces={MISSION_PACES} pace={0.5} onChange={vi.fn()}
      comparison={{ fuel: 1_500, fullFuel: 2_000, minutes: 80, fullMinutes: 40 }} />);
    expect(view.container.querySelector('[data-pace-saving]')).toHaveTextContent('500 deuterium saved');
    expect(view.container.querySelector('[data-pace-delay]')).toHaveTextContent(`${durationPrecise(40)} later`);
  });

  /** Owner 2026-12-03: a base's warships may pay for 1.25× and 1.5×. */
  it('a flight that may go faster than full shows both stops, and says what the hurry costs and gains', async () => {
    const onChange = vi.fn();
    const paces = [...BOOST_PACES, ...MISSION_PACES];
    const view = render(<PaceRow paces={paces} pace={1.5} onChange={onChange} comparison={{ fuel: 2_300, fullFuel: 1_000, minutes: 8, fullMinutes: 12 }} />);
    expect(screen.getAllByRole('radio')).toHaveLength(7);
    expect(screen.getByRole('radio', { name: '1.5×' })).toBeChecked();
    expect(view.container.querySelector('[data-pace-extra]')).toHaveTextContent('+1,300');
    expect(view.container.querySelector('[data-pace-sooner]')).toHaveTextContent(`−${durationPrecise(4)}`);
    expect(view.container.querySelector('[data-pace-saving]')).toBeNull();
    expect(view.container.querySelector('[data-pace-delay]')).toBeNull();
    expect(view.container.querySelector('[data-pace-throttle]')).toHaveAttribute('data-flat-out');
    await userEvent.setup().click(screen.getByRole('radio', { name: '1.25×' }));
    expect(onChange).toHaveBeenCalledWith(1.25);
  });

  it('a flight with no faster stop keeps the bar it always had', () => {
    render(<PaceRow paces={MISSION_PACES} pace={1} onChange={vi.fn()} />);
    expect(screen.getAllByRole('radio')).toHaveLength(5);
  });

  it('keeps the shared clan control free of personal-flight discounts', () => {
    const view = render(<PaceRow paces={MISSION_PACES} pace={0.5} onChange={vi.fn()} hint="Fuel cost stays unchanged." />);
    expect(view.container.querySelector('[data-pace-comparison]')).toBeNull();
    expect(within(view.container).getByText('Fuel cost stays unchanged.')).toBeVisible();
    expect(view.container).not.toHaveTextContent(/saved|less fuel/i);
  });

  it('hides the control when only full speed is allowed', () => {
    const view = render(<PaceRow paces={[1]} pace={1} onChange={vi.fn()} comparison={comparison} />);
    expect(view.container).toBeEmptyDOMElement();
  });

  it('explains a forced fallback without asking for a speed that is unavailable', () => {
    const view = render(<PaceRow paces={[1]} pace={1} reset onChange={vi.fn()}
      comparison={{ fuel: 1_000, fullFuel: 1_000, minutes: 20, fullMinutes: 20 }} />);
    expect(view.container.querySelector('[data-pace-reset]')).toBeVisible();
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();
    expect(screen.queryByText(/choose a slower speed/i)).not.toBeInTheDocument();
  });
});
