import { cleanup, render, screen } from '@testing-library/react';
import { Object3D, OrthographicCamera, Vector3, type Camera } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import i18n from '../src/i18n/index.js';

type Place = (el: Object3D, camera: Camera, size: { width: number; height: number }) => number[];
const html = vi.hoisted((): { props: { position?: [number, number, number]; calculatePosition?: unknown } } => ({ props: {} }));
vi.mock('@react-three/drei', () => ({ Html: (props: typeof html.props) => { html.props = props; return null; } }));
const { NameTagBadge, NameTagMark } = await import('../src/v2base/NameTagMark.js');

afterEach(cleanup);

/** Owner 2026-12-09 S1 (CoC: "Ordu Kampı (217/220)" over "7. Seviye"): the name, the count beside it, the level under. */
describe('the name tag over a chosen building', () => {
  it('draws the name with its count beside it and the level under it', async () => {
    await i18n.changeLanguage('tr');
    render(<NameTagBadge name="Filo Hangarı" tag={{ level: 3, count: { used: 55, cap: 90 } }} />);
    expect(screen.getByText('Filo Hangarı (55/90)')).toBeInTheDocument();
    expect(screen.getByText('3. Seviye')).toBeInTheDocument();
    await i18n.changeLanguage('en');
  });
  it('draws only the name for a rock', () => {
    const { container } = render(<NameTagBadge name="Rock" tag={{ level: null, count: null }} />);
    expect(container.textContent).toBe('Rock');
  });

  /** Owner 2026-12-27: kept inside the screen's edges, it slid along with the screen after its building had left it. */
  it('stands over its building wherever that is, past the edge of the screen too', () => {
    const item = { kind: 'BUILDING' as const, id: 'fh', type: 'FLEET_HANGAR' as const, level: 1, x: 0, y: 0, w: 4, h: 3, wx: 14, wz: 0 };
    render(<NameTagMark item={item as unknown as Parameters<typeof NameTagMark>[0]['item']} name="Fleet Hangar" tag={{ level: 1, count: null }} />);
    const [x, y, z] = html.props.position!;
    expect([x, z]).toEqual([14, 0]);
    const roof = new Object3D();
    roof.position.set(x, y, z);
    roof.updateMatrixWorld();
    const camera = new OrthographicCamera(-5, 5, 5, -5, 0.1, 100);
    camera.position.set(0, 0, 50);
    camera.updateMatrixWorld();
    const plain: Place = (el, cam, size) => {
      const v = new Vector3().setFromMatrixPosition(el.matrixWorld).project(cam);
      return [(v.x + 1) * size.width / 2, (1 - v.y) * size.height / 2];
    };
    // Without a placing of its own the tag takes the scene's: the roof's own point.
    const place = (html.props.calculatePosition as Place | undefined) ?? plain;
    expect(place(roof, camera, { width: 350, height: 812 })[0]).toBeGreaterThan(350 + 100);
  });
});
