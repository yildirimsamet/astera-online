import { lazy, Suspense, useEffect, useState } from 'react';
import { useApi } from '../api/context.js';
import type { CommunityPolicyConsent } from '../api/communityPolicySchemas.js';
import type { ClaimIntent } from '../api/schemas.js';
import { describeError } from '../i18n/errors.js';
import { FrontDoorArt } from '../landing/FrontDoorArt.js';
import { ClaimDialog } from './ClaimDialog.js';
import type { CountryCode, VesselHull } from '@astera/rules';

const FlightSchool = lazy(() => import('./flightSchool/FlightSchool.js').then(module => ({ default: module.FlightSchool })));
const Prologue = lazy(() => import('./prologue/Prologue.js').then(module => ({ default: module.Prologue })));
const Handbook = lazy(() => import('./prologue/Handbook.js').then(module => ({ default: module.Handbook })));

/** How long the first screen will wait to be told. It is a choice of local onboarding doors, not a login. */
const ASK_MS = 2_500;

function V2ClaimDoor({
  onClaim,
  onSignIn,
}: {
  onClaim: (username: string, password: string, progress: readonly ClaimIntent[], country?: CountryCode, policy?: CommunityPolicyConsent, hull?: VesselHull) => Promise<void>;
  onSignIn: () => void;
}) {
  const [error, setError] = useState<string | undefined>(undefined);
  return (
    <main data-testid="v2-claim-door" className="relative h-dvh w-full overflow-hidden bg-v2-void">
      <FrontDoorArt onReady={() => undefined} />
      <ClaimDialog
        planetName="Astera"
        {...(error !== undefined ? { error } : {})}
        onClaim={async (username, password, country, policy) => {
          setError(undefined);
          try {
            await onClaim(username, password, [], country, policy);
          } catch (err) {
            setError(describeError(err));
            throw err;
          }
        }}
        onSignIn={onSignIn}
      />
    </main>
  );
}

/**
 * WHICH TUTORIAL A NEWCOMER GETS.
 * - v2 server (`engineMode === 'v2'`): bypass the retired v1 Academy/Prologue and open ClaimDialog
 *   directly so the commander lands straight on their live 3D v2 base and plays the 6-step CoC onboarding.
 * - v1 server: the prologue when starter ships are open; the old school otherwise.
 */
export function TrainingDoor(props: {
  onClaim: (username: string, password: string, progress: readonly ClaimIntent[], country?: CountryCode, policy?: CommunityPolicyConsent, hull?: VesselHull) => Promise<void>;
  onSignIn: () => void;
  onLeave: () => void;
  replay?: boolean;
}) {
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
  if (door === 'asking') return <main data-testid="training-door" className="h-dvh w-full bg-v2-void" />;
  if (door === 'v2') return <V2ClaimDoor onClaim={props.onClaim} onSignIn={props.onSignIn} />;
  return (
    <Suspense fallback={<main className="h-dvh w-full bg-v2-void" />}>
      {door === 'school' ? <FlightSchool {...props} /> : props.replay ? <Handbook onClose={props.onLeave} /> : <Prologue {...props} />}
    </Suspense>
  );
}
