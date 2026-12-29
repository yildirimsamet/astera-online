import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { PLANET_SKIN_IDS } from '@astera/rules';
import { planetSkinVisual, partitionPlanetSkins } from '../src/ui/planetSkins.js';
import { SKIN_COLLECTIONS } from '../src/ui/skinCatalog.js';
import { LEGEND_LOOKS, LEGEND_WORLD_IDS, type LegendPart, type LegendWorldId } from '../src/galaxy/legend/legendLooks.js';
import { aimAt, CRITICAL_AIM, FURTHEST_TURN, lightPath, WIDEST_AIM } from '../src/galaxy/legend/horizonLight.js';
import { cageCells } from '../src/galaxy/legend/heliosCage.js';
import { FACES, stoneFaces, stoneGeometry } from '../src/galaxy/legend/prismStone.js';
import { SCAR_SLOT } from '../src/galaxy/legend/legendShader.js';
import { DISTRICTS, districtMiddle } from '../src/galaxy/legend/sovereignCity.js';
import { addPlanetImpact } from '../src/galaxy/planetImpactMaterial.js';
import { greyUnseenMaterial } from '../src/galaxy/unseenWorld.js';
import { planetGlowColor } from '../src/galaxy/PlanetField.js';

const partsOf = (id: LegendWorldId): readonly LegendPart[] => LEGEND_LOOKS[id].build(LEGEND_LOOKS[id].pictures.map(() => new THREE.Texture()));
const triangles = (geometry: THREE.BufferGeometry): number => (geometry.index?.count ?? geometry.getAttribute('position').count) / 3;

describe('legendary worlds', () => {
  it('draws every legendary product, and only those, as a living world', () => {
    expect(SKIN_COLLECTIONS.legendary.ids.map(id => id.replace('planet-', '')).sort()).toEqual([...LEGEND_WORLD_IDS].sort());
    for (const id of PLANET_SKIN_IDS) {
      const visual = planetSkinVisual(id);
      const legendary = SKIN_COLLECTIONS.legendary.ids.some(legend => legend === id);
      expect(visual?.finish.kind === 'LIVING', id).toBe(legendary);
      expect(visual?.modelUrl === null, id).toBe(legendary);
    }
    expect(planetSkinVisual('planet-horizon', 'RECOVERY_SHIELD')?.finish).toEqual({ kind: 'LIVING', world: 'horizon', damaged: true });
  });

  it('puts a legendary world in the 3D groups, never on the picture path', () => {
    const groups = partitionPlanetSkins([{ id: 'a', skin: { id: 'planet-prism', status: 'NORMAL' as const } }]);
    expect(groups.png).toEqual([]);
    expect(groups.models.map(group => group.skinId)).toEqual(['planet-prism']);
  });

  it('serves every painted picture inside a phone budget', () => {
    let total = 0;
    for (const id of LEGEND_WORLD_IDS) for (const url of LEGEND_LOOKS[id].pictures) {
      const path = resolve(process.cwd(), 'public', url.slice(1).replace(/\?.*$/, ''));
      expect(existsSync(path), url).toBe(true);
      expect(readFileSync(path).toString('ascii', 8, 12), url).toBe('WEBP');
      expect(statSync(path).size, url).toBeLessThan(600 * 1024);
      total += statSync(path).size;
    }
    expect(total).toBeLessThan(2.4 * 1024 * 1024);
  });

  it('keeps every world light: a full one like a detailed ship, a small one like a default world', () => {
    for (const id of LEGEND_WORLD_IDS) {
      const parts = partsOf(id);
      const full = parts.reduce((sum, part) => sum + triangles(part.full), 0), low = parts.reduce((sum, part) => sum + triangles(part.low), 0);
      expect(full, id).toBeLessThanOrEqual(36_000);
      expect(low, id).toBeLessThanOrEqual(9_000);
      for (const part of parts) for (const geometry of [part.full, part.low]) {
        const places = geometry.getAttribute('position').array;
        expect(places.every(Number.isFinite), `${id} ${part.name}`).toBe(true);
      }
    }
  });

  it('builds a shape once and shares it, but gives each group its own material to grey or scar', () => {
    for (const id of LEGEND_WORLD_IDS) {
      const one = partsOf(id), two = partsOf(id);
      one.forEach((part, i) => {
        expect(two[i]?.full, `${id} ${part.name}`).toBe(part.full);
        expect(two[i]?.low, `${id} ${part.name}`).toBe(part.low);
        expect(two[i]?.material, `${id} ${part.name}`).not.toBe(part.material);
      });
    }
  });

  // Owner report 2026-12-29: a capital seen from afar blew up into a white sun. A streak thinner than a pixel was read outside
  // its own triangle (multisampling), so `pow(vUv.x, 8.)` ran into the thousands and the bloom spread it over the screen.
  it('never reads a shape outside its own triangle, however small it is drawn', () => {
    for (const id of LEGEND_WORLD_IDS) for (const { name, material } of partsOf(id)) if (material instanceof THREE.ShaderMaterial) {
      for (const shader of [material.vertexShader, material.fragmentShader]) {
        expect(shader.match(/\bvarying\b/g)?.length, `${id} ${name}`).toBeGreaterThan(0);
        expect(shader, `${id} ${name}`).not.toMatch(/(?<!centroid )\bvarying\b/);
      }
    }
  });

  it('turns grey outside live sight and carries the scars of a strike', () => {
    for (const id of LEGEND_WORLD_IDS) for (const part of partsOf(id)) {
      const source = part.material instanceof THREE.ShaderMaterial ? part.material.fragmentShader : null;
      if (source === null) continue;
      const shader = { uniforms: {}, vertexShader: '', fragmentShader: source };
      greyUnseenMaterial(part.material);
      part.material.onBeforeCompile(shader as never, null as never);
      expect(shader.fragmentShader, `${id} ${part.name}`).toContain('unseenLuma');
    }
    // jsdom has no 2D canvas; what the mask looks like is not this test's business.
    const pen = { fillRect: vi.fn(), scale: vi.fn(), stroke: vi.fn() };
    vi.stubGlobal('Path2D', class { moveTo(): void { /* drawn nowhere */ } lineTo(): void { /* drawn nowhere */ } });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(pen as unknown as null);
    for (const id of LEGEND_WORLD_IDS) {
      const scarred = partsOf(id).filter(part => {
        addPlanetImpact(part.material, 3, { value: 0 });
        return part.material instanceof THREE.ShaderMaterial && part.material.fragmentShader.includes('impactGlow') && 'uPlanetImpactMask' in part.material.uniforms;
      });
      expect(scarred.length, id).toBeGreaterThan(0);
    }
  });

  it('draws a limb of air only round the two that are balls the size of their world', () => {
    const lit = LEGEND_WORLD_IDS.filter(world => new THREE.Color(planetGlowColor('any', `planet-${world}`)).getHex() !== 0);
    expect(lit).toEqual(['tempest', 'sovereign']);
  });

  it('cracks the shell of the watching eye in a strike, never the eye', () => {
    const cracked = (name: string) => { const part = partsOf('voideye').find(each => each.name === name); return part?.material instanceof THREE.ShaderMaterial && part.material.fragmentShader.includes(SCAR_SLOT); };
    expect(cracked('shell')).toBe(true);
    expect(cracked('eye')).toBe(false);
  });
});

