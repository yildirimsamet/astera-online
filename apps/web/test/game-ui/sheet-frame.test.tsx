import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SheetFrame } from '../../src/game-ui/index.js';

/** Owner 2026-12-04: no overflow. A long title steps down one size instead of being cut ("ARAŞTIRMA LABORATUV…"). */
describe('the sheet frame title', () => {
  it('marks a long title so it is set one size smaller, and leaves a short one alone', () => {
    const long = render(<SheetFrame title="Araştırma Laboratuvarı"><p>x</p></SheetFrame>);
    expect(long.container.querySelector('.gk-sheet__title')).toHaveAttribute('data-long');
    long.unmount();
    const short = render(<SheetFrame title="Bombacı"><p>x</p></SheetFrame>);
    expect(short.container.querySelector('.gk-sheet__title')).not.toHaveAttribute('data-long');
  });
});
