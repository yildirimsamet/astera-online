import type { Language } from '../../i18n/languages.js';

export interface LandingCopy {
  title: string; description: string; eyebrow: string; headline: [string, string]; intro: string;
  explore: string; skip: string; scroll: string; art: string; guide: string;
  chapters: [Chapter, Chapter, Chapter, Chapter];
  shipsTitle: string; shipsIntro: string; shipNames: [string, string, string]; ships: [string, string, string];
  startTitle: string; steps: [Step, Step, Step]; faqTitle: string; faq: [Step, Step, Step, Step];
  readingTitle: string; readingIntro: string; reading: [string, string, string];
  closing: string; closingText: string; privacy: string; copyright: string;
}
interface Chapter { label: string; title: string; paragraphs: [string, string]; link: string }
interface Step { title: string; body: string }

/** The question that replaced the season's (owner 2026-12-22): nothing here is ever reset. */
export const LANDING_PROGRESS: Record<Language, Step & { link: string }> = {
  en: { title: 'Is my progress ever reset?', body: 'No. Your base, your ships and your trophies stay with you.', link: 'Trophies and clans' },
  tr: { title: 'İlerlemem sıfırlanır mı?', body: 'Hayır. Üssün, gemilerin ve kupaların sende kalır.', link: 'Kupa ve klan' },
  fr: { title: 'Ma progression est-elle remise à zéro ?', body: 'Non. Votre base, vos vaisseaux et vos trophées restent à vous.', link: 'Trophées et clans' },
  de: { title: 'Wird mein Fortschritt zurückgesetzt?', body: 'Nein. Deine Basis, deine Schiffe und deine Trophäen bleiben dir.', link: 'Trophäen und Clans' },
  es: { title: '¿Se reinicia mi progreso?', body: 'No. Tu base, tus naves y tus trofeos siguen siendo tuyos.', link: 'Trofeos y clanes' },
  ja: { title: '進行状況はリセットされる？', body: 'されません。基地も艦船もトロフィーも、ずっとあなたのものです。', link: 'トロフィーとクラン' },
};

export const LANDING_ACTIONS: Record<Language, { play: string; account: string; javascript: string; links: [string, string, string, string, string, string, string] }> = {
  en: { play: 'Start playing', account: 'Try the practice base. No account needed.', javascript: 'Playing requires JavaScript. You can read this page and the public Wiki without it.', links: ['About', 'Getting started', 'Privacy', 'Cookies', 'Terms', 'Community guidelines', 'Contact'] },
  tr: { play: 'Oynamaya başla', account: 'Eğitim üssünü dene. Hesap gerekmez.', javascript: 'Oynamak için JavaScript gerekir. Bu sayfayı ve herkese açık Wiki’yi JavaScript olmadan okuyabilirsin.', links: ['Hakkında', 'Başlangıç rehberi', 'Gizlilik', 'Çerezler', 'Kullanım koşulları', 'Topluluk kuralları', 'İletişim'] },
  fr: { play: 'Commencer à jouer', account: 'Essayez la base d’entraînement. Sans compte.', javascript: 'JavaScript est nécessaire pour jouer. Cette page et le Wiki public restent lisibles sans JavaScript.', links: ['À propos', 'Bien débuter', 'Confidentialité', 'Cookies', 'Conditions', 'Règles de communauté', 'Contact'] },
  de: { play: 'Jetzt spielen', account: 'Probiere die Übungsbasis. Ohne Konto.', javascript: 'Zum Spielen ist JavaScript erforderlich. Diese Seite und das öffentliche Wiki sind auch ohne JavaScript lesbar.', links: ['Über das Spiel', 'Erste Schritte', 'Datenschutz', 'Cookies', 'Nutzungsbedingungen', 'Community-Regeln', 'Kontakt'] },
  es: { play: 'Empezar a jugar', account: 'Prueba la base de práctica. Sin cuenta.', javascript: 'Para jugar necesitas JavaScript. Esta página y el Wiki público se pueden leer sin JavaScript.', links: ['Acerca del juego', 'Primeros pasos', 'Privacidad', 'Cookies', 'Condiciones', 'Normas de comunidad', 'Contacto'] },
  ja: { play: 'プレイを始める', account: '練習用の基地を体験。アカウントは不要です。', javascript: 'プレイにはJavaScriptが必要です。このページと公開WikiはJavaScriptなしでも読めます。', links: ['ゲームについて', 'スタートガイド', 'プライバシー', 'Cookie', '利用規約', 'コミュニティ規則', 'お問い合わせ'] },
};

