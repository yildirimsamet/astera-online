import {
  MODULES, MODULE_IDS, MODULE_MAX_LEVEL, NEUTRAL_REST_MS, ORBIT_MS, OBSTACLE_GEMS, PAIR_RAIDS, SECOND_DRILL_FROM_KM, DEUTERIUM_DRILL_FROM_KM, SHIPS, SHIP_TYPES, STARTING_GEMS, V2_HIDDEN_BUILDINGS,
  limitAt, neutralKm, topLevelAt, type BaseItemType, type ShipType,
} from '@astera/rules/base2d';
import { CLAN } from '@astera/rules';
import { CHALLENGE, FRIENDLY } from '@astera/rules/siege2d';
import { base2 as en } from '../i18n/locales/en/base2.js';
import { base2 as tr } from '../i18n/locales/tr/base2.js';
import { partEffect } from '../v2base/armyModel.js';
import { RULE_TOPICS, rulesFacts } from '../v2base/rulesFacts.js';
import { shipDress } from '../v2base/shipSkin.js';
import type { WikiBlock, WikiLanguage, WikiSection } from './model.js';

/**
 * THE PUBLIC WIKI OF THE BASE GAME (owner 2026-12-22, D1-2: "Eskiyi kaldır, kısa v2 yaz"). One page a subject, both
 * languages. Names, ship descriptions and the shield, loot, trophy and repair rules are the game's own words, and every
 * figure is read from the rules, so a changed rule changes the page. The season game's articles (`catalog.ts`) are not
 * published any more; only that game's own Wiki room still opens them.
 */
export interface SiteArticle { slug: string; image: string; title: string; description: string; sections: readonly WikiSection[] }

const WORDS = { en, tr };
const [first, second, third] = CHALLENGE.topGems;
const facts = { ...rulesFacts(), gems: CHALLENGE.gems, first, second, third };
const KMS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;
const model = (type: string): string => `/assets/v2base/icons/model/${type}.webp`;

const p = (text: string): WikiBlock => ({ kind: 'text', text });
const list = (...items: string[]): WikiBlock => ({ kind: 'list', items });
const section = (id: string, title: string, ...blocks: WikiBlock[]): WikiSection => ({ id, title, blocks });
const fill = (text: string): string => text.replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
  const value = Object.entries(facts).find(([name]) => name === key)?.[1];
  if (value === undefined) throw new Error(`No rule figure for ${key}`);
  return String(value);
});

/** The ships that ask no deuterium, by name. */
const firstShips = (language: WikiLanguage): string => new Intl.ListFormat(language, { type: 'conjunction' })
  .format(SHIP_TYPES.filter((ship) => SHIPS[ship].trainCost[0]!.DEUTERIUM === 0).map((ship) => WORDS[language].ships[ship]));

/** A heading of the game's own rules page, word for word. */
function rule(language: WikiLanguage, id: (typeof RULE_TOPICS)[number]['id']): WikiSection {
  const topic = RULE_TOPICS.find((t) => t.id === id)!;
  const words: Readonly<Record<string, string>> = WORDS[language].rules[id];
  return section(id, words.title!, list(...topic.lines.map((line) => fill(words[line]!))));
}

/** The Command Center level a building first stands at, and how many a base may hold at the top. */
function buildingTable(language: WikiLanguage, types: readonly BaseItemType[], does: Readonly<Partial<Record<BaseItemType, string>>>): WikiBlock {
  const columns = language === 'tr' ? ['Yapı', 'Açıldığı KM', 'En çok', 'Ne işe yarar'] : ['Building', 'Opens at CC', 'Most', 'What it does'];
  return {
    kind: 'table', caption: language === 'tr' ? 'Yapılar' : 'Buildings', columns,
    rows: types.filter((type) => !V2_HIDDEN_BUILDINGS.has(type)).map((type) => [
      WORDS[language].items[type], String(KMS.find((km) => topLevelAt(type, km) > 0 && limitAt(type, km) > 0) ?? ''), String(Math.max(...KMS.map((km) => limitAt(type, km)))), does[type] ?? '',
    ]),
  };
}

function shipSection(language: WikiLanguage, ship: ShipType): WikiSection {
  const words = WORDS[language]; const spec = SHIPS[ship];
  const plain: Readonly<Partial<Record<ShipType, string>>> = words.shipInfo.roleNoWalls;
  const l = language === 'tr' ? ['Tersane seviyesi', 'Hangar yeri', 'En yüksek seviye'] as const : ['Shipyard level', 'Hangar room', 'Top level'] as const;
  return section(ship.toLowerCase(), words.ships[ship], p(plain[ship] ?? words.shipInfo.role[ship]),
    { kind: 'stats', items: [[l[0], spec.shipyardLevel], [l[1], spec.housing], [l[2], spec.maxLevel]].map(([label, value]) => ({ key: String(label), label: String(label), value: String(value) })) });
}

/** Every part, the workshop level that sells it and its line with the figures of its three levels. */
function partTable(language: WikiLanguage): WikiBlock {
  const words = WORDS[language].modules.items;
  const columns = language === 'tr' ? ['Parça', 'Atölye seviyesi', 'Etkisi (1 / 2 / 3. seviye)'] : ['Part', 'Workshop level', 'What it does (level 1 / 2 / 3)'];
  return {
    kind: 'table', caption: language === 'tr' ? 'Parçalar' : 'Parts', columns,
    rows: MODULE_IDS.map((id) => [words[id].name, String(MODULES[id].workshopLevel), words[id].effect.replace('{{value}}', [1, 2, 3].map((level) => partEffect(id, level)).join(' / '))]),
  };
}

