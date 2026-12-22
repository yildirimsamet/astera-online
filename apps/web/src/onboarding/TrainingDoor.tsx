import { lazy, Suspense, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useApi } from '../api/context.js';
import type { V2SandboxStep } from '../api/client.js';
import type { CommunityPolicyConsent } from '../api/communityPolicySchemas.js';
import type { ClaimIntent } from '../api/schemas.js';
import type { CountryCode, VesselHull } from '@astera/rules';
import { LoadingScreen } from '../shell/LoadingScreen.js';

const FlightSchool = lazy(() => import('./flightSchool/FlightSchool.js').then(module => ({ default: module.FlightSchool })));
const Prologue = lazy(() => import('./prologue/Prologue.js').then(module => ({ default: module.Prologue })));
const Handbook = lazy(() => import('./prologue/Handbook.js').then(module => ({ default: module.Handbook })));
const V2SandboxDoor = lazy(() => import('../v2base/V2SandboxDoor.js').then(module => ({ default: module.V2SandboxDoor })));

/** How long the first screen will wait to be told. It is a choice of local onboarding doors, not a login. */
const ASK_MS = 2_500;

/**
 * WHICH TUTORIAL A NEWCOMER GETS.
 * - v2 server (`engineMode === 'v2'`): drop fresh visitors straight onto the playable 3D guest
 *   sandbox base (`V2SandboxDoor`) with the Commander NPC — no upfront login wall; mandatory
 *   Register / Sign-In opens when launching the test battle, then replays their exact base into
 *   the real galaxy.
 * - v1 server: the prologue when starter ships are open; the old school otherwise.
 */
export function TrainingDoor(props: {
  onClaim: (
    username: string,
    password: string,
    progress: readonly ClaimIntent[],
    country?: CountryCode,
    policy?: CommunityPolicyConsent,
    hull?: VesselHull,
    v2Commands?: readonly V2SandboxStep[],
  ) => Promise<void>;
  onLogin?: (username: string, password: string) => Promise<void>;
  onSignIn: () => void;
  onLeave: () => void;
  replay?: boolean;
}) {
  const { t } = useTranslation();
  const api = useApi();
  const [door, setDoor] = useState<'asking' | 'v2' | 'prologue' | 'school'>('asking');
  useEffect(() => {
    let settled = false;
    const decide = (next: 'v2' | 'prologue' | 'school'): void => {
      if (settled) return;
      settled = true;
      setDoor(next);
    };
    const timer = setTimeout(() => { decide('school'); }, ASK_MS);
    api.authCapabilities().then(
      (answer) => {
        if (answer.engineMode === 'v2' && !props.replay) { decide('v2'); return; }
        decide(answer.starterGalaxy === true ? 'prologue' : 'school');
      },
      () => { decide('school'); },
    );
    return () => { settled = true; clearTimeout(timer); };
  }, [api, props.replay]);
  // The page opened on this same screen, so the logo and its bar stay (owner 2026-12-22, D13-1).
  if (door === 'asking') return <LoadingScreen caption={t('base2.loading')} />;
  if (door === 'v2') {
    return (
      <Suspense fallback={<LoadingScreen caption={t('base2.loading')} />}>
        <V2SandboxDoor
          onClaim={(username, password, country, policy, v2Commands) =>
            props.onClaim(username, password, [], country, policy, undefined, v2Commands)}
          onLogin={props.onLogin ?? (() => { props.onSignIn(); return Promise.resolve(); })}
        />
      </Suspense>
    );
  }
  return (
    <Suspense fallback={<main className="h-dvh w-full bg-v2-void" />}>
      {door === 'school' ? <FlightSchool {...props} /> : props.replay ? <Handbook onClose={props.onLeave} /> : <Prologue {...props} />}
    </Suspense>
  );
}
