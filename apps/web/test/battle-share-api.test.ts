import { describe, expect, it, vi } from 'vitest';
import { Api } from '../src/api/client.js';
import { battleShareSchema } from '../src/api/battleShareSchemas.js';

const raw = {
  gems: 50, resetsAt: '2026-12-28T06:00:00.000Z', open: false, lost: false,
  waiting: { url: 'https://x.com/i/status/1', dueAt: '2026-12-26T10:00:00.000Z' }, unseen: { id: 'a', gems: 50 },
  battle: { raidId: 'r', stars: 3, percent: 87 },
};
const answering = () => {
  const fetch = vi.fn((_url: string, _init?: RequestInit) => Promise.resolve(new Response(JSON.stringify(raw), { status: 200, headers: { 'content-type': 'application/json' } })));
  return { fetch, api: new Api({ fetch: fetch as unknown as typeof globalThis.fetch }) };
};

describe('the battle share on the wire', () => {
  it('reads its days as dates', () => {
    const view = battleShareSchema.parse(raw);
    expect(view.resetsAt).toEqual(new Date(raw.resetsAt));
    expect(view.waiting?.dueAt).toEqual(new Date(raw.waiting.dueAt));
  });

  it('reads, hands a link in and marks a paid one as seen', async () => {
    const { api, fetch } = answering();
    expect((await api.battleShare()).battle?.raidId).toBe('r');
    await api.handInShare('https://x.com/a/status/1');
    await api.seeShare('a');
    const sent = fetch.mock.calls.map(([url, init]) => [new URL(url, 'http://x').pathname, init?.method ?? 'GET', init?.body]);
    expect(sent).toEqual([
      ['/api/v2/battle-share', 'GET', undefined],
      ['/api/v2/battle-share', 'POST', JSON.stringify({ url: 'https://x.com/a/status/1' })],
      ['/api/v2/battle-share/seen', 'POST', JSON.stringify({ id: 'a' })],
    ]);
  });
});
