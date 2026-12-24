import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '../src/i18n/index.js';
import { CosmeticPreview } from '../src/screens/CosmeticPreview.js';
import { SkinPreview } from '../src/screens/SkinPreview.js';

/** What the live stage asks of its canvas, its thumb controls and its flag. */
const asked = vi.hoisted(() => ({ canvas: [] as Record<string, unknown>[], controls: [] as Record<string, unknown>[] }));
vi.mock('@react-three/fiber', () => ({ Canvas: ({ children, ...props }: { children: ReactNode }) => { asked.canvas.push(props); return <div>{children}</div>; }, useFrame: vi.fn(),
  useThree: (pick: (state: unknown) => unknown) => pick({ camera: { position: { setLength: vi.fn() } } }) }));
vi.mock('@react-three/drei', () => ({ Bounds: ({ children }: { children: ReactNode }) => <div>{children}</div>, Html: () => null, useGLTF: vi.fn(),
  OrbitControls: (props: Record<string, unknown>) => { asked.controls.push(props); return null; } }));
vi.mock('../src/galaxy/CosmeticEffects.jsx', () => ({ CosmeticEngine: () => null, CosmeticRing: () => null,
  CosmeticFlag: ({ pole }: { pole?: boolean }) => <div data-testid="flag">{String(pole)}</div> }));
vi.mock('../src/galaxy/PlanetSkinModel.jsx', () => ({ PlanetSkinModel: () => null, previewSkinNode: vi.fn() }));

afterEach(() => { asked.canvas.length = 0; asked.controls.length = 0; });

describe('the live look on its stage (owner 2026-12-24)', () => {
  it('keeps the zoom a thumb gave it: a page that moves under it does not measure the stage again', () => {
    render(<CosmeticPreview id="flag-kraken" />);
    render(<SkinPreview skinId="planet-lava" status="NORMAL" />);
    expect(asked.canvas).toHaveLength(2);
    // `offsetSize`: its own size, not the smaller one the entrance is scaling it through.
    for (const props of asked.canvas) expect(props.resize).toMatchObject({ scroll: false, offsetSize: true });
  });

  it('shows a clan flag as its cloth alone, facing the reader', () => {
    render(<CosmeticPreview id="flag-kraken" />);
    expect(screen.getByTestId('flag')).toHaveTextContent('false');
    expect(asked.controls[0]?.autoRotate).toBe(false);
  });
});
