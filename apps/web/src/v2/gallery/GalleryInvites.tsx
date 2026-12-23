import { useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Api } from '../../api/client.js';
import { ApiProvider } from '../../api/context.js';
import type { InviteLine, Referrals } from '../../api/referralSchemas.js';
import { artIconSrc } from '../../game-ui/index.js';
import { FriendsTab } from '../../v2base/invites/FriendsTab.js';
import { Sheet } from '../kit/Sheet.js';

/** THE FRIENDS TAB IN THE GALLERY (2026-12-23): `invites`, `-empty` (first open), `-friend` (came by an invite), `-full`. */
const line = (n: number, over: Partial<InviteLine>): InviteLine => ({
  id: `6f1d1c0e-2b6a-4d7e-9a51-0c1f5a2b3c0${String(n)}`, name: 'NovaKaptan', mail: true, level: 3, state: 'STEPS', tier: null, ...over,
});
const NONE: Referrals = { code: 'KH7PQ2XM', taken: 0, claimable: 0, canAccept: false, friends: [], invite: null };
const VIEWS: Record<string, Referrals> = {
  invites: { ...NONE, taken: 1, claimable: 1, friends: [
    line(1, { state: 'CLAIMED', tier: 1 }), line(2, { name: 'KızılŞafak', state: 'READY' }), line(3, { name: 'Vega_7', level: 2 }),
    line(4, { name: 'BozkurtFilosu', state: 'REVIEW' }), line(5, { name: 'Orion', state: 'REFUSED' }),
  ] },
  'invites-empty': { ...NONE, canAccept: true },
  'invites-friend': { ...NONE, invite: line(6, { name: 'KayaReis', mail: false, level: 2 }) },
  'invites-full': { ...NONE, taken: 2, claimable: 1, friends: [
    line(1, { state: 'CLAIMED', tier: 1 }), line(2, { name: null, state: 'CLAIMED', tier: 2 }), line(3, { name: 'Vega_7', state: 'READY' }),
  ] },
};
const SECURITY = { enabled: true, email: null, maskedEmail: null, verifiedAt: null, loginMethod: 'username', pending: null, canKeepSession: true };

export function GalleryInvites({ view }: { view: string }) {
  const { t } = useTranslation();
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: false } } }));
  const [api] = useState(() => new Api({ fetch: (input) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const body = url.endsWith('/capabilities') ? { engineMode: 'v2', referrals: true, starterGalaxy: false }
      : url.endsWith('/api/v2/referrals') ? VIEWS[view] ?? NONE : url.endsWith('/api/auth/security') ? SECURITY : null;
    return Promise.resolve(body === null ? new Response('{}', { status: 404 }) : Response.json(body));
  } }));
  return <QueryClientProvider client={client}><ApiProvider api={api}>
    <Sheet detents={['full']} kit={{ art: artIconSrc('gift'), tone: 'self' }} title={t('rewards.title')} onClose={() => undefined}>
      <FriendsTab live onClaimed={() => undefined} />
    </Sheet>
  </ApiProvider></QueryClientProvider>;
}
