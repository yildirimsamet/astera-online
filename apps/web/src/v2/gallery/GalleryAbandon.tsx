import { useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Api } from '../../api/client.js';
import { ApiProvider } from '../../api/context.js';
import { ColonyAbandonment } from '../../screens/ColonyAbandonment.js';
import { ToastProvider } from '../../ui/Toast.js';
import { planetView } from '../../../test/fixtures.js';

/**
 * THE ABANDON SHEET against a stub server: a colony with warships and two Prospectors, so the sheet
 * counts the Prospectors lost with it (owner 2026-12-02). Press the exit row to open it. Development only.
 */
const json = (body: unknown): Response => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });

export function GalleryAbandon() {
  const [colony] = useState(() => planetView({ fleet: { DART: 6, PIKE: 4, PROSPECTOR: 2 } },
    { id: '00000000-0000-4000-8000-0000000000d1', name: 'Haven', kind: 'COLONY' }));
  const [api] = useState(() => new Api({
    fetch: () => Promise.resolve(json({ planetId: colony.planet.id, allowed: true, reasons: [] })),
  }));
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: false } } }));
  return (
    <QueryClientProvider client={client}>
      <ApiProvider api={api}>
        <ToastProvider>
          <div className="mx-auto max-w-[420px] p-3"><ColonyAbandonment planet={colony} /></div>
        </ToastProvider>
      </ApiProvider>
    </QueryClientProvider>
  );
}
