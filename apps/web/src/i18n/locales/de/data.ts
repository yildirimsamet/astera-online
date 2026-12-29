/**
 * THE NAMED THINGS, AND THE SENTENCES THE GAME SAYS ABOUT THEM.
 *
 * `packages/rules` owns the numbers and stays language-free (it is the shared
 * source of truth for the server and the simulator, and a translation table in
 * there would be I/O by another name). So every NAME a player reads lives here,
 * keyed by the same id the rules use.
 */

export const vocabulary = {
  building: {
    CORE: { name: 'Befehlskern', tag: 'Hebt die Levelgrenze', role: "Bestimmt die Stufengrenzen der Anlagen außer dem Hangar. Auf dem Heimatplaneten öffnet er Kolonieplätze auf Stufe 9, 13 und 16.", detail: "Bestimmt die Stufengrenzen dieser Welt außer dem Hangar mit seiner eigenen Grenze. Bestimmte Stufen schaffen Flugbuchten, Orbitplätze und Raum für Bodenabwehr. Er beschleunigt Instrumente und Satelliten außer dem Uplink. Gebäudeausbauten haben eigene Zeiten nach Typ und Stufe. Der Befehlskern des Heimatplaneten bestimmt Forschungszeiten und manche Voraussetzungen. Seine Stufen 9, 13 und 16 öffnen den ersten, zweiten und dritten Kolonieplatz." },
    REFINERY: { name: 'Legierungsraffinerie', tag: 'Erzeugt Legierung', role: 'Legierung pro Stunde und Legierungslagerung', detail: 'Jedes Level erhöht das passive Legierungseinkommen und die Menge, die gespeichert werden kann. Die meisten Konstruktionen und Rümpfe werden aus Legierungen finanziert, was viele zukünftige Wartezeiten verkürzt.' },
    EXTRACTOR: { name: 'Kristallextraktor', tag: 'Erzeugt Kristall', role: 'Kristall pro Stunde und Kristallspeicher', detail: 'Jedes Level erhöht das passive Kristalleinkommen und die Lagerung. Kristall ist die seltenere Hälfte der Kosten für fortschrittliche Hardware, Instrumente und Forschung.' },
    VAULT: { name: 'Speicher', tag: 'Erweitert Speicher', role: 'Erweitert den Ressourcenspeicher und lässt 10 % Spielraum für die nächsten passenden Legierungs- und Kristallhersteller-Upgrades. Die unteren 10 %, deren Produktionszeit auf 8 Stunden begrenzt ist, sind vor Überfällen sicher.', detail: 'Der Speicher wächst zunächst um seine erstellte Produktionsstundenleiter. Wenn diese Etage auf hohen Ebenen zu klein ist, wird Lager L erweitert, um 110 % der Legierungskosten der Legierungsraffinerie L→L+1 und des Kristallextraktors L→L+1 der Kristallkosten aufzunehmen. das daraus resultierende Stundenfenster gilt auch für Deuterium. Ein Überfall kann nicht die unteren 10 % des Lagers oder 8 Stunden der Produktion dieser Ressource erreichen. Der Speicher kämpft nicht und reduziert den eingehenden Schaden nicht.' },
    SHIPYARD: { name: 'Werft', tag: 'Schaltet Schiffe frei', role: 'Schaltet Rümpfe frei, beschleunigt den Schiffs- und Bodenverteidigungsbau und stellt Sondengenauigkeit und Tarnung ein', detail: 'Höhere Level eröffnen neue Rumpfklassen und fertigen Schiffe und Bodenverteidigungen schneller. Sie verbessern außerdem die Messwerte deiner Sonden und machen es schwerer, deine eigenen Sonden zu erfassen. Werftlevel fügen keine Warteschlangenplätze hinzu.' },
    HANGAR: { name: 'Hangar', tag: 'Platz für die Flotte', role: 'Flottenraum auf dieser Welt · bei jedem Kommandokern ausbaubar', detail: 'Jedes Schiff belegt Hangarraum nach seiner Größe, auch Schiffe außerhalb der Heimat; Bodenverteidigungen nicht. Ein voller Hangar baut und empfängt keine weiteren Schiffe, verliert aber nichts, was er bereits enthält. Jede Stufe kostet ein Drittel der Flotte, für die sie Platz schafft; die oberen Stufen kosten daher mehr, als eine Welt ohne ausgebauten Speicher auf einmal fassen kann.' },
    DEUTERIUM_PLANT: { name: 'Deuterium-Raffinerie', tag: 'Stellt Deuterium her', role: 'Deuterium pro Stunde und Brennstoffspeicher · die Obergrenze wird durch die Deuteriumsynthese festgelegt', detail: "Jede Stufe erhöht die Deuteriumproduktion pro Stunde und die Speicherkapazität. Deuterium ist der Treibstoff für Flottenflüge. Wenn die Deuterium-Raffinerie ihre Stufengrenze erreicht, erforsche die nächste Stufe der Deuteriumsynthese." },
  },

  instrument: {
    TELESCOPE: {
      name: 'Teleskop',
      tag: 'Sieht ferne Bewegung',
      role:
        'Identifiziert Bewegungen innerhalb seiner Reichweite; Die Uhrenplätze werden zu 1, 2, 3 und 4 bei L1, L3, L5 und L7. Still.',
      roleNone:
        'Identifiziert entfernte Bewegungen und lässt dich eine ausgewählte Welt still beobachten, um zu erfahren, ob ihre Flotte zu Hause ist. Erfordert einen Uplink im Orbit.',
      roleOwned:
        'Erweitert den Bereich, in dem sich bewegende Fahrzeuge identifiziert werden, und bietet stille Überwachungsplätze. Es gibt Intelligenz, keinen Schutz.',
      detail: 'Weitere Level erweitern die Bewegungskontaktsicht und enthüllen vorbeiziehende Asteroiden, wenn sie diesen Bereich betreten. Ein enthüllter Stein bleibt bekannt, bis er verschwunden ist. L1, L3, L5 und L7 bieten einen, zwei, drei und vier Silent-Watch-Slots. Ein Teleskop warnt niemals, dass eine Flotte auf dich gerichtet ist.',
    },
    RADAR: {
      name: 'Radar',
      tag: 'Erkennt, was kommt',
      role:
        'Erkennt Bewegungen innerhalb seines Kreises, verbessert die Sondenerkennung und markiert Bedrohungen, die auf diese Welt gerichtet sind, mit einer Ankunftszeit.',
      roleNone:
        /*
          IT SAYS "MOST", BECAUSE A BARE WORLD IS NOT BLIND TO SCOUTS.
          `detectChance` has a floor: a world with no Radar still catches about one
          probe in seven and is told. That is deliberate — the scan notification is
          what teaches a new commander the Radar exists at all. The copy said
          "unseen", which was simply false, and a sentence that oversells a purchase
          is the one thing a decision surface may not do.
        */
        'Erfordert einen Uplink im Orbit. Ohne Radar geben ankommende Flotten keine Ankunftswarnung und die meisten Sonden bleiben unbemerkt.',
      roleOwned:
        'Erkennt Bewegungen innerhalb seines Kreises ohne voraussichtliche Ankunftszeit und markiert Bedrohungen, die auf diese Welt abzielen, mit einer Ankunftszeit. L2 fügt die Peilung hinzu, L4 die grobe Größe und L5 die Ursprungswelt und die gesamte Flotte.',
      detail: "Radar erkennt ankommende Flotten und verbessert die Sondenerkennung. Stufe 1 zeigt die Ankunftszeit. Stufe 2 ergänzt die Richtung; Stufe 4 schätzt die Stärke. Stufe 5 zeigt Herkunft und Schiffe. Höhere Stufen vergrößern auch die Reichweite.",
    },
    AEGIS: {
      name: 'Aegis',
      tag: 'Schild des Planeten',
      role: 'Ein Planetenschild, das vor Einheiten Schaden erleidet und jede Stunde 35 % seines Maximums regeneriert.',
      roleNone:
        'Absorbiert Angriffsschaden vor Schiffen und Bodengeschützen und regeneriert sich dann ohne Ressourcen. Es liefert keine Informationen.',
      roleOwned:
        'Absorbiert Angriffsschaden vor Schiffen und Bodengeschützen und regeneriert jede Stunde 35 % seines Maximums. Es liefert keine Informationen.',
      detail: "Jede Stufe erhöht die maximalen Schild-HP. Aktives Aegis nimmt Kampfschaden vor Schiffen und Bodenverteidigung auf. Jede aktive Stufe verringert außerdem den Strahlungsschaden an Schiffen auf diesem Planeten um 1 HP/min. Bei null HP endet der Strahlungsschutz. Nach einer Entleerung im Kampf beginnt die Aufladung nach 15 Minuten; EMP kann sie weiter verzögern. Die Aufladung kostet keine Ressourcen. Ohne kampffähige Einheiten kann Aegis den Planeten nicht allein verteidigen. Es liefert keine Aufklärung.",
    },
    VEIL: {
      name: 'Schleier',
      tag: 'Tarnt vor Teleskopen',
      role: "Verschlechtert, was jedes Teleskop über dich lesen kann.",
      roleNone:
        'Kann deinen Flottenstatus für ein gegnerisches Teleskop unlesbar machen. Er verbirgt Informationen, erfindet aber weder falsche Messwerte, noch stoppt er Sonden.',
      roleOwned:
        'Kann deinen Flottenstatus für ein gegnerisches Teleskop unlesbar machen. Er verbirgt Informationen, erfindet aber weder falsche Messwerte, noch stoppt er Sonden.',
      detail: 'Ein stärkerer Schleier macht stärkere Teleskopwerte zunichte und verringert die Genauigkeit der Werftsonde. Er verbirgt deinen Zustand; er erfindet keine falschen Daten und blockiert keine eingehende Sonde.',
    },
  },

  satellite: {
    UPLINK: {
      name: 'Uplink',
      tag: 'Öffnet Teleskop, Radar',
      role:
        'Erforderlich, um ein Teleskop oder Radar auf dieser Welt zu installieren. Es nutzt einen Orbitplatz und bietet keinen Produktions- oder Verteidigungsbonus.',
      blurb:
        'Ein Kommunikationsrelais, das das Teleskop und das Radar freischaltet. Es erweitert die Sicht nicht von alleine.',
      detail: 'Installiere ihn einmal, um Teleskop und Radar auf dieser Welt baubar zu machen. Er belegt einen Orbitplatz und braucht nie eigene Level.',
    },
    FOUNDRY: {
      name: 'Gießerei',
      tag: 'Mehr Produktion',
      role:
        'Erhöht die passive Legierungs-, Kristall- und Deuteriumproduktion dieser Welt um 6 %.',
      blurb:
        'Unterstützt die Produktion aus dem Orbit und erhöht alle drei stündlichen Ressourcenströme sowie die daraus abgeleiteten Werke und Speicherkapazitäten.',
      detail: 'Die Gießerei wendet einen Multiplikator von 1,06 auf die passive Legierungs-, Kristall- und Deuteriumproduktion auf dieser Welt an. Damit erhöhen sich auch die daraus abgeleiteten Arbeits- und Lagergrenzen; Der Überfall-geschützte Betrag des Speichers gilt nicht. Es wirkt sich nicht auf Bergbauladeräume oder Schlachtzugsfracht aus.',
    },
    DERRICK: {
      name: 'Derrick',
      tag: 'Besseres Bergbauschiff',
      role:
        'Verleiht jedem Prospektor dieser Welt die 2-fache Tragfähigkeit und die 1,5-fache Reisegeschwindigkeit.',
      blurb:
        'Unterstützt die Bergbauschiffe dieser Welt aus dem Orbit. Größere Laderäume erhöhen die Anzahl der Transporte, während eine schnellere Reise ihre Chance erhöht, einen umkämpften Asteroiden rechtzeitig zu erreichen.',
      detail: 'Es multipliziert die Tragfähigkeit des Prospektoren mit dem 2-fachen und die Geschwindigkeit mit dem 1,5-fachen. Die Erforschung von Prospektor Holds vervielfacht den verbesserten Laderaum erneut. Der Derrick wechselt nur Bergbaufahrzeuge; Überfall-Fracht ist davon nicht betroffen.',
    },
    BEACON: {
      name: 'Leuchtfeuer',
      tag: 'Schnellere Flotten',
      role:
        'Lässt hier gestartete Überfall-, Transfer-, Handels- und Clan-Hilfsflotten auf beiden Strecken 1,2-mal schneller reisen.',
      blurb:
        'Ein Navigationszeichen für Überfall-, Transfer-, Handels- und Clan-Hilfsflotten. Kürzere Flüge bedeuten ein kürzeres Zeitfenster, in dem deine Verteidigung unterwegs ist.',
      detail: 'Sein Geschwindigkeitsmultiplikator von 1,2 gilt für ausgehende und zurückkehrende Überfall-, Transfer-, Handels- und Clan-Hilfsflotten, die hier gestartet werden. Es wirkt sich nicht auf Siedlungsflotten oder Prospektoren aus und es ändert weder Angriffs-, Rüstungs-, Fracht- noch Treibstoffkosten.',
    },
  },

  /**
   * THE THREE ROLES A FIGHT IS DECIDED BY, plus the one that is prey.
   *
   * Named separately from `hull.*.family` on purpose. Family is a PURCHASING
   * taxonomy — where a hull sits in the shipyard — and it runs at right angles to
   * this one: a Pike is Offensive and a Rampart Defensive, and the Rampart beats
   * the Pike. Teaching the two with one word was how the interface came to imply
   * the opposite of the rule it enforces.
   */
  combatClass: {
    SKIRMISHER: { name: 'Scharmützler', tag: 'Stark gegen Bollwerk; schwach gegen Lanze' },
    BULWARK: { name: 'Bollwerk', tag: 'Stark gegen Lanze; schwach gegen Scharmützler' },
    LANCE: { name: 'Lanze', tag: 'Stark gegen Scharmützler; schwach gegen Bollwerk' },
    SUPPORT: { name: '-Unterstützung', tag: 'Unbewaffnet; abgedeckt, solange Kriegsschiffe leben' },
    PHYSICAL: { name: "Physisch", tag: "Kein Klassenbonus; Position und Reichweite entscheiden" },
  },

  hull: {
    DART: {
      name: 'Dart', tag: 'Zerbrechlicher Speed-Überfaller', role: "Das schnellste Einstiegskampfschiff. Seine Rumpfstärke ist gering.",
      pitch: "Hohe Geschwindigkeit verkürzt die Zeit fern vom Heimatplaneten. Die geringe Rumpfstärke erhöht das Verlustrisiko.",
      detail: "Ein günstiges Kampfschiff der Klasse Scharmützler. Es ist gegen Schiffe der Klasse Bollwerk im Vorteil und gegen die Klasse Lanze im Nachteil. Seine Geschwindigkeit eignet sich für kurze Angriffe. Prüfe vor dem Start die Verteidigungsklassen des Ziels; seine Rumpfstärke ist gering.",
    },
    PIKE: {
      name: 'Hecht', tag: 'Einstiegslanzenrumpf', role: 'Zu Darts Preis greift es härter an und hat weniger Hülle, mit Klassenvorteil gegenüber Scharmützlern.',
      pitch: 'Der Angriff übersteigt die Rumpfstärke: Eine härtere Eröffnungssalve erkauft ein zerbrechlicheres Schiff.',
      detail: 'Pike ist eine Einstiegslanze, die Scharmützler wie Dart und Thorn jagt. Für den Dart-Preis erhält man mehr Angriff und weniger Rumpf und fliegt langsamer. Bollwerkrümpfe und Bastionen wirken dem entgegen, sodass eine reine Pikenflotte eine klare und wirksame Antwort hat.',
    },
    RAMPART: {
      name: 'Wall', tag: 'Eintrittsfestung', role: 'Zum Preis des Wächters erhält man mehr Haltbarkeit, greift aber weniger an und verlangsamt die Flotte stärker.',
      pitch: 'Absorbiert Lanzenfeuer effizient; anfällig für Scharmützlerschwärme.',
      detail: 'Ein langsamer Linienrumpf der Bollwerkklasse. Es erkauft Überleben statt Angriff und eignet sich am besten, wenn die Reisezeit weniger wichtig ist als das Halten der Formation.',
    },
    WARDEN: {
      name: 'Aufseher', tag: 'Mobile Begleitung', role: 'Zum Rampart-Preis greift es härter an und fliegt schneller, hat aber weniger Hülle.',
      pitch: 'Tauscht einen Teil der Festungshaltbarkeit gegen Angriff und gemischtes Flottentempo.',
      detail: 'Warden ist eine mobile Bollwerk-Eskorte mit demselben Ressourcenpreis wie Rampart. Sein reiner Angriff und seine Geschwindigkeit sind höher und seine Hüllenstärke ist geringer. Wall passt zu einer statischen Wand; Warden passt zu einer gemischten Flotte, die Tempo braucht.',
    },
    COURIER: {
      name: 'Kurier', tag: 'Schneller leichter Transport', role: 'Einstiegsfrachtrumpf; schnell, leicht geschützt und unbewaffnet.',
      pitch: 'Hält mit Festungs- und Lanzenflotten Schritt, verlangsamt aber die schnellsten Scharmützlerformationen.',
      detail: 'Ein Unterstützungsrumpf für Beute, Transfers und Siedlung. Es verursacht keinen Schaden und ist nur geschützt, solange die Kampfeskorte überlebt.',
    },
    VIPER: {
      name: 'Viper', tag: 'Effizienter Überfaller', role: 'Geschwindigkeit der Stufe zwei und besseres Überleben als Dart.',
      pitch: "Mehr Angriff und Rumpfstärke als Dart bei gleicher Basisgeschwindigkeit.",
      detail: 'Ein forschungsfreier Scharmützler der zweiten Stufe. Dart bleibt billiger, während beide Rümpfe die gleiche Geschwindigkeit haben. Viper setzt sein größeres Engagement in mehr Angriff, Rumpf, Ladung und eine bessere Kampfeffizienz bei gleichen Kosten um.',
    },
    TALON: {
      name: 'Kralle', tag: 'Schwerer Stürmer', role: 'Zum Viper-Preis greift es wesentlich härter an, hat weniger Hülle, fliegt langsamer und kontert Scharmützler.',
      pitch: 'Angriff übersteigt Hüllenstärke; Ein zerbrechlicheres Schiff gleicht seinen höheren Schaden aus.',
      detail: 'Ein Schadensrumpf der Lanzenklasse für entwickelte Werften. Bollwerk-Marken sind immer noch wichtiger als ihr Stufenvorteil.',
    },
    STRONGHOLD: {
      name: 'Festung', tag: 'Schwerer Rumpf', role: 'Zum Sentinel-Preis hat es die höchste Haltbarkeit der Stufe 2, aber weniger Angriff und Geschwindigkeit.',
      pitch: 'Baut eine Mauer, wenn das Überleben wichtiger ist als die Ankunftszeit.',
      detail: 'Ein Bollwerk im Festungsprofil. Sein hoher Rumpf verankert Flotten, während Scharmützler und Langzeitexponierung klare Kosten bleiben.',
    },
    SENTINEL: {
      name: 'Sentinel', tag: 'Eskorte der zweiten Stufe', role: 'Zum Stronghold-Preis greift es härter an und fliegt schneller, hat aber weniger Hülle.',
      pitch: 'Tauscht Festungshaltbarkeit gegen Angriffs- und Flottentempo.',
      detail: 'Eine mobile Bollwerk-Eskorte, die Transporte schützt, ohne das Stronghold-Reiseprofil zu erzwingen.',
    },
    WAYFARER: {
      name: 'Wanderer', tag: 'Ausgewogener Transport', role: 'Mehr Kapazität als Kurier; langsamer, aber immer noch flexibel.',
      pitch: 'Die mittlere Wahl zwischen schnellem Kurier und Atlas mit hoher Kapazität.',
      detail: 'Ein Unterstützungstransporter der zweiten Stufe für größere Überfälle und Transfers. Es bleibt unbewaffnet und ist auf Kampfeskorten angewiesen.',
    },
    TEMPEST: {
      name: 'Sturm', tag: 'Fortgeschrittener Speed-Überfaller', role: 'Scharmützler der Stufe 3 mit Forschungszugriff; teilt sich die höchste reine Kampfgeschwindigkeit mit Dart, Viper und Corsair.',
      pitch: 'Late-Game-Geschwindigkeit mit verbesserter Effizienz, immer noch kein Linienschiff.',
      detail: 'Ein fortgeschrittener Überfaller, freigeschaltet durch Technik und Schiffskraft. Es behält ein fragiles Profil bei, sodass Wände und Theken in den unteren Ebenen weiterhin relevant bleiben.',
    },
    BALLISTA: {
      name: 'Balliste', tag: 'Fortgeschrittener Stürmer', role: 'Zum Preis von Tempest greift es wesentlich härter an, hat weniger Hülle und fliegt langsamer als eine Lanze der Stufe drei.',
      pitch: 'Der Angriff übersteigt die Hüllenstärke, aber hoher Schaden rettet ihn nicht vor der rechten Bollwerkswand.',
      detail: 'Ein Angriffsrumpf der Stufe 3, der Ingenieurskunst und Schiffskraft erfordert. Er belohnt ein informiertes Ziel und nicht die blinde Produktion einer Monoflotte.',
    },
    LEVIATHAN: {
      name: 'Leviathan', tag: 'Fortgeschrittene Festung', role: 'Zum Preis des Prätorianers erhält man mehr Hülle, aber weniger Angriff und Geschwindigkeit für eine Mauer der Stufe 3.',
      pitch: 'Eine Late-Game-Wall, die jeden Flug zu einer langen Verpflichtung macht.',
      detail: 'Eine Festung der Stufe 3, die durch Ingenieurskunst und Schiffspanzerung freigeschaltet wird. Scharmützler bleiben sein effizienter Konter.',
    },
    PRAETORIAN: {
      name: 'Prätorianer', tag: 'Fortgeschrittene Eskorte', role: 'Zu Leviathans Preis greift es härter an und fliegt schneller, hat aber weniger Hülle.',
      pitch: 'Tauscht einen Teil der Festungshaltbarkeit gegen Angriff und gemischtes Flottentempo.',
      detail: 'Eine Bollwerk-Eskorte der Stufe drei, die Technik und Schiffspanzerung erfordert. Es schützt die Ladung, ohne zur langsamsten Wahl zu werden.',
    },
    ATLAS: {
      name: 'Atlas', tag: 'Schwertransport der dritten Stufe', role: 'Der größte Laderaum der dritten Stufe; langsam, sperrig und forschungsorientiert.',
      pitch: "Transportiert große Ressourcenmengen. Es ist unbewaffnet; schicke bei einem Angriff Kampfschiffe als Eskorte mit.",
      detail: 'Ein Unterstützungstransporter der Stufe 3, freigeschaltet durch Technik und Antrieb. Es verursacht keinen Schaden und macht die Planung einer Eskorte unerlässlich.',
    },
    NULLIFIER: {
      name: 'Nullifier',
      tag: 'Durchbricht aktive Schilde',
      role: 'Ein angriffsgesteuerter Lanzenspezialist: Der Angriff übersteigt die Hüllenstärke und hat das Fünffache seiner normalen Wirkung gegen einen aktiven Schild.',
      pitch: 'Zerschmettert eine Aegis, ohne Bonusschaden in Einheitentötungen umzuwandeln. Schwach, wenn kein Schild steht.',
      detail: 'Seine Spezialladung fügt einer aktiven Aegis den fünffachen normalen Effekt zu. Sobald der Schild fällt, wirkt sich dieser Bonus nicht auf Schiffe oder Geschütze aus, sodass nicht abgeschirmte Ziele seine Prämie verschwenden.',
    },
    /** D200. `{{salvage}}` is `SALVAGE.perCollector`, filled in by `names.ts`. */
    GARBAGE_COLLECTOR: {
      name: 'Garbage Collector',
      tag: 'Hebt {{salvage}} des Wracks',
      role: 'Spezialunterstützungsrumpf: Feuert nichts ab und sammelt nach dem Gefecht, in das er geflogen ist, Wrackteile ein.',
      pitch: 'Fliegt wie ein Transporter hinter der Linie und gibt die letzten Schüsse ab. Halte Kriegsschiffe an seiner Seite – sobald sie fallen, ist es Beute.',
      detail: 'Wenn die Schlacht endet, hebt jeder noch lebende Sammler bis zu {{salvage}} des Wracks hoch – in der wrackeigenen Mischung aus Legierung, Kristall und Deuterium – bevor der Rest als öffentliches Feld treibt. Der Transport landet im Lager der Flotte. Es fügt dem Laderaum nichts hinzu, kann nicht ohne ein Kriegsschiff fliegen, kann nicht auf ein Wrackfeld oder einen Asteroiden geschickt werden und sammelt bei der Verteidigung nichts ein.',
    },
    CATACLYSM: {
      name: 'Katastrophe', tag: 'Hauptweltstürmer', role: 'Zum Preis von Corsair greift es wesentlich härter an, hat weniger Hülle und fliegt langsamer als eine Lanze der Stufe 4.',
      pitch: 'Angriff übersteigt Hüllenstärke; ein fragileres Schiff und Klassenkonter gleichen seine harte Salve aus.',
      detail: 'Ein großartiger Lanze-Rumpf hinter Technik, Kraft und Panzerung. Seine Effizienz ist höher, aber die Verteidigung der Bollwerk-Klasse ist immer noch eine bessere Antwort als eine Spiegelung.',
    },
    CORSAIR: {
      name: 'Corsair',
      tag: 'Hauptwelträuber',
      role: 'Der einzige Scharmützler der obersten Stufe – was eine Bollwerksmauer durchbricht.',
      pitch: 'Zum Preis von Cataclysm ist es schneller und härter, greift aber weniger an und hat einen geringeren Halt.',
      detail: 'Corsair ist der einzige Scharmützler der Stufe 4 und teilt sich die höchste Kampfgeschwindigkeit mit Dart, Viper und Tempest. Es hat weniger rohe Angriffe als Cataclysm, erhält aber den Scharmützler-Vorteil gegen Zitadellenmauern; Ziele der Lanzenklasse wirken dem entgegen.',
    },
    CITADEL: {
      name: 'Zitadelle', tag: 'Hauptstadtfestung', role: 'Zu Paladins Preis hat es mehr Hülle, weniger Angriff und die langsamste Kampfgeschwindigkeit der Stufe 4.',
      pitch: 'Die stärkste Wand, bezahlt durch Kosten und Belichtungszeit.',
      detail: 'Ein Bollwerk-Rumpf der Extraklasse, der sich durch Technik, Panzerung und Kraft auszeichnet. Es verankert die Verteidigung, bleibt aber anfällig für Plänkler-Konter.',
    },
    PALADIN: {
      name: 'Paladin',
      tag: 'Hauptstadt-Eskorte',
      role: 'Zum Citadel-Preis greift es härter an und fliegt schneller, hat aber weniger Hülle.',
      pitch: 'Eine Eskorte der Stufe 4, die einen Teil der Festungshaltbarkeit gegen Angriffs- und Flottentempo eintauscht.',
      detail: 'Der Paladin gehört zur Bollwerk-Klasse, also stoppt er Lanzen und fällt Scharmützlern zum Opfer. Die Prämie, die eine Citadel für die Rüstung zahlt, wird stattdessen für Waffen ausgegeben – die einzige Option zwischen den beiden Extremen der vierten Stufe.',
    },
    ARGOSY: {
      name: 'Argosy',
      tag: 'Hauptwelttransporter',
      role: 'Der tiefste Laderaum im Spiel und der langsamste Transporter.',
      pitch: "Bietet den größten Frachtraum. Seine geringe Geschwindigkeit kann die Reisezeit der Flotte verlängern.",
      detail: 'Der Argosy ist das Transportmittel der vierten Stufe. Unterstützungsklasse, daher ist sie abgeschirmt, solange Kampfrümpfe aktiv sind, und wehrlos, sobald die Linie verschwunden ist. Das Tempo des Händlers ist an diesen Rumpf gebunden: Der langsamste Laderaum im Katalog bestimmt ihn.',
    },
    BASTION: {
      name: 'Bastion',
      tag: 'Schwere Bodenkanone',
      role: 'Bodenverteidigung · kann den Planeten niemals verlassen',
      pitch: 'Schwere Bodenverteidigung mit einem Vorteil gegenüber Rümpfen der Lanzenklasse; anfällig für Scharmützler.',
      detail: 'Bastionen verlassen niemals den Planeten. Ihre Bollwerk-Klasse verschafft ihnen einen Vorteil gegenüber Rümpfen der Lanzenklasse, während Scharmützler ihnen gegenüber einen Vorteil haben. Nach dem Kampf werden 60 % der zerstörten Bodengeschütze wiederhergestellt (abgerundet).',
    },
    HARPOON: {
      name: 'Harpune', tag: 'Lanzen-Bodenkanone', role: 'Bodenverteidigung · ortsfeste Lanzenstellung',
      pitch: 'Durchbricht Plänklerformationen; anfällig gegen Bollwerke.',
      detail: 'Harpunen verlassen den Planeten nie. Als Lanzen haben sie einen Vorteil gegen Plänkler, während Bollwerke sie kontern. Sie belegen Bodenkapazität; 60 % zerstörter Bodengeschütze werden nach dem Kampf abgerundet wiederhergestellt.',
    },
    THORN: {
      name: 'Dorn',
      tag: 'Leichte Bodenkanone',
      role: 'Bodenverteidigung · leicht, günstig und blättert nie ab',
      pitch: 'Kostengünstige Bodenverteidigung mit Vorteil gegenüber Bollwerken; anfällig für Lanzen.',
      detail: 'Dornen verlassen niemals den Planeten. Ihre Scharmützler-Klasse verschafft ihnen einen Vorteil gegenüber Rümpfen der Bollwerkklasse, während Rümpfe der Lanzenklasse ihnen gegenüber im Vorteil sind. Sie nutzen die Bodenkapazität; 60 % der zerstörten Bodengeschütze werden nach dem Kampf wiederhergestellt, abgerundet.',
    },
    PROSPECTOR: {
      name: 'Prospektor',
      tag: 'Miniert Asteroiden',
      role: 'Minen von Asteroiden mit einer Basiskapazität von 200 · kann keiner Schlachtzugsflotte beitreten',
      pitch: 'Fängt einen sich bewegenden Asteroiden ab und gibt alles, was er transportieren kann, an die Werke zurück. Es kann nicht geplündert oder transferiert werden.',
      detail: "Jeder Planet kann zunächst zwei Prospektoren besitzen. Prospektor-Frachträume auf Stufe 3 schaltet einen dritten Platz frei. Beladen fliegen sie mit der Hälfte der Hinfluggeschwindigkeit zurück. Bohrturm und Forschung erhöhen die Kapazität; der Bohrturm erhöht auch das Tempo. Prospektoren belegen Hangarplatz, kämpfen aber nicht in der Heimatverteidigung.",
    },
    SHIELD: {
      name: "Vorhut",
      tag: "Hält die Frontlinie",
      role: "Das robusteste Kriegsschiff. Ein Schild deckt seine Front, und nahe Gegner richten ihr Feuer auf es.",
      pitch: "Es fängt die ersten Treffer ab, damit die Schiffe dahinter feuern können. Es fliegt langsam, und sein Schild deckt den Rücken nicht.",
      detail: "Die Vorhut kostet doppelt so viel wie ein normales Kriegsschiff, belegt aber nur einen Hangarplatz. Die Panzerung dämpft kleine Treffer. Ein Störer-Impuls reißt Schild und Panzerung ab.",
    },
    SNIPER: {
      name: "Scharfschütze",
      tag: "Schwerer Schuss auf Distanz",
      role: "Feuert einen schweren Schuss aus größter Reichweite auf den robustesten Gegner, den er erreicht.",
      pitch: "Bestraft schwere Schiffe aus der Ferne. Kommt ein Gegner sehr nah, sinkt sein Schaden, und er bricht schnell.",
      detail: "Der Scharfschütze hält Abstand und zielt auf den Gegner mit der meisten Hülle und dem stärksten Schild. Schnelle Schiffe können trotzdem heran. Stell eine Vorhut vor ihn.",
    },
    ASSASSIN: {
      name: "Assassine",
      tag: "Versteckter Jäger der hinteren Linie",
      role: "Bleibt an der Flanke verborgen und greift dann die hintere Linie an. Sein erster Treffer wiegt schwerer.",
      pitch: "Erreicht Scharfschützen, Bomber und Sanitäter hinter der Front. Einmal entdeckt, bricht er schnell.",
      detail: "Die Assassine wird sichtbar, wenn sie angreift oder ein Gegner nah genug kommt, um sie zu sehen. Vorhuten und Dorn-Geschütze entdecken sie früher. Mit dem Schwarm teilt sie die schnellste Kriegsschiffreise.",
    },
    SWARM: {
      name: "Schwarm",
      tag: "Fünf schnelle Drohnen",
      role: "Ein Schwarm ist ein Rudel aus fünf schnellen Drohnen, die den nächsten Gegner angreifen.",
      pitch: "Viele kleine Treffer überwältigen ein einzelnes Schiff. Flächenschaden trifft mehrere Drohnen zugleich.",
      detail: "Ein Schwarm belegt fünf Hangarplätze, einen pro Drohne. Jede Drohne fällt schnell; Bomber und Dorn-Geschütze dünnen sie aus. Verlorene Drohnen zählen als Schaden am Rudel.",
    },
    BULWARK: {
      name: "Bollwerk",
      tag: "Gepanzertes Nahkampfschiff",
      role: "Ein schwerer Nahkampf-Rumpf, dessen feste Panzerung kleine Treffer dämpft und zwei nahe Ziele spaltet.",
      pitch: "Zermalmt Schwarm-Angriffe. Verwundbar gegen schwere Scharfschützen und Zersetzer.",
      detail: "Statt eines Schilds trägt das Bollwerk dicke Panzerung, die jeden Treffer um einen festen Wert senkt. Schnelles Kleinkaliber prallt ab, während schwere Schüsse durchschlagen.",
    },
    SHREDDER: {
      name: "Zersetzer",
      tag: "Panzerbrechende Unterstützung",
      role: "Feuert aus mittlerer Distanz einen ätzenden Flächenimpuls, der feindliche Panzerung senkt.",
      pitch: "Öffnet gepanzerte Frontlinien für Schwarm-Feuer. Allein verwundbar mit mäßigem Eigenschaden.",
      detail: "Der Zersetzer gewinnt selten allein, macht aber Bollwerke für schnelle Salven verwundbar. Halte ihn im mittleren Band hinter deiner Front.",
    },
    BOMBER: {
      name: "Bomber",
      tag: "Flächenschaden auf Distanz",
      role: "Wirft Geschosse, die jedes Schiff nahe dem Einschlag treffen, gezielt auf die dichteste Gegnergruppe.",
      pitch: "Stark gegen dichte Flotten, Drohnen und Geschütze. Schwach, wenn ein Gegner nah kommt.",
      detail: "Der Bomber feuert langsam aus großer Entfernung. Seine Geschosse brauchen Zeit, deshalb entkommen schnelle Schiffe der Explosion. Ein Vortex kann Gegner vorher zusammenziehen.",
    },
    REPAIR: {
      name: "Sanitäter",
      tag: "Repariert Schiffe im Kampf",
      role: "Stellt Hülle und Schild verletzter Verbündeter in der Nähe wieder her. Seine eigene Waffe ist schwach.",
      pitch: "Hält die Frontlinie länger aufrecht. In einem langen Kampf geht ihm die Energie aus.",
      detail: "Der Sanitäter repariert den am stärksten verletzten Verbündeten in Reichweite. Er bleibt hinter der Front, wo Assassinen ihn jagen.",
    },
    VORTEX: {
      name: "Vortex",
      tag: "Zieht Gegner an und bremst sie",
      role: "Öffnet einen Schwerkrafttrichter, der nahe Gegner zur Mitte zieht und verlangsamt.",
      pitch: "Sammelt verstreute Schiffe für Bomber und hält schnelle Überfaller fest. Sein eigener Schaden ist gering.",
      detail: "Ein Trichter hält einige Sekunden. Bodengeschütze sind verankert und lassen sich nicht ziehen. Der Vortex feuert auf Distanz und bricht aus der Nähe schnell.",
    },
    EMP: {
      name: "Störer",
      tag: "Reißt Schilde und Panzerung ab",
      role: "Feuert einen Energieimpuls, der Schilde verbrennt, Panzerung bricht und Waffen kurz verstummen lässt.",
      pitch: "Öffnet Vorhuten und Aegis-Kuppeln für den Rest der Flotte. Gegen Schiffe ohne Schild und Panzerung fast wirkungslos.",
      detail: "Der Störer zielt auf geschildete und gepanzerte Schiffe. Sein Impuls trifft eine Aegis-Kuppel härter als normales Feuer. Sein eigener Schaden ist gering.",
    },
    HUNTER: {
      name: "Jäger",
      tag: "Jagt leichte Schiffe",
      role: "Ein schneller Abfangjäger, der zuerst feindliche Schiffe angreift und leichten Rümpfen hohen Schaden zufügt.",
      pitch: "Zerlegt Schwärme, Scharfschützen, Assassinen und Bomber. Schwach gegen Gebäude und Barrieren.",
      detail: "Der Jäger sucht nahe Schiffe vor Gebäuden und trifft leichte Schiffe deutlich härter als schwere. Schwere Eskorten oder Flächenschaden bremsen ihn aus.",
    },
    GUARDIAN: {
      name: "Wächter",
      tag: "Schützt Verbündete unter seiner Kuppel",
      role: "Ein schwerer Begleiter, der bei verbündeten Schiffen bleibt und eine schützende Kuppel um sich aufbaut.",
      pitch: "Scharfschützen und Bomber unter seiner Kuppel sind vor Beschuss von außen sicher. Sein eigener Schaden ist gering.",
      detail: "Der Wächter stellt sich zu den Verbündeten unter dem stärksten Beschuss und baut seine Kuppel auf. Die Kuppel hält Schüsse von außen ab; ein Gegner, der hineinkommt, feuert frei. Abgenutzt fällt sie eine Weile aus, ein EMP schaltet sie sofort ab.",
    },
    LANCER: {
      name: "Lanzer",
      tag: "Durchbricht schwere Rümpfe",
      role: "Ein Langstrecken-Durchbrecher gegen schwere Schiffe und Verteidigungstürme.",
      pitch: "Bricht Schilde, Wächter, Wirbel und EMP-Schiffe auf. Anfällig für leichte Schwärme und Jäger.",
      detail: "Der Lanzer feuert langsame, durchschlagende Schüsse aus großer Distanz. Er bestraft gepanzerte Schiffe und Türme, während schnelle leichte Schiffe ihn überrennen.",
    },
    HOOK: {
      name: "Greifer",
      tag: "Zieht sein Ziel in deine Linie",
      role: "Ein Jäger, der ein Schiff mit dem Seil fängt und in deine Linie zieht.",
      pitch: "Holt Scharfschützen und Reparateure aus der hinteren Reihe. Eine volle Frontlinie oder ein Schwarm vergeudet sein Seil.",
      detail: "Das Seil packt den ersten Rumpf auf seinem Weg. Ein gefangenes Schiff schießt weiter. Fällt der Greifer, reißt das Seil.",
    },
    MIRROR: {
      name: "Spiegel",
      tag: "Wirft Schüsse zurück",
      role: "Ein zähes Schiff, dessen Frontschild gerade Fernschüsse zurückwirft.",
      pitch: "Stark gegen Scharfschützen und Lanzer. Schwach gegen Jäger, Assassinen und Bomber von der Seite.",
      detail: "Er deckt nur die Front. Nahe Schüsse, Explosionen und Schläge wirft er nicht zurück; sie nutzen den Schild ab.",
    },
    COLOSSUS: {
      name: "Koloss",
      tag: "Bestreicht den Bogen vor sich mit seinem Strahl",
      role: "Das größte Schiff: Nach langem Laden streicht sein Strahl über einen weiten Bogen.",
      pitch: "Verbrennt dichte Flotten und Gebäude. Für schnelle Schiffe in der Nähe dreht er zu langsam.",
      detail: "Der Bogen ist während des Ladens sichtbar. Ein Schiff außerhalb wird nicht getroffen.",
    },
  },

  resource: {
    alloy: '-Legierung',
    crystal: 'Kristall',
    deuterium: 'Deuterium',
  },

  /** The four things a season can hand you, announced the moment they open. */
  unlock: {
    TELESCOPE: {
      title: 'Teleskop entsperrt',
      body: 'Ein Uplink und ein Teleskop identifizieren Bewegungen weiter draußen und ermöglichen die Beobachtung eines Planeten.',
    },
    RADAR: {
      title: 'Radar freigeschaltet',
      body: 'Uplink und Radar fangen Sonden ab; ab L1 markiert sein Kreis auch Bedrohungen, die auf dich zielen, mit ihrer Ankunftszeit.',
    },
    EXPLORER: {
      title: 'Explorer freigeschaltet',
      body: "Sende eine Sonde, um die Flotte und Ressourcen des Ziels zu erkunden. Der Bericht kann Schätzungen enthalten; das Ziel kann den Scan bemerken.",
    },
    VEIL: { title: 'Schleier freigeschaltet', body: 'Dein Flottenstatus kann für jeden Beobachter als UNBEKANNT erscheinen.' },
  },
} as const;

