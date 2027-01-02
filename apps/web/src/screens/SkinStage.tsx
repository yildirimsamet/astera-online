import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { SkinAssetBoundary } from '../galaxy/SkinAssetBoundary.js';
import { WELCOME_SKINS, type WelcomeSkinId } from './welcomeSkins.js';
import './skinStage.css';

const CosmeticPreview = lazy(() => import('./CosmeticPreview.js').then((module) => ({ default: module.CosmeticPreview })));
const SkinPreview = lazy(() => import('./SkinPreview.js').then((module) => ({ default: module.SkinPreview })));

/**
 * A LOOK ON ITS STAGE (owner 2026-12-23: "skinler gözükmüyor"): the shop's own live model turning over the kit's metal
 * pad. Its picture stands there from the first frame and stays when the model cannot come. `live` off: the picture alone,
 * so two stages never draw at once.
 */
export function SkinStage({ id, live = true }: { id: WelcomeSkinId; live?: boolean }) {
  const [drawn, setDrawn] = useState<WelcomeSkinId | null>(null);
  const markDrawn = useCallback(() => { setDrawn(id); }, [id]);
  const up = live && drawn === id;
  // Scrolled out of sight it stops drawing (a long reward list stands under it).
  const bay = useRef<HTMLDivElement>(null);
  const [asleep, setAsleep] = useState(false);
  useEffect(() => {
    if (!bay.current || typeof IntersectionObserver === 'undefined') return undefined;
    const watch = new IntersectionObserver((entries) => { setAsleep(entries.at(-1)?.isIntersecting === false); });
    watch.observe(bay.current);
    return () => { watch.disconnect(); };
  }, []);
  return (
    <div ref={bay} className="skin-stage" data-skin={id} {...(up ? { 'data-live': '' } : {})} aria-hidden="true">
      <span className="skin-stage__pad" />
      <img key={id} className="skin-stage__art" src={WELCOME_SKINS[id].art} alt="" draggable={false} />
      {live && (
        <SkinAssetBoundary key={`live:${id}`} fallback={null}>
          <Suspense fallback={null}>
            <div className="skin-stage__live">
              {WELCOME_SKINS[id].category === 'PLANET'
                ? <SkinPreview skinId={id} status="NORMAL" className="h-full" asleep={asleep} onReady={markDrawn} />
                : <CosmeticPreview id={id} asleep={asleep} onReady={markDrawn} />}
            </div>
          </Suspense>
        </SkinAssetBoundary>
      )}
    </div>
  );
}
