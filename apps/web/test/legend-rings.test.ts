// @vitest-environment node
import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { LEGEND_RING_IDS, type LegendRingWorld } from '@astera/rules';
import { handsAt, TRAIN } from '../src/galaxy/legendRings/chronos.js';
import { LEGEND_RINGS, legendRingOf, type RingPart } from '../src/galaxy/legendRings/legendRingLooks.js';
import { WHALES } from '../src/galaxy/legendRings/whales.js';
import { greyUnseenMaterial } from '../src/galaxy/unseenWorld.js';

const RINGS = LEGEND_RING_IDS.map(id => id.replace('ring-', '') as LegendRingWorld);
const file = (url: string): string => resolve(process.cwd(), 'public', url.slice(1).replace(/\?.*$/, ''));
const models = new Map<string, THREE.Object3D>();
const partsOf = (ring: LegendRingWorld): readonly RingPart[] => {
  const look = LEGEND_RINGS[ring];
  return look.build(look.pictures.map(() => new THREE.Texture()), look.models.map(url => models.get(url)!));
};
const triangles = (geometry: THREE.BufferGeometry): number => (geometry.index?.count ?? geometry.getAttribute('position').count) / 3;
const sum = (parts: readonly RingPart[], tier: 'full' | 'low'): number => parts.reduce((all, part) => all + triangles(part.shape[tier]), 0);

beforeAll(async () => {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  for (const ring of RINGS) for (const url of LEGEND_RINGS[ring].models) {
    const bytes = readFileSync(file(url));
    models.set(url, (await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '')).scene);
  }
});

describe('legendary rings', () => {
  it('draws every legendary ring on sale, and leaves the other rings to their light', () => {
    expect(Object.keys(LEGEND_RINGS).sort()).toEqual([...RINGS].sort());
    for (const id of LEGEND_RING_IDS) expect(legendRingOf(id), id).toBe(LEGEND_RINGS[id.replace('ring-', '') as LegendRingWorld]);
    for (const id of ['ring-aurora', 'ring-envoy', 'planet-horizon', 'constructor', undefined]) expect(legendRingOf(id), String(id)).toBeNull();
  });

  it('serves its pictures and bodies inside a phone budget', () => {
    let total = 0;
    for (const ring of RINGS) for (const url of [...LEGEND_RINGS[ring].pictures, ...LEGEND_RINGS[ring].models]) {
      expect(existsSync(file(url)), url).toBe(true);
      expect(readFileSync(file(url)).toString('ascii', ...(url.includes('.glb') ? [0, 4] as const : [8, 12] as const)), url).toBe(url.includes('.glb') ? 'glTF' : 'WEBP');
      expect(statSync(file(url)).size, url).toBeLessThan(600 * 1024);
      total += statSync(file(url)).size;
    }
    expect(total).toBeLessThan(1.2 * 1024 * 1024);
  });

  it.each(RINGS)('keeps the %s ring light, near and far', (ring) => {
    const parts = partsOf(ring);
    expect(sum(parts, 'full')).toBeLessThanOrEqual(36_000);
    expect(sum(parts, 'low')).toBeLessThanOrEqual(9_000);
    expect(sum(parts, 'low')).toBeLessThan(sum(parts, 'full') / 2);
    for (const part of parts) for (const tier of ['full', 'low'] as const) for (const [name, attribute] of Object.entries(part.shape[tier].attributes)) {
      expect((attribute.array as Float32Array).every(Number.isFinite), `${part.name} ${tier} ${name}`).toBe(true);
    }
  });

  it('stays between its world and the moons', () => {
    // Moons go round from 2.45 radii.
    for (const ring of RINGS) {
      expect(LEGEND_RINGS[ring].reach, ring).toBeGreaterThan(1.5);
      expect(LEGEND_RINGS[ring].reach, ring).toBeLessThan(2.2);
      for (const part of partsOf(ring)) expect(part.shape.full.boundingSphere?.radius, `${ring} ${part.name}`).toBeGreaterThanOrEqual(LEGEND_RINGS[ring].reach);
    }
  });

  it('builds a shape once and shares it, but gives each ring its own material to grey', () => {
    for (const ring of RINGS) {
      const one = partsOf(ring), two = partsOf(ring);
      one.forEach((part, i) => {
        expect(two[i]?.shape.full, `${ring} ${part.name}`).toBe(part.shape.full);
        expect(two[i]?.shape.low, `${ring} ${part.name}`).toBe(part.shape.low);
        expect(two[i]?.material, `${ring} ${part.name}`).not.toBe(part.material);
      });
      for (const { material, name } of two) {
        const shader = { uniforms: {}, vertexShader: '', fragmentShader: material.fragmentShader };
        greyUnseenMaterial(material);
        material.onBeforeCompile(shader as never, null as never);
        expect(shader.fragmentShader, `${ring} ${name}`).toContain('unseenLuma');
      }
    }
  });
});

