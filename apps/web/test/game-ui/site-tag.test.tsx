import { readFileSync } from 'node:fs';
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

  it('marks itself as a scene tap badge and lets pointerdown reach the scene so drags pan', () => {
    const under = vi.fn();
    document.body.addEventListener('pointerdown', under);
    render(<SiteTag kind="collect" resource="crystal" label="Topla" onPress={() => undefined} />);
    const button = screen.getByRole('button');
    expect(button.hasAttribute('data-scene-tap')).toBe(true);
    fireEvent.pointerDown(button);
    document.body.removeEventListener('pointerdown', under);
    expect(under).toHaveBeenCalledTimes(1);
  });

  it('a choice that waits wears the same pin with a mark in it, and one press opens it (owner 2026-12-30)', () => {
    const onPress = vi.fn();
    const { container } = render(<SiteTag kind="choose" glyph="rocket" label="Gemi seç" onPress={onPress} />);
    const pin = screen.getByRole('button', { name: 'Gemi seç' });
    expect(pin.hasAttribute('data-scene-tap')).toBe(true);
    expect(pin).toHaveClass('gk-site--collect');
    expect(container.querySelector('.gk-site__coin svg')).not.toBeNull();
    fireEvent.click(pin);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('a bubble shows only the resource; a full one is marked and read aloud, never written (owner 2026-12-03)', () => {
    const { container } = render(<SiteTag kind="collect" resource="alloy" full label="Topla: 500 alaşım, Dolu" onPress={() => undefined} />);
    expect(container.textContent).toBe('');
    expect(container.querySelectorAll('img')).toHaveLength(1);
    expect(container.querySelector('[data-full]')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Topla: 500 alaşım, Dolu' })).toBeTruthy();
  });

  it('a job shows its tool, the time left and how far it is: no other words', () => {
    const { container } = render(<SiteTag kind="job" progress={0.25} time="12 sn" label="Yükseltiliyor" />);
    expect(container.textContent).toBe('12 sn');
    expect(container.querySelectorAll('svg')).toHaveLength(1);
    expect(screen.getByRole('progressbar', { name: 'Yükseltiliyor' }).getAttribute('aria-valuenow')).toBe('25');
  });

  it('what was just won is its picture and its number, read aloud as one thing', () => {
    const { container } = render(<SiteTag kind="gain" resource="gem" amount="+3" label="+3 elmas" />);
    expect(screen.getByRole('img', { name: '+3 elmas' }).textContent).toBe('+3');
    expect(container.querySelectorAll('img')).toHaveLength(1);
  });

  it('a boosted collector is two gears and an arrow read aloud as one thing, no words, and no press (owner 2026-12-29)', () => {
    const { container } = render(<SiteTag kind="boost" text="Üretim +%10" />);
    expect(screen.getByRole('img', { name: 'Üretim +%10' })).toBeTruthy();
    expect(container.textContent).toBe('');
    expect(container.querySelectorAll('.gk-gear')).toHaveLength(2);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('a note is words on the same plate', () => {
    render(<SiteTag kind="note" text="Dolu" />);
    expect(screen.getByText('Dolu')).toBeTruthy();
  });

  it('a blocked one is a stopped bubble read aloud, no words, and no press: the building under it takes the tap', () => {
    const { container } = render(<SiteTag kind="blocked" resource="alloy" text="Depo dolu" />);
    expect(container.textContent).toBe('');
    expect(screen.getByRole('img', { name: 'Depo dolu' })).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('an idle yard is its tool alone, read aloud', () => {
    const { container } = render(<SiteTag kind="idle" glyph="rocket" text="Boşta" />);
    expect(container.textContent).toBe('');
    expect(screen.getByRole('img', { name: 'Boşta' })).toBeTruthy();
    expect(container.querySelectorAll('svg')).toHaveLength(1);
  });

  it('a full store is the one written tag: a small word, no warning sign', () => {
    const { container } = render(<SiteTag kind="alert" text="Dolu" />);
    expect(container.textContent).toBe('Dolu');
    expect(container.querySelector('svg')).toBeNull();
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
    expect(container.querySelector('svg')).toBeNull();
  });

  it('a job names its own tool (the lab its flask)', () => {
    const { container } = render(<SiteTag kind="job" progress={0.5} time="1 dk" label="Çalışıyor" glyph="flask" />);
    expect(container.querySelector('svg')).not.toBeNull();
  });

  it('stands still, and nothing over a roof says only "can be upgraded" (owner 2026-12-03)', () => {
    const css = readFileSync('src/game-ui/game-ui.css', 'utf8');
    const rules = css.split('}').filter((r) => r.includes('.gk-site'));
    expect(rules.length).toBeGreaterThan(5);
    // The boost's gears turn and its arrow rises (owner 2026-12-29); every other tag stands still.
    const moving = rules.filter((r) => r.includes('animation'));
    expect(moving.map((r) => /(\.gk-[\w-]+) \{[^{]*$/.exec(r)?.[1])).toEqual(['.gk-site__rise']);
    expect(css).not.toMatch(/gk-site--up|gk-site-bob/);
    expect(readFileSync('src/v2base/MachineLayer.tsx', 'utf8')).not.toMatch(/kind="up"/);
  });
});