const minutes = ORBIT_MS / 60_000;

/** The moment the challenge's week turns, on the clock of one zone. */
const turns = (locale: string, timeZone: string, part: Intl.DateTimeFormatOptions): string => new Intl.DateTimeFormat(locale, { ...part, timeZone }).format(CHALLENGE.epochMs);
const CHALLENGE_PAGE = { en: 'Weekly Challenge and Friendly Battle', tr: 'Haftalık Meydan Okuma ve Dost Savaşı' } as const;
const CLOCK = { hour: '2-digit', minute: '2-digit' } as const;

function turkish(): SiteArticle[] {
  const w = tr; const kapsul = w.capsules.items; const parca = w.modules.items;
  return [
    { slug: 'first-day', image: model('COMMAND_CENTER'), title: 'İlk günün', description: 'Astera Online’da ilk günün: neyi önce kurmalı, ilk filonu ne zaman göndermeli ve üssünü gece nasıl bırakmalısın.', sections: [
      section('order', 'Önce ne yapmalı?', list(
        'Alaşım Rafinerisi ve Kristal Çıkarıcı kur. Biriken kaynağı üstlerine dokunarak topla.',
        'Depoları yükselt. Depo dolunca fazlası içeri girmez.',
        'Tersane ve Filo Hangarı ile ilk gemilerini üret.',
        'Fırlatma Rampası kur. Ganimeti taşıyan kargo roketi oradan kalkar, rampasız saldırı yapılamaz.',
        'Kaynağın yetince Komuta Merkezini yükselt. Yeni yapıları ve daha yüksek seviyeleri o açar.')),
      section('first-raid', 'İlk saldırın', p('Galakside bir terk edilmiş üs seç. Orada kupa kaybetmezsin, bu yüzden savaşı öğrenmek için en iyi yer orasıdır.')),
      section('night', 'Oyunu kapatırken', list(`Üssün ilk ${rulesFacts().newHours} saat kalkan altındadır: hiçbir oyuncu saldıramaz.`, 'İnşaat dronlarını boş bırakma: inşaat sen yokken de sürer.', 'Topla. Üretim binasında bekleyen kaynak, depodakinden daha kolay yağmalanır.', 'Savunma için evde gemi bırak. Evde kalan gemiler üssünü korur.')),
    ] },
    { slug: 'resources', image: model('ALLOY_REFINERY'), title: 'Kaynaklar', description: 'Alaşım, kristal ve döteryum nereden gelir, neye harcanır ve sen yokken üretim ne kadar sürer?', sections: [
      section('three', 'Üç kaynak', list('Alaşım: gemiler, Komuta Merkezi, Kristal Çıkarıcı, Kristal Deposu ve kulelerin çoğu bunu ister.', 'Kristal: gemiler, araştırmalar, Alaşım Rafinerisi, Alaşım Deposu ve tuzaklar bunu ister.', `Döteryum: filonun yakıtıdır. ${firstShips('tr')} dışındaki bütün gemiler ve ileri yükseltmeler de ister. Sondajı Komuta Merkezi ${String(DEUTERIUM_DRILL_FROM_KM)} ile, ikincisi ${String(SECOND_DRILL_FROM_KM)} ile açılır.`)),
      section('collect', 'Toplama', p('Üretim binası ürettiğini kendi içinde tutar. Üstündeki işarete dokununca depona geçer. Yeri dolarsa üretim bekler.')),
      rule('tr', 'offline'),
      section('more', 'Başka kaynak yolları', list('Oyunculara ve terk edilmiş üslere saldırmak.', 'Kazı Rıhtımından asteroitlere kazıcı göndermek.', 'Üssündeki enkazı temizlemek ve ödülleri almak.')),
    ] },
    { slug: 'base-buildings', image: model('SHIPYARD'), title: 'Üs yapıları', description: 'Üssündeki her yapının görevi, hangi Komuta Merkezi seviyesinde açıldığı ve en çok kaç tane kurabileceğin.', sections: [
      section('list', 'Yapılar ve görevleri', buildingTable('tr', ['COMMAND_CENTER', 'ALLOY_REFINERY', 'CRYSTAL_EXTRACTOR', 'DEUTERIUM_DRILL', 'ALLOY_STORAGE', 'CRYSTAL_STORAGE', 'DEUTERIUM_STORAGE', 'SHIPYARD', 'FLEET_HANGAR', 'LAUNCH_PAD', 'REPAIR_YARD', 'MINING_DOCK', 'RADAR_STATION', 'RESEARCH_LAB', 'CAPSULE_LAB', 'MODULE_WORKSHOP', 'PROBE_BATTERY'], {
        COMMAND_CENTER: 'Öbür yapıların seviyesini ve sayısını belirler', ALLOY_REFINERY: 'Alaşım üretir', CRYSTAL_EXTRACTOR: 'Kristal üretir', DEUTERIUM_DRILL: 'Döteryum üretir', ALLOY_STORAGE: 'Alaşım saklar', CRYSTAL_STORAGE: 'Kristal saklar', DEUTERIUM_STORAGE: 'Döteryum saklar', SHIPYARD: 'Gemi üretir', FLEET_HANGAR: 'Gemilere yer açar', LAUNCH_PAD: 'Kargo roketinin evidir', REPAIR_YARD: 'Hasarlı gemileri onarır', MINING_DOCK: 'Asteroitlere kazıcı gönderir', RADAR_STATION: 'Gelen saldırıyı haber verir', RESEARCH_LAB: 'Gemileri ve araştırma ağacını geliştirir', CAPSULE_LAB: 'Savaş kapsülü üretir', MODULE_WORKSHOP: 'Gemilere takılan parçaları yapar', PROBE_BATTERY: 'Üssüne gelen sondaları vurur' })),
      section('drones', 'İnşaat dronları', p('Her yükseltme bir dronu meşgul eder. Boş dron yoksa yeni inşaat başlamaz; biri bitince sıra açılır.')),
    ] },
    { slug: 'defences', image: model('BASTION'), title: 'Kuleler ve tuzaklar', description: 'Üssünü koruyan kuleler, gizli tuzaklar ve evde kalan filonun savunmadaki yeri.', sections: [
      section('towers', 'Kuleler', buildingTable('tr', ['BASTION', 'HARPOON', 'MORTAR', 'THORN', 'ARC_PYLON'], { BASTION: 'Tek hedefe güçlü atış', HARPOON: 'Uzaktan tek hedefe atış', MORTAR: 'Alan hasarı; dibine giren gemiye vuramaz', THORN: 'Yakındaki kalabalığa alan hasarı', ARC_PYLON: 'Gizlidir, gemi yaklaşınca ortaya çıkar' })),
      section('traps', 'Tuzaklar', p('Plazma Mayını, İtici Tuzak ve EMP Tuzağı saldırana görünmez. Gemi üstüne gelince çalışır.')),
      section('plan', 'Yerleşim', list('Depoları ve Komuta Merkezini ortaya, kuleleri çevresine koy.', 'Bir kulenin kör noktasını öbürünün menzili kapatsın.', 'Evde kalan gemiler saldırıyı üssünün önündeki meydanda karşılar.')),
    ] },
    { slug: 'ships', image: shipDress('SWARM').card, title: 'Gemiler', description: `${String(SHIP_TYPES.length)} gemi türünün görevi, açıldığı Tersane seviyesi ve hangarda kapladığı yer.`, sections: SHIP_TYPES.map((ship) => shipSection('tr', ship)) },
    { slug: 'attack', image: model('LAUNCH_PAD'), title: 'Saldırı adım adım', description: 'Hedef seçmekten filonun dönüşüne kadar bir saldırının bütün adımları.', sections: [
      section('steps', 'Adımlar', list(
        'Galakside bir hedef seç. Üsse sonda gönderirsen yerleşimini ve savunmasını önceden görürsün.',
        'Gemileri seç ve gönder. Yakıt olarak döteryum gider. En yavaş gemi filonun hızını belirler.',
        `Filo varınca yörüngede saldırı emrini ${String(minutes)} dakika bekler. Emir gelmezse eve döner.`,
        'Üssün dört yanından birini seç, gemilerini diz ve savaşı başlat.',
        'Önce meydanda savunan filoyla, sonra üssün kendisiyle savaşırsın.',
        'Ganimet kargo roketiyle, filonla birlikte eve gelir.',
        `Saldırıdan sonra üssün son hâli sende kalır: gezegene dokunup “${w.scout.open}” düğmesine bas.`)),
      section('who', 'Kime saldırabilirsin?', list(fill(w.rules.trophies.reach), `Aynı oyuncuyla ${String(facts.pairHours)} saatte en çok ${String(PAIR_RAIDS.limit)} kez savaşabilirsin.`, 'Kalkanı veya koruması olan oyuncuya ve klan arkadaşına saldıramazsın.', `Hiçbir şey kaybetmeden saldırmak istersen ${CHALLENGE_PAGE.tr} sayfasına bak.`)),
      section('quit', 'Erken çekilmek', p(w.live.quitNote)),
    ] },
    { slug: 'battle', image: shipDress('SHIELD').card, title: 'Savaş ve yıldızlar', description: 'Meydan savaşı, kuşatma, savaş kapsülleri ve yıldızların nasıl kazanıldığı.', sections: [
      section('phases', 'İki aşama', p('Meydan: savunan filo seni üssün önünde karşılar. Kuşatma: meydanı kazanan gemilerin üsse girer ve yapıları yıkar.'), p('Dayanıklı gemileri öne, uzaktan vuranları arkaya diz. Savaş sırasında bir gemi grubuna hedef gösterebilir veya onu yönlendirebilirsin.')),
      section('shape', 'Sık mı, açık mı dizmeli?', list(
        `Sık diziliş: ${w.ships.GUARDIAN} kubbesi ve ${parca.TETHER.name} birbirine yakın gemileri korur.`,
        `Sık dizilişin karşılığı alan vuruşudur: ${w.ships.BOMBER}, ${w.ships.VORTEX}, ${w.ships.EMP} ve ${w.ships.COLOSSUS} yan yana duran gemilerin hepsine vurur.`,
        `Açık diziliş alan vuruşunu boşa çıkarır. Karşılığı tek gemiyi seçenlerdir: ${w.ships.HUNTER}, ${w.ships.ASSASSIN} ve ${w.ships.HOOK}.`,
        `${w.ships.MIRROR} yalnız önünü korur. Ona yandan gel veya patlayan vuruş kullan.`,
        `${w.ships.LANCER} atışı geçtiği her gövdede yarıya iner. Öne dayanıklı gemi koymak arkadakileri korur.`)),
      rule('tr', 'trophies'),
      section('capsules', 'Savaş kapsülleri', p('Kapsülü savaş alanında istediğin yere bırakırsın.'), { kind: 'table', caption: 'Kapsüller', columns: ['Kapsül', 'Etkisi'], rows: (['RAGE', 'MEND', 'PLASMA', 'BLIGHT', 'SMOKE', 'FIELD_MEND'] as const).map((id) => [kapsul[id].name, fill(kapsul[id].effect)]).concat([[kapsul.BREAKER.name, kapsul.BREAKER.effectNoWalls]]) }),
    ] },
    { slug: 'loot', image: model('ALLOY_STORAGE'), title: 'Ganimet', description: 'Bir saldırı ne kadar kaynak alabilir, neye bağlıdır ve kendi kaynağını nasıl korursun?', sections: [
      rule('tr', 'loot'),
      section('keep', 'Kaynağını koru', list('Kaynağı biriktirme, yükseltmeye harca.', 'Üretim binalarını sık topla.', 'Depoları kulelerin arasına yerleştir.')),
    ] },
    { slug: 'shield', image: model('RADAR_STATION'), title: 'Kalkan ve Sessiz Uzay', description: 'Saldırıya uğrayınca gelen kalkan, onu ne kısaltır ve uzun süre oynamayınca üssüne ne olur?', sections: [
      rule('tr', 'shield'), rule('tr', 'silent'),
      section('radar', 'Radar İstasyonu', p('Sana gelen filoyu menziline girince haber verir. Yükseldikçe filonun büyüklüğünü, nereden geldiğini ve içindeki gemileri de söyler.')),
    ] },
    { slug: 'repair', image: model('REPAIR_YARD'), title: 'Hasar ve onarım', description: 'Savaştan dönen gemiler nasıl iyileşir, düşen gemilere ne olur?', sections: [
      rule('tr', 'repair'),
      section('habit', 'Ne zaman onarmalı?', list('Yeni saldırıdan önce ağır hasarlı gemileri onar.', 'Tamirhane bir onarımı bitirmeden yenisini başlatmaz. Uzun onarımı oyunu kapatmadan önce başlat.')),
    ] },
    { slug: 'abandoned-bases', image: shipDress('BOMBER').card, title: 'Terk edilmiş üsler', description: 'Sahibi olmayan üsler: ne kadar güçlüler, ne kadar kaynak verirler ve ne zaman gidilir?', sections: [
      section('strength', 'Güçleri', p(`Üç güçte bulunurlar: Komuta Merkezi ${([1, 2, 3] as const).map((tier) => String(neutralKm(tier))).join(', ')}. Güçlü olanın deposu daha doludur. Kartında seviyesi yazar.`)),
      section('loot', 'Ganimet', list(`En az bir yıldız alınan üs ${String(NEUTRAL_REST_MS / 3_600_000)} saat toparlanır. Bu sürede kimse saldıramaz.`, 'Kaç üs yağmalarsan yağmala, ganimetin azalmaz.', w.rules.trophies.neutral)),
      section('use', 'Ne zaman gidilir?', list('Yeni bir filo dizilişini denemek için.', 'Dengin bir oyuncu bulamadığında.', 'Kupa kaybetmeden kaynak toplamak için.')),
    ] },
    { slug: 'research-and-parts', image: model('RESEARCH_LAB'), title: 'Araştırma ve parçalar', description: 'Araştırma Laboratuvarı, araştırma ağacı ve Modül Atölyesinde yapılan gemi parçaları.', sections: [
      section('lab', 'Araştırma Laboratuvarı', p('Laboratuvar iki işi yapar: gemi türlerinin seviyesini yükseltir ve araştırma ağacını ilerletir. Aynı anda bir araştırma sürer.'), p('Ağacın gövdesi herkes içindir. Saldırı ve Savunma dalları oradan ayrılır.')),
      section('parts', 'Gemi parçaları', p(`Modül Atölyesi parça üretir ve ${String(MODULE_MAX_LEVEL)}. seviyeye kadar geliştirir. Parça bir gemi türüne takılır ve o türün bütün gemilerinde çalışır.`), p('Atölyenin her seviyesi gemi türü başına bir yuva ve yeni parçalar açar. Her parça her gemiye uymaz.'), partTable('tr')),
    ] },
    { slug: 'trophies-and-clans', image: shipDress('GUARDIAN').card, title: 'Kupa ve klan', description: 'Sıralamadaki yerini kupa belirler. Klan ise birlikte konuştuğun ve birbirine saldırmayan oyunculardır.', sections: [
      section('rank', 'Sıralama', p('Liderlik tablosu kupaya göre dizilir. Üssün ve kupaların sıfırlanmaz; oyunda sezon yoktur.'), list(w.rules.trophies.gain, w.rules.trophies.none)),
      section('clan', 'Klan', list('Klanın kendi sohbeti vardır.', `Aynı klandaki oyuncular birbirine saldıramaz. Biri klandan ayrılınca ${String(CLAN.ceasefireMinutes / 60)} saat daha saldıramazlar.`, `Klan arkadaşının üssünü, filosunu, kaynaklarını ve araştırmasını sonda göndermeden görebilirsin: gezegenine dokunup “${w.scout.open}” düğmesine bas.`, `Klan arkadaşının üssünde kayıpsız savaşabilirsin; nasıl olduğunu ${CHALLENGE_PAGE.tr} sayfası anlatır.`, 'Klana katılmak için İstihbaratın yanındaki Klan düğmesini aç.')),
    ] },
    { slug: 'challenge-and-friendly-battle', image: '/assets/v2base/ui/challenge.webp', title: CHALLENGE_PAGE.tr, description: 'Kaybetmeden savaşmanın iki yolu: herkesin aynı üsse saldırdığı haftalık yarış ve klan arkadaşının üssünde dost savaşı.', sections: [
      section('challenge', w.challenge.title, p(`Her hafta bütün komutanlar aynı üsse, aynı ödünç gemilerle saldırır. Hangi gemiden kaç tane alacağını sen seçersin; filon ${String(CHALLENGE.room)} hangar yerine sığmalıdır. İlk derslerini bitirince üssünde ${w.challenge.title} düğmesi görünür.`), list(
        `Yeni üs her ${turns('tr', 'Europe/Istanbul', { weekday: 'long' }).toLocaleLowerCase('tr')} gelir: Türkiye saatiyle ${turns('tr', 'Europe/Istanbul', CLOCK)}, UTC ile ${turns('tr', 'UTC', CLOCK)}.`,
        `Haftada ${String(CHALLENGE.attacks)} saldırı hakkın vardır. Gemilerini dizip “${w.live.attack}” düğmesine bastığın anda bir hak harcanır.`,
        `“${w.challenge.practice}” düğmesiyle aynı savaşı istediğin kadar denersin. Denemeler hak harcamaz ve sıralamaya girmez.`,
        'Senin gemilerin, kapsüllerin, kaynakların ve kupaların eksilmez.')),
      section('ranking', 'Sıralama ve ödül', list(
        'Sıranı en iyi saldırın belirler. Önce yıldıza, sonra yıkım yüzdesine, sonra süreye bakılır: kısa süren savaş öne geçer. Hepsi eşitse savaşını önce bitiren üsttedir.',
        fill(w.challenge.prizes),
        `Hafta bittikten birkaç dakika sonra ödülünü ${w.challenge.title} ekranından alırsın. Ödül seni ${String(CHALLENGE.rewardWeeks)} hafta bekler.`,
        `Hafta sürerken listede yalnız kendi savaşını izleyebilirsin. Hafta bitince “${w.challenge.weeks.LAST}” listesindeki herkesin en iyi savaşı izlenir.`)),
      section('friendly', w.friendly.title, p(`Klanının üye listesinde arkadaşının yanındaki ${w.friendly.title} düğmesine bas. Üssünün o anki kopyasıyla savaşırsın; ondan izin gerekmez.`), list(
        'Evdeki bütün gemilerin onarılmış birer kopya olarak gider. Evde hiç gemin yoksa başlayamazsın.',
        w.friendly.copies,
        'İki taraf da bir şey kaybetmez veya kazanmaz: ganimet, kupa ve kalkan değişmez.',
        w.friendly.free,
        `Savaş ikinizin de “${w.log.title}” listesinde görünür ve oradan izlenir.`,
        `Saatte en çok ${String(FRIENDLY.perHour)} dost savaşı açabilirsin. Üssü keşfedip savaşmadan çıkman da sayılır.`,
        `Savaş başlayınca üssün tuzaklarını görürsün. Bu yüzden biriniz klandan ayrılsa bile o arkadaşına ${String(FRIENDLY.blockHours)} saat saldıramazsın.`)),
    ] },
    { slug: 'gems', image: '/assets/v2base/ui/gem.webp', title: 'Elmas', description: 'Elmas nereden gelir, neye harcanır ve satın almadan nasıl kazanılır?', sections: [
      section('earn', 'Nasıl kazanılır?', list(`Oyuna ${String(STARTING_GEMS)} elmasla başlarsın.`, `Üssündeki enkazı temizlemek ${String(Math.max(...OBSTACLE_GEMS))} elmasa kadar verir.`, 'Ödüller sayfasındaki hedefler elmas verir.', 'Mağazadan gerçek parayla alınabilir.')),
      section('spend', 'Neye harcanır?', list('Süren inşaatı, araştırmayı veya üretimi hemen bitirmeye.', 'Yeni İnşaat Dronu İstasyonu almaya.', 'Mağazadaki görünümlere.')),
      section('fair', 'Bilmen gereken', p('Elmas zamanı kısaltır, bu da güçlenmeni hızlandırır. Fiyatlar ve iade koşulları kendi sayfalarında yazar.')),
    ] },
  ];
}

