import { useState, type CSSProperties } from 'react';
import { ProgressBar } from './readouts.js';

const PUFF = '/assets/vfx/library/synty-fog-cloud.webp';
/** Where each puff starts (screen %, centre) and how far it is thrown out when the curtain opens. */
const PUFFS: readonly (readonly [number, number])[] = [
  [20, 18], [55, 12], [85, 25], [12, 50], [48, 46], [88, 55], [22, 82], [58, 86], [90, 88], [38, 30], [68, 66], [30, 64],
];

/**
 * ARRIVING OVER A TARGET. VFX brief: the fleet comes down on the base; the dust its approach raised
 * covers the screen and parts from the middle to the edges, uncovering the field. Library: Synty fog
 * cloud (`synty-fog-cloud.webp`), tinted to the moon's dust. Says: you are there now. It holds closed
 * until the field is `ready` (drawn), so it never parts over an empty field; once open it is gone. While it holds, a
 * small hex is traced round at its foot (GUI Pro Survival Clean loader, `assets/ui/wait-hex.webp`). Where the wait can be
 * long, `wait` says what is being made ready and how much of it has come (owner 2026-12-22, D13-1).
 */
export function DustCurtain({ ready, wait }: { ready: boolean; wait?: { caption: string; percent: number; text: string } }) {
  const [open, setOpen] = useState(false);
  if (open) return null;
  return (
    <>
    <div className="gk-curtain" aria-hidden="true" data-open={ready} onAnimationEnd={(e) => { if (e.target === e.currentTarget) setOpen(true); }}>
      {PUFFS.map(([x, y], i) => {
        const dx = (x - 50) * 2.2;
        const dy = (y - 50) * 2.2;
        const style = { left: `${String(x)}%`, top: `${String(y)}%`, '--dx': `${String(dx)}vw`, '--dy': `${String(dy)}vh`, '--turn': `${String((i % 2 ? 1 : -1) * (12 + i * 3))}deg` } as CSSProperties;
        return <img key={`${String(x)}:${String(y)}`} className="gk-curtain__puff" src={PUFF} alt="" draggable={false} style={style} />;
      })}
      {/* Still settling (owner 2026-12-18): a small hex traced round at its foot, quiet, so the wait reads as work. */}
      {!ready && !wait && <span className="gk-curtain__wait" />}
    </div>
    {!ready && wait && (
      <div className="gk-curtain__say">
        <p className="m-0 gk-outlined">{wait.caption}</p>
        <ProgressBar value={wait.percent} max={100} label={wait.caption} text={wait.text} />
      </div>
    )}
    </>
  );
}
