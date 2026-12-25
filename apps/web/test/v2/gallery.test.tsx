import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../src/ui/Toast.js';
import { Gallery } from '../../src/v2/gallery/Gallery.js';

vi.mock('../../src/screens/SkinPreview.js', () => ({
  SkinPreview: () => <div data-testid="skin-preview" />,
}));

/**
 * THE v2 GALLERY STILL DRAWS. It is how every piece of the redesign is looked at
 * before it ships (owner instruction: nothing is built blind), so a gallery that
 * throws is a camera that stopped working.
 */

describe('the v2 gallery', () => {
  it('draws every section', () => {
    render(<ToastProvider><Gallery view={null} /></ToastProvider>);
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(11);
  });

  it.each(['peek', 'queue', 'bell', 'view'])('draws the %s view', (view) => {
    render(<ToastProvider><Gallery view={view} /></ToastProvider>);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it.each(['skin-shop', 'skin-shop-live'])('quotes every country look in lira in %s (owner 2026-12-25)', (view) => {
    render(<ToastProvider><Gallery view={view} /></ToastProvider>);
    fireEvent.click(screen.getByRole('button', { name: 'Planets' }));
    expect(screen.getByRole('region', { name: /country worlds/i })).toBeInTheDocument();
    for (const name of ['Turkey', 'Germany', 'France', 'Spain', 'Japan']) {
      expect(screen.getByRole('button', { name: new RegExp(`${name}.*(?:₺99|TRY\\s*99)`, 'i') })).toBeInTheDocument();
    }
    fireEvent.click(screen.getByRole('button', { name: /Germany/i }));
    expect(screen.queryByRole('link', { name: /shopier/i })).toBeNull();
  });
});
