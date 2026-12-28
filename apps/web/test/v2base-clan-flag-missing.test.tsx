import { createRef } from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import * as THREE from 'three';
import { afterEach, expect, it, vi } from 'vitest';

/** Owner 2026-12-27: the flag is a picture off the network now. Without it the battle goes on, with no cloth on the pole. */
vi.mock('../src/galaxy/CosmeticEffects.js', () => ({ CosmeticFlag: () => { throw new Error('Could not load flag-tiger.svg'); } }));
const { ClanFlag } = await import('../src/v2base/ClanFlag.js');
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it('a flag whose picture cannot be loaded does not take the battle down', () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  render(<><p>battle</p><ClanFlag id="flag-tiger" sky={new THREE.Texture()} group={createRef()} /></>);
  expect(screen.getByText('battle')).toBeInTheDocument();
});
