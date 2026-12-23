import { RESOURCE_ART, V2_ART } from '../ui/assets.js';

/** The first piece reaches its pill this long after the press. */
export const FLY_MS = 620;

/** The resource's own picture on the top bar, where what is won flies to; none while the bar is not on screen. */
export function pillIcon(resource: 'alloy' | 'crystal' | 'deuterium' | 'gem'): HTMLImageElement | undefined {
  const art = resource === 'gem' ? V2_ART.gem : RESOURCE_ART[resource];
  return [...document.querySelectorAll<HTMLImageElement>('.gk-hudbar [data-pill] img')].find((img) => img.src.endsWith(art));
}

/** Collected: a handful of the resource flies from the building to its place in the top bar, and the place takes the knock. */
export function flyResource(resource: 'alloy' | 'crystal' | 'deuterium' | 'gem', from: DOMRect, count = 6): void {
  const art = resource === 'gem' ? V2_ART.gem : RESOURCE_ART[resource];
  const slot = pillIcon(resource);
  if (!slot) return;
  const to = slot.getBoundingClientRect();
  const x0 = from.left + from.width / 2;
  const y0 = from.top + from.height / 2;
  for (let i = 0; i < count; i++) {
    const img = document.createElement('img');
    img.src = art;
    img.alt = '';
    img.className = 'v2-fly';
    document.body.append(img);
    const out = (i / count) * Math.PI * 2 - Math.PI / 2;
    const [bx, by] = [x0 + Math.cos(out) * 34, y0 + Math.sin(out) * 26];
    const [tx, ty] = [to.left + to.width / 2, to.top + to.height / 2];
    const move = (x: number, y: number, k: number) => `translate(${String(x)}px, ${String(y)}px) translate(-50%, -50%) scale(${String(k)})`;
    img.animate([
      { transform: move(x0, y0, 0.4), easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)' },
      { transform: move(bx, by, 1), offset: 0.35, easing: 'cubic-bezier(0.6, 0, 0.9, 0.5)' },
      { transform: move(tx, ty, 0.7) },
    ], { duration: FLY_MS + i * 50, fill: 'forwards' }).onfinish = () => {
      img.remove();
      if (i === count - 1) slot.animate({ scale: ['1', '1.25', '1'] }, { duration: 220 });
    };
  }
}
