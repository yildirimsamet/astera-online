import type { Language } from '../../i18n/languages.js';

/**
 * WHAT A COMMANDER SAYS WITH THEIR BATTLE (owner 2026-12-25): ten posts a language, written as a player would write them and
 * not translated from one another. One is taken by chance, so a day's posts do not read as one machine's. Every line holds
 * for any field that was won; `{ships}` are the player's own on it, for a fleet of two or more, and a line with `{percent}` is
 * kept for a base that fell.
 */
export const MESSAGES: Readonly<Record<Language, readonly string[]>> = {
  tr: [
    '{ships} gemiyle girdim, meydanda tek rakip gemi bırakmadım.',
    'Bu savaşı üç kere izledim, bir kere daha izleyeceğim.',
    'Dizilişi doğru kurunca böyle oluyor.',
    'Üsteki yıkım: %{percent}. Fena değil.',
    'Millet dizi izliyor, ben filo yönetiyorum.',
    'Karşı taraf sağlam dizilmişti, yetmedi.',
    'Şu patlamalara bakın, bunu telefonda oynuyorum.',
    'Benim filo bu işi biliyor 🚀',
    'Meydan temiz. Rövanş isteyen var mı?',
    'Filonu kur, karşıma çık. Bekliyorum.',
  ],
  en: [
    'Went in with {ships} ships. Nothing of theirs was left on the field.',
    'I have watched this battle three times and I am not done.',
    'Got the formation right for once, and this happened.',
    'Base destruction: {percent}%. I will take it.',
    'Everyone else is watching a series. I am running a fleet.',
    'They had a solid line-up. It was not enough.',
    'Yes, this is my phone. Look at those explosions.',
    'My fleet understood the assignment 🚀',
    'Field cleared. Anyone up for a rematch?',
    'Build a fleet and come find me. I will be waiting.',
  ],
  fr: [
    '{ships} vaisseaux engagés, plus un seul ennemi sur le terrain.',
    'J’ai regardé cette bataille trois fois et je vais la relancer.',
    'Pour une fois, j’avais la bonne formation. Voilà le résultat.',
    'Base détruite à {percent} %. Ça me va.',
    'D’autres regardent des séries, moi je commande une flotte.',
    'En face, c’était bien placé. Ça n’a pas suffi.',
    'Et oui, ça tourne sur mon téléphone. Regardez ces explosions.',
    'Ma flotte était en forme aujourd’hui 🚀',
    'Terrain dégagé. Quelqu’un veut sa revanche ?',
    'Monte ta flotte et viens me trouver. Je t’attends.',
  ],
  de: [
    'Mit {ships} Schiffen rein, vom Gegner blieb auf dem Feld nichts übrig.',
    'Die Schlacht habe ich jetzt dreimal angeschaut. Reicht noch nicht.',
    'Einmal die richtige Formation gewählt, und dann das hier.',
    'Zerstörung der Basis: {percent} %. Nehme ich.',
    'Andere schauen Serien, ich führe eine Flotte.',
    'Der Gegner stand gut. Hat nicht gereicht.',
    'Das läuft übrigens auf meinem Handy. Schaut euch die Explosionen an.',
    'Meine Flotte hatte heute richtig Lust 🚀',
    'Feld geräumt. Will jemand eine Revanche?',
    'Stell dir eine Flotte zusammen und komm vorbei. Ich warte.',
  ],
  es: [
    'Entré con {ships} naves y no dejé ni una enemiga en el campo.',
    'He visto esta batalla tres veces y voy a por la cuarta.',
    'Por una vez acerté con la formación, y pasó esto.',
    'Destrucción de la base: {percent} %. Me vale.',
    'Unos ven series, yo dirijo una flota.',
    'Venían bien colocados. No les bastó.',
    'Y esto lo juego en el móvil. Mirad qué explosiones.',
    'Mi flota venía hoy con ganas 🚀',
    'Campo despejado. ¿Alguien quiere la revancha?',
    'Monta tu flota y ven a buscarme. Aquí te espero.',
  ],
  ja: [
    '{ships}隻で突入。敵艦は一隻も残らなかった。',
    'この戦闘、もう3回見た。まだ見る。',
    '編成がハマるとこうなる。',
    '基地の破壊率{percent}%。上出来。',
    'みんながドラマを見ている間に、艦隊を動かしてた。',
    '相手の布陣も固かった。でも勝った。',
    'これ、スマホで遊んでます。爆発がすごい。',
    'うちの艦隊、今日は絶好調🚀',
    '戦場を制圧。リベンジ待ってます。',
    '艦隊を組んで挑んできて。待ってる。',
  ],
};

/**
 * The whole post: one of the ten (`roll`, 0–1), the commander's link, the game's own name on X. `last` is not said again.
 * The space after the name closes it: X lays its list of accounts over the film while one is being written.
 */
export function postFor(language: Language, battle: { ships: number; percent: number }, link: string, roll: number, last?: string): string {
  const posts = MESSAGES[language].filter((m) => (battle.percent > 0 || !m.includes('{percent}')) && (battle.ships > 1 || !m.includes('{ships}')))
    .map((m) => `${m.replace('{ships}', String(battle.ships)).replace('{percent}', String(battle.percent))}\n\n🌐 ${link}\n\n@JoinAstera `)
    .filter((post) => post !== last);
  return posts[Math.min(posts.length - 1, Math.floor(roll * posts.length))]!;
}
