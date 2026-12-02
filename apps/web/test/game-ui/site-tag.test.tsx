import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SiteTag } from '../../src/game-ui/index.js';

/** The mark a building wears over its roof: something to collect, full, or a job with a clock. */
afterEach(cleanup);
describe('SiteTag', () => {
  it('offers a resource to collect, and one press collects it', () => {
    const onPress = vi.fn();
    render(<SiteTag kind="collect" resource="alloy" label="Topla: 500 alaşım" onPress={onPress} />);
    fireEvent.click(screen.getByRole('button', { name: 'Topla: 500 alaşım' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('does not let the press through to the ground under it', () => {
    const under = vi.fn();
    document.body.addEventListener('pointerdown', under);
    render(<SiteTag kind="collect" resource="crystal" label="Topla" onPress={() => undefined} />);
    fireEvent.pointerDown(screen.getByRole('button'));
    document.body.removeEventListener('pointerdown', under);
    expect(under).not.toHaveBeenCalled();
  });

  it('a full one says so in words as well as colour', () => {
    render(<SiteTag kind="collect" resource="alloy" full="Dolu" label="Topla" onPress={() => undefined} />);
    expect(screen.getByText('Dolu')).toBeTruthy();
  });

  it('a job shows how far it is and the time left', () => {
    render(<SiteTag kind="job" progress={0.25} time="12 sn" label="Yükseltiliyor" />);
    expect(screen.getByText('12 sn')).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'Yükseltiliyor' }).getAttribute('aria-valuenow')).toBe('25');
  });

  it('a note is words on the same plate', () => {
    render(<SiteTag kind="note" text="Dolu" />);
    expect(screen.getByText('Dolu')).toBeTruthy();
  });

  it('a stock draws how full the collector is round its coin', () => {
    const { container } = render(<SiteTag kind="collect" resource="alloy" fill={0.4} label="Topla" onPress={() => undefined} />);
    expect(container.querySelector<HTMLElement>('.gk-site--collect')?.style.getPropertyValue('--fill')).toBe('0.4');
  });

  it('a blocked one says why, and is no press: the building under it takes the tap', () => {
    render(<SiteTag kind="blocked" resource="alloy" text="Depo dolu" />);
    expect(screen.getByText('Depo dolu')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('an idle yard and a full store say it in words beside their mark', () => {
    const { container } = render(<><SiteTag kind="idle" glyph="rocket" text="Boşta" /><SiteTag kind="alert" text="Dolu" /></>);
    expect(screen.getByText('Boşta')).toBeTruthy();
    expect(screen.getByText('Dolu')).toBeTruthy();
    expect(container.querySelectorAll('svg').length).toBe(2);
  });

  it('the chosen thing’s name and level', () => {
    render(<SiteTag kind="title" name="Tabya Kulesi" level="Seviye 4" />);
    expect(screen.getByText('Tabya Kulesi')).toBeTruthy();
    expect(screen.getByText('Seviye 4')).toBeTruthy();
  });

  it('a job about to end is marked', () => {
    const { container } = render(<SiteTag kind="job" progress={0.98} time="4 sn" label="Yükseltiliyor" soon art="/x.webp" />);
    expect(container.querySelector('[data-soon]')).not.toBeNull();
    expect(container.querySelector('img')?.getAttribute('src')).toBe('/x.webp');
  });

  it('what can be raised now wears an arrow, read aloud', () => {
    render(<SiteTag kind="up" label="Yükseltilebilir" />);
    expect(screen.getByRole('img', { name: 'Yükseltilebilir' })).toBeTruthy();
  });
});
