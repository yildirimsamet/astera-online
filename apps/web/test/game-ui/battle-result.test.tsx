import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BattleResult } from '../../src/game-ui/index.js';
import { outcomeOf, starFillsOf } from '../../src/v2base/outcome.js';

/**
 * The end of a battle (UI-07, UI-08): the field darkens, the outcome is named, the earned stars pop
 * one by one, then what was won counts up; one press goes home.
 */
afterEach(() => { cleanup(); vi.useRealTimers(); });
const rows = [
  { art: '/alloy.webp', label: 'Alaşım', value: 12_000, format: (n: number) => n.toLocaleString('tr-TR') },
  { glyph: 'star' as const, label: 'Kupa', value: 14, format: (n: number) => `+${String(n)}`, tone: 'good' as const },
];

describe('BattleResult', () => {
  it('names the outcome, reads its stars aloud and lights only the earned ones', () => {
    render(<BattleResult tone="win" title="Zafer" stars={2} starsLabel="3 yıldızdan 2" detail="%66 yıkım" rows={rows} action={{ label: 'Üsse dön', onPress: () => undefined }} />);
    expect(screen.getByRole('heading', { name: 'Zafer' })).toBeTruthy();
    expect(screen.getByRole('img', { name: '3 yıldızdan 2' })).toBeTruthy();
    expect(document.querySelectorAll('[data-earned="true"]')).toHaveLength(2);
    expect(screen.getByText('%66 yıkım')).toBeTruthy();
  });

  it('gives each win its full figure for the reader, and one press goes home', () => {
    const home = vi.fn();
    render(<BattleResult tone="win" title="Zafer" stars={1} starsLabel="3 yıldızdan 1" rows={rows} action={{ label: 'Üsse dön', onPress: home }} />);
    expect(screen.getByLabelText('Alaşım 12.000')).toBeTruthy();
    expect(screen.getByLabelText('Kupa +14')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Üsse dön' }));
    expect(home).toHaveBeenCalledTimes(1);
  });

  /** Owner 2026-12-31: "win/lose sheet iyice büyümeye başladı" — the line that decided it stands, the rest is a press away. */
  it('tells what decided the battle, and the rest once its heading is pressed (savaş kalbi §5.3)', () => {
    render(<BattleResult tone="loss" title="Yenilgi" stars={0} starsLabel="3 yıldızdan 0" rows={[]} story={{ title: 'Neler oldu?', lines: ['0:14 · Kalkanın çöktü, 3 Nişancı kaybettin', 'En çok hasarı Sürü verdi: 1.240'] }} action={{ label: 'Üsse dön', onPress: () => undefined }} />);
    const list = screen.getByRole('list', { name: 'Neler oldu?' });
    expect(list).toHaveTextContent(/^0:14 · Kalkanın çöktü, 3 Nişancı kaybettin$/);
    const head = screen.getByRole('button', { name: 'Neler oldu?' });
    expect(head).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(head);
    expect(head).toHaveAttribute('aria-expanded', 'true');
    expect(list.querySelectorAll('li')).toHaveLength(2);
  });

  it('has no key on its heading when one line is all there is', () => {
    render(<BattleResult tone="win" title="Zafer" rows={[]} story={{ title: 'Neler oldu?', lines: ['En çok hasarı Sürü verdi: 1.240'] }} action={{ label: 'Üsse dön', onPress: () => undefined }} />);
    expect(screen.queryByRole('button', { name: 'Neler oldu?' })).toBeNull();
  });

  it('keeps what adds to the loot right under it, and when the fleet lands beside how much of it came through', () => {
    const { container } = render(<BattleResult tone="win" title="Zafer" stars={1} starsLabel="x" cargo="Kargo" note="Filo 2 dk sonra üste" more={<button type="button">+600</button>} action={{ label: 'Üsse dön', onPress: () => undefined }}
      rows={[{ label: 'Alaşım', value: 9, format: String, of: { value: 10, text: '10', tone: 'alloy' } }]} ships={{ title: 'Filo', back: 'Dönen gemi: 3/4', list: [{ art: '/a.webp', label: 'Sürü', used: 4, lost: 1 }] }} />);
    expect(container.querySelector('.gk-result__cargo')?.contains(screen.getByRole('button', { name: '+600' }))).toBe(true);
    expect(container.querySelector('.gk-result__fleethead')).toHaveTextContent('Dönen gemi: 3/4Filo 2 dk sonra üste');
    expect(screen.getAllByText('Filo 2 dk sonra üste')).toHaveLength(1);
  });

  it('a loss wears the hostile tone and lights no star', () => {
    render(<BattleResult tone="loss" title="Yenilgi" stars={0} starsLabel="3 yıldızdan 0" rows={[]} action={{ label: 'Üsse dön', onPress: () => undefined }} />);
    expect(screen.getByRole('dialog').getAttribute('data-tone')).toBe('loss');
    expect(document.querySelectorAll('[data-earned="true"]')).toHaveLength(0);
  });

  it('fills each star left-to-right to its own goal fraction when starFills are given (1.2)', () => {
    render(<BattleResult tone="loss" title="Yenilgi" stars={0} starFills={[0.94, 0.91, 0]} starsLabel="3 yıldızdan 0" detail="%47 yıkım" rows={[]} action={{ label: 'Üsse dön', onPress: () => undefined }} />);
    const stars = [...document.querySelectorAll('.gk-result__star')];
    expect(stars).toHaveLength(3);
    expect(stars.map((s) => s.getAttribute('data-earned'))).toEqual(['false', 'false', 'false']);
    expect(stars.map((s) => s.getAttribute('data-partial'))).toEqual(['true', 'true', null]);
    const partials = [...document.querySelectorAll('.gk-result__fill')] as HTMLElement[];
    expect(partials).toHaveLength(2);
    expect(partials[0]!.style.getPropertyValue('--fill')).toBe('0.94');
    expect(partials[1]!.style.getPropertyValue('--fill')).toBe('0.91');
  });

  it('lights the middle Command Center star alone when CC fell at 30% destruction', () => {
    render(<BattleResult tone="win" title="Zafer" stars={1} starFills={[0.6, 1, 0]} starsLabel="3 yıldızdan 1" detail="%30 yıkım" rows={[]} action={{ label: 'Üsse dön', onPress: () => undefined }} />);
    const stars = [...document.querySelectorAll('.gk-result__star')];
    expect(stars.map((s) => s.getAttribute('data-earned'))).toEqual(['false', 'true', 'false']);
    expect(stars.map((s) => s.getAttribute('data-partial'))).toEqual(['true', null, null]);
  });

  it('computes honest per-star fill fractions from outcome (left 50%, middle CC, right 100%)', () => {
    expect(starFillsOf(outcomeOf({ stars: 0, percent: 47, commandCenterDestroyed: false, ccDamagePct: 91 }))).toEqual([0.94, 0.91, 0]);
    expect(starFillsOf(outcomeOf({ stars: 1, percent: 30, commandCenterDestroyed: true, ccDamagePct: 100 }))).toEqual([0.6, 1, 0]);
    expect(starFillsOf(outcomeOf({ stars: 1, percent: 85, commandCenterDestroyed: false, ccDamagePct: 50 }))).toEqual([1, 0.5, 0.7]);
    expect(starFillsOf(outcomeOf({ stars: 3, percent: 100, commandCenterDestroyed: true, ccDamagePct: 100 }))).toEqual([1, 1, 1]);
  });

  /** Owner 2026-12-04 (K1): the crest was cut by the plate, and what a full store loses was not said. */
  it('keeps the crest off the plate that clips, and says where the rest is', () => {
    const { container } = render(<BattleResult tone="win" title="Zafer" stars={3} starsLabel="x" note="Filo 2 dk sonra üste"
      rows={[{ label: 'Alaşım', value: 520, format: String, tone: 'good' }]} action={{ label: 'Üsse dön', onPress: () => undefined }} />);
    expect(container.querySelector('.gk-cut .gk-result__crest')).toBeNull();
    expect(container.querySelector('.gk-result__crest')).not.toBeNull();
    expect(screen.getByText('Filo 2 dk sonra üste')).toBeInTheDocument();
  });

  /** Owner 2026-12-17: on a short screen the button went under the browser's bar; the same warning stood three times. */
  it('keeps its button out of the part that scrolls, so it is always on screen', () => {
    const { container } = render(<BattleResult tone="win" title="Zafer" stars={3} starsLabel="x" rows={rows} action={{ label: 'Üsse dön', onPress: () => undefined }} />);
    const button = screen.getByRole('button', { name: 'Üsse dön' });
    expect(container.querySelector('.gk-result__body')?.contains(button)).toBe(false);
    expect(container.querySelector('.gk-result__foot')?.contains(button)).toBe(true);
  });

  /** Owner 2026-12-29: "Alaşım, Kristal ve Döteryum kazançlarını yatay bar olarak tasarla, doluluk oranları füzenin kapasitesine göre". */
  it('draws what the rocket carries as bars, each filled to its share of the rocket\'s room', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
    const of = (value: number, tone: 'alloy' | 'crystal' | 'deut') => ({ value, text: String(value), tone });
    render(<BattleResult tone="win" title="Zafer" stars={0} starsLabel="x" cargo="Kargo" action={{ label: 'Üsse dön', onPress: () => undefined }} rows={[
      { label: 'Kupa', value: 14, format: (n) => `+${String(n)}` },
      { label: 'Alaşım', value: 640, format: (n) => `+${String(n)}`, of: of(1000, 'alloy') },
      { label: 'Kristal', value: 1000, format: (n) => `+${String(n)}`, of: of(1000, 'crystal') },
      { label: 'Döteryum', value: 0, format: String, of: of(20, 'deut') },
    ]} />);
    act(() => { vi.advanceTimersByTime(3_000); });
    const cargo = screen.getByRole('list', { name: 'Kargo' });
    expect([...cargo.querySelectorAll('.gk-bar__fill')].map((f) => (f as HTMLElement).style.width)).toEqual(['64%', '100%', '0%']);
    expect([...cargo.querySelectorAll('.gk-bar')].map((f) => f.textContent)).toEqual(['+640/1000', '+1000/1000', '0/20']);
    expect(screen.getByRole('listitem', { name: 'Alaşım +640/1000' })).toBeTruthy();
    expect(cargo.contains(screen.getByRole('listitem', { name: 'Kupa +14' }))).toBe(false);
  });

  /** Owner 2026-12-29: "sarı uyarı textlerini kaldır, uyarı iconları kalsın ve infobox'a çevir, uyarıları oraya taşı". */
  describe('its warnings', () => {
    const show = () => render(<BattleResult tone="win" title="Zafer" stars={3} starsLabel="x" detail="%66 yıkım" aside="Erken çekildin" cargo="Kargo" action={{ label: 'Üsse dön', onPress: () => undefined }} rows={[
      { label: 'Alaşım', value: 9, format: String, warn: 'Depo dolu', of: { value: 10, text: '10', tone: 'alloy' } },
      { label: 'Kristal', value: 9, format: String, warn: 'Depoya 5 sığar', of: { value: 10, text: '10', tone: 'crystal' } },
      { label: 'Döteryum', value: 9, format: String, of: { value: 10, text: '10', tone: 'deut' } },
    ]} />);

    it('are an icon on what they are about, their words on no line of the plate', () => {
      const { container } = show();
      for (const words of ['Depo dolu', 'Depoya 5 sığar', 'Erken çekildin']) expect(screen.queryByText(words)).toBeNull();
      expect(container.querySelectorAll('.gk-warnpress .gk-glyph')).toHaveLength(3);
      // A reader still hears each at once, and a row with nothing wrong is no button.
      expect(screen.getByRole('button', { name: 'Alaşım 9/10. Depo dolu' })).toBeTruthy();
      expect(screen.queryByRole('button', { name: /Döteryum/ })).toBeNull();
    });

    it('open in a box on a press, one at a time, and close on a second press or one anywhere else', () => {
      show();
      const press = (el: Element) => { fireEvent.pointerDown(el); fireEvent.click(el); };
      const alloy = screen.getByRole('button', { name: /^Alaşım/ });
      press(alloy);
      expect(screen.getByText('Depo dolu')).toHaveClass('gk-warnbox');
      expect(alloy).toHaveAttribute('aria-expanded', 'true');
      press(screen.getByRole('button', { name: /^Kristal/ }));
      expect(screen.queryByText('Depo dolu')).toBeNull();
      expect(screen.getByText('Depoya 5 sığar')).toBeTruthy();
      press(screen.getByRole('button', { name: /^Kristal/ }));
      expect(screen.queryByText('Depoya 5 sığar')).toBeNull();
      press(screen.getByRole('button', { name: /^%66 yıkım/ }));
      expect(screen.getByText('Erken çekildin')).toBeTruthy();
      fireEvent.pointerDown(screen.getByRole('heading', { name: 'Zafer' }));
      expect(screen.queryByText('Erken çekildin')).toBeNull();
    });
  });

  it('opens a ship type\'s report from its card, and marks the one that did the most', () => {
    const open = vi.fn();
    render(<BattleResult tone="win" title="Zafer" stars={3} starsLabel="x" rows={[]} action={{ label: 'Üsse dön', onPress: () => undefined }}
      ships={{ title: 'Filo', hint: 'Dokun: gemi raporu', list: [
        { art: '/a.webp', label: 'Sürü: 18 gönderildi, 8 kayıp', used: 18, lost: 8, best: true, onOpen: open },
        { art: '/b.webp', label: 'Kalkan: 2 gönderildi, 0 kayıp', used: 2, lost: 0 },
      ] }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Sürü: 18 gönderildi, 8 kayıp' }));
    expect(open).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Sürü: 18 gönderildi, 8 kayıp' }).getAttribute('data-best')).toBe('true');
    expect(screen.queryByRole('button', { name: 'Kalkan: 2 gönderildi, 0 kayıp' })).toBeNull();
    expect(screen.getByText('Dokun: gemi raporu')).toBeTruthy();
  });

  it('shows the positive ×2 real-battle boost badge on the Commander XP section when given (2.2c)', () => {
    render(<BattleResult tone="win" title="Zafer" stars={2} starsLabel="x" rows={[]}
      hero={{ art: '/h.webp', name: 'Şafak', level: 'Sv 2', state: 'Sağlam', hurt: false, gained: '+125 XP', boost: '×2 Gerçek Savaş', boostHint: 'Gerçek rakibe karşı 2 kat XP', xp: { value: 250, max: 500, text: '250/500' } }}
      action={{ label: 'Üsse dön', onPress: () => undefined }} />);
    expect(screen.getByText('×2 Gerçek Savaş')).toBeTruthy();
    expect(screen.getByText('Gerçek rakibe karşı 2 kat XP')).toBeTruthy();
  });
});