function english(): SiteArticle[] {
  const w = en; const capsule = w.capsules.items; const part = w.modules.items;
  return [
    { slug: 'first-day', image: model('COMMAND_CENTER'), title: 'Your first day', description: 'Your first day in Astera Online: what to build first, when to send your first fleet and how to leave your base for the night.', sections: [
      section('order', 'What comes first?', list(
        'Build an Alloy Refinery and a Crystal Extractor. Tap them to collect what they make.',
        'Upgrade your storages. When a storage is full, nothing more goes in.',
        'Make your first ships with the Shipyard and the Fleet Hangar.',
        'Build a Launch Pad. The cargo rocket that carries loot leaves from it, so there is no attack without one.',
        'Upgrade the Command Center when you can pay for it. It opens new buildings and higher levels.')),
      section('first-raid', 'Your first attack', p('Pick an abandoned base in the galaxy. You cannot lose trophies there, so it is the best place to learn how a battle works.')),
      section('night', 'Before you close the game', list(`Your base is under a shield for its first ${rulesFacts().newHours} hours: no player can attack it.`, 'Keep your construction drones busy: building goes on while you are away.', 'Collect. What waits in a production building is easier to loot than what lies in storage.', 'Leave ships at home. They defend your base.')),
    ] },
    { slug: 'resources', image: model('ALLOY_REFINERY'), title: 'Resources', description: 'Where alloy, crystal and deuterium come from, what they pay for and how long production runs without you.', sections: [
      section('three', 'Three resources', list('Alloy pays for ships, the Command Center, the Crystal Extractor, the Crystal Storage and most towers.', 'Crystal pays for ships, research, the Alloy Refinery, the Alloy Storage and traps.', `Deuterium is your fleet’s fuel. Every ship but ${firstShips('en')} needs it too, and so do advanced upgrades. Its drill opens at Command Center ${String(DEUTERIUM_DRILL_FROM_KM)}, a second one at ${String(SECOND_DRILL_FROM_KM)}.`)),
      section('collect', 'Collecting', p('A production building keeps what it makes. Tap the mark above it to move it into storage. When its own room is full, it waits.')),
      rule('en', 'offline'),
      section('more', 'Other ways to get resources', list('Attack players and abandoned bases.', 'Send miners to asteroids from the Mining Dock.', 'Clear the debris on your base and claim your rewards.')),
    ] },
    { slug: 'base-buildings', image: model('SHIPYARD'), title: 'Base buildings', description: 'What every building on your base does, the Command Center level that opens it and how many you can have.', sections: [
      section('list', 'Buildings and their jobs', buildingTable('en', ['COMMAND_CENTER', 'ALLOY_REFINERY', 'CRYSTAL_EXTRACTOR', 'DEUTERIUM_DRILL', 'ALLOY_STORAGE', 'CRYSTAL_STORAGE', 'DEUTERIUM_STORAGE', 'SHIPYARD', 'FLEET_HANGAR', 'LAUNCH_PAD', 'REPAIR_YARD', 'MINING_DOCK', 'RADAR_STATION', 'RESEARCH_LAB', 'CAPSULE_LAB', 'MODULE_WORKSHOP', 'PROBE_BATTERY'], {
        COMMAND_CENTER: 'Sets how many other buildings you have and how high they go', ALLOY_REFINERY: 'Makes alloy', CRYSTAL_EXTRACTOR: 'Makes crystal', DEUTERIUM_DRILL: 'Makes deuterium', ALLOY_STORAGE: 'Stores alloy', CRYSTAL_STORAGE: 'Stores crystal', DEUTERIUM_STORAGE: 'Stores deuterium', SHIPYARD: 'Makes ships', FLEET_HANGAR: 'Makes room for ships', LAUNCH_PAD: 'Home of the cargo rocket', REPAIR_YARD: 'Repairs damaged ships', MINING_DOCK: 'Sends miners to asteroids', RADAR_STATION: 'Warns you of an attack on its way', RESEARCH_LAB: 'Improves ships and the research tree', CAPSULE_LAB: 'Makes battle capsules', MODULE_WORKSHOP: 'Makes parts for your ships', PROBE_BATTERY: 'Shoots down probes sent to your base' })),
      section('drones', 'Construction drones', p('Every upgrade keeps one drone busy. With no drone free, nothing new can start until one is done.')),
    ] },
    { slug: 'defences', image: model('BASTION'), title: 'Towers and traps', description: 'The towers that guard your base, the hidden traps and the part your ships at home play in defence.', sections: [
      section('towers', 'Towers', buildingTable('en', ['BASTION', 'HARPOON', 'MORTAR', 'THORN', 'ARC_PYLON'], { BASTION: 'Strong shots at one target', HARPOON: 'Shots at one target from far away', MORTAR: 'Damage to an area; cannot hit a ship right beside it', THORN: 'Damage to a crowd close by', ARC_PYLON: 'Hidden until a ship comes near' })),
      section('traps', 'Traps', p('The mine, the spring and the EMP trap are hidden from the attacker. They go off when a ship passes over them.')),
      section('plan', 'Where to put things', list('Keep the storages and the Command Center in the middle, with the towers round them.', 'Let the range of one tower cover the blind spot of another.', 'Ships you leave at home meet an attack on the field in front of your base.')),
    ] },
    { slug: 'ships', image: shipDress('SWARM').card, title: 'Ships', description: `What each of the ${String(SHIP_TYPES.length)} ship types is for, the Shipyard level that opens it and the hangar room it takes.`, sections: SHIP_TYPES.map((ship) => shipSection('en', ship)) },
    { slug: 'attack', image: model('LAUNCH_PAD'), title: 'An attack, step by step', description: 'Every step of an attack, from choosing a target to the moment your fleet comes home.', sections: [
      section('steps', 'The steps', list(
        'Choose a target in the galaxy. A probe shows you the base’s layout and defences beforehand.',
        'Choose your ships and send them. The flight costs deuterium. The slowest ship sets the fleet’s speed.',
        `When the fleet arrives, it waits ${String(minutes)} minutes in orbit for your order. Without one it flies home.`,
        'Choose one of the four sides of the base, line up your ships and start the battle.',
        'You fight the defending fleet on the field first, then the base itself.',
        'The loot comes home in the cargo rocket together with your fleet.',
        `After the attack you keep a look at the base as it stood at the end: tap the planet and press “${w.scout.open}”.`)),
      section('who', 'Who can you attack?', list(fill(w.rules.trophies.reach), `You can fight the same player at most ${String(PAIR_RAIDS.limit)} times in ${String(facts.pairHours)} hours.`, 'You cannot attack a player with a shield or guard, or a member of your own clan.', `To attack with nothing to lose, see the page ${CHALLENGE_PAGE.en}.`)),
      section('quit', 'Leaving early', p(w.live.quitNote)),
    ] },
    { slug: 'battle', image: shipDress('SHIELD').card, title: 'Battle and stars', description: 'The battle on the field, the siege, battle capsules and how stars are won.', sections: [
      section('phases', 'Two stages', p('The field: the defending fleet meets you in front of the base. The siege: the ships that won the field enter the base and destroy its buildings.'), p('Line up tough ships in front and long-range ships behind. During the battle you can point a group of ships at a target or move it.')),
      section('shape', 'Close together or spread out?', list(
        `Close together: the ${w.ships.GUARDIAN}'s dome and the ${part.TETHER.name} protect ships that stand near one another.`,
        `The answer to that is area damage: ${w.ships.BOMBER}, ${w.ships.VORTEX}, ${w.ships.EMP} and ${w.ships.COLOSSUS} strike every ship standing side by side.`,
        `Spread out: area damage finds little to hit. The answer to that is a ship that picks one target: ${w.ships.HUNTER}, ${w.ships.ASSASSIN} and ${w.ships.HOOK}.`,
        `The ${w.ships.MIRROR} guards only its front. Come from the side, or use blows that burst.`,
        `A ${w.ships.LANCER}'s shot halves with each hull it passes. A tough ship in front covers the ones behind it.`)),
      rule('en', 'trophies'),
      section('capsules', 'Battle capsules', p('You drop a capsule anywhere you like on the battlefield.'), { kind: 'table', caption: 'Capsules', columns: ['Capsule', 'Effect'], rows: (['RAGE', 'MEND', 'PLASMA', 'BLIGHT', 'SMOKE', 'FIELD_MEND'] as const).map((id) => [capsule[id].name, fill(capsule[id].effect)]).concat([[capsule.BREAKER.name, capsule.BREAKER.effectNoWalls]]) }),
    ] },
    { slug: 'loot', image: model('ALLOY_STORAGE'), title: 'Loot', description: 'How much an attack can take, what it depends on and how to keep your own resources safe.', sections: [
      rule('en', 'loot'),
      section('keep', 'Keep your resources safe', list('Spend on upgrades instead of saving up.', 'Collect from your production buildings often.', 'Put your storages between your towers.')),
    ] },
    { slug: 'shield', image: model('RADAR_STATION'), title: 'Shield and Silent Space', description: 'The shield you get after an attack, what shortens it and what happens to your base when you stay away for days.', sections: [
      rule('en', 'shield'), rule('en', 'silent'),
      section('radar', 'The Radar Station', p('It warns you when a fleet flying at you comes into range. As it goes up in level it also tells you the size of the fleet, where it comes from and which ships are in it.')),
    ] },
    { slug: 'repair', image: model('REPAIR_YARD'), title: 'Damage and repair', description: 'How ships recover after a battle, and what happens to the ones that were shot down.', sections: [
      rule('en', 'repair'),
      section('habit', 'When to repair', list('Repair badly damaged ships before the next attack.', 'The Repair Yard finishes one repair before it starts another. Start a long one before you close the game.')),
    ] },
    { slug: 'abandoned-bases', image: shipDress('BOMBER').card, title: 'Abandoned bases', description: 'Bases that belong to nobody: how strong they are, what they hold and when to go there.', sections: [
      section('strength', 'How strong they are', p(`They come in three strengths: Command Center ${([1, 2, 3] as const).map((tier) => String(neutralKm(tier))).join(', ')}. A stronger one holds more. Its card shows its level.`)),
      section('loot', 'Loot', list(`A base that lost at least one star recovers for ${String(NEUTRAL_REST_MS / 3_600_000)} hours. Nobody can attack it in that time.`, 'Your loot does not shrink, however many bases you raid.', w.rules.trophies.neutral)),
      section('use', 'When to go there', list('To try out a new line-up.', 'When you find no player of your strength.', 'To gather resources without risking trophies.')),
    ] },
    { slug: 'research-and-parts', image: model('RESEARCH_LAB'), title: 'Research and parts', description: 'The Research Lab, the research tree and the ship parts made in the Module Workshop.', sections: [
      section('lab', 'The Research Lab', p('The lab does two things: it raises the level of your ship types and it moves the research tree forward. One research runs at a time.'), p('The trunk of the tree is for everyone. The Attack and Defence branches grow out of it.')),
      section('parts', 'Ship parts', p(`The Module Workshop makes parts and improves them up to level ${String(MODULE_MAX_LEVEL)}. A part is fitted to a ship type and works on every ship of that type.`), p('Each workshop level opens one slot a ship type and new parts. Not every part fits every ship.'), partTable('en')),
    ] },
    { slug: 'trophies-and-clans', image: shipDress('GUARDIAN').card, title: 'Trophies and clans', description: 'Trophies decide your place in the ranking. A clan is a group of players who talk together and do not attack each other.', sections: [
      section('rank', 'The ranking', p('The leaderboard is ordered by trophies. Your base and your trophies are never reset; the game has no seasons.'), list(w.rules.trophies.gain, w.rules.trophies.none)),
      section('clan', 'Your clan', list('A clan has its own chat.', `Members of a clan cannot attack each other, nor for ${String(CLAN.ceasefireMinutes / 60)} hours after one of them leaves.`, `You can see a clan mate’s base, fleet, resources and research without a probe: tap their planet and press “${w.scout.open}”.`, `You can fight over a clan mate’s base with nothing to lose; the page ${CHALLENGE_PAGE.en} tells how.`, 'To join one, open the Clan key beside Intel.')),
    ] },
    { slug: 'challenge-and-friendly-battle', image: '/assets/v2base/ui/challenge.webp', title: CHALLENGE_PAGE.en, description: 'Two ways to fight with nothing to lose: the weekly contest over one base for everyone, and a friendly battle over a clan mate’s base.', sections: [
      section('challenge', w.challenge.title, p(`Every week all commanders attack the same base with the same ships on loan. You choose how many of each ship to take; the fleet must fit in ${String(CHALLENGE.room)} hangar room. Once you finish your first lessons, the ${w.challenge.title} button stands on your base.`), list(
        `A new base comes every ${turns('en-GB', 'UTC', { weekday: 'long' })} at ${turns('en-GB', 'UTC', CLOCK)} UTC.`,
        `You have ${String(CHALLENGE.attacks)} attacks a week. One is spent the moment you line up your ships and press “${w.live.attack}”.`,
        `Press “${w.challenge.practice}” to fight the same battle as often as you like. Practice spends no attack and does not count for the ranking.`,
        'None of your own ships, capsules, resources or trophies are used up.')),
      section('ranking', 'Ranking and rewards', list(
        'Your best attack decides your place. Stars come first, then the percent destroyed, then time: the shorter battle ranks higher. If all of these are equal, whoever finished first stands above.',
        fill(w.challenge.prizes),
        `From a few minutes after the week ends, you can claim your reward on the ${w.challenge.title} screen. It waits for you for ${String(CHALLENGE.rewardWeeks)} weeks.`,
        `While the week runs, you can watch only your own battle on the list. When it is over, everyone’s best battle on the “${w.challenge.weeks.LAST}” list can be watched.`)),
      section('friendly', 'Friendly Battle', p(`In your clan’s member list, press ${w.friendly.title} beside a clan mate. You fight over a copy of their base as it stands now; they do not have to agree.`), list(
        'All your ships at home go as repaired copies. With no ship at home you cannot start.',
        w.friendly.copies,
        'Neither side loses or wins anything: loot, trophies and shields stay as they are.',
        w.friendly.free,
        `The battle appears in the “${w.log.title}” of both of you, and both can watch it there.`,
        `You can open at most ${String(FRIENDLY.perHour)} friendly battles an hour. Scouting the base and leaving without a fight counts too.`,
        `Once the battle starts, you see the base’s traps. That is why you cannot raid that clan mate for ${String(FRIENDLY.blockHours)} hours, even if one of you leaves the clan.`)),
    ] },
    { slug: 'gems', image: '/assets/v2base/ui/gem.webp', title: 'Gems', description: 'Where gems come from, what they are spent on and how to earn them without buying any.', sections: [
      section('earn', 'How you get them', list(`You start the game with ${String(STARTING_GEMS)} gems.`, `Clearing the debris on your base gives up to ${String(Math.max(...OBSTACLE_GEMS))} gems.`, 'Goals on the Rewards page pay gems.', 'You can buy them in the shop with real money.')),
      section('spend', 'What they are for', list('Finishing a building, a research or an order at once.', 'Buying another Builder Dock.', 'Looks in the shop.')),
      section('fair', 'Good to know', p('Gems save time, and that makes you stronger sooner. Prices and refund terms have pages of their own.')),
    ] },
  ];
}

