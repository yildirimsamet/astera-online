import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import i18n from '../src/i18n/index.js';
import { NameTagBadge } from '../src/v2base/NameTagMark.js';

afterEach(cleanup);

/** Owner 2026-12-09 S1 (CoC: "Ordu Kampı (217/220)" over "7. Seviye"): the name, the count beside it, the level under. */
describe('the name tag over a chosen building', () => {
  it('draws the name with its count beside it and the level under it', async () => {
    await i18n.changeLanguage('tr');
    render(<NameTagBadge name="Filo Hangarı" tag={{ level: 3, count: { used: 55, cap: 90 } }} />);
    expect(screen.getByText('Filo Hangarı (55/90)')).toBeInTheDocument();
    expect(screen.getByText('3. Seviye')).toBeInTheDocument();
    await i18n.changeLanguage('en');
  });
  it('draws only the name for a rock', () => {
    const { container } = render(<NameTagBadge name="Rock" tag={{ level: null, count: null }} />);
    expect(container.textContent).toBe('Rock');
  });
});