describe('a ring seen from afar', () => {
  // The same fault as the capital's (`legend-worlds.test.ts`): a dragon's scale a tenth of a pixel wide shone like a sun.
  it.each(RINGS)('never reads the %s ring outside its own triangles', (ring) => {
    for (const { name, material } of partsOf(ring)) for (const shader of [material.vertexShader, material.fragmentShader]) {
      expect(shader.match(/\bvarying\b/g)?.length, name).toBeGreaterThan(0);
      expect(shader, name).not.toMatch(/(?<!centroid )\bvarying\b/);
    }
  });
});

describe('the clock', () => {
  it('shows the time it is given, as shares of a turn', () => {
    const at = (hour: number, minute: number, second: number) => handsAt(new Date(2026, 0, 1, hour, minute, second, 500));
    expect(at(3, 0, 0)[0]).toBeCloseTo(3 / 12, 3);
    expect(at(18, 30, 0)[0]).toBeCloseTo(6.5 / 12, 3);
    expect(at(18, 30, 0)[1]).toBeCloseTo(30 / 60, 3);
    expect(at(18, 30, 45)[2]).toBeCloseTo(45 / 60, 3);
  });
  it('steps its second hand like a real one: it stands, then jumps', () => {
    const second = (ms: number) => handsAt(new Date(2026, 0, 1, 10, 8, 20, ms))[2] * 60;
    expect(second(0)).toBeCloseTo(19);
    expect(second(80)).toBeCloseTo(19.5);
    expect(second(200)).toBeCloseTo(20);
    expect(second(900)).toBeCloseTo(20);
  });
  it('is a train that can turn: every pinion fits between the two wheels, tooth for gap', () => {
    expect(TRAIN.outer - TRAIN.inner).toBe(TRAIN.pinion * 2);
    expect(Number.isInteger((TRAIN.inner + TRAIN.outer) / TRAIN.pinions)).toBe(true);
  });
});

describe('the whales', () => {
  const TURN = Math.PI * 2, apart = (a: number, b: number) => { const d = Math.abs(a - b) % TURN; return Math.min(d, TURN - d); };
  it('swim two in line and one alone, straight across the world from them (owner 2026-12-25)', () => {
    const [first, second, alone] = WHALES;
    expect(apart(first.start, second.start)).toBeGreaterThan((first.size + second.size) / first.lane * 1.1);
    expect(apart(first.start, second.start)).toBeLessThan(1.1);
    expect(Math.abs(first.lane - second.lane)).toBeLessThan(0.08);
    expect(apart((first.start + second.start) / 2, alone.start)).toBeCloseTo(Math.PI, 2);
  });
  it('keep those places for ever: all go at one pace', () => {
    const { material } = partsOf('whales').find(part => part.name === 'whales')!;
    expect(/float gone\(vec4 whale\) \{ return ([^;]+);/.exec(material.vertexShader)?.[1]).toMatch(/^uTime \* [\d.]+ \+ whale\.x$/);
  });
});

describe('the cherry wreath', () => {
  it('leans further in the wind but never beats faster: a beat scaled by the gust speeds up for as long as the page is open', () => {
    const [{ material }] = partsOf('sakura') as [RingPart];
    expect(material.vertexShader).not.toMatch(/uTime \* \([^)]*\bg\b/);
  });
});

describe('Trophy Road exclusive 3D Admiral Halo (ring-admiral)', () => {
  it('meets every LegendRing geometry, bounds, greyscale, and centroid varying invariant', () => {
    const admiral = legendRingOf('ring-admiral');
    expect(admiral).not.toBeNull();
    const parts = admiral!.build([], []);
    expect(sum(parts, 'full')).toBeLessThanOrEqual(36_000);
    expect(sum(parts, 'low')).toBeLessThanOrEqual(9_000);
    expect(sum(parts, 'low')).toBeLessThan(sum(parts, 'full') / 2);
    expect(admiral!.reach).toBeGreaterThan(1.5);
    expect(admiral!.reach).toBeLessThan(2.2);
    for (const part of parts) {
      expect(part.shape.full.boundingSphere?.radius).toBeGreaterThanOrEqual(admiral!.reach);
      for (const tier of ['full', 'low'] as const) {
        for (const [name, attr] of Object.entries(part.shape[tier].attributes)) {
          expect((attr.array as Float32Array).every(Number.isFinite), `${tier} ${name}`).toBe(true);
        }
      }
      for (const shader of [part.material.vertexShader, part.material.fragmentShader]) {
        expect(shader.match(/\bvarying\b/g)?.length).toBeGreaterThan(0);
        expect(shader).not.toMatch(/(?<!centroid )\bvarying\b/);
      }
      const compiled = { uniforms: {}, vertexShader: '', fragmentShader: part.material.fragmentShader };
      greyUnseenMaterial(part.material);
      part.material.onBeforeCompile(compiled as never, null as never);
      expect(compiled.fragmentShader).toContain('unseenLuma');
    }
  });
});
