import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { WorldCard } from '../../src/game-ui/index.js';

/** THE CARD OF A TAPPED PLANET (owner 2026-12-03, item 5): whose it is, what it is, what is known of it, what can be done to it. */
describe('WorldCard', () => {
  it('is a region named by its commander, with each fact read whole and a close that says what it closes', () => {
    const close = vi.fn();
    render(
      <WorldCard tone="hostile" art="/km.webp" title="Mira" sub="6. seviye üs" facts={[{ art: '/t.webp', label: '1.240 kupa', value: '1.240' }, { glyph: 'speed', label: 'Filo uçuşu 3 dk', value: '3 dk' }]}
        onDismiss={close} dismissLabel="Kapat" actions={<button type="button">Saldır</button>}>
        <p>Sonda yolda</p>
      </WorldCard>,
    );
    const card = screen.getByRole('region', { name: 'Mira' });
    expect(within(card).getByText('6. seviye üs')).toBeVisible();
    expect(within(card).getAllByRole('listitem').map((f) => f.getAttribute('aria-label'))).toEqual(['1.240 kupa', 'Filo uçuşu 3 dk']);
    expect(within(card).getByText('Sonda yolda')).toBeVisible();
    expect(within(card).getByRole('button', { name: 'Saldır' })).toBeVisible();
    const x = within(card).getByRole('button', { name: 'Kapat' });
    fireEvent.pointerDown(x);
    fireEvent.click(x);
    expect(close).toHaveBeenCalledTimes(1);
  });
});