/** WHAT YOU GET IF YOU PRESS IT. */
export const gains = {
  rangeUnits: '{{count}} Einheiten',
  /** A building card's range, where the unit word does not fit the line (G2-b). */
  rangeShort: '{{count}}',

  core: {
    label: 'Decke bauen',
    level: 'L{{level}}',
    releases_one: 'Gibt das {{count}} blockierte Upgrade frei',
    releases_other: 'Gibt {{count}} blockierte Upgrades frei',
    raisesCap: 'Erhöht die Niveauobergrenze für Gebäude',
  },
  hangar: {
    label: 'Flottenplätze',
    value: '{{room}} Plätze',
    none: 'Kein Hangar',
    ceiling: 'Bis zu {{room}} auf der höchsten Stufe',
  },
  refinery: {
    label: 'Legierung pro Stunde',
    rate: '{{amount}}/h',
    storage: 'Speicher {{now}} → {{next}}',
  },
  extractor: {
    label: 'Kristall pro Stunde',
    rate: '{{amount}}/h',
    storage: 'Speicher {{now}} → {{next}}',
  },
  vault: {
    label: 'Speichertiefe',
    value: '{{store}}h Speicher · {{safe}}h geschützt',
    brief: '{{store}} h',
  },
  shipyard: {
    timeLabel: "Produktionszeit",
    timeReduced: "{{percent}} kürzer",
    scope: "Schiffe und Bodenverteidigungen. Ausbau von Stufe {{from}} auf Stufe {{to}}.",
    rowNote: "Jeder Prozentsatz bezieht sich auf die vorherige Stufe.",
    unlocksHull: "Werftanforderung erfüllt: {{hull}}. Forschung kann zusätzlich nötig sein.",
  },

  telescope: {
    slotsLabel: 'Planeten, die du beobachten kannst',
    rangeLabel: 'Wie weit du sehen kannst',
    maxed: 'Oberste Ebene: {{slots}} Uhrenslots und {{range}} Einheiten des beweglichen Kontaktvisiers; genug, um die Galaxie zu umspannen',
    reachAndCooldown: 'erreicht {{range}} · ein Slot wird in {{hours}}h neu ausgerichtet',
    nextSlot: 'Die nächste Ebene fügt einen {{ordinal}}-Slot hinzu',
    ordinalSecond: '2',
    ordinalThird: '3',
    ordinalFourth: '4',
    cooldown: 'Ein Slot wird in {{hours}}h neu ausgerichtet',
  },
  radar: {
    scansLabel: 'Erkennt Scans',
    scansNo: 'no',
    scansYes: 'ja',
    scansBearing: 'ja, mit Lager',
    sweepLabel: 'Kontaktbereich · zeitgesteuerte Warnung',
    sweepNone: 'keine',
    reaches: '{{sense}} Kontakt (keine voraussichtliche Ankunftszeit) · {{warn}} zeitgesteuerte Warnung',
    maxed: 'Oberste Ebene; Warnungen verraten auch die Ursprungswelt und die genaue Flotte',
    l1: "Verbessert die Sondenerkennung. Warnt vor der Ankunft, sobald eine anfliegende Flotte in Radarreichweite kommt.",
    bearing: 'L2 verrät auch die Anflugrichtung',
    interception: "L3 erlaubt dieser Welt, Abfangladungen zu laden (Uplink nötig)",
    estimate: 'Zeigt die grobe Größe der herannahenden Kraft frühzeitig an',
    origin: 'Die Warnung nennt die Ursprungswelt und die genaue Flotte',
  },
  aegis: {
    label: 'Max. Schild',
    unlocks: 'Absorbiert Schaden, bevor es Einheiten tun · regeneriert jede Stunde {{percent}} % des Maximums',
  },
  veil: {
    label: 'Blendet ein Teleskop bis zu',
    none: 'keine',
    level: 'L{{level}}',
    unlocks: "Reduziert die Genauigkeit einer Sonde auf {{percent}} bei gleicher Werft",
  },

  foundry: {
    label: 'Stündliche Ressourcenproduktion',
    now: 'Stromausgang',
    next: '+{{percent}}%',
    unlocks: 'Gilt für die Legierungs-, Kristall- und Deuteriumproduktion auf dieser Welt',
  },
  uplink: {
    label: 'Teleskop und Radar',
    now: 'gesperrt',
    next: 'frei',
    unlocks: 'Auf dieser Welt können ein Teleskop und ein Radar installiert werden',
  },
  derrick: {
    label: 'Jeder Prospektor trägt',
    now: '1×',
    next: '{{factor}}×',
    unlocks: 'Prospektoren reisen auch {{factor}}× schneller',
  },
  beacon: {
    label: 'Überfall-, Transfer-, Handels- und Hilfsflotten',
    now: 'normale Geschwindigkeit',
    next: '{{factor}}× schneller',
    unlocks: 'Hin und zurück – ein kürzeres Zeitfenster, in dem deine Verteidigung unterwegs ist',
  },
  /** Every research row names the quantity or permission the player actually buys. */
  research: {
    powerLabel: 'Kriegsschiffangriff',
    powerScope:
      "Erhöht den Angriff aller Kriegsschiffe deiner Flotte. Transporter und Bodenverteidigung sind nicht betroffen.",
    armorLabel: 'Schiffsrumpfstärke',
    armorScope:
      "Erhöht die maximale Rumpfstärke und die persönliche Schildkapazität aller mobilen Schiffe, einschließlich Transporter. Die Bodenverteidigung ist nicht betroffen.",
    speedLabel: 'Flottengeschwindigkeit',
    speedScope:
      'Alle Schiffe deiner Flotte. Eine gemischte Flotte fliegt weiter mit der – verbesserten – Geschwindigkeit ihres langsamsten Schiffs; Prospektoren und Sonden sind nicht betroffen.',
    engineeringLabel: 'Zugang zur Rumpfebene',
    engineeringTier: 'Stufe {{tier}}',
    engineeringScope:
      'Technik I eröffnet Stufe 3 und Technik II eröffnet Stufe 4. Einzelne Rümpfe können auch Energie, Panzerung, Antrieb oder Gravitationsladungen erfordern.',
    groundLabel: 'Bodenverteidigungsstärke',
    groundScope: '{{bastion}}, {{harpoon}} und {{thorn}} auf jeder Welt, die du besitzt.',
    yardLabel: 'Schiffsbauzeit',
    robotsLabel: 'Strukturerstellungszeit',
    holdsLabel: 'Prospektor-Haltestelle',
    holdsScope: 'Multipliziert sich mit einem Derrick im Orbit.',
    cargoLabel: 'Überfall-Fracht',
    cargoScope: 'Nur Beute – Welttransfers und Bergbau bleiben unverändert.',
    industrialLabel: 'Reparaturkosten und -dauer',
    industrialScope: "Nur die Reparaturstation – der Schiffbau bleibt unverändert.",
    refineryLabel: 'Raffineriedecke',
    stockpileLabel: "Todessterne pro Welt",
    gridLabel: "Ladungen pro Welt",
    /* A permission opens a door; drawing it as a ladder would invent a quantity. */
    opensLabel: 'Entsperrt',
    open: 'Öffnen',
    shut: 'Gesperrt',
    isotopeOpens: 'Isotopen-Asteroiden werden zu auswählbaren Bergbauzielen.',
    denseOpens: 'Forschung zu Schiffsantrieben wird verfügbar.',
    graviticOpens: 'Die Anforderungen an die Fachforschung des Nullifiers sind erfüllt.',
    lunarCaptureOpens: "Du kannst auf deinen Welten Monde bauen, und große Schlachten über deinen Welten können einen hervorbringen.",
  },
  plant: {
    label: 'Deuterium',
    value: '{{rate}}/h',
    storage: 'Kraftstoffspeicher {{now}} → {{next}}',
  },
} as const;

