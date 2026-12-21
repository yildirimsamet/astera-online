import { useFrame, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useRef, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import * as THREE from 'three';
import { MEYDAN, fieldToWorld } from '@astera/rules/siege2d';
import { TutorialHand } from '../onboarding/TutorialHand.js';
import '../onboarding/flightSchool/school.css';
import { drawnAt, type LiveRaid } from './liveRaid.js';
import { flightHeight } from './shipLook.js';
import { FIELD } from './terrain.js';

export type BattleLessonPhase =
  | 'FORMATION'
  | 'PICK_SWARM'
  | 'TARGET_ENEMY'
  | 'PICK_CAPSULE'
  | 'DROP_CAPSULE';

export type ProjectorMode = 'DEPLOY' | 'ENEMY_SNIPER' | 'SIEGE_ARMY' | null;

const TMP_VEC = new THREE.Vector3();

/**
 * R3F helper mounted inside `<BaseScene>` during the First Battle tutorial: projects live 3D world
 * coordinates (deployment strip center, Enemy Sniper hull, or Siege army centroid) to viewport
 * DOMRect pixels inside a ref so tutorial overlays track moving targets at 60 fps with zero React
 * re-renders.
 */
export function BattleTargetProjector({
  live,
  mode,
  rectRef,
}: {
  live: LiveRaid;
  mode: ProjectorMode;
  rectRef: RefObject<DOMRect | null>;
}) {
  const { camera, gl } = useThree();

  useFrame(() => {
    if (mode === null) {
      rectRef.current = null;
      return;
    }
    let wx: number | null = null;
    let wy = 0.2;
    let wz: number | null = null;

    if (mode === 'DEPLOY') {
      const at = fieldToWorld(live.side, MEYDAN.width / 2, MEYDAN.depth - MEYDAN.deploy / 2);
      wx = at.x - FIELD;
      wy = 0.2;
      wz = at.y - FIELD;
    } else if (mode === 'ENEMY_SNIPER' && live.battle?.phase === 'FIELD') {
      const b = live.battle;
      const foe = b.field.ships.find((u) => u.alive && u.team === 'DEFENSE' && u.ship === 'SNIPER')
        ?? b.field.ships.find((u) => u.alive && u.team === 'DEFENSE');
      if (foe) {
        const at = fieldToWorld(b.side, foe.x, foe.y);
        wx = at.x - FIELD;
        wy = flightHeight({ idx: foe.idx, ship: foe.ship });
        wz = at.y - FIELD;
      }
    } else if (mode === 'SIEGE_ARMY' && live.battle?.phase === 'SIEGE') {
      const alive = live.battle.siege.units.filter((u) => u.alive && u.team === 'ATTACK');
      const swarms = alive.filter((u) => u.ship === 'SWARM');
      const pool = swarms.length > 0 ? swarms : alive;
      if (pool.length > 0) {
        const buildings = live.battle.siege.buildings.filter((b) => b.alive);
        const distToBase = (x: number, y: number): number => {
          if (buildings.length === 0) return 0;
          let best = Infinity;
          for (const b of buildings) {
            const d = Math.hypot(x - (b.x + b.w / 2), y - (b.y + b.h / 2));
            if (d < best) best = d;
          }
          return best;
        };
        // Pick the densest Swarm cluster within capsule radius (3.5 tiles), breaking ties by closeness to base buildings.
        let bestCluster = [pool[0]!];
        let bestBaseDist = distToBase(pool[0]!.x, pool[0]!.y);
        for (const c of pool) {
          const near = pool.filter((n) => Math.hypot(n.x - c.x, n.y - c.y) <= 3.5);
          const d = distToBase(c.x, c.y);
          if (near.length > bestCluster.length || (near.length === bestCluster.length && d < bestBaseDist)) {
            bestCluster = near;
            bestBaseDist = d;
          }
        }
        let sx = 0;
        let sy = 0;
        let sh = 0;
        for (const u of bestCluster) {
          const at = drawnAt(live, u);
          sx += at.x;
          sy += at.y;
          sh += flightHeight({ idx: u.idx, ship: u.ship }, u);
        }
        wx = sx / bestCluster.length - FIELD;
        wy = sh / bestCluster.length;
        wz = sy / bestCluster.length - FIELD;
      }
    }

    if (wx === null || wz === null) {
      rectRef.current = null;
      return;
    }

    TMP_VEC.set(wx, wy, wz).project(camera);
    if (TMP_VEC.z > 1) {
      rectRef.current = null;
      return;
    }
    const box = gl.domElement.getBoundingClientRect();
    const px = box.left + (TMP_VEC.x * 0.5 + 0.5) * box.width;
    const py = box.top + (-TMP_VEC.y * 0.5 + 0.5) * box.height;
    rectRef.current = new DOMRect(px - 22, py - 22, 44, 44);
  });

  return null;
}

/**
 * FIRST BATTLE INTERACTIVE COACH (owner 2026-12-21):
 * 1. FORMATION: Non-blocking 3s looping hand animation (tap ship card -> rotate & glide to field -> tap field)
 *    repeating until every ship in the tray is deployed.
 * 2. PICK_SWARM -> TARGET_ENEMY: Mid-field freeze teaching card select + enemy Sniper focus targeting.
 * 3. PICK_CAPSULE -> DROP_CAPSULE: Mid-siege freeze teaching capsule select + dropping onto the Swarm pack.
 */
export function PracticeBattleCoach({
  phase,
  projectedRef,
}: {
  phase: BattleLessonPhase | null;
  projectedRef: RefObject<DOMRect | null>;
}) {
  const { t } = useTranslation();

  const findSwarmCard = useCallback((): readonly Element[] => {
    const el = document.querySelector('[data-ship-card="SWARM"]:not([data-spent="true"])')
      ?? document.querySelector('[data-ship-card]:not([data-spent="true"])');
    return el ? [el] : [];
  }, []);

  const findCapsuleBtn = useCallback((): readonly Element[] => {
    const el = document.querySelector('[data-capsule-btn="MEND"]:not([data-spent="true"])')
      ?? document.querySelector('[data-capsule-btn="RAGE"]:not([data-spent="true"])')
      ?? document.querySelector('[data-capsule-btn]:not([data-spent="true"])');
    return el ? [el] : [];
  }, []);

  const readProjectedCenter = useCallback((): DOMRect | null => {
    const r = projectedRef.current;
    if (!r) return null;
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    return new DOMRect(cx - 4, cy - 4, 8, 8);
  }, [projectedRef]);

  if (phase === null) return null;

  if (phase === 'FORMATION') {
    return createPortal(<FormationHandLoop projectedRef={projectedRef} />, document.body);
  }

  const advisor = t('base2.tutorial.npc.name');
  const line = t(`base2.tutorial.battle.${phase}`);
  const isFieldPhase = phase === 'PICK_SWARM' || phase === 'TARGET_ENEMY';

  return createPortal(
    <>
      <aside
        className="school-coach v2-npc-coach v2-battle-coach"
        data-testid="v2-battle-coach"
        data-battle-lesson={phase}
        data-battle-dock={isFieldPhase ? 'mid' : 'top'}
        aria-label={advisor}
      >
        <div className="school-speech v2-npc-speech">
          <div className="school-heading">
            <span>{advisor}</span>
          </div>
          <p className="v2-battle-coach__line">{line}</p>
        </div>
        <div className="school-portrait v2-npc-portrait" aria-hidden="true">
          <img src="/assets/images/general/tutorial-npc.png" alt="" draggable={false} />
        </div>
      </aside>

      {(phase === 'TARGET_ENEMY' || phase === 'DROP_CAPSULE') && (
        <ProjectedReticle
          projectedRef={projectedRef}
          tone={phase === 'TARGET_ENEMY' ? 'hostile' : 'capsule'}
        />
      )}

      {phase === 'PICK_SWARM' && <TutorialHand targets={findSwarmCard} ignoreDock />}
      {phase === 'PICK_CAPSULE' && <TutorialHand targets={findCapsuleBtn} ignoreDock />}
      {(phase === 'TARGET_ENEMY' || phase === 'DROP_CAPSULE') && (
        <TutorialHand targets={() => []} bounds={readProjectedCenter} ignoreDock />
      )}
    </>,
    document.body,
  );
}

/**
 * 3-second looping non-blocking hand animation during Formation:
 * Tap first unplaced ship card -> rotate & glide without disappearing onto the deploy strip -> tap field.
 */
function FormationHandLoop({ projectedRef }: { projectedRef: RefObject<DOMRect | null> }) {
  const handRef = useRef<HTMLDivElement>(null);
  const rippleRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let raf = 0;
    const CYCLE_MS = 3000;
    const start = performance.now();

    const ease = (u: number): number => (u < 0.5 ? 2 * u * u : 1 - ((-2 * u + 2) ** 2) / 2);

    const tick = (now: number) => {
      const hand = handRef.current;
      const ripple = rippleRef.current;
      const card = document.querySelector('[data-ship-card]:not([data-spent="true"])');
      if (hand && card) {
        const cRect = card.getBoundingClientRect();
        const fRect = projectedRef.current;
        const x0 = cRect.left + cRect.width * 0.55;
        const y0 = cRect.top + cRect.height * 0.45;
        const x1 = fRect ? fRect.left + fRect.width / 2 : window.innerWidth * 0.5;
        const y1 = fRect ? Math.min(cRect.top - 96, Math.max(120, fRect.top + fRect.height / 2)) : Math.min(cRect.top - 120, window.innerHeight * 0.54);

        const p = ((now - start) % CYCLE_MS) / CYCLE_MS;
        let x = x0;
        let y = y0;
        let rot: number;
        let sc = 1;
        let rip = 0;

        if (p < 0.22) {
          // Tap on ship card
          const k = p / 0.22;
          const press = Math.sin(k * Math.PI);
          sc = 1 - 0.14 * press;
          rot = -14 + 6 * press;
          rip = k > 0.25 ? (k - 0.25) / 0.75 : 0;
        } else if (p < 0.66) {
          // Glide & rotate smoothly from card onto the deployment field (hand stays visible!)
          const k = ease((p - 0.22) / 0.44);
          const arc = Math.sin(k * Math.PI) * 28;
          x = x0 + (x1 - x0) * k + arc;
          y = y0 + (y1 - y0) * k;
          rot = -14 + 24 * Math.sin(k * Math.PI) + 10 * k;
          sc = 1.04;
        } else if (p < 0.88) {
          // Tap onto deployment strip on the field
          const k = (p - 0.66) / 0.22;
          const press = Math.sin(k * Math.PI);
          x = x1;
          y = y1;
          rot = -4 + 8 * press;
          sc = 1 - 0.16 * press;
          rip = k > 0.25 ? (k - 0.25) / 0.75 : 0;
        } else {
          // Smooth return glide back to the card
          const k = ease((p - 0.88) / 0.12);
          x = x1 + (x0 - x1) * k;
          y = y1 + (y0 - y1) * k;
          rot = -4 - 10 * k;
        }

        hand.style.visibility = 'visible';
        hand.style.transform = `translate3d(${String(Math.round(x))}px, ${String(Math.round(y))}px, 0) rotate(${rot.toFixed(1)}deg) scale(${sc.toFixed(3)})`;
        if (ripple) {
          if (rip > 0 && rip < 1) {
            ripple.style.opacity = String((1 - rip) * 0.85);
            ripple.style.transform = `scale(${(0.35 + rip * 1.9).toFixed(2)})`;
          } else {
            ripple.style.opacity = '0';
          }
        }
      } else if (hand) {
        hand.style.visibility = 'hidden';
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); };
  }, [projectedRef]);

  return (
    <div
      ref={handRef}
      data-testid="v2-formation-hand"
      aria-hidden="true"
      className="pointer-events-none fixed left-0 top-0 z-[60] size-10 select-none"
      style={{ visibility: 'hidden', transformOrigin: '0 0' }}
    >
      <span
        ref={rippleRef}
        className="absolute -left-3 -top-3 size-6 rounded-full border-2 border-crystal"
        style={{ opacity: 0 }}
      />
      <img
        src="/assets/images/general/tutorial-hand-icon.png"
        alt=""
        width={40}
        height={40}
        draggable={false}
        className="pointer-events-none relative z-10 select-none drop-shadow-[0_4px_10px_rgba(0,0,0,0.75)]"
      />
    </div>
  );
}

/** Pulsing target ring positioned over the projected 3D enemy Sniper or Siege army centroid. */
function ProjectedReticle({
  projectedRef,
  tone,
}: {
  projectedRef: RefObject<DOMRect | null>;
  tone: 'hostile' | 'capsule';
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let raf = 0;
    const paint = () => {
      const el = ref.current;
      const box = projectedRef.current;
      if (el) {
        if (box) {
          el.style.visibility = 'visible';
          el.style.transform = `translate3d(${String(Math.round(box.left + box.width / 2))}px, ${String(Math.round(box.top + box.height / 2))}px, 0)`;
        } else {
          el.style.visibility = 'hidden';
        }
      }
      raf = requestAnimationFrame(paint);
    };
    raf = requestAnimationFrame(paint);
    return () => { cancelAnimationFrame(raf); };
  }, [projectedRef]);

  return (
    <div
      ref={ref}
      aria-hidden="true"
      data-battle-reticle={tone}
      className={`v2-battle-reticle v2-battle-reticle--${tone}`}
      style={{ visibility: 'hidden' }}
    />
  );
}
