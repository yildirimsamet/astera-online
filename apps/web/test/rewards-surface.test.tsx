import type { ReactNode } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Api } from '../src/api/client.js';
import { ApiProvider } from '../src/api/context.js';
import { ToastProvider } from '../src/ui/Toast.js';
import { RewardsScreen } from '../src/screens/RewardsScreen.js';
import { planetView } from './fixtures.js';

/**
 * THE REWARD PANEL, AND THE FOUR WAYS IT COULD LIE.
 *
 * It says what a player has done and what the game will pay for it, so the
 * failures worth testing are all about the panel disagreeing with the world:
 * offering a claim on something not earned, reading a level as if it were a
 * count, reporting a dead request as an empty ledger, and refusing to draw
 * anything because one card came from a newer server.
 */

const harness = () => {
  const api = new Api({ fetch: vi.fn() as unknown as typeof globalThis.fetch });
  const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queries}>
      <ApiProvider api={api}>
        <ToastProvider>{children}</ToastProvider>
      </ApiProvider>
    </QueryClientProvider>
  );
  return { wrapper, queries, api };
};

const tier = (goal: number, state: 'locked' | 'claimable' | 'claimed', chain = 'PROBE') => ({
  id: `${chain}:${String(goal)}`,
  goal,
  alloy: 200,
  crystal: 70,
  deuterium: 0,
  gems: 0,
  state,
});

const rewards = (chains: unknown[], claimable = 0) => ({ chains, claimable });

const social = (state: 'locked' | 'claimable' | 'claimed', scope = 'account') => ({
  id: 'SOCIAL',
  metric: 'grant',
  scope,
  progress: state === 'locked' ? 0 : 1,
  tiers: [{ id: 'SOCIAL:1', goal: 1, alloy: 1000, crystal: 500, state }],
});

const probeChain = (progress: number, states: ('locked' | 'claimable' | 'claimed')[]) => ({
  id: 'PROBE',
  metric: 'count',
  progress,
  tiers: [1, 3, 5].map((goal, i) => tier(goal, states[i]!, 'PROBE')),
});

beforeEach(() => { localStorage.removeItem('astera.accordion.rewards'); });

describe('the concise reward ladder', () => {
  it('measures progress toward the next unearned goal while keeping earned rewards claimable', async () => {
    const { wrapper: Wrapper, queries } = harness();
    queries.setQueryData(['rewards'], rewards([probeChain(3, ['claimable', 'claimable', 'locked'])], 2));
    render(<Wrapper><RewardsScreen commander="Vantage" /></Wrapper>);
    expect(await screen.findByText('3 / 5')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^claim$/i })).toHaveLength(2);
  });

  it('keeps the next locked milestone visible and lets the commander open later payouts', async () => {
    const { wrapper: Wrapper, queries } = harness();
    queries.setQueryData(['rewards'], rewards([probeChain(0, ['locked', 'locked', 'locked'])]));
    const first = render(<Wrapper><RewardsScreen commander="Vantage" /></Wrapper>);
    expect(await screen.findByText('×1')).toBeInTheDocument();
    expect(screen.queryByText('×5')).not.toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: /all milestones.*probes sent/i }));
    expect(screen.getByText('×5')).toBeInTheDocument();
    first.unmount();
    render(<Wrapper><RewardsScreen commander="Vantage" /></Wrapper>);
    expect(await screen.findByText('×5')).toBeInTheDocument();
  });

  it('shows every ready payout even when the full ladder is collapsed', async () => {
    localStorage.setItem('astera.accordion.rewards', '[]');
    const { wrapper: Wrapper, queries } = harness();
    queries.setQueryData(['rewards'], rewards([probeChain(5, ['claimable', 'claimable', 'claimable'])], 3));
    render(<Wrapper><RewardsScreen commander="Vantage" /></Wrapper>);
    expect(await screen.findAllByRole('button', { name: /^claim$/i })).toHaveLength(3);
  });

  it('waits for server confirmation, blocks duplicate claims and surfaces a refusal', async () => {
    const { wrapper: Wrapper, queries, api } = harness();
    queries.setQueryData(['rewards'], rewards([probeChain(1, ['claimable', 'locked', 'locked'])], 1));
    let refuse: ((reason: Error) => void) | undefined;
    const claim = vi.spyOn(api, 'claimReward').mockImplementation(() => new Promise((_resolve, reject) => { refuse = reject; }));
    render(<Wrapper><RewardsScreen commander="Vantage" /></Wrapper>);
    const button = await screen.findByRole('button', { name: /^claim$/i });
    await userEvent.setup().click(button);
    // The kit's pending press (C34): it spins and swallows a second tap rather than greying out.
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByText(/\+200 alloy/i)).not.toBeInTheDocument();
    await userEvent.setup().click(button);
    expect(claim).toHaveBeenCalledTimes(1);
    refuse?.(new Error('offline'));
    await waitFor(() => { expect(button).not.toHaveAttribute('aria-busy'); });
    expect(screen.queryByText(/\+200 alloy/i)).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(/offline|could not|try again/i);
  });
});

