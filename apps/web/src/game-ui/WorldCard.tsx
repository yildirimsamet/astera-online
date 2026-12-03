import type { ReactNode } from 'react';
import { RoundButton } from './buttons.js';
import { Glyph, type GlyphId } from './icons.js';

export type WorldFact = { label: string; value: string } & ({ art: string; glyph?: undefined } | { glyph: GlyphId; art?: undefined });

/**
 * THE CARD OF A TAPPED PLANET (owner 2026-12-03, item 5), at the foot of the galaxy: its picture, whose it is, the
 * facts everyone can see in one line, what is known of it (a probe's report), and what can be sent there.
 */
export function WorldCard({ tone, art, title, mark, sub, facts, children, actions, onDismiss, dismissLabel }: {
  tone: 'self' | 'hostile' | 'info';
  art: string;
  title: string;
  /** Beside the name: a country's flag. */
  mark?: ReactNode;
  sub: string;
  facts: readonly WorldFact[];
  children?: ReactNode;
  actions?: ReactNode;
  onDismiss: () => void;
  dismissLabel: string;
}) {
  return (
    <section aria-label={title} data-tone={tone} className={`gk-world gk-cut gk-cut--${tone}`}>
      <img className="gk-world__art" src={art} alt="" draggable={false} />
      <div className="gk-world__head">
        <p className="gk-world__title gk-display"><span>{title}</span>{mark}</p>
        <p className="gk-world__sub gk-label">{sub}</p>
        <ul className="gk-world__facts">
          {facts.map((f) => (
            <li key={f.label} aria-label={f.label}>
              {f.art === undefined ? <Glyph id={f.glyph} /> : <img src={f.art} alt="" draggable={false} />}
              <span className="gk-num" aria-hidden="true">{f.value}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="gk-world__close"><RoundButton small glyph="close" label={dismissLabel} onPress={onDismiss} /></div>
      {children !== undefined && <div className="gk-world__body">{children}</div>}
      {actions !== undefined && <div className="gk-world__actions">{actions}</div>}
    </section>
  );
}