describe('light round the black hole', () => {
  it('spreads its columns from a dead-centre ray to the widest one, crowding at the shadow', () => {
    expect(aimAt(0)).toBeCloseTo(0);
    expect(aimAt(0.5)).toBeCloseTo(CRITICAL_AIM);
    expect(aimAt(1)).toBeCloseTo(WIDEST_AIM);
  });
  it('swallows a ray aimed inside the shadow and lets one outside it leave', () => {
    const inside = lightPath(CRITICAL_AIM * 0.9, 128), outside = lightPath(CRITICAL_AIM * 1.2, 128);
    expect(inside[127]).toBe(1);
    expect(outside[127]).toBe(0);
    expect(Math.max(...outside)).toBeLessThan(1);
  });
  it('bends a wide ray by the angle Einstein gives: 2 horizon radii over the aim', () => {
    const rows = 4096, aim = 10;
    const left = lightPath(aim, rows).findIndex((u, row) => row > 0 && u === 0);
    // To second order: 2/b + 15π/16/b².
    expect(left / (rows - 1) * FURTHEST_TURN - Math.PI).toBeCloseTo(2 / aim + 15 * Math.PI / 16 / aim ** 2, 1);
  });
});

describe('the shapes', () => {
  it('closes the cage of hexagons with exactly twelve pentagons', () => {
    const cells = cageCells(3);
    expect(cells.filter(cell => cell.corners.length === 5)).toHaveLength(12);
    expect(cells.every(cell => cell.corners.length === 5 || cell.corners.length === 6)).toBe(true);
  });
  it('hands the shader the very faces the diamond is cut with, and none of them caves in', () => {
    const faces = stoneFaces();
    expect(faces).toHaveLength(FACES);
    expect(triangles(stoneGeometry())).toBe(FACES * 3);
    // Light is followed inside by asking which face comes first: the middle must be behind all of them.
    expect(faces.every(face => face.w > 0.8)).toBe(true);
  });
  it('stands the towers where the painted districts are', () => {
    const painter = readFileSync(resolve(process.cwd(), '../../tools/legend-worlds/sovereign.glsl'), 'utf8');
    expect(painter).toContain(`const int DISTRICTS = ${String(DISTRICTS)};`);
    expect(painter).toContain('(k + .5 + .38 * sin(k * 1.7)) / float(DISTRICTS) * 2., a = k * 2.399963 + .16 * sin(k * 2.3)');
    const i = 37, y = 1 - (i + 0.5 + 0.38 * Math.sin(i * 1.7)) / DISTRICTS * 2;
    expect(districtMiddle(i).y).toBeCloseTo(y);
    expect(districtMiddle(i).length()).toBeCloseTo(1);
  });
});
