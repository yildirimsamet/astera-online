import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const page = (name: string) => readFileSync(resolve(process.cwd(), 'public', `${name}.html`), 'utf8');
const paragraph = (name: string) => /<(p|li) data-invites>([\s\S]*?)<\/\1>/u.exec(page(name))?.[2] ?? '';

/** Owner 2026-12-23: the pages say what an invite keeps; how an invite is judged stays unsaid. */
describe('what the policy pages say about invites', () => {
  it.each(['privacy', 'gizlilik-politikasi', 'kvkk-aydinlatma-metni'])('%s names what is kept, why and for how long', (name) => {
    expect(paragraph(name)).toMatch(/invite|davet/iu);
    expect(paragraph(name)).toMatch(/90 (days|gün)/u);
    // Kept of everyone who plays, not only of those who use an invite.
    expect(paragraph(name)).toMatch(/every account|her hesab/u);
  });
  it.each(['cookies', 'cerez-politikasi'])('%s names what stays in the browser', (name) => {
    expect(paragraph(name)).toMatch(/astera:invite/u);
    expect(paragraph(name)).toMatch(/astera:seal/u);
    expect(paragraph(name)).toMatch(/signed in|giriş yaptığınızda/u);
  });
  it.each(['account-deletion', 'hesap-silme'])('%s names what outlives the account', (name) => {
    expect(paragraph(name)).toMatch(/one-way|tek yönlü/u);
  });
  it.each(['terms', 'kullanim-kosullari'])('%s says a reward is given once, and not for false accounts', (name) => {
    expect(paragraph(name)).toMatch(/once|bir kez/u);
  });
  it('never says how an invite is judged', () => {
    for (const name of ['privacy', 'gizlilik-politikasi', 'kvkk-aydinlatma-metni', 'cookies', 'cerez-politikasi', 'account-deletion', 'hesap-silme', 'terms', 'kullanim-kosullari']) {
      expect(paragraph(name), name).not.toBe('');
      expect(paragraph(name), name).not.toMatch(/same (IP|device|network)|aynı (IP|cihaz|ağ)|three (different )?days|3 (farklı )?gün|disposable|geçici e-posta/iu);
    }
  });
});

/** Owner 2026-12-25: a battle shared on X for the weekly gems. */
describe('what the policy pages say about a shared battle', () => {
  const about = (name: string) => /<p data-battle-share>([\s\S]*?)<\/p>/u.exec(page(name))?.[1] ?? '';
  it.each(['privacy', 'gizlilik-politikasi', 'kvkk-aydinlatma-metni'])('%s names what is kept of the post and who is asked about it', (name) => {
    expect(about(name)).toMatch(/link|bağlantı/u);
    expect(about(name)).toMatch(/X (user|kullanıcı)/u);
    expect(about(name)).toMatch(/clipboard|pano/iu);
  });
  it.each(['terms', 'kullanim-kosullari'])('%s says when the reward is given', (name) => { expect(about(name)).toMatch(/24 (hours|saat)/u); });
  it.each(['cookies', 'cerez-politikasi'])('%s names what stays on the device', (name) => { expect(about(name)).toMatch(/astera:share:sent/u); expect(about(name)).toMatch(/seven days|yedi gün/u); });
});
