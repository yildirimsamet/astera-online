import { beforeAll, describe, expect, it } from 'vitest';
import { COMMANDER_HULLS } from '@astera/rules/base2d';
import i18n from '../src/i18n/index.js';
import { LANGUAGES } from '../src/i18n/languages.js';

/** THE COMMANDER SHIPS' NAMES (owner 2026-12-30): each language has its own; the Turkish ones are read in Turkish alone. */
const TURKISH = /ak[ıi]nc[ıi]|\bhisar|k[ıi]lavuz|アキンジ|ヒサル|クラヴズ/i;
const ABROAD = LANGUAGES.filter((l) => l !== 'tr');
beforeAll(async () => { for (const l of LANGUAGES) await i18n.changeLanguage(l); await i18n.changeLanguage('en'); });

const texts = (node: unknown, path: string): [string, string][] =>
  typeof node === 'string' ? [[path, node]]
    : typeof node === 'object' && node !== null ? Object.entries(node).flatMap(([key, inner]) => texts(inner, path === '' ? key : `${path}.${key}`)) : [];
const said = (language: string): [string, string][] => texts(i18n.getDataByLanguage(language), '');

describe('the Commander Ships\' names', () => {
  it.each(ABROAD)('no Turkish name is read in %s', (language) => {
    expect(said(language).length).toBeGreaterThan(1_000);
    expect(said(language).filter(([, text]) => TURKISH.test(text))).toEqual([]);
  });

  it.each(LANGUAGES)('no Commander Ship shares its name with a ship of the fleet in %s', (language) => {
    const t = i18n.getFixedT(language);
    const fleet = said(language).filter(([path]) => /\bbase2\.ships\.[A-Z]+$/.test(path)).map(([, name]) => name.toLocaleLowerCase(language));
    expect(fleet.length).toBeGreaterThan(10);
    for (const hull of COMMANDER_HULLS) expect(fleet).not.toContain(t(`base2.commander.hulls.${hull}.name`).toLocaleLowerCase(language));
  });

  it('the duel\'s line takes each name\'s own gender and case', () => {
    const duel = (language: string, way: 'wins' | 'loses') => COMMANDER_HULLS.map((hull) => i18n.getFixedT(language)(`base2.commander.duel.${way}.${hull}`));
    const order = (akinci: string, hisar: string, kilavuz: string) => COMMANDER_HULLS.map((hull) => ({ AKINCI: akinci, HISAR: hisar, KILAVUZ: kilavuz })[hull]);
    expect(duel('de', 'wins')).toEqual(order('Dein Raider schlägt es', 'Deine Zitadelle schlägt es', 'Dein Lotse schlägt es'));
    expect(duel('de', 'loses')).toEqual(order('Schlägt deinen Raider', 'Schlägt deine Zitadelle', 'Schlägt deinen Lotsen'));
    expect(duel('fr', 'wins')).toEqual(order('Ton Raider le bat', 'Ta Citadelle le bat', 'Ton Éclaireur le bat'));
    expect(duel('fr', 'loses')).toEqual(order('Bat ton Raider', 'Bat ta Citadelle', 'Bat ton Éclaireur'));
    expect(duel('es', 'loses')).toEqual(order('Vence a tu Incursor', 'Vence a tu Ciudadela', 'Vence a tu Guía'));
    expect(duel('ja', 'wins')).toEqual(order('あなたのレイダーが有利', 'あなたのシタデルが有利', 'あなたのパスファインダーが有利'));
  });
});