export const siteArticles: Readonly<Record<WikiLanguage, readonly SiteArticle[]>> = { en: english(), tr: turkish() };

export interface SitePage { path: string; fileName: string; language: WikiLanguage; slug?: string }
export const siteRoot = (language: WikiLanguage): string => (language === 'en' ? '/wiki' : '/wiki/tr');
export const sitePath = (language: WikiLanguage, slug?: string): string => (slug === undefined ? siteRoot(language) : `${siteRoot(language)}/${slug}`);
export const sitePages: readonly SitePage[] = (['en', 'tr'] as const).flatMap((language) => [
  { path: siteRoot(language), fileName: `${siteRoot(language).slice(1)}/index.html`, language },
  ...siteArticles[language].map(({ slug }) => ({ path: sitePath(language, slug), fileName: `${sitePath(language, slug).slice(1)}.html`, language, slug })),
]);

/** The season game's address of an article or a subject heading: it leads to the new Wiki's front page now. */
const OLD = /^\/wiki(\/tr)?\/(?:guides|updates|basics|worlds|economy|buildings|hardware|research|fleet|combat|intel|galaxy|clan|season)(?:\/[a-z0-9-]+)?$/;
export function oldWikiHome(path: string): string | null {
  const old = OLD.exec(path);
  return old === null ? null : siteRoot(old[1] === undefined ? 'en' : 'tr');
}