/** The situation engine: what a competent player would be thinking about now. */
export const directives = {
  inboundTitle: 'Eingehende Flotte · {{duration}}',
  inboundDetail:
    "Du kannst gefährdete Ressourcen ausgeben, deine Flotte losschicken oder die Verteidigung verstärken. Schiffe im Flug können diesen Planeten nicht verteidigen.",
  inboundAction: 'Jetzt ausgeben',

  undefendedTitle: 'Diese Welt hat keine Bodenverteidigung',
  undefendedDetail: '{{amount}} ist Überfällen ausgesetzt. Baue Dornen oder Bastionen zur dauerhaften Verteidigung.',
  undefendedAction: 'Verteidigung aufbauen',

  exposedTitle: '{{amount}} kann dir genommen werden',
  exposedDetail: "Der Speicher schützt {{now}} Ressourcen vor Angriffen. Die nächste Stufe schützt {{next}}.",
  exposedAction: "Speicher ausbauen",

  scannedTitle_one: 'Jemand hat dich gescannt',
  scannedTitle_other: '{{count}} Scans gegen dich',
  scannedDetail: 'Sie versuchen, deinen Bestand und deine Verteidigung zu erkunden. Ein Schleier verringert, was ihre Sonde enthüllen kann.',
  scannedAction: 'Siehe Protokoll',

  windowTitle: "Die Flotte von {{name}} ist weg",
  windowDetailUnknownJustNow: 'Gerade gesehen. Du weißt nicht, wann es zurückkommt.',
  windowDetailUnknown: 'Vor {{age}} gesehen. Du weißt nicht, wann es zurückkommt.',
  windowDetailEta:
    'Zurück in etwa {{duration}}. Ihr Planet enthält alles, was sie zurückgelassen haben.',
  windowAction: 'Fenster öffnen',

  storageFullTitle: '{{amount}} kann nicht gesammelt werden',
  storageFullDetail:
    'Dein Lager ist voll, deshalb können die Werke nichts mehr abgeben. Gib etwas aus und hol den Ertrag ab.',
  storageFullAction: 'Gib es aus',

  /** The card that carries the top directive. */
  kindThreat: 'Bedrohung',
  kindOpportunity: 'Gelegenheit',

  /** The fold. One word each way: the card is small enough that a label is the control. */
  hide: 'Ausblenden',
  show: 'Anzeigen',
} as const;