describe('the reward panel', () => {
  it('does not treat an empty list as proof that all rewards were claimed and can reload it', async () => {
    const { wrapper: Wrapper, queries, api } = harness();
    queries.setQueryData(['rewards'], rewards([]));
    const reload = vi.spyOn(api, 'rewards').mockResolvedValue({ chains: [probeChain(0, ['locked', 'locked', 'locked'])], claimable: 0 });
    render(<Wrapper><RewardsScreen commander="Vantage" /></Wrapper>);
    expect(await screen.findByText('No reward goals available')).toBeInTheDocument();
    expect(screen.queryByText(/everything on offer has been taken/i)).not.toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: /try again/i }));
    expect(reload).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('Probes sent')).toBeInTheDocument();
  });

  it('renders the Academy vault and pirate chains', async () => {
    const { wrapper: Wrapper, queries } = harness();
    queries.setQueryData(['rewards'], rewards([
      { id: 'VAULT', metric: 'level', progress: 1, tiers: [tier(1, 'claimable', 'VAULT')] },
      { id: 'PIRATE', metric: 'count', progress: 1, tiers: [tier(1, 'claimable', 'PIRATE')] },
    ], 2));
    render(<Wrapper><RewardsScreen commander="Vantage" /></Wrapper>);
    // D190 renamed the building to what it does: the Store.
    expect(await screen.findByText('Store')).toBeInTheDocument();
    expect(screen.getByText('Pirates defeated')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /claim/i })).toHaveLength(2);
    expect(document.querySelector('[data-reward-claim="VAULT:1"]')).toBeInTheDocument();
    expect(document.querySelector('[data-reward-claim="PIRATE:1"]')).toBeInTheDocument();
  });
  it('offers a claim only on what has been earned', async () => {
    const { wrapper: Wrapper, queries } = harness();
    queries.setQueryData(
      ['rewards'],
      rewards([probeChain(3, ['claimable', 'claimable', 'locked'])], 2),
    );

    render(
      <Wrapper>
        <RewardsScreen commander="Vantage" />
      </Wrapper>,
    );

    expect(await screen.findAllByRole('button', { name: /claim/i })).toHaveLength(2);
    // The third states what is still missing rather than offering a button the
    // server would refuse.
    expect(screen.getByText(/2 to go/i)).toBeInTheDocument();
  });

  it('states progress in the units the chain is measured in', async () => {
    const { wrapper: Wrapper, queries } = harness();
    queries.setQueryData(
      ['rewards'],
      rewards([
        probeChain(3, ['claimed', 'locked', 'locked']),
        {
          id: 'CORE',
          metric: 'level',
          progress: 4,
          tiers: [tier(3, 'claimed', 'CORE'), tier(5, 'locked', 'CORE')],
        },
      ]),
    );

    render(
      <Wrapper>
        <RewardsScreen commander="Vantage" />
      </Wrapper>,
    );

    // A count reads as a fraction of its next goal; a level reads as a level.
    expect(await screen.findByText('3 / 3')).toBeInTheDocument();
    expect(screen.getByText('L4')).toBeInTheDocument();
    // And a level tier's target is L5, never ×5, which would claim there are five
    // of something.
    expect(screen.getByText('L5')).toBeInTheDocument();
  });

  it('sends the tier id the server gave it, and reports what landed', async () => {
    const { wrapper: Wrapper, queries, api } = harness();
    queries.setQueryData(
      ['rewards'],
      rewards([probeChain(1, ['claimable', 'locked', 'locked'])], 1),
    );

    const claim = vi.spyOn(api, 'claimReward').mockResolvedValue({
      granted: { alloy: 200, crystal: 70 },
      rewards: rewards([probeChain(1, ['claimed', 'locked', 'locked'])], 0),
      planet: planetView(),
    } as never);

    render(
      <Wrapper>
        <RewardsScreen commander="Vantage" />
      </Wrapper>,
    );

    await userEvent.setup().click(await screen.findByRole('button', { name: /claim/i }));
    expect(claim).toHaveBeenCalledWith('PROBE:1');
    await waitFor(() => {
      expect(screen.getByText(/\+200 alloy/i)).toBeInTheDocument();
    });
  });

  /**
   * A CHAIN FROM A NEWER SERVER COSTS ONE CARD, NEVER THE PANEL.
   *
   * `id` is a string on the wire for exactly this reason — an enum would make Zod
   * reject the whole array, leaving `data` undefined and the player staring at a
   * loading state that never resolves.
   */
  it('skips a chain it has never heard of and draws the rest', async () => {
    const { wrapper: Wrapper, queries } = harness();
    queries.setQueryData(
      ['rewards'],
      rewards(
        [
          {
            id: 'TIME_TRAVEL',
            metric: 'count',
            progress: 1,
            tiers: [tier(1, 'claimable', 'TIME_TRAVEL')],
          },
          probeChain(1, ['claimable', 'locked', 'locked']),
        ],
        2,
      ),
    );

    render(
      <Wrapper>
        <RewardsScreen commander="Vantage" />
      </Wrapper>,
    );

    expect(await screen.findByRole('heading', { name: /probes sent/i })).toBeInTheDocument();
    expect(screen.queryByText(/TIME_TRAVEL/)).not.toBeInTheDocument();
  });

  /**
   * D53a. React Query drops `isPending` the moment a query errors while `data`
   * stays undefined, so a gate written as `isPending || !data` shimmers for ever
   * at a request that already gave up — and this panel would be claiming the
   * ledger was empty.
   */
  it('says a read failed rather than drawing it as a slow one', async () => {
    const { wrapper: Wrapper, api } = harness();
    vi.spyOn(api, 'rewards').mockRejectedValue(new Error('offline'));

    render(
      <Wrapper>
        <RewardsScreen commander="Vantage" />
      </Wrapper>,
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(/could not reach/i);
  });

  /**
   * The social card cannot show progress — there is nothing in the galaxy to
   * count — so it has to be an instruction, and the instruction is useless
   * without the name the player is supposed to send.
   */
  /**
   * IT MUST BE THE COMMANDER NAME, NEVER THE PLANET NAME. The operator's command
   * resolves what is typed against `players.name` — the account's display name —
   * so a card printing the planet's name would have had every player send a
   * string the grant can never find, and the whole bonus would fail in silence
   * with nothing anywhere going red.
   */
  it('tells the commander what to put in the message', async () => {
    const { wrapper: Wrapper, queries } = harness();
    queries.setQueryData(['rewards'], rewards([social('locked')]));

    render(
      <Wrapper>
        <RewardsScreen commander="Vantage" />
      </Wrapper>,
    );

    // The steps are one tap away (plan 2026-11-06 §7.1 R5): the card stays short on the first screen.
    await userEvent.setup().click(await screen.findByRole('button', { name: /How to earn it/u }));
    expect(screen.getByText(/Vantage/)).toBeInTheDocument();
    expect(screen.getByText(/waiting on your message/i)).toBeInTheDocument();
  });

  /**
   * IT LEAVES THE GAME, so the control has to be honest about that: a new tab, and
   * no handle on the page it came from. `noopener` is not decoration — without it
   * the opened site can reach back through `window.opener`.
   */
  it('opens the account in a new tab, with no handle on the game', async () => {
    const { wrapper: Wrapper, queries } = harness();
    queries.setQueryData(['rewards'], rewards([social('locked')]));

    render(
      <Wrapper>
        <RewardsScreen commander="Vantage" />
      </Wrapper>,
    );

    await userEvent.setup().click(await screen.findByRole('button', { name: /How to earn it/u }));
    const link = screen.getByRole('link', { name: /JoinAstera/i });
    expect(link).toHaveAttribute('href', expect.stringContaining('JoinAstera'));
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'));
  });

  /**
   * PINNED ABOVE EVEN A CLAIMABLE GOAL. Owner instruction, and the reasoning is
   * that it is the only reward nobody can discover by playing — every other chain
   * is met by pressing the thing it pays for.
   */
  it('puts the community bonus first, above a goal that is ready to claim', async () => {
    const { wrapper: Wrapper, queries } = harness();
    queries.setQueryData(
      ['rewards'],
      rewards([probeChain(1, ['claimable', 'locked', 'locked']), social('locked')], 1),
    );

    render(
      <Wrapper>
        <RewardsScreen commander="Vantage" />
      </Wrapper>,
    );

    // Asserted by document ORDER rather than by list position: the bonus card's
    // three numbered steps are list items too, so counting `listitem` roles would
    // be counting the wrong things.
    const bonus = await screen.findByText(/community bonus/i);
    const goal = screen.getByRole('heading', { name: /probes sent/i });
    expect(bonus.compareDocumentPosition(goal) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  /**
   * ONCE PER ACCOUNT, AND THE CARD HAS TO SAY SO. Owner instruction: *"twitter
   * takip bonusu kişiye 1 kez verilebilmeli. her sezon her sezon alamaz."*
   *
   * The server is what enforces it — the grant is keyed on the account, so the
   * tier never comes back as claimable in a new galaxy. What this covers is the
   * other half of the same instruction: a commander who reads the ordinary
   * "Taken" on a fresh world would reasonably follow the account again and wait
   * for a reply that is never going to pay. So the instructions come down, the
   * button to another site comes down, and the card says what actually happened.
   */
  it('says the bonus is spent for good once the account has taken it', async () => {
    const { wrapper: Wrapper, queries } = harness();
    queries.setQueryData(['rewards'], rewards([social('claimed')]));

    render(
      <Wrapper>
        <RewardsScreen commander="Vantage" />
      </Wrapper>,
    );

    expect(await screen.findByText(/once per account/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /claim your bonus/i })).not.toBeInTheDocument();
    // The three steps and the way out of the game are a thing to DO. Nothing is
    // left to do.
    expect(screen.queryByRole('link', { name: /JoinAstera/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/follow @JoinAstera —/i)).not.toBeInTheDocument();
  });

  /**
   * A SERVER ONE DEPLOY BEHIND SENDS NO `scope`, and silence has one safe reading.
   * The card falls back to the ordinary "Taken" rather than promising, on a payload
   * that never said so, that the reward is gone for ever.
   */
  it('falls back to the plain wording when the server does not say the scope', async () => {
    const { wrapper: Wrapper, queries } = harness();
    const { scope: _scope, ...older } = social('claimed');
    queries.setQueryData(['rewards'], rewards([older]));

    render(
      <Wrapper>
        <RewardsScreen commander="Vantage" />
      </Wrapper>,
    );

    expect(await screen.findByText(/^taken$/i)).toBeInTheDocument();
    expect(screen.queryByText(/once per account/i)).not.toBeInTheDocument();
  });

  it('offers the claim once a human has confirmed it', async () => {
    const { wrapper: Wrapper, queries, api } = harness();
    queries.setQueryData(['rewards'], rewards([social('claimable')], 1));
    const claim = vi.spyOn(api, 'claimReward').mockResolvedValue({
      granted: { alloy: 1000, crystal: 500 },
      rewards: rewards([social('claimed')], 0),
      planet: undefined,
    } as never);

    render(
      <Wrapper>
        <RewardsScreen commander="Vantage" />
      </Wrapper>,
    );

    await userEvent.setup().click(await screen.findByRole('button', { name: /claim your bonus/i }));
    expect(claim).toHaveBeenCalledWith('SOCIAL:1');
  });
});

/**
 * WHAT HAPPENS WHEN THE STORE IS ALREADY FULL — the first question a player asks
 * before pressing a button that adds resources.
 *
 * The answer is the surprising one, and the panel has to say it: NOTHING IS LOST.
 * A grant is written straight to storage with no clamp, exactly as `OPENING_BONUS`
 * is, so the whole amount lands and the store is allowed to sit above its ceiling.
 * `apps/server/test/rewards.test.ts` proves the server half; this is the half that
 * tells the player.
 */
describe('claiming into a full store', () => {
  const stock = (alloy: number, crystal: number) => ({
    planet: { alloy, crystal, alloyCap: 1000, crystalCap: 400 },
  });

  it('says nothing is lost when a claimable reward would go over the ceiling', async () => {
    const { wrapper: Wrapper, queries } = harness();
    queries.setQueryData(['planet'], stock(950, 100));
    queries.setQueryData(
      ['rewards'],
      rewards([probeChain(1, ['claimable', 'locked', 'locked'])], 1),
    );

    render(
      <Wrapper>
        <RewardsScreen commander="Vantage" />
      </Wrapper>,
    );

    expect(await screen.findByText(/nothing is lost/i)).toBeInTheDocument();
    // And it is still claimable: the note explains, it does not block.
    expect(screen.getByRole('button', { name: /^claim$/i })).toBeEnabled();
  });

  it('stays quiet when everything on offer fits', async () => {
    const { wrapper: Wrapper, queries } = harness();
    queries.setQueryData(['planet'], stock(10, 10));
    queries.setQueryData(
      ['rewards'],
      rewards([probeChain(1, ['claimable', 'locked', 'locked'])], 1),
    );

    render(
      <Wrapper>
        <RewardsScreen commander="Vantage" />
      </Wrapper>,
    );

    await screen.findByRole('button', { name: /^claim$/i });
    expect(screen.queryByText(/nothing is lost/i)).not.toBeInTheDocument();
  });

  /**
   * Measured against the LARGEST single claimable tier and never against their
   * sum: they are claimed one at a time, so warning about a total nobody will
   * press in one go would cry wolf on a store with plenty of room.
   */
  it('does not warn about a total the player cannot claim in one press', async () => {
    const { wrapper: Wrapper, queries } = harness();
    // Three tiers of 200 each would total 600 and overflow; individually they fit.
    queries.setQueryData(['planet'], stock(500, 10));
    queries.setQueryData(
      ['rewards'],
      rewards([probeChain(5, ['claimable', 'claimable', 'claimable'])], 3),
    );

    render(
      <Wrapper>
        <RewardsScreen commander="Vantage" />
      </Wrapper>,
    );

    await screen.findAllByRole('button', { name: /^claim$/i });
    expect(screen.queryByText(/nothing is lost/i)).not.toBeInTheDocument();
  });
});

/**
 * C34 (2026-11-15): THE REWARD PANEL ON THE KIT. The next ready payout is a supply pod to open;
 * every payout keeps its own claim on the kit's button; nothing of the old plate language stays.
 */
describe('the reward panel on the kit', () => {
  const oldLook = (root: Element): string[] =>
    [root, ...root.querySelectorAll('[class]')].flatMap((node) => (node.getAttribute('class') ?? '').split(/\s+/))
      .filter((name) => /(^|-)v2(-|$)/.test(name) || ['text-micro', 'text-label', 'text-caption', 'text-body', 'text-title', 'text-readout'].includes(name));

  it('wears none of the old surface language, the community bonus included', async () => {
    const { wrapper: Wrapper, queries } = harness();
    queries.setQueryData(['rewards'], rewards([social('locked'), probeChain(3, ['claimable', 'claimable', 'locked'])], 2));
    render(<Wrapper><RewardsScreen commander="Vantage" /></Wrapper>);
    const claims = await screen.findAllByRole('button', { name: /^claim$/i });
    expect(claims[0]).toHaveClass('gk-btn');
    const panel = document.querySelector('[data-v2-rewards]');
    expect(panel).toHaveClass('gk-rewards');
    expect(oldLook(panel ?? document.body)).toEqual([]);
  });

  it('opens the next ready payout as a pod, claiming that tier once', async () => {
    const { wrapper: Wrapper, queries, api } = harness();
    queries.setQueryData(['rewards'], rewards([probeChain(3, ['claimable', 'claimable', 'locked'])], 2));
    const claim = vi.spyOn(api, 'claimReward').mockResolvedValue({
      granted: { alloy: 200, crystal: 70 },
      rewards: rewards([probeChain(3, ['claimed', 'claimable', 'locked'])], 1),
      planet: planetView(),
    } as never);
    render(<Wrapper><RewardsScreen commander="Vantage" /></Wrapper>);
    const pod = await screen.findByRole('button', { name: 'Open the pod' });
    expect(pod.closest('.gk-pod')).not.toBeNull();
    await userEvent.setup().click(pod);
    await waitFor(() => { expect(claim).toHaveBeenCalledWith('PROBE:1'); });
    expect(claim).toHaveBeenCalledTimes(1);
  });

  // E5 (owner review 2026-11-16, items 13–14): the pod said only "Open the pod" — not which reward it
  // held — and a claim set every other Claim spinning as if they were all being taken.
  it('names on a card above the pod which task and reward it holds, before it opens', async () => {
    const { wrapper: Wrapper, queries } = harness();
    queries.setQueryData(['rewards'], rewards([probeChain(3, ['claimable', 'claimable', 'locked'])], 2));
    render(<Wrapper><RewardsScreen commander="Vantage" /></Wrapper>);
    const openBtn = await screen.findByRole('button', { name: 'Open the pod' });
    const caption = document.querySelector<HTMLElement>('[data-pod-reward]')!;
    expect(caption).toHaveTextContent('Task:');
    expect(caption).toHaveTextContent('Probes sent');
    expect(caption).toHaveTextContent('Reward:');
    expect(caption).toHaveTextContent('200');
    expect(caption).toHaveTextContent('70');
    expect(caption.compareDocumentPosition(openBtn) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('spins only the claim being taken; the others rest, not loading', async () => {
    const { wrapper: Wrapper, queries, api } = harness();
    queries.setQueryData(['rewards'], rewards([probeChain(3, ['claimable', 'claimable', 'locked'])], 2));
    vi.spyOn(api, 'claimReward').mockImplementation(() => new Promise(() => undefined));
    render(<Wrapper><RewardsScreen commander="Vantage" /></Wrapper>);
    const [first, second] = await screen.findAllByRole('button', { name: /^claim$/i });
    await userEvent.setup().click(first!);
    expect(first).toHaveAttribute('aria-busy', 'true');
    expect(second).not.toHaveAttribute('aria-busy');
    expect(second).toBeDisabled();
  });

  it('draws no pod when nothing is ready', async () => {
    const { wrapper: Wrapper, queries } = harness();
    queries.setQueryData(['rewards'], rewards([probeChain(0, ['locked', 'locked', 'locked'])], 0));
    render(<Wrapper><RewardsScreen commander="Vantage" /></Wrapper>);
    await screen.findByText('Probes sent');
    expect(document.querySelector('.gk-pod')).toBeNull();
  });
});
