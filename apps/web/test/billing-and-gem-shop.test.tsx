import type { ReactNode } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Api } from '../src/api/client.js';
import { ApiProvider } from '../src/api/context.js';
import { GemShopContent } from '../src/screens/GemShopContent.js';
import { TopBar } from '../src/v2/hud/TopBar.js';
import i18n from '../src/i18n/index.js';

afterEach(() => { vi.restoreAllMocks(); });

function wrap(ui: ReactNode) {
  const api = new Api({
    fetch: vi.fn(() => Promise.resolve(new Response(JSON.stringify({ enabled: false, adUnitId: null, limits: null, account: null, placements: [] }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    }))),
  });
  const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queries}>
      <ApiProvider api={api}>{ui}</ApiProvider>
    </QueryClientProvider>,
  );
}

describe('Gem shop UI and TopBar gem entry', () => {
  it('renders all 6 CoC gem packs with localized prices and calls onPurchase + onRestore', () => {
    const onPurchase = vi.fn();
    const onRestore = vi.fn();
    wrap(
      <GemShopContent
        gems={500}
        enabled
        prices={{
          'gems-80': { formatted: '₺39,99', currencyCode: 'TRY' },
          'gems-500': { formatted: '₺199,99', currencyCode: 'TRY' },
          'gems-1200': { formatted: '₺399,99', currencyCode: 'TRY' },
          'gems-2500': { formatted: '₺799,99', currencyCode: 'TRY' },
          'gems-6500': { formatted: '₺1.999,99', currencyCode: 'TRY' },
          'gems-14000': { formatted: '₺3.999,99', currencyCode: 'TRY' },
        }}
        onPurchase={onPurchase}
        onRestore={onRestore}
      />,
    );

    expect(screen.getByText(/₺199,99/)).toBeInTheDocument();
    expect(screen.getByText(/₺3\.999,99/)).toBeInTheDocument();
    const buy500 = screen.getByRole('button', { name: /500.*₺199,99/i });
    fireEvent.click(buy500);
    expect(onPurchase).toHaveBeenCalledWith('gems-500');

    const restore = screen.getByRole('button', { name: i18n.t('skins.restorePurchases') });
    fireEvent.click(restore);
    expect(onRestore).toHaveBeenCalledTimes(1);
  });

  it('shows a clear debt notice when gems are negative after a refund', () => {
    wrap(<GemShopContent gems={-400} enabled prices={{}} onPurchase={vi.fn()} />);
    expect(screen.getByRole('alert')).toHaveTextContent(/-400|400/);
  });

  it('opens the gem store when pressing the gem counter in TopBar', () => {
    const onGems = vi.fn();
    render(
      <TopBar
        stock={{
          alloy: { value: 100, cap: 1000 },
          crystal: { value: 100, cap: 1000 },
          deuterium: { value: 0, cap: 0 },
        }}
        gems={250}
        commander={{ initials: 'YK', name: 'Commander' }}
        onResource={vi.fn()}
        onGems={onGems}
        onCommander={vi.fn()}
      />,
    );
    const gemBtn = screen.getByRole('button', { name: /250/ });
    fireEvent.click(gemBtn);
    expect(onGems).toHaveBeenCalledTimes(1);
  });
});