/** The seven kinds of news, turned into the sentences a player reads. */
export const notifications = {
  arenaShipReady: "Dein Kommandoschiff ist bereit. Öffne den Hangar.",
  newcomerHourEnding: "Gründungsstunde: noch {{time}} fünffache Produktion. Starte jetzt deinen nächsten Bau.",
  newcomerHourEnded: "Die Gründungsstunde ist vorbei.",
  newcomerHourSummary_one: "Gründungsstunde vorbei: Deine Werke lieferten {{alloy}} Legierung und {{crystal}} Kristall, {{count}} Bau wurde fertig. Jetzt gilt wieder die normale Rate.",
  newcomerHourSummary_other: "Gründungsstunde vorbei: Deine Werke lieferten {{alloy}} Legierung und {{crystal}} Kristall, {{count}} Bauten wurden fertig. Jetzt gilt wieder die normale Rate.",
  arenaRepairReady: "Dein Kommandoschiff ist repariert. Öffne den Hangar.",
  arenaServiceReady: "Die Wartung deines Kommandoschiffs ist abgeschlossen. Öffne den Hangar.",
  arenaTeamShare: "Dein Teamanteil ist bereit: {{loot}}. Hol ihn im Hangar ab.",
  arenaTeamShareReady: "Dein Teamanteil ist bereit. Hol ihn im Hangar ab.",
  arenaSortieTowed: "Deine Verbindung brach ab; dein Kommandoschiff wurde aus dem Yarık geschleppt.",
  arenaSortieDead: "Dein Kommandoschiff wurde im Yarık abgeschossen und wird repariert.",
  arenaSortieClosed: "Der Yarık hat sich geschlossen, während dein Kommandoschiff noch drin war; es ist zerbrochen und wird repariert.",
  arenaSortieLoot: "Aus dem Frachtraum verloren: {{loot}}.",

  incomingFallback: 'Eingehende Flotte.',
  incomingLanded: 'ist gelandet',
  incomingEta: 'ETA {{minutes}} min',
  incomingLandsIn: 'landet in {{duration}}',
  incomingHead: 'Eingehende Flotte · {{clock}}',
  strategicIncomingHead: 'Strategische Waffe im Eingang · {{clock}}',
  incomingEstimate: 'geschätzt. {{count}} wird versendet',
  incomingFrom: 'von {{origin}}',
  incomingAdmiral: 'mit Kommandantenschiff: {{ship}} {{level}}',
  /** Which of the reader's own worlds is under the crosshair. Never a radar product. */
  incomingAt: 'zielt auf {{world}} ab',
  commanderAt: '{{username}} bei {{planet}}',
  unknownCommander: 'jemand',
  raidedBy: 'Überfaller: {{origin}} ·',
  composition: '{{count}} {{hull}}',
  join: ' · ',

  raidedFallback: 'Du wurdest überfallen.',
  repelledHead: 'Überfall abgewehrt · {{cost}}',
  repelledLost: '{{count}} hat den Besitz verloren',
  repelledTheirs: '{{count}} von ihnen zerstört',
  raided: 'überfallen · {{detail}}',
  raidedWorks: 'Produktion reduziert für {{time}}',
  raidedTaken: '−{{amount}} genommen',
  raidedLost_one: '{{count}} Einheit verloren',
  raidedLost_other: '{{count}} Einheiten verloren',
  dockedClause_one: "{{count}} Schiff zur Reparaturstation",
  dockedClause_other: "{{count}} Schiffe zur Reparaturstation",
  patchedClause_one: "{{count}} kostenlos repariert",
  patchedClause_other: "{{count}} kostenlos repariert",
  damagedClause_one: "{{count}} kehrt beschädigt heim",
  damagedClause_other: "{{count}} kehren beschädigt heim",
  radiationLostAll_one: "Strahlung hat dein Schiff {{way}} zerstört",
  radiationLostAll_other: "Strahlung hat alle {{count}} Schiffe {{way}} zerstört",
  radiationLost_one: "Strahlung hat {{count}} Schiff {{way}} zerstört · noch {{left}} unterwegs",
  radiationLost_other: "Strahlung hat {{count}} Schiffe {{way}} zerstört · noch {{left}} unterwegs",
  radiationWay: "unterwegs",
  radiationWayTo: "auf dem Weg nach {{name}}",
  raidedNothing: 'Überfallen · sie haben nichts erbeutet',
  /** Taktik geri çekilme, Verteidiger: die Schiffe sind abgehoben, oder der Tank reichte nicht. */
  raidedEscaped_one: '{{count}} Schiff abgehoben',
  raidedEscaped_other: '{{count}} Schiffe abgehoben',
  raidedStranded_one: 'der Tank reichte nicht für {{count}} Schiff',
  raidedStranded_other: 'der Tank reichte nicht für {{count}} Schiffe',
  /** Taktik geri çekilme, Angreifer: die Linie leerte sich — nichts über ihren Inhalt. */
  raidTargetFled: 'ihre Schiffe sind abgehoben',

  raidResultFallback: 'Dein Überfall wurde gelöst.',
  raidWiped: '{{target}} hat gehalten · deine Flotte wurde zerstört · {{count}} Schiffe verloren',
  raidResult: '{{grade}} bei {{target}} · {{detail}} · {{count}} Schiffe verloren',
  raidNothing: 'nichts vergeben',
  spoilAlloy: '+{{amount}} Legierung',
  spoilCrystal: '+{{amount}} Kristall',
  spoilDeuterium: '+{{amount}} Deuterium',
  /** What a raid's Garbage Collectors lifted off the wreck — never counted as loot. D200. */
  spoilSalvage: '+{{amount}} Bergung',

  fleetFallback: 'Deine Flotte ist zu Hause.',
  fleetHomeLooted: 'Flottenheimat{{where}} · {{count}} Schiffe · +{{amount}} geplündert',
  fleetHomeEmpty: 'Flottenheimat{{where}} · {{count}} Schiffe · mit leeren Händen',
  rocketHomeLooted: 'Frachtrakete zurück{{where}} · +{{amount}} geplündert',
  rocketHomeEmpty: 'Frachtrakete zurück{{where}} · keine Schiffe übrig, ohne Beute',
  fleetHomeRecalled: 'Flotte zurück{{where}} · {{count}} Schiffe · vor dem Angriff zurückgerufen',
  /** Nothing looted, but the collectors' salvage follows it — so not "empty-handed". */
  fleetHomeBare: 'Flottenheimat{{where}} · {{count}} Schiffe',
  /**
   * THE MERCHANT'S OWN HOMECOMING. D166.
   *
   * A swap is not a raid, so it never borrows the plunder wording — and a
   * convoy that bought nothing is a different fact from a fleet that found
   * nothing, which is why the empty case has its own line.
   */
  tradeHome: 'Konvoi-Startseite · {{count}} Schiffe · gekauft {{landed}}',
  tradeHomeEmpty: 'Konvoi-Startseite · {{count}} Schiffe · nichts gekauft',
  /**
   * THE PIRATE LANE HAS ITS OWN HOMECOMING AND ITS OWN EMPTY TRIP. D177.
   *
   * A pirate is not a commander: there is no world to come back FROM by name
   * and no ledger that moved, so these never borrow the raid's wording. And a
   * flight that arrived at nothing is a different fact from one that fought and
   * lost — it names what was gone and how many craft are turning back, and never
   * who got there first.
   */
  targetGonePirate: 'Pirat {{callsign}} wurde bereits zerstört · {{count}} Schiffe kehren um',
  targetGoneAsteroid: 'Der Stein war abgebaut, bevor du ankamst · {{count}} Bohrer kehren um',
  targetGoneDebris: 'Das Wrackfeld wurde bereits bereinigt · {{count}} Bohrer drehen um',
  pirateHome: 'Rückkehr der Piraten · {{count}} Schiffe · +{{amount}} geplündert',
  pirateHomeEmpty: 'Rückkehr der Piraten · {{count}} Schiffe · mit leeren Händen',
  pirateHomeRecalled: "Rückkehr der Piraten · {{count}} Schiffe · vor dem Gefecht zurückgerufen",
  pirateHomeBare: 'Rückkehr der Piraten · {{count}} Schiffe',
  pirateHomeTowed_looted: 'Rückkehr der Piraten · {{count}} Schiffe · +{{amount}} geplündert · {{hull}} gefangen',
  pirateHomeTowed_empty: 'Rückkehr der Piraten · {{count}} Schiffe · {{hull}} gefangen',
  fleetFrom: ' von {{origin}}',
  probeLost: 'Deine Sonde ging verloren · dieser Flug konnte nicht abgeschlossen werden',
  recalled: '{{count}} Raumschiff zurückgekehrt · dieser Flug konnte nicht abgeschlossen werden',
  miningRecalledHome: '{{count}} Prospektoren-Startseite · Rückruf abgeschlossen',
  transferReturningCapacity: 'Transfer zurück von {{target}} · Zielkapazität im Flug gefüllt',
  transferReturningOwnership: 'Transfer zurück von {{target}} · die Welt wechselte im Flug den Besitzer',

  salvageWord: 'Bergung',
  oreWord: 'Erz',
  haulWasted: '{{what}} Startseite · keine Kapazität verfügbar · {{amount}} verworfen',
  haulNothing: '{{what}} nach Hause rennen · nichts mehr zum Mitnehmen übrig',
  haulPartly: '{{what}} Startseite · {{landed}} · {{amount}} verloren, funktioniert voll',
  haul: '{{what}} Startseite · {{landed}}',

  scanDetected: 'Scan erkannt. Jemand sammelt Informationen über deine Welt.',
  scanShotDown: "Deine Sondenbatterie hat über {{world}} eine Sonde abgeschossen (insgesamt {{count}}). Jemand schätzt dich ab.",

  probeFallback: 'Eine Sonde ist zu Hause. Sein Bericht ist lesbar.',
  probeHome: 'Probe-Home · {{target}} ist lesbar{{caught}}',
  probeCaught: '· sie haben es erwischt',
  probeShotDown: "Sonde über {{target}} abgeschossen · dort steht eine Sondenbatterie",

  unlock: '{{title}} – {{body}}',
  deathStarFallback: 'Dein Todessternangriff wurde gelöst.',
  deathStar: {
    FIRST_STRIKE: 'EMP-Einschlag · Aegis entladen; Bodenverteidigungen 1 Stunde offline',
    CAPTURED: 'Einschlag des Todessterns · Kolonie erobert',
    INEFFECTIVE: 'Einschlag des Todessterns · keine Auswirkung',
    MOON_CRACKED: 'Einschlag des Todessterns · Mond gerissen; Tor und Scan 3 Stunden gesperrt',
    MOON_DESTROYED: 'Einschlag des Todessterns · der Mond ist zerbrochen',
  },
  colonyCaptured: 'Kolonie gesichert · Besatzungsschutz ist aktiv',
  colonyAbandoned: "Du hast {{planet}} aufgegeben · die Kolonie ist jetzt neutral",
  colonyAbandonedUnnamed: "Du hast eine Kolonie aufgegeben · sie ist jetzt neutral",
  colonyLost: "{{planet}} ist abgefallen und neutral geworden",
  colonyLostUnnamed: "Eine Kolonie ist abgefallen und neutral geworden",
  colonyLostShips_one: "{{count}} dort stationiertes Schiff ging verloren",
  colonyLostShips_other: "{{count}} dort stationierte Schiffe gingen verloren",
  deathStarColony: "EMP-Treffer · Loyalität der Kolonie {{before}} % → {{after}} %",
  deathStarSeceded: "EMP-Treffer · die Kolonie ist abgefallen und neutral geworden",
  colonyFault: '{{planet}} · {{fault}}',
  colonyLoyalty: "{{planet}} rutscht ab – {{count}} Dinge sind kaputt und es erklärt die Unabhängigkeit in {{time}}. Die Flotte dort geht mit.",
  settlementLost: 'Siedlungsrennen verloren · die Kuriere und die Fracht kehren zurück',
  interceptedDefended: 'Dein Gitter hat einen Todesstern zerstört. {{range}} Einheiten.',
  interceptedLost: 'Dein Todesstern wurde {{range}} Einheiten vor seinem Ziel zerstört.',
  interceptedFallback: 'Ein Todesstern wurde im Flug zerstört.',
  asteroidShowerStarted: 'Ein Asteroidenschauer hat in der Galaxie begonnen.',
  asteroidShowerEnded: 'Der Asteroidenschauer ist beendet · der Asteroidenspawn ist wieder normal.',
  tradeShipStarted: 'Ein Handelsschiff befindet sich in der Galaxie · {{alloy}} Legierung = 1 Deuterium.',
  tradeShipEnded: 'Das Handelsschiff hat die Galaxie verlassen.',
  intergalacticConvoyStarted: 'Der Intergalaktische Konvoi durchquert die Galaxie.',
  intergalacticConvoyEnded: 'Der Intergalaktische Konvoi ist abgereist.',
  intergalacticConvoyResult: 'Konvoi-Angriff gelöst · {{resources}} · Preis: {{ships}} · kehrt jetzt zurück.',
  intergalacticConvoyHome: 'Konvoi trifft ein · {{resources}} · Preis: {{ships}}.',
  intergalacticConvoyNoResources: 'keine Ressourcen',
  intergalacticConvoyNoShip: 'kein Schiff',
} as const;

/**
 * TIME AND NUMBERS.
 *
 * Format primitives rather than sentences: the unit letters a countdown is built
 * from, and the two words that carry a reading's age. Everything here is read by
 * `lib/time.ts`, which is called from a dozen surfaces and must say the same thing
 * on every one of them.
 */
export const units = {
  now: 'jetzt',
  live: 'live',
  ago: '{{duration}}',
  imminent: 'jeden Moment',
  todayAt: 'Heute {{time}}',
  yesterdayAt: 'Gestern {{time}}',
  hoursMinutes: '{{h}}h {{m}}m',
  hours: '{{h}}h',
  minutesSeconds: '{{m}}m {{s}}s',
  hoursMinutesSeconds: '{{h}}h {{m}}m {{s}}s',
  seconds: '{{s}}s',
  daysHours: '{{d}}d {{h}}h',
  minutes: '{{m}}m',
  /** Which BCP-47 locale groups thousands and formats decimals. */
  numberLocale: 'de-DE',
  thousands: '{{value}}K',
  millions: '{{value}}M',
  percent: '{{value}}%',
  times: '{{value}}×',
  rangeJoin: '–',
  plus: '+',
  minus: '−',
} as const;
