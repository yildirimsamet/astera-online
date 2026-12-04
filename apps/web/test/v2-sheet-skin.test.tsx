import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Sheet } from '../src/v2/kit/Sheet.js';

/**
 * THE PAINTED SKIN EVERYWHERE (owner 2026-12-04: "başlayabilirsin yapıştır en iyisini yap", no overflow): every sheet
 * in the kit's look wears the painted window, and a long title steps down a size instead of being cut.
 */
afterEach(cleanup);
const open = (title: string, kit = true) => render(
  <Sheet title={title} onClose={() => undefined} {...(kit ? { kit: {} } : {})}><p>x</p></Sheet>,
);

describe('a kit sheet wears the painted skin', () => {
  it('the kit look carries the skin; the old look does not', () => {
    open('Bombacı');
    expect(document.querySelector('.gk-sheet')).toHaveClass('gk-skin');
    cleanup();
    open('Bombacı', false);
    expect(document.querySelector('.gk-skin')).toBeNull();
  });

  it('a long title is marked to be set one size smaller, a short one is not', () => {
    open('Araştırma Laboratuvarı');
    expect(document.querySelector('.gk-sheet__title')).toHaveAttribute('data-long');
    cleanup();
    open('Bombacı');
    expect(document.querySelector('.gk-sheet__title')).not.toHaveAttribute('data-long');
  });
});