/** Public copy is shared by the HTML publisher and React. No browser/API dependency. */
export const LANDING_COPY: Record<Language, LandingCopy> = {
  en: {
    title: 'Astera Online — Multiplayer space strategy',
    description: 'Build your base, scout rival commanders and choose when to risk your fleet. Astera Online is a persistent multiplayer space strategy game.',
    eyebrow: 'A living galaxy. Your next move.', headline: ['The fleet is the bet.', 'Information is the edge.'],
    intro: 'Command a base in a persistent multiplayer galaxy. Grow your economy, scout what rivals defend, and choose which targets are worth your fleet.',
    explore: 'Discover the game', skip: 'Skip to content', scroll: 'Explore the galaxy', art: 'Astera Online universe · promotional artwork', guide: 'Read the field guide',
    chapters: [
      { label: '01 / Build your base', title: 'A home to build. A base to defend.', paragraphs: ['Your base is the heart of your strategy. Collect resources, raise buildings, train ships and research your next step.', 'Nobody can take your base from you. An attack can still take resources, so place your towers well and leave ships at home before you close the game.'], link: 'Base buildings' },
      { label: '02 / Read the unknown', title: 'The best weapon is a better reading.', paragraphs: ['You do not see how a rival is defended until you look. Send a probe to learn the layout of a base before your fleet leaves.', 'Your Radar Station warns you about a fleet on its way to you. The higher its level, the more it tells you about the ships that are coming.'], link: 'An attack, step by step' },
      { label: '03 / Commit your fleet', title: 'Every launch is a decision.', paragraphs: ['Each ship type has its own job: one draws fire, one strikes from afar, one repairs the others. The slowest ship you pick sets the pace.', 'First you meet the defending fleet in open space, then you break into the base. You place your ships and give them targets. A cargo rocket brings the loot home.'], link: 'Battle and stars' },
      { label: '04 / Find your people', title: 'Fight for trophies. Stand with a clan.', paragraphs: ['Trophies decide your place in the ranking. A rival with more trophies is worth more.', 'A clan has its own chat, and its members cannot attack each other.'], link: 'Trophies and clans' },
    ],
    shipsTitle: 'A purpose for every hull.', shipsIntro: 'Three of the sixteen ship types. Choose the job before you choose the ship.',
    shipNames: ['Swarm', 'Sniper', 'Shield'], ships: ['Cheap and many. It flies ahead and draws the fire.', 'Hits from afar but is fragile. It wants a tough ship in front.', 'Very tough. It covers the ships behind it.'],
    startTitle: 'Your first orders.', steps: [
      { title: 'Try the game', body: 'Start on a practice base. Build, train ships and fight a battle before you create an account.' },
      { title: 'Create your commander', body: 'Choose your commander name after the practice. Already playing? Sign in to continue with your own base.' },
      { title: 'Enter the galaxy', body: 'Build your own base and send your first fleet to an abandoned base. You cannot lose trophies there.' },
    ],
    faqTitle: 'Before you take command.', faq: [
      { title: 'What kind of game is Astera Online?', body: 'A persistent multiplayer space strategy game with a 3D galaxy. Build a base, scout rival commanders and fight them with your fleet.' },
      { title: 'Do I have to stay online?', body: 'No. Flights and construction continue while you are away. Your next visit shows what your orders brought.' },
      { title: 'Can I lose my base?', body: 'No. Nobody can take your base. An attack can take some of your resources and damage the ships you left at home.' },
      { title: 'Where can I learn the rules?', body: 'The public Wiki explains buildings, ships, attacks, loot and the shield in short pages. You can read it without an account.' },
    ],
    readingTitle: 'Know before you launch.', readingIntro: 'The public Wiki explains the rules in short pages. No account required.', reading: ['Your first day', 'An attack, step by step', 'What each ship is for'],
    closing: 'Your next move starts here.', closingText: 'Try the practice base before you create your commander.', privacy: 'Privacy choices', copyright: 'A persistent multiplayer space strategy game.',
  },
  tr: {
    title: 'Astera Online — Çok oyunculu uzay stratejisi',
    description: 'Üssünü kur, rakip komutanları keşfet ve filonu ne zaman riske atacağına karar ver. Astera Online, kalıcı ve çok oyunculu bir uzay strateji oyunudur.',
    eyebrow: 'Yaşayan bir galaksi. Sıradaki hamlen.', headline: ['Filo, ortaya koyduğun güç.', 'Bilgi, üstünlüğün.'],
    intro: 'Kalıcı ve çok oyunculu bir galakside bir üssü yönet. Ekonomini büyüt, rakibin savunmasını öğren ve hangi hedefin filona değeceğine karar ver.',
    explore: 'Oyunu keşfet', skip: 'İçeriğe geç', scroll: 'Galaksiyi keşfet', art: 'Astera Online evreni · tanıtım görseli', guide: 'Oyun rehberini oku',
    chapters: [
      { label: '01 / Üssünü kur', title: 'Kurulacak bir yuva. Savunulacak bir üs.', paragraphs: ['Stratejinin merkezi üssündür. Kaynak topla, yapılarını yükselt, gemi üret ve sıradaki adımını araştır.', 'Üssünü kimse elinden alamaz. Yine de bir saldırı kaynaklarını götürebilir. Bu yüzden kulelerini iyi yerleştir ve oyunu kapatmadan önce evde gemi bırak.'], link: 'Üs yapıları' },
      { label: '02 / Bilinmeyeni oku', title: 'En iyi silah, daha iyi bilgidir.', paragraphs: ['Bir rakibin nasıl savunulduğunu bakmadan bilemezsin. Filon kalkmadan önce sonda gönder ve üssün yerleşimini öğren.', 'Radar İstasyonu sana gelen filoyu haber verir. Seviyesi yükseldikçe gelen gemiler hakkında daha çok şey söyler.'], link: 'Saldırı adım adım' },
      { label: '03 / Filonu gönder', title: 'Her kalkış bir karardır.', paragraphs: ['Her gemi türünün kendi görevi vardır: biri ateşi üstüne çeker, biri uzaktan vurur, biri diğerlerini onarır. Seçtiğin en yavaş gemi filonun hızını belirler.', 'Önce savunan filoyla meydanda karşılaşırsın, sonra üsse girersin. Gemilerini sen dizer, hedeflerini sen gösterirsin. Ganimeti kargo roketi eve getirir.'], link: 'Savaş ve yıldızlar' },
      { label: '04 / Ekibini bul', title: 'Kupa için savaş. Klanınla yan yana dur.', paragraphs: ['Sıralamadaki yerini kupa belirler. Kupası senden yüksek olan rakip daha çok kupa verir.', 'Klanın kendi sohbeti vardır ve aynı klandaki oyuncular birbirine saldıramaz.'], link: 'Kupa ve klan' },
    ],
    shipsTitle: 'Her geminin bir görevi var.', shipsIntro: 'On altı gemi türünden üçü. Önce görevi, sonra gemiyi seç.',
    shipNames: ['Sürü', 'Nişancı', 'Kalkan'], ships: ['Ucuz ve kalabalık. Önde uçar ve ateşi üstüne çeker.', 'Uzaktan vurur ama dayanıksızdır. Önünde dayanıklı bir gemi ister.', 'Çok dayanıklıdır. Arkasındaki gemileri korur.'],
    startTitle: 'İlk emirlerin.', steps: [
      { title: 'Oyunu dene', body: 'Bir eğitim üssünde başla. Hesap açmadan önce yapı kur, gemi üret ve bir savaş yap.' },
      { title: 'Komutanını oluştur', body: 'Eğitimden sonra komutan adını seç. Zaten oynuyorsan giriş yap ve kendi üssünle devam et.' },
      { title: 'Galaksiye katıl', body: 'Kendi üssünü kur ve ilk filonu terk edilmiş bir üsse gönder. Orada kupa kaybetmezsin.' },
    ],
    faqTitle: 'Komutayı almadan önce.', faq: [
      { title: 'Astera Online nasıl bir oyun?', body: '3D galakside geçen, kalıcı ve çok oyunculu bir uzay strateji oyunudur. Üs kurar, rakip komutanları keşfeder ve onlarla filonla savaşırsın.' },
      { title: 'Sürekli çevrimiçi olmam gerekir mi?', body: 'Hayır. Uçuşlar ve inşaatlar sen yokken de sürer. Döndüğünde emirlerinin sonucunu görürsün.' },
      { title: 'Üssümü kaybedebilir miyim?', body: 'Hayır. Üssünü kimse alamaz. Bir saldırı kaynaklarının bir kısmını götürebilir ve evde bıraktığın gemilere hasar verebilir.' },
      { title: 'Kuralları nereden öğrenebilirim?', body: 'Herkese açık Wiki yapıları, gemileri, saldırıyı, ganimeti ve kalkanı kısa sayfalarda anlatır. Hesap açmadan okuyabilirsin.' },
    ],
    readingTitle: 'Kalkıştan önce öğren.', readingIntro: 'Herkese açık Wiki kuralları kısa sayfalarda anlatır. Hesap gerekmez.', reading: ['İlk günün', 'Saldırı adım adım', 'Hangi gemi ne işe yarar?'],
    closing: 'Sıradaki hamlen burada başlıyor.', closingText: 'Komutanını oluşturmadan önce eğitim üssünü dene.', privacy: 'Gizlilik tercihleri', copyright: 'Kalıcı, çok oyunculu uzay strateji oyunu.',
  },
  fr: {
    title: 'Astera Online — Stratégie spatiale multijoueur', description: 'Bâtissez votre base, observez vos rivaux et décidez quand risquer votre flotte. Astera Online est un jeu de stratégie spatiale multijoueur persistant.',
    eyebrow: 'Une galaxie vivante. Votre prochain coup.', headline: ['La flotte est la mise.', 'Le renseignement, votre avantage.'], intro: 'Commandez une base dans une galaxie multijoueur persistante. Développez votre économie, découvrez les défenses rivales et choisissez les cibles qui méritent votre flotte.',
    explore: 'Découvrir le jeu', skip: 'Aller au contenu', scroll: 'Explorer la galaxie', art: 'Univers Astera Online · illustration promotionnelle', guide: 'Lire le guide',
    chapters: [
      { label: '01 / Bâtir votre base', title: 'Un foyer à bâtir. Une base à défendre.', paragraphs: ['Votre base est le cœur de votre stratégie. Collectez des ressources, améliorez vos bâtiments, produisez des vaisseaux et préparez la suite par la recherche.', 'Personne ne peut vous prendre votre base. Une attaque peut pourtant emporter des ressources : placez bien vos tours et laissez des vaisseaux chez vous avant de quitter le jeu.'], link: 'Bâtiments de la base' },
      { label: '02 / Lire l’inconnu', title: 'La meilleure arme : une meilleure information.', paragraphs: ['Vous ne savez pas comment un rival se défend avant d’avoir regardé. Envoyez une sonde pour connaître le plan de sa base avant le départ de votre flotte.', 'Votre Station radar vous avertit quand une flotte approche. Plus son niveau est élevé, plus elle en dit sur les vaisseaux qui arrivent.'], link: 'Une attaque, étape par étape' },
      { label: '03 / Engager votre flotte', title: 'Chaque départ est une décision.', paragraphs: ['Chaque type de vaisseau a son rôle : l’un attire les tirs, un autre frappe de loin, un autre répare. Le vaisseau choisi le plus lent fixe la vitesse.', 'Vous affrontez d’abord la flotte de défense dans l’espace, puis vous entrez dans la base. Vous placez vos vaisseaux et leur donnez des cibles. Une fusée cargo rapporte le butin.'], link: 'Bataille et étoiles' },
      { label: '04 / Trouver vos alliés', title: 'Combattez pour les trophées. Avancez avec un clan.', paragraphs: ['Les trophées décident de votre place au classement. Un rival qui en a plus que vous en rapporte plus.', 'Un clan a sa propre discussion, et ses membres ne peuvent pas s’attaquer entre eux.'], link: 'Trophées et clans' },
    ],
    shipsTitle: 'Un rôle pour chaque coque.', shipsIntro: 'Trois des seize types de vaisseaux. Choisissez le rôle avant le vaisseau.', shipNames: ['Essaim', 'Tireur', 'Bouclier'], ships: ['Peu cher et nombreux. Il vole devant et attire les tirs.', 'Frappe de loin mais reste fragile. Il lui faut un vaisseau résistant devant.', 'Très résistant. Il couvre les vaisseaux derrière lui.'],
    startTitle: 'Vos premiers ordres.', steps: [
      { title: 'Essayer le jeu', body: 'Commencez sur une base d’entraînement. Construisez, produisez des vaisseaux et livrez une bataille avant de créer un compte.' },
      { title: 'Créer votre commandant', body: 'Choisissez le nom de votre commandant après l’entraînement. Vous jouez déjà ? Connectez-vous pour retrouver votre base.' },
      { title: 'Rejoindre la galaxie', body: 'Bâtissez votre propre base et envoyez votre première flotte vers une base abandonnée. Vous n’y perdez pas de trophées.' },
    ],
    faqTitle: 'Avant de prendre le commandement.', faq: [
      { title: 'Quel type de jeu est Astera Online ?', body: 'Un jeu de stratégie spatiale multijoueur persistant avec une galaxie 3D. Bâtissez une base, observez vos rivaux et affrontez-les avec votre flotte.' },
      { title: 'Faut-il rester connecté ?', body: 'Non. Les vols et les constructions continuent pendant votre absence. À votre retour, vous voyez le résultat de vos ordres.' },
      { title: 'Puis-je perdre ma base ?', body: 'Non. Personne ne peut prendre votre base. Une attaque peut emporter une partie de vos ressources et endommager les vaisseaux restés chez vous.' },
      { title: 'Où apprendre les règles ?', body: 'Le Wiki public explique les bâtiments, les vaisseaux, les attaques, le butin et le bouclier en pages courtes. Sans compte, en anglais et en turc.' },
    ],
    readingTitle: 'Comprendre avant le départ.', readingIntro: 'Le Wiki public explique les règles en pages courtes. Sans compte. Disponible en anglais et en turc.', reading: ['Votre premier jour', 'Une attaque, étape par étape', 'Le rôle de chaque vaisseau'], closing: 'Votre prochain coup commence ici.', closingText: 'Essayez la base d’entraînement avant de créer votre commandant.', privacy: 'Choix de confidentialité', copyright: 'Un jeu de stratégie spatiale multijoueur persistant.',
  },
  de: {
    title: 'Astera Online — Mehrspieler-Weltraumstrategie', description: 'Baue deine Basis, erkunde rivalisierende Kommandanten und entscheide, wann du deine Flotte riskierst. Astera Online ist ein persistentes Weltraum-Strategiespiel.',
    eyebrow: 'Eine lebendige Galaxie. Dein nächster Zug.', headline: ['Die Flotte ist dein Einsatz.', 'Wissen ist dein Vorteil.'], intro: 'Führe eine Basis in einer persistenten Mehrspieler-Galaxie. Entwickle deine Wirtschaft, erkunde die Verteidigung deiner Rivalen und wähle Ziele, die deine Flotte wert sind.',
    explore: 'Spiel entdecken', skip: 'Zum Inhalt', scroll: 'Galaxie entdecken', art: 'Astera-Online-Universum · Werbeillustration', guide: 'Spielanleitung lesen',
    chapters: [
      { label: '01 / Deine Basis bauen', title: 'Eine Heimat zum Bauen. Eine Basis zum Verteidigen.', paragraphs: ['Deine Basis ist das Herz deiner Strategie. Sammle Ressourcen, baue Gebäude aus, stelle Schiffe her und erforsche deinen nächsten Schritt.', 'Niemand kann dir deine Basis nehmen. Ein Angriff kann trotzdem Ressourcen kosten. Stelle deine Türme gut auf und lass Schiffe zu Hause, bevor du das Spiel schließt.'], link: 'Gebäude der Basis' },
      { label: '02 / Das Unbekannte erkunden', title: 'Deine beste Waffe ist bessere Aufklärung.', paragraphs: ['Wie ein Rivale verteidigt ist, weißt du erst, wenn du nachsiehst. Schicke eine Sonde und lerne den Aufbau der Basis kennen, bevor deine Flotte startet.', 'Deine Radarstation warnt dich vor einer Flotte, die zu dir fliegt. Je höher ihre Stufe, desto mehr verrät sie über die Schiffe.'], link: 'Ein Angriff, Schritt für Schritt' },
      { label: '03 / Die Flotte entsenden', title: 'Jeder Start ist eine Entscheidung.', paragraphs: ['Jeder Schiffstyp hat seine Aufgabe: Einer zieht das Feuer auf sich, einer trifft aus der Ferne, einer repariert die anderen. Das langsamste gewählte Schiff bestimmt das Tempo.', 'Zuerst triffst du im freien Raum auf die verteidigende Flotte, dann dringst du in die Basis ein. Du stellst deine Schiffe auf und gibst ihnen Ziele. Eine Frachtrakete bringt die Beute nach Hause.'], link: 'Schlacht und Sterne' },
      { label: '04 / Verbündete finden', title: 'Kämpfe um Trophäen. Steh zu deinem Clan.', paragraphs: ['Trophäen bestimmen deinen Platz in der Rangliste. Ein Rivale mit mehr Trophäen bringt mehr.', 'Ein Clan hat seinen eigenen Chat, und seine Mitglieder können sich nicht angreifen.'], link: 'Trophäen und Clans' },
    ],
    shipsTitle: 'Für jeden Rumpf eine Aufgabe.', shipsIntro: 'Drei der sechzehn Schiffstypen. Wähle zuerst die Aufgabe, dann das Schiff.', shipNames: ['Schwarm', 'Scharfschütze', 'Schild'], ships: ['Billig und zahlreich. Er fliegt voraus und zieht das Feuer auf sich.', 'Trifft aus der Ferne, hält aber wenig aus. Er braucht ein robustes Schiff davor.', 'Sehr robust. Er deckt die Schiffe dahinter.'],
    startTitle: 'Deine ersten Befehle.', steps: [
      { title: 'Das Spiel ausprobieren', body: 'Beginne auf einer Übungsbasis. Baue, stelle Schiffe her und kämpfe eine Schlacht, bevor du ein Konto erstellst.' },
      { title: 'Kommandanten erstellen', body: 'Wähle nach der Übung den Namen deines Kommandanten. Spielst du schon? Melde dich an und mach mit deiner Basis weiter.' },
      { title: 'Die Galaxie betreten', body: 'Baue deine eigene Basis und schicke deine erste Flotte zu einer verlassenen Basis. Dort verlierst du keine Trophäen.' },
    ],
    faqTitle: 'Bevor du das Kommando übernimmst.', faq: [
      { title: 'Was für ein Spiel ist Astera Online?', body: 'Ein persistentes Mehrspieler-Weltraumstrategiespiel mit einer 3D-Galaxie. Baue eine Basis, erkunde Rivalen und kämpfe mit deiner Flotte gegen sie.' },
      { title: 'Muss ich online bleiben?', body: 'Nein. Flüge und Bauarbeiten laufen in deiner Abwesenheit weiter. Beim nächsten Besuch siehst du, was deine Befehle gebracht haben.' },
      { title: 'Kann ich meine Basis verlieren?', body: 'Nein. Niemand kann deine Basis übernehmen. Ein Angriff kann einen Teil deiner Ressourcen kosten und die Schiffe zu Hause beschädigen.' },
      { title: 'Wo finde ich die Regeln?', body: 'Das öffentliche Wiki erklärt Gebäude, Schiffe, Angriffe, Beute und den Schild auf kurzen Seiten. Ohne Konto, auf Englisch und Türkisch.' },
    ],
    readingTitle: 'Vor dem Start verstehen.', readingIntro: 'Das öffentliche Wiki erklärt die Regeln auf kurzen Seiten. Ohne Konto. Auf Englisch und Türkisch verfügbar.', reading: ['Dein erster Tag', 'Ein Angriff, Schritt für Schritt', 'Wofür jedes Schiff da ist'], closing: 'Dein nächster Zug beginnt hier.', closingText: 'Probiere die Übungsbasis, bevor du deinen Kommandanten erstellst.', privacy: 'Datenschutzeinstellungen', copyright: 'Ein persistentes Mehrspieler-Weltraumstrategiespiel.',
  },
  es: {
    title: 'Astera Online — Estrategia espacial multijugador', description: 'Construye tu base, explora a tus rivales y decide cuándo arriesgar tu flota. Astera Online es un juego de estrategia espacial multijugador persistente.',
    eyebrow: 'Una galaxia viva. Tu próximo movimiento.', headline: ['La flota es tu apuesta.', 'La información, tu ventaja.'], intro: 'Dirige una base en una galaxia multijugador persistente. Desarrolla tu economía, descubre las defensas rivales y decide qué objetivos merecen tu flota.',
    explore: 'Descubre el juego', skip: 'Saltar al contenido', scroll: 'Explora la galaxia', art: 'Universo de Astera Online · ilustración promocional', guide: 'Leer la guía',
    chapters: [
      { label: '01 / Construye tu base', title: 'Un hogar que construir. Una base que defender.', paragraphs: ['Tu base es el centro de tu estrategia. Recoge recursos, mejora edificios, produce naves e investiga tu próximo paso.', 'Nadie puede quitarte la base. Aun así, un ataque puede llevarse recursos: coloca bien tus torres y deja naves en casa antes de cerrar el juego.'], link: 'Edificios de la base' },
      { label: '02 / Lee lo desconocido', title: 'La mejor arma es una mejor información.', paragraphs: ['No sabes cómo se defiende un rival hasta que miras. Envía una sonda y conoce la disposición de su base antes de que salga tu flota.', 'Tu Estación de radar te avisa cuando una flota va hacia ti. Cuanto más alto es su nivel, más te dice sobre las naves que llegan.'], link: 'Un ataque, paso a paso' },
      { label: '03 / Envía tu flota', title: 'Cada despegue es una decisión.', paragraphs: ['Cada tipo de nave tiene su función: una atrae el fuego, otra ataca de lejos, otra repara a las demás. La nave elegida más lenta marca el ritmo.', 'Primero te enfrentas a la flota defensora en el espacio y después entras en la base. Tú colocas las naves y les das objetivos. Un cohete de carga trae el botín a casa.'], link: 'Batalla y estrellas' },
      { label: '04 / Encuentra aliados', title: 'Lucha por trofeos. Avanza con tu clan.', paragraphs: ['Los trofeos deciden tu puesto en la clasificación. Un rival con más trofeos da más.', 'Un clan tiene su propio chat y sus miembros no pueden atacarse entre sí.'], link: 'Trofeos y clanes' },
    ],
    shipsTitle: 'Una función para cada nave.', shipsIntro: 'Tres de los dieciséis tipos de nave. Elige la función antes que la nave.', shipNames: ['Enjambre', 'Francotirador', 'Escudo'], ships: ['Barato y numeroso. Vuela delante y atrae el fuego.', 'Dispara de lejos pero es frágil. Necesita una nave resistente delante.', 'Muy resistente. Cubre a las naves de detrás.'],
    startTitle: 'Tus primeras órdenes.', steps: [
      { title: 'Prueba el juego', body: 'Empieza en una base de práctica. Construye, produce naves y libra una batalla antes de crear una cuenta.' },
      { title: 'Crea tu comandante', body: 'Elige el nombre de tu comandante después de la práctica. ¿Ya juegas? Inicia sesión y continúa con tu base.' },
      { title: 'Entra en la galaxia', body: 'Construye tu propia base y envía tu primera flota a una base abandonada. Allí no pierdes trofeos.' },
    ],
    faqTitle: 'Antes de tomar el mando.', faq: [
      { title: '¿Qué tipo de juego es Astera Online?', body: 'Un juego de estrategia espacial multijugador persistente con una galaxia 3D. Construye una base, explora a tus rivales y lucha contra ellos con tu flota.' },
      { title: '¿Debo seguir conectado?', body: 'No. Los vuelos y las construcciones continúan mientras estás fuera. Al volver verás el resultado de tus órdenes.' },
      { title: '¿Puedo perder mi base?', body: 'No. Nadie puede quitarte la base. Un ataque puede llevarse parte de tus recursos y dañar las naves que dejaste en casa.' },
      { title: '¿Dónde aprendo las reglas?', body: 'El Wiki público explica edificios, naves, ataques, botín y escudo en páginas cortas. Sin cuenta, en inglés y turco.' },
    ],
    readingTitle: 'Aprende antes de despegar.', readingIntro: 'El Wiki público explica las reglas en páginas cortas. Sin cuenta. Disponible en inglés y turco.', reading: ['Tu primer día', 'Un ataque, paso a paso', 'Para qué sirve cada nave'], closing: 'Tu próximo movimiento empieza aquí.', closingText: 'Prueba la base de práctica antes de crear tu comandante.', privacy: 'Opciones de privacidad', copyright: 'Un juego de estrategia espacial multijugador persistente.',
  },
  ja: {
    title: 'Astera Online — マルチプレイヤー宇宙戦略ゲーム', description: '基地を築き、ライバルを偵察し、艦隊を投入する時を決めよう。Astera Onlineは進み続けるマルチプレイヤー宇宙戦略ゲームです。',
    eyebrow: '動き続ける銀河。次の一手は、あなたに。', headline: ['艦隊を賭ける。', '情報で差をつける。'], intro: '進み続けるマルチプレイヤー銀河で、あなたの基地を指揮しよう。経済を育て、ライバルの守りを探り、艦隊を投入する価値のある目標を選ぶ。',
    explore: 'ゲームを知る', skip: '本文へ移動', scroll: '銀河を探索', art: 'Astera Onlineの世界 · プロモーションアート', guide: 'ガイドを読む',
    chapters: [
      { label: '01 / 基地を築く', title: '育てる我が家。守るべき基地。', paragraphs: ['基地は戦略の中心です。資源を回収し、建物を強化し、艦船を建造して、次の一歩を研究しましょう。', '基地が奪われることはありません。ただし攻撃で資源を失うことはあります。砲塔をうまく配置し、ゲームを閉じる前に艦船を残しておきましょう。'], link: '基地の建物' },
      { label: '02 / 未知を読む', title: '最高の武器は、より確かな情報。', paragraphs: ['ライバルの守りは、調べるまで分かりません。艦隊を送る前に探査機を飛ばし、基地の配置を確かめましょう。', 'レーダー基地は、あなたに向かう艦隊を知らせます。レベルが高いほど、近づく艦船のことが詳しく分かります。'], link: '攻撃の手順' },
      { label: '03 / 艦隊を投入する', title: 'すべての出航が、決断になる。', paragraphs: ['艦種にはそれぞれ役割があります。砲火を引きつける艦、遠くから撃つ艦、味方を修理する艦。選んだ中で最も遅い艦が速度を決めます。', 'まず宇宙で防衛艦隊と戦い、次に基地へ突入します。艦船の配置も目標もあなたが決めます。戦利品は貨物ロケットが持ち帰ります。'], link: '戦闘と星' },
      { label: '04 / 仲間を見つける', title: 'トロフィーを争い、クランと並び立つ。', paragraphs: ['順位はトロフィーで決まります。自分よりトロフィーの多い相手ほど、多く得られます。', 'クランには専用のチャットがあり、メンバー同士は攻撃できません。'], link: 'トロフィーとクラン' },
    ],
    shipsTitle: 'すべての艦に、役割がある。', shipsIntro: '16種類の艦船のうちの3種。艦を選ぶ前に、役割を決めよう。', shipNames: ['スウォーム', 'スナイパー', 'シールド'], ships: ['安くて数が多い。先頭を飛び、砲火を引きつける。', '遠くから撃つが打たれ弱い。前に頑丈な艦が必要。', '非常に頑丈。後ろの艦を守る。'],
    startTitle: '最初の命令。', steps: [
      { title: 'ゲームを試す', body: '練習用の基地から始めましょう。アカウント作成前に、建設、艦船の建造、戦闘を体験できます。' },
      { title: '司令官を作成する', body: '練習の後に司令官の名前を決めます。すでにプレイしている場合は、ログインして自分の基地で続けましょう。' },
      { title: '銀河に参加する', body: '自分の基地を築き、最初の艦隊を放棄された基地へ送りましょう。そこではトロフィーを失いません。' },
    ],
    faqTitle: '指揮を始める前に。', faq: [
      { title: 'Astera Onlineはどんなゲーム？', body: '3D銀河を舞台とした、進み続けるマルチプレイヤー宇宙戦略ゲームです。基地を築き、ライバルを偵察し、艦隊で戦います。' },
      { title: '常にオンラインでいる必要は？', body: 'ありません。離れている間も航行と建設は続きます。次に訪れた時に命令の結果を確認できます。' },
      { title: '基地を失うことはある？', body: 'ありません。基地は誰にも奪われません。ただし攻撃で資源の一部を失い、残した艦船が損傷することはあります。' },
      { title: 'ルールはどこで学べる？', body: '公開Wikiで建物、艦船、攻撃、戦利品、シールドを短いページで説明しています。アカウントは不要で、英語とトルコ語で読めます。' },
    ],
    readingTitle: '出航する前に、知ろう。', readingIntro: '公開Wikiでルールを短いページにまとめています。アカウントは不要です。英語とトルコ語で利用できます。', reading: ['最初の一日', '攻撃の手順', '艦船ごとの役割'], closing: '次の一手は、ここから。', closingText: '司令官を作成する前に、練習用の基地を試しましょう。', privacy: 'プライバシー設定', copyright: '進み続けるマルチプレイヤー宇宙戦略ゲーム。',
  },
};
