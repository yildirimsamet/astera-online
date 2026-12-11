/**
 * YOUR OWN WORLD — the four decision groups, the rows they are made of, the
 * detail sheet behind each row, and the launch planner.
 */

export const planet = {
  tacticalStock: {
    "stock": "Bestand {{used}}/{{total}}",
    "charges": "Ladungen {{used}}/{{total}}",
    "ready": "Bereit: {{count}}",
    "loading": "Im Bau: {{count}}",
    "paused": "Pausiert: {{count}}",
    "flight": "Im Flug: {{count}}",
    "empty": "Leer"
  },

  radiationProtection: {
    aegisReduction: "Aegis-Schutz: {{rate}} HP/min.",
    "planet": "Strahlenschutz des Planeten",
    "planetInfo": "Über den Strahlenschutz des Planeten",
    "aegisSource": "Aegis · Stufe {{level}}. Jede aktive Stufe verringert den Strahlungsschaden an Schiffen auf diesem Planeten um 1 HP/min.",
    "planetScope": "Schützt Schiffe im Hangar, in der Werkstatt und besuchende Clanflotten. Der eigene Strahlungsschutz jedes Schiffs verringert den übrigen Schaden zusätzlich. Aegis schützt keine Schiffe an Monumenten.",
    "emptyShield": "Bei 0 HP bietet Aegis keinen Strahlenschutz. Ab mindestens 1 HP kehrt er zurück.",
    "restores": "Schutz kehrt in {{time}} zurück",
    "ship": "Strahlenschutz des Schiffs",
    "shipInfo": "Über den Strahlenschutz des Schiffs",
    "immune": "Immun",
    "immuneInfo": "Bergbaugeräte und Bodenverteidigung erleiden keinen Strahlenschaden.",
    "shipResearch": "Strahlenschutz · Stufe {{level}}: senkt den Strahlenschaden dieses Schiffs um {{percent}}%.",
    "shipScope": "Dieser Schutz gilt auch an Monumenten. Auf einem Planeten bietet Aegis zusätzlichen Schutz."
},
  radiationBomb: {
    colonyEffects: "Kolonien: −{{loyalty}} Loyalitätspunkte · bis zu {{faults}} neue Störungen.",
    colonyRules: "Diese Zusatzeffekte gelten nur für Kolonien. Bei null Loyalität wird die Kolonie neutral. Neue Störungen erfordern Kernstufe 6 oder höher auf der Zielkolonie und keinen Störungsschutz. Aktive Störungen wiederholen sich nicht. Aegis verhindert weder Loyalitätsverlust noch Störungen.",
    colonyResult: "Kolonieloyalität {{before}}% → {{after}}%.",
    colonySeceded: "Die Kolonieloyalität hat null erreicht; die Kolonie wird neutral.",
    faultResult: "Neue Störungen: {{faults}}.",
    strengthLabel: "Schaden vor Schutz",
    durationLabel: "Wirkungsdauer",
    honor: 'Bei aktivem Honor bringt tatsächlicher Schaden höchstens 2,5 Honor pro Bombe. Druck auf schwache Ziele kann Honor kosten.',
    sources: 'Strahlungsquellen',
    "refund": "Reparaturen abgebrochen und vollständig erstattet.",
    "intercepted": "Strahlungsbombe L{{level}} abgefangen.",

  "radiation": "Strahlung",
  "unit": "HP/min",
  "rate": "{{rate}} HP/min",
  "perShip": "Schaden ohne Schutz · höchstens 50 HP/min",
  "protectedRate": "Nach Schutz: {{rate}} HP/min je Schiff",
  "decrease": "In {{time}} → {{rate}} HP/min",
  "permanent": "Dauerhafte Strahlung",
  "title": "Strahlungsbombe",
  "level": "Stufe {{level}}",
  "build": "L{{level}} bauen",
  "ready": "Startbereit",
  "building": "Im Bau · {{time}}",
  "paused": "Bau pausiert",
  "flying": "Im Flug · Vorratsplatz belegt",
  "empty": "Vorrat leer · 0/1",
  "stock": "Eine je Stufe. Stufen werden parallel gebaut; fliegende Bomben belegen ihren Platz.",
  "effect": "Jede Bombe erzeugt am Ziel 30 Minuten lang Strahlung. Der Schaden mehrerer Treffer addiert sich. Vor dem Schutz beträgt der gesamte Strahlungsschaden höchstens 50 HP/min.",
  "workshop": "Reparaturen und Zerlegen stoppen, wenn die Strahlung den Aegis-Schutz übersteigt. Laufende Reparaturen werden abgebrochen und alle bezahlten Ressourcen erstattet.",
  "launch": "L{{level}} starten",
  "flight": "Flug: {{time}}",
  "noRecall": "Kein Rückruf. Erhält der Planet vor dem Treffer Angriffsschutz, bleibt die Bombe wirkungslos.",
  "target": "Ziel: {{target}}",
  "launched": "Strahlungsbombe gestartet",
  "started": "Bau der Strahlungsbombe begonnen",
  "need": "Kern 13 und Werft 5 erforderlich",
  "noBomb": "Baue zuerst eine Bombe auf diesem Planeten.",
  "environment": "Grundstrahlung",
  "bombSource": "Bombe · L{{level}}",
  "sourceEnd": "Noch {{time}}",
  "launchTitle": "Strahlungsangriff",
  "impact": "Strahlungstreffer",
  "hit": "L{{level}} hat getroffen. Strahlung hält 30 Minuten an.",
  "ineffective": "Das Ziel war beim Treffer geschützt. Die Bombe wurde verbraucht."
},
  abandon: {
    "action": "Kolonie aufgeben",
    "title": "Kolonie aufgeben",
    "cancel": "Kolonie behalten",
    "confirm": "Aufgeben",
    "pending": "Wird aufgegeben…",
    "irreversible": "Diese Kolonie wird neutral und gibt einen Kolonieplatz frei. Du kannst diese Aktion nicht rückgängig machen.",
    "keeps": "Gebäude, Satelliten, Ressourcen und Bodenverteidigung bleiben auf dem Planeten. Bereite Todessterne und Abfangladungen bleiben ebenfalls dort.",
    "ships": "Außer Prospektoren werden stationierte Schiffe und Schiffe in Reparatur auf deine Hauptstadt verlegt. Ihr Schaden bleibt erhalten.",
    "prospectors_one": "Der Prospektor hier geht mit der Kolonie verloren.",
    "prospectors_other": "Die {{count}} Prospektoren hier gehen mit der Kolonie verloren.",
    "queue": "Bau-, Produktions- und Reparaturaufträge werden ohne Erstattung abgebrochen.",
    "rule": "Alle Flüge und Missionen dieser Kolonie müssen zuerst abgeschlossen sein.",
    "checking": "Aktive Missionen werden geprüft…",
    "blocked": "Du kannst diese Kolonie noch nicht aufgeben",
    "recheck": "Erneut prüfen",
    "checkFailed": "Aktive Missionen konnten nicht geprüft werden. Prüfe erneut, wenn die Verbindung wieder verfügbar ist.",
    "success": "Du hast {{planet}} aufgegeben · die Kolonie ist jetzt neutral",
    "reasons": {
      "FLIGHT": "Ein Flug mit Verbindung zu dieser Kolonie ist noch aktiv. Warte, bis er abgeschlossen ist.",
      "MINING": "Eine Bergbau- oder Bergungsmission ist noch aktiv. Warte auf die Rückkehr der Schiffe.",
      "PIRATE": "Ein Piratenangriff ist noch aktiv. Warte auf die Rückkehr der Flotte.",
      "TRADE": "Eine Handelsmission ist noch aktiv. Warte auf die Rückkehr der Schiffe.",
      "CONVOY": "Eine intergalaktische Konvoimission ist noch aktiv. Warte auf die Rückkehr der Flotte.",
      "CLAN_WAR": "Schiffe dieser Kolonie nehmen an einer gemeinsamen Clanoperation teil. Rufe sie zurück oder warte auf ihre Rückkehr.",
      "CLAN_SUPPORT": "Unterstützungsschiffe fliegen, sind stationiert oder kehren zurück. Rufe gesendete Unterstützung zurück oder schicke stationierte Unterstützung heim. Warte dann auf die Landung.",
      "MONUMENT": "Eine Monumentflotte oder Sonde dieser Kolonie ist unterwegs. Rufe die Flotte zurück oder warte auf die Sonde.",
      "STRATEGIC": "Strategische Produktion, ein Angriff oder ein Abfangvorgang ist noch aktiv. Warte auf den Abschluss.",
      "AWAY_SHIPS": "Einige Schiffe dieser Kolonie sind noch unterwegs. Warte, bis alle zurückkehren.",
      "RECOVERY": "Diese Kolonie erholt sich oder steht unter Besatzungsschutz. Warte auf das Ende dieses Zeitraums.",
      "SECESSION": "Die Loyalität dieser Kolonie ist auf null gefallen und sie löst sich ab. Warte auf die Aktualisierung des Besitzes."
    }
  },
  recovery: "Wiederherstellung läuft · Systeme kehren in {{duration}} zurück",
  empActive: "EMP · Aegis bei null und für {{duration}} ohne Regeneration; Bodenverteidigungen feuern nicht und erleiden keinen Schaden.",
  capacityNext: "Mit {{name}}: {{total}} pro Welt",
  /**
   * THE COUNTER TO THE THING ABOVE. T10 · T12.
   *
   * Its own block rather than a `deathStar` sub-key: they are two controls on two
   * different tabs, and the day either is reworded the other must not move with
   * it. `docs/interface.md` I1 — every requirement is a door and names itself.
   */
  interceptor: {
    capacity: "Kapazität: {{used}} / {{total}} Ladungen",
    eyebrow: "Antistrategische Batterie",
    tally: "{{used}} von {{total}} Ladungen geladen",
    none: "Keine Ladung bereit",
    building: "wird geladen · {{duration}}",
    paused: "Der Ladevorgang wurde während der Wiederherstellung angehalten",
    ready: "Geladene Ladungen: {{count}}",
    noRadar: "Geladen · Radarring ist offline",
    build: "Ladung laden",
    started: "Ladung wird geladen",
    short: "Stoppt einen Todesstern oder eine Strahlungsbombe.",
    hint: "Stoppt einen Todesstern oder eine Strahlungsbombe im Radar-Abfangring oder bei Identifizierung im Teleskopsichtfeld. Jeder Schuss verbraucht eine Ladung der Batterie des Zielplaneten.",
    colonyHint: "Jeder Todesstern, der durchkommt, kostet diese Kolonie {{loss}} Loyalität und löst 1 zufällige Störung aus.",
    noRadarHint:
      "Die Ladung bleibt geladen, aber diese Welt hat keinen Radar-Abfangring. Stelle Uplink und Radar 3 wieder her; ein Teleskopblick von einer anderen Welt kann sie weiterhin auslösen.",
    needRadar: "Radar L{{level}}",
    needUplink: "Uplink im Orbit",
    needOperational: "Welt betriebsbereit",
    buildSecond: "Weitere Ladung laden",
  },
  probeBattery: {
    eyebrow: "Sondenabwehrbatterie",
    none: "Nicht installiert",
    building: "Wird installiert · {{duration}}",
    ready: "Bereit · Sonden werden hier leichter erfasst",
    next: "Nächste Ladung {{duration}}",
    recent: "Letzte {{minutes}} Min.: {{count}} abgeschossen",
    empty: "Keine Ladung · nächste {{duration}}. Ohne Ladung ist deine Welt wie ohne Batterie.",
    offline: "Außer Betrieb · {{reason}}",
    offlineEmp: "ein EMP wirkt",
    offlineRecovery: "die Welt erholt sich",
    offlineRadar: "braucht effektives Radar {{level}}",
    short: "Schießt die Sonden ab, die sie erfasst – schon im Anflug.",
    hint: "Solange sie eine Ladung hat, erfasst diese Welt Sonden leichter: {{base}} % + 13 % × (Radar − Werft des Absenders), höchstens {{max}} %. Eine erfasste Sonde wird im Anflug abgeschossen und bringt keinen Bericht. Eine Sonde von einer Werft wie deiner erfasst sie zu {{example}} %. Stufe {{level}}: {{capacity}} Ladungen, alle {{minutes}} Minuten eine kostenlos nachgeladen; jede Stufe erfasst {{step}} % mehr. Ohne Ladung ist deine Welt wie ohne Batterie.",
    build: "Batterie installieren",
    started: "Batterie wird installiert",
    level: "St. {{level}}",
    upgrade: "Ausbauen · St. {{level}}",
    upgradeNote: "St. {{level}}: {{capacity}} Ladungen · Erfassung +{{step}} %",
    upgrading: "Ausbau auf St. {{level}} · {{duration}}",
    upgradeStarted: "Batterie wird ausgebaut",
  },

  deathStar: {
    empDuration: "EMP-Dauer",
    loyaltyDamage: "Kolonieloyalität pro Treffer",
    /** The one line beside the rule's "?" on the forge (G2-g). */
    rule: "Setzt die Aegis des Ziels auf null und legt seine Bodenverteidigung still.",
    tally: "{{used}} von {{total}} Waffen vorhanden",
    none: "Kein Todesstern auf dieser Welt",
    building: "Gebäude · {{duration}}",
    paused: "Build wurde während der Wiederherstellung angehalten",
    ready: "Bereit zum Start",
    stock: "{{ready}} bereit · {{building}} Gebäude · {{held}}/{{capacity}}",
    build: "Build",
    started: "Der Bau des Todessterns hat begonnen",
    hint: "Setzt die Aegis des Ziels auf null. 1 Stunde lang lädt sich die Aegis nicht auf und Bodenverteidigungen nehmen an keinem Kampf teil. Jeder Treffer auf eine Kolonie kostet {{loss}} Loyalität und löst 1 zufällige Störung aus. Triffst du eine Kolonie mit 100 Loyalität {{hits}}-mal hintereinander, fällt sie und wird neutral.",
    needCore: "Kern L{{level}}",
    needShipyard: "Werft L{{level}}",
    needOperational: "Welt betriebsbereit",
    buildTime: "{{duration}} · eine Waffe · kein Rückruf",

    needs: 'Braucht {{need}}',
  },
  tabs: {
    label: "Planetenkategorien",
    defendProblem: "Abwehr",
    defendQuestion: "Baue hier Aegis, den Speicher und die Bodenabwehr aus.",
    orbitProblem: "Intel",
    orbitQuestion: "Baue die Werkzeuge, mit denen du Rivalen sehen kannst.",
    reachProblem: "Flotte",
    reachQuestion: "Entwickle hier deine Schiffe und deine Reichweite.",
    growProblem: "Ausbau",
    growQuestion: "Baue hier deine Ressourcen und dein Gebäudelevel-Limit aus.",
    tacticalProblem: "Taktisch",
    tacticalQuestion: "Taktische Werkzeuge hier bauen und verwalten.",
    bays: "Taktische Bereiche",
    weaponsBay: "Waffen",
    labBay: "Labor",
  },


  queue: {
    /** The end of all the work in one lane, which no screen used to carry. */
    waiting: "Wartet",
    /** An idle lane, folded to one line while another works (G2-c). */
    freeSlots_one: "{{count}} freier Platz",
    freeSlots_other: "{{count}} freie Plätze",
    ends: "beendet {{time}}",
    segment: "{{name}} · {{duration}}",
    cancelOne: "Abbrechen {{name}}",
    title: "Bauschlangen",
    idle: "Nichts im Bau",
    capacity: "je {{count}} Plätze",
    construction: "Konstruktion",
    yard: "Werft",
    repair: "Reparatur",
    slotFree: "Kostenlos",
    empty: "Keine Arbeit festgeschrieben",
    committing: "begeht…",
    staged: "startet, wenn es beansprucht wird",
    queued_one: "{{count}} Bestellung in der Warteschlange",
    queued_other: "{{count}} Bestellungen in der Warteschlange",
    unitsQueued_one: "{{count}} Einheit in der Warteschlange",
    unitsQueued_other: "{{count}} Einheiten in der Warteschlange",
    afterQueue: "Nach der Warteschlange",
    cancel: "Abbrechen",
    cancelling: "Stornierung…",
    refund:
      "Rückerstattung: {{alloy}} Legierung · {{crystal}} Kristall · {{deuterium}} Deuterium",
    cancelled:
      "Bestellung storniert · {{alloy}} Legierung, {{crystal}} Kristall und {{deuterium}} Deuterium zurückgegeben",

    /**
     * THE SECOND BEAT ON A CANCEL. Owner report.
     *
     * The price of cancelling was on a `title` attribute — a hover tooltip, on a
     * phone — so the half that burns was not merely unconfirmed, it was never on
     * screen at all. It leads with what is DESTROYED: a refund figure alone reads
     * as a gain, because the player is being handed resources.
     */
    confirm: {
      eyebrow: "Eine Bestellung stornieren",
      lead: "{{share}} % der Kosten dieser Bestellung werden zerstört. Der Rest kommt jetzt zurück.",
      lost: "Zerstört",
      kept: "Zurückgegeben",
      progress: "Der Fortschritt dieses Auftrags geht verloren. Ein neuer Auftrag beginnt von vorn.",
      commit: "Bestellung stornieren",
      back: "Behalte es",
    },
  },

  capacity: {
    hangarBand: "Flottenraum",
    hangarFull: "Hangar ist voll: {{used}} / {{total}} Raum ist belegt. Erweitere den Hangar, um mehr Schiffe zu bauen.",
    hullUse:
      "Jeder verwendet {{bulk}}-Speicherplatz · {{used}} / {{total}} wird nach der Warteschlange festgeschrieben.",
    full: "Kein Platz: {{used}} / {{total}} sind bereits belegt. Erhöhe zuerst die passende Kapazität.",
  },

  /** What each structure is for, in one line, where the row states it. */
  roles: {
    vault:
      "Bestimmt die Lagerkapazität jeder Ressource. Der kleinere Betrag aus 10 % Kapazität und 8 Stunden Produktion ist vor Raubzügen geschützt.",
    shipyard:
      "Schaltet Schiffe frei und beschleunigt Schiffe und Bodenabwehr. Verbessert die Genauigkeit und Tarnung von Sonden.",
    refinery:
      "Erhöht die stündliche Legierungsproduktion; Der Speicher wird in Stunden gemessen, sodass der Inhalt, den er enthält, mitwächst. Die meisten Gebäude und Schiffe geben dies aus.",
    extractor:
      "Erhöht die stündliche Kristallproduktion; Der Speicher wird in Stunden gemessen, sodass der Inhalt, den er enthält, mitwächst. Fortschrittliche Schiffe, Instrumente und Forschungskristalle werden ausgegeben.",
    coreCapped_one:
      "{{count}} Gebäude-Upgrade ist blockiert, bis der Kommandokern angehoben wird.",
    coreCapped_other:
      "{{count}} Gebäude-Upgrades werden blockiert, bis der Kommandokern erhöht wird.",
    coreClear:
      "Anlagen außer dem Hangar können die Befehlskern-Stufe dieser Welt nicht überschreiten. Er beschleunigt Instrumente und Satelliten außer dem Uplink.",
  },

  defend: {
    escapeMinimum: "Für den taktischen Rückzug sind hier mindestens {{minimum}} Kampfschiffe nötig · {{count}} von {{minimum}} bereit",
    strategicBand: "Strategische Verteidigung",
    strategicNote:
      "Eine Ladung zerstört den nächsten Todesstern, der von Radar 3 entdeckt oder im Visier des Teleskops identifiziert wurde. Die Ladung wird verbraucht, wenn es abgefeuert wird.",
    /** Taktik geri çekilme: die eigene Schwelle des Verteidigers und der Treibstoff dafür. */
    escapeReady:
      "Taktischer Rückzug · ein Angriff mit dem {{ratio}}-Fachen der Stärke dieser Linie (Schiffe und aktive Geschütze), der sie auslöschen würde, findet deine Schiffe nicht mehr vor · der Start verbrennt {{fuel}} Deuterium",
    escapeShort:
      "Taktischer Rückzug · deine Schiffe würden vor dem {{ratio}}-Fachen der Stärke dieser Linie (Schiffe und aktive Geschütze) fliehen, doch der Start braucht {{fuel}} Deuterium und der Tank hält {{stock}}",
    buildBand: "Verteidigungsanlagen",
    lineFold: "Verteidigungslinie",
    shieldNote:
      "Aegis absorbiert Schaden, bevor er deine Einheiten erreicht, und regeneriert jede Stunde 35 % seines Maximums.",
    /* The figures moved into `CapacityBar`; the band keeps the RULE. */
    groundNote:
      "Bodengeschütze verlassen niemals die Welt. Dornen kontern Bollwerke, Harpunen Plänkler und Bastionen Lanzen.",
    thornNone:
      "Leichte Geschütze mit Vorteil gegenüber Rümpfen der Bollwerkklasse; anfällig für Rümpfe der Lanzenklasse.",
    thornStanding:
      "{{count}} steht. Stark gegen Rümpfe der Bollwerkklasse; schwach gegen Rümpfe der Lanzenklasse.",
    thornGain: "Dornen",
    harpoonNone: "Lanzen-Bodenverteidigung. Stark gegen Plänkler, schwach gegen Bollwerke.",
    harpoonStanding: "{{count}} stationiert. Stark gegen Plänkler, schwach gegen Bollwerke.",
    harpoonGain: "Harpunen",
    bastionNone:
      "Schwere Geschütze mit Vorteil gegenüber Rümpfen der Lanzenklasse; anfällig für Scharmützler.",
    bastionStanding:
      "{{count}} steht. Stark gegen Rümpfe der Lanzenklasse; schwach gegen Scharmützler. Nach dem Kampf werden 60 % der zerstörten Bodengeschütze wiederhergestellt (abgerundet).",
    groundGain: "Bodeneinheiten",
    aegisPointer: "Ein Schild ist Hardware – das <0>{{name}}</0> befindet sich im Orbit.",
  },

  orbit: {
    contextLabel: "Orbit-Netzwerk",
    networkBand: "-Verbindung",
    networkNote:
      "Der Uplink benötigt einen Socket, um das Teleskop und das Radar freizuschalten.",
    intelBand: "Planeteninstrumente",
    intelNote: "Sie gewinnen Level und verbrauchen niemals einen Orbitsockel.",
    inOrbitBand: "Im Orbit",
    inOrbitNote: "Jeder nimmt einen Slot ein. Einmal gebaut – sie haben keine Ebenen.",
    onPlanetBand: "Auf dem Planeten",
    onPlanetNote:
      "Kein Platz nötig. Diese haben Level – baue sie so weit aus, wie dein Kommandokern es erlaubt.",
    slotsFree_one: "{{count}} Slot oben noch frei\nOben sind noch",
    slotsFree_other: "{{count}} Slots frei\nDie",
    slotsNone: "-Umlaufbahn ist voll",
    slotsUsed: "{{used}}/{{total}}",
    slotsNext: "+1 am Kern L{{level}}",
    rackLabel: "Orbit-Slots",
    slotEmpty: "Leer",
    inactiveSatellite:
      "Im Besitz, aber inaktiv, bis der Kommandokern diesen Orbit-Slot wieder öffnet.",
    inactiveUplink:
      "L{{owned}} im Besitz, aber inaktiv, bis ein Uplink wieder aktiv ist.",
    inactiveCore:
      "L{{owned}} im Besitz · L{{active}} aktiv, bis der Befehlskern wiederhergestellt ist.",
    alreadyInOrbit: "bereits im Orbit",
  },

  reach: {
    orbitBand: "Operationssatelliten",
    orbitNote:
      "Ein Derrick verbessert die Prospektoren dieser Welt; Ein Beacon beschleunigt seine Angriffs- und Transferflotten. Jeder Satellit nutzt einen Orbit-Slot.",
    family: {
      OFFENSIVE: {
        label: "Offensivrümpfe",
        note: "Überfaller kaufen Geschwindigkeit und Stürmer kaufen Angriff. Die Reihen verlaufen von Ebene 1 bis Ebene 4.",
      },
      DEFENSIVE: {
        label: "Verteidigungsrümpfe",
        note: "Festungen kaufen Haltbarkeit mit Geschwindigkeit; Begleitpersonen halten mehr Flottentempo. Zeilen werden nach Ebenen ausgeführt.",
      },
      CARGO: {
        label: "Frachtrümpfe",
        note: "Unbewaffnete Transporte handeln mit Handelsroutengeschwindigkeit im Vergleich zur Laderaumkapazität und benötigen überlebende Eskorten.",
      },
      SPECIALIST: {
        label: "Spezialrümpfe",
        note: "Enge Antworten auf ein sichtbares Problem; gegen das falsche Ziel ist ihr Aufpreis verschwendet.",
      },
      PHYSICAL: {
        label: "Kriegsschiffe",
        note: "Acht Rollen, die sich über Position, Reichweite und Formation ausgleichen. Kein Klassenbonus.",
      },
    },
    frontierBand: "Grenzforschung",
    frontierNote:
      "Forschung nutzt deine kommandantenweite Warteschlange. Bau und Werft laufen getrennt weiter.",
    isotopeName: "Isotopenspektrometrie",
    isotopeTag: "Schaltet den Deuteriumabbau frei",
    isotopeRole:
      "Zeigt das Deuterium in Isotopengestein und lässt dich Prospektoren dorthin schicken. Die Rückfracht landet in den Werken.",
    denseName: "Dichte Brennstoffzellen",
    denseTag: "Schaltet Schiffsantrieb frei",
    denseRole:
      "Fülle bei einem Überfall den Frachtraum, während am Ziel Beute zurückbleibt. Der Forschungsabschluss schaltet Schiffsantrieb frei.",
    graviticName: "Gravitische Ladungen",
    graviticTag: "Schaltet den Nullifier frei",
    graviticRole:
      "Greife für diese Forschung eine verteidigte Welt mit aktivem Aegis an. Der Schild muss mindestens {{share}} deines Schadens absorbieren. Du musst nicht gewinnen. Die Forschung schaltet den Nullifier frei, der Schilden das Fünffache seines Angriffs zufügt.",
    gridName: "Abfanggitter",
    gridTag: "Schießt einen Todesstern ab",
    gridRole:
      "Eine geladene Ladung zerstört den nächsten Todesstern, der von Radar 3 entdeckt oder im Teleskopvisier identifiziert wird · erfordert einen Uplink",
    stockpileName: "Strategischer Vorrat",
    stockpileTag: "Halte eine zweite Waffe auf der Startrampe",
    stockpileRole:
      "Ein zweiter Todesstern, gebaut nach dem ersten · die Wartezeit ist unverändert",
    waspDoctrineName: "Wespenlehre",
    lanceDoctrineName: "Lanzen-/Brecher-Doktrin",
    bulwarkDoctrineName: "Bollwerk-Doktrin",
    groundDoctrineName: "Bodenverteidigungsdoktrin",
    generalName: "Waffen und Rüstungen",
    generalTag: "Verbessert Kampf- und Frachtschiffe",
    doctrineTag: "Besserer Angriff und Panzerung",
    doctrineRole:
      "Erhöht Angriff und Rumpfstärke der Bodenverteidigung gemeinsam. Klassenverhältnisse, Bodenkapazität und Bergung bleiben unverändert.",
    yardName: "Werftautomatik",
    yardTag: "Baut Schiffe schneller",
    yardRole:
      "Verkürzt die Bauzeit jedes Rumpfes · die Werft gibt immer noch die Kurve",
    holdsName: "Prospektor-Laderäume",
    holdsTag: "Bergbauschiffe transportieren mehr",
    holdsRole: "Erhöht jeden Prospektor-Laderaum und multipliziert ihn mit dem 2-fachen Kapazitätsbonus des Derrick",
    cargoName: "Frachträume",
    cargoTag: "Jeder Laderaum trägt mehr",
    cargoRole: "Erhöht Überfall-Beute, Welttransfers und Handelskonvois gleichermaßen",
    synthesisName: "Deuteriumsynthese",
    synthesisTag: "Erhöht die Raffinerie-Obergrenze",
    synthesisRole:
      "Jede Stufe öffnet drei weitere Level der Deuterium-Raffinerie auf jeder Welt, die du besitzt",
    researchNeedCore: "Befehlskern auf L{{level}} erhöhen",
    researchAct: "Forschung",
    researchComplete: "recherchiert",
    researchAt: "Erforschbar in {{duration}}",
    researchIsotopeFirst: "Forschungsisotopenspektrometrie zuerst",
    researchDenseFirst: "Erforscht zunächst dichte Brennstoffzellen",
    researchGraviticFirst: "Erforsche zuerst Gravitische Ladungen",
    researchWarAt: "Kriegshandlung wird in {{duration}} eröffnet",
    researchCargoInsight: "Fülle deine Fracht in einem Überfall, solange Beute übrig ist",
    researchShieldInsight:
      "Lass eine Aegis mindestens {{share}} deines Überfallschadens absorbieren",
    warshipsBand: "Kriegsschiffe",
    warshipsNote: "Diese Rümpfe greifen an und verteidigen. Klassenzuordnungen bestimmen, welche Ziele sie kontern.",
    supportBand: "-Unterstützung",
    supportNote:
      "Schlepper und Läufer transportieren Raubzüge oder transportieren Fracht, können aber nicht angreifen. Sie bleiben nur so lange geschützt, wie Kampfschiffe überleben.",
    miningBand: "Bergbau",
    miningNote: "Prospektoren reisen nur zu entdeckten Asteroiden oder Trümmerfeldern und bringen ihre Beute zum Werk zurück.",
    ownedGain: "Du hast",
    hullAwayCount: "{{count}} weg",
    hullLocationCounts: "{{home}} rein · {{away}} raus",
    hullTier: "Lv{{tier}}",
    prospectorLimit: "{{owned}} / {{max}} · Grenze",
  },

  grow: {
    multiplierBand: "Produktionssatellit",
    multiplierNote:
      "Die Gießerei erhöht die Legierungs-, Kristall- und Deuteriumproduktion dieser Welt um 6 % und verbraucht einen Sockel im gemeinsamen Orbitnetzwerk.",
  },

  projectSheet: {
    frontier: "Grenzforschung",
    complete: "Forschung abgeschlossen",
    cost: "Forschungskosten",
    once: "Wird einmal in deine kommandantenweite Forschungswarteschlange gestellt.",
  },

  /** Why a row cannot be pressed yet. Each is a door, so each names its fix. */
  blocked: {
    core: "Kern L{{level}}",
    uplink: "ein Uplink im Orbit",
    orbitSlot: "ein freier Orbit-Slot",
    shipyard: "Werft L{{level}}",
    research: "{{research}} {{level}}",
    requirements: "Erfordert: {{requirements}}",
    maxed: "auf höchstem Niveau",
    queueFull: "3 Aufträge warten bereits. Schließe einen ab oder brich einen ab, um diesen hinzuzufügen.",
    queueFullShort: "Warteschlange voll",
  },

  /** What a purchase says once it has landed. */
  done: {
    raised: "{{name}} ist jetzt L{{level}}",
    instrument: "{{name}} online unter L{{level}}",
    satellite: "{{name}} befindet sich im Orbit",
    built: "{{count}} × {{name}} erstellt",
    researched: "{{name}} abgeschlossen",
    queued: "{{name}} L{{level}} in der Warteschlange",
    queuedSimple: "{{name}} in der Warteschlange",
    unitsQueued: "{{count}} × {{name}} in der Warteschlange",
  },

  buildSheet: {
    specialRole: {
      title: 'Besondere Aufgabe',
      nullifierEffect: 'Aktive Aegis · {{multiplier}} Schaden',
      nullifierLimit: 'Der Zusatzschaden trifft nur den Schild; er geht nie auf Schiffe oder Bodengeschütze über. Ohne Schild nutzt das Schiff seinen normalen Angriff.',
      collectorEffect: 'Bis zu {{amount}} Ressourcen pro überlebendem Schiff',
      collectorUse: 'Schicke ihn mit Kampfschiffen in einer Angriffsflotte. Er sammelt die Trümmer dieses Gefechts und bringt die Ressourcen nach Hause.',
      collectorLimit: 'Er erhöht den Beutefrachtraum nicht und sammelt bei der Verteidigung keine Trümmer. Du kannst ihn nicht zu Asteroiden oder Trümmerfeldern schicken.',
    },
    eyebrowGround: "Bodenverteidigung · geht nie",
    eyebrowMobile: "Mobiler Rumpf",
    howMany: "Wie viele",
    fewer: "Weniger {{name}}",
    more: "Mehr {{name}}",
    quantity: "{{name}} Menge",
    max: "Max. {{name}}",
    maxShort: "Max",
    /* The way back down from Max, in one press. */
    reset: "Setzt den {{name}}-Zähler zurück",
    resetShort: "Zurücksetzen",
    build: "{{count}} bauen",
    capped:
      "Du besitzt bereits {{count}} – das Limit. Fahrzeuge, die unterwegs sind, zählen weiterhin, also kannst du kein weiteres bauen.",
    heldOfMax: "{{owned}} von {{max}} gehalten. Es zählen auch diejenigen, die draußen sind.",
    defenceAfter: "Heimverteidigung nach Fertigstellung: {{count}} Einheiten",
    maxOf: 'Max · {{value}}',
    byPurse: 'Ressourcen-Grenze',
    byHangar: 'Hangar-Grenze',
    byGround: 'Boden-Grenze',
    byBerth: 'Liegeplatz-Grenze',
    cycle: 'Klassenzyklus',
    yardFill: 'Werftschlange {{used}}/{{total}}',
    standing: '{{value}} stehen',
  },
} as const;

/** The ladder behind one row: what this thing becomes. */
export const itemSheet = {
  coreTierGuide: "Kernlevel und Planetenstufen",
  coreTierCurrent: "Kern L{{level}} → Stufe {{tier}}",
  coreTierRule: "Dein Planet gewinnt alle drei Kernlevel eine Stufe. Die markierte Zeile zeigt deine aktuelle Stufe.",
  coreTierLevel: "Kernlevel",
  coreTierPlanet: "Planetenstufe",
  coreTierRange: "L{{from}}–L{{to}}",
  eyebrowNotInOrbit: "Nicht im Orbit",
  eyebrowInOrbit: "Im Orbit",
  eyebrowNotInstalled: "Nicht installiert",
  eyebrowLevel: "Stufe {{level}}",
  actPutInOrbit: "In den Orbit bringen",
  actAlreadyInOrbit: "Bereits im Orbit",
  actInstall: "Installieren",
  actRaise: "Erhöhen auf L{{level}}",
  lockedNote: "Gesperrt – benötigt {{reason}}.",
  howItWorks: "So funktioniert es",
  ladderHeading: "Was jedes Level kauft",
  rungLevel: "L{{level}}",
  nextLook: "Neues Aussehen ab L{{level}}",
  queueFill: "Bauschlange {{used}}/{{total}}",
  affordIn: "Reicht in {{duration}}",
  short: "Nicht genug Ressourcen",
  orbitalDoesHeading: "Was es tut",
  orbitalOnce: "Einmal gekauft – nie ausgebaut",
  orbitalFree: "{{free}} von {{total}} frei",
  slotHeading: "Orbitplatz",
  slotAfter_one: "Er belegt den gestrichelten Platz; {{count}} Platz bleibt frei.",
  slotAfter_other: "Er belegt den gestrichelten Platz; {{count}} Plätze bleiben frei.",
  nextSlotCore: "Befehlskern {{level}} öffnet einen weiteren.",
  orbitalNoSlot: "Kein freier Platz – Befehlskern {{level}} öffnet den nächsten",
  orbitalNoSlotMax: "Kein freier Platz – jeder Platz, den der Befehlskern öffnet, ist belegt",
} as const;

/** The row. One decision, presented as a decision. */
export const upgradeRow = {
  about: "Über {{name}}",
  nextTierAlt: "{{name}} auf der nächsten Ebene",
  becomes: "wird",
  /** Where a ladder ends, so one rung of it can be judged against the whole. */
  ceiling: "von {{value}}",
  affordableIn: "Erschwinglich in <0>{{duration}}</0> bei deiner aktuellen Rate",
  /**
   * HOW LONG THE WORK ITSELF TAKES — a different clock from `affordableIn`.
   *
   * That one is a property of the wallet and only ever appeared when the player
   * was SHORT; this is a property of the item and shows whether or not they can
   * pay. A commander who can already afford a Citadel used to get no clock at all,
   * which is precisely when the wait is the only thing left to decide.
   */
  takes: "{{duration}}",
  takesLabel: "Benötigt {{duration}} zum Erstellen",
  instant: "Sofort · ≤5 Min.",
  instantLabel: "Sofort: Ausbauten von 5 Minuten oder weniger brauchen keine Zeit",
  /** A row whose level has a top: research ladders are the only ones so far. T12. */
  ladder: "L{{level}} / {{max}}",
  level: "Stufe {{level}}",
} as const;

/** The control at the right-hand edge of every row. */
export const action = {
  verbRaise: "Erhöhen",
  verbBuild: "Build",
  verbInstall: "Installieren",
  verbClaim: "Sammeln",
  verbSend: "Senden",
  short: "Kurz",
  shortfallAlloy: "{{amount}} mehr Legierung",
  shortfallCrystal: "{{amount}} mehr Kristall",
  shortfallDeuterium: "{{amount}} mehr Deuterium",
  shortfallJoin: "und",
  shortfallLabel: "Short – benötigt {{parts}}",
  statAttack: "Angriff",
  statHull: "Haltbarkeit",
  statSpeed: "Geschwindigkeit",
  statSpeedFixed: "behoben",
  statCargo: "Fracht",
  statCargoNone: "—",
  /** What a Garbage Collector lifts off its battle's wreck. It takes the Cargo cell. D200. */
  statSalvage: "Bergung",
  statRoom: "Bulk",
  statFuel: "Kraftstoff",
  /** The rate carries its own span: the row form of the strip prints no labels. */
  statFuelPer: "Treibstoff je 1.000 Distanz",
  statFuelNone: "—",
} as const;

/** The portrait and the three verdicts at the top of your own planet. */
export const planetHero = {
  capital: "Hauptstadtwelt",
  colony: "Koloniewelt",
  /**
   * THE WORLD'S OWN TIER, UNDER ITS PORTRAIT. Owner report.
   *
   * The figure the whole galaxy is sorted by — the disc draws a world's size
   * from it, every dossier states it, and since D168 it decides who a commander
   * may fight. It was on screen everywhere EXCEPT a commander's own worlds.
   */
  tier: "Stufe {{tier}}",
  /** The one force unit, on the one world the commander knows exactly. D199. */
  firepower: "Feuerkraft",
  perHourSuffix: "/h",
  /** E5: the orbit line under the world — "Orbit 1/2 · +1 at Core L15". */
  orbit: "Orbit",
  disrupted: "Produktion gestoppt · überfallen · {{countdown}}",
  defence: "Verteidigung",
  defenceNone: "Keine",
  defenceShips_one: "{{count}} Schiff",
  defenceShips_other: "{{count}} Schiffe",
  defenceGuns_one: "{{count}} Bodengeschütz",
  defenceGuns_other: "{{count}} Bodengeschütze",
  defenceUnarmed_one: "{{count}} Transporter in der Linie",
  defenceUnarmed_other: "{{count}} Transporter in der Linie",
  defenceDocked_one: "{{count}} in der Reparaturstation · verteidigt nicht",
  defenceDocked_other: "{{count}} in der Reparaturstation · verteidigen nicht",
  fleetAway: "{{count}} in der Luft",
  shield: "Schild",
  shieldNone: "Keine",
  shieldNoAegis: "keine Aegis",
  shieldOffline: "Offline",
  shieldCoreOffline: "Befehlskernausfall · Aegis ist dunkel",
  defenceCoreOffline: "Bodengeschütze offline · Befehlskernausfall",
  shieldValue: "{{current}} / {{max}}",
  shieldMeter: "Aegis-Schildladung",
  shieldRegen: "+{{amount}}/h · vor Einheiten",
  vaultSafe: "Sicher im Tresor",
  storeLabel: "Speicher",
  storeRule: "Höherer Speicher, längere Balken; den Kasten mit Schild nimmt kein Überfall.",
  alloyStore: "{{held}} aus {{cap}}-Legierung, {{safe}} geschützt",
  crystalStore: "{{held}} von {{cap}} Kristall, {{safe}} geschützt",
  deuteriumStore: "{{held}} von {{cap}} Deuterium, {{safe}} geschützt",
  alloySafe: "{{amount}} Legierungssafe",
  crystalSafe: "{{amount}} Kristallsicher",
  deuteriumSafe: "{{amount}} Deuterium sicher",
  atRisk: "In Gefahr",
  atRiskValue: "{{amount}} ungeschützt",
  /** E5 production row: how full the store is, and the part the Vault keeps from a raid. */
  storeShare: "Lager {{pct}}\u00a0%",
  safeShare: "sicher {{pct}}\u00a0%",
  storeFull: "Lager voll",
} as const;

/** The commitment. Everything here is supporting detail for one line. */
export const launch = {
  /** When the world is covered again, under the exposure: the mock's "Dönüş 23:06". */
  fuel: "Kraftstoff",
  eyebrow: "Angriff",
  /**
   * THE EYEBROW OF A COMMITMENT AGAINST A RECORD. D151.
   *
   * This sheet is where a fleet stops being recallable, and it named only the
   * action. A target under a live Telescope and a target last seen three days ago
   * opened the identical screen, so the age of the thing being bet on — which the
   * dossier had stamped on every fact row for two releases — was absent from the
   * one surface where it decides anything.
   */
  lastSeen: "zuletzt gesehen {{age}}",
  /**
   * A PIRATE'S CREW AND ORBIT ARE CURRENT even after Telescope discovery is
   * remembered. The urgent clock is how long the target will still be out there.
   */
  goneIn: "verschwunden in {{duration}}",
  back: "Zurück",
  launching: "wird gestartet",
  commit: "Start – kein Rückruf",
  /** A raid on a world, which may be turned once while it flies (K8); a pirate raid keeps `commit`. */
  commitWorld: "Starten",
  /** B14: the held commit, and the price line under the ships (K8: a world raid turns). */
  holdWorld_one: "{{count}} Schiff starten",
  holdWorld_other: "{{count}} Schiffe starten",
  holdPirate_one: "{{count}} Schiff starten",
  holdPirate_other: "{{count}} Schiffe starten",
  recallNote:
    "Im Flug einmal rückrufbar – der Rückweg dauert so lange wie der bisherige Flug. Treibstoff wird nicht erstattet.",
  chooseFleet: "Wähle eine Flotte",
  send: "{{count}} Schiffe senden",
  launched: "Flotte gestartet. Geschätzte Rückkehr: {{duration}}. {{count}} Einheiten bleiben zur Verteidigung deines Planeten.",
  whileAway: "Während diese Flotte unterwegs ist",
  defending: "{{count}} Einheiten, die ihr Zuhause verteidigen",
  nothingSent: "Noch nichts gesendet",
  exposedFor: "Geschätzte Flottenabwesenheit: {{duration}}",
  oneWayUnknown: "—",
  pace: "Fluggeschwindigkeit",
  paceHint: "Langsamere Flotten kommen später an und kehren mit derselben Geschwindigkeit zurück. Ein niedrigeres Tempo senkt die Treibstoffkosten. Jeder verlangsamte Flugabschnitt darf höchstens 12 Stunden dauern.",
  paceFull: "Voll",
  paceFuelValue: "{{amount}} Deuterium",
  paceSaved: "{{amount}} Deuterium gespart",
  paceDelay: "{{duration}} später",
  paceExtra: "{{amount}} Deuterium mehr",
  paceSooner: "{{duration}} früher",
  paceRounding: "Die Treibstoffrundung verhindert bei dieser Flotte eine Ersparnis.",
  paceReset: "Diese Flotte fliegt mit vollem Tempo, weil das gewählte Tempo die Flugzeitgrenze überschreitet.",
  /* The five reasons this commitment can be refused, each stated on the button. */
  noBay: "Kein Flugplatz frei",
  noFuel: "Nicht genügend Deuterium",
  tooLate: "Es wird zuerst weg sein",
  /** Nothing standing at this world is fast enough to catch it. */
  unreachable: "Nichts hier kann es fangen",
  /** Something could — just not the slowest ship in this selection. */
  tooSlow: "Lass die langsamen Schiffe zurück",
  /** A raid at a world has to be able to shoot back. The server refuses this too. */
  noEscort: "Ein Kriegsschiff hinzufügen",
  shipyardRevolt: "Werftaufstand",
  cargo: "Fracht",
  /** A ceiling on a wreck nobody has made yet, and only for collectors that live. D200. */
  salvage: "Deine Sammler heben bis zu {{amount}} des Wracks hoch, wenn sie überleben",
  atHome: "{{count}} daheim",
  away: "{{fleet}} auf einem Flug unterwegs. Es können nur Schiffe geschickt werden, die auf dieser Welt stehen.",
  awaySeparator: " · ",
  awayHull: "{{count}} {{name}}",
  fewer: "Weniger {{name}}",
  more: "Mehr {{name}}",
  quantity: "{{name}} Menge",
  max: "Max. {{name}}",
  maxShort: "Max",
  noShips:
    "Keine Schiffe zu Hause. Baue welche in der Werft oder warte, bis eine Flotte zurückkommt.",
  warning:
    "Diese Flotte verteidigt deinen Planeten erst nach ihrer Rückkehr wieder. {{count}} Einheiten bleiben zu Hause.",
  /**
   * WHAT A RAID COSTS THE COMMANDER FOR THE REST OF THE DAY. D183.
   *
   * One sentence beside the exposure warning, because the two are halves of one
   * price. It says what is spent and what that opens — not how the rule works,
   * which is the sheet's own shape rather than a paragraph's job.
   */
  shieldWarning:
    "Damit gibst du deinen Startschild auf. Sobald er weg ist, können dich auch andere Kommandanten überfallen.",
  /** The same price, on the window a heavy defeat bought rather than on the first day. */
  recoveryShieldWarning:
    "Damit gibst du deinen Wiederherstellungsschild und seine +50 % Produktion auf. Sobald er weg ist, können dich auch andere Kommandanten überfallen.",
  radiationLethal_one: "Strahlung auf dieser Route zerstört {{count}} Schiff vor der Ankunft. Halten schickt es trotzdem.",
  radiationLethal_other: "Strahlung auf dieser Route zerstört {{count}} Schiffe vor der Ankunft. Halten schickt sie trotzdem.",
  radiationHpOutbound: "Hinflugstrahlung: {{hp}} HP pro Schiff.",
  radiationHpReturn: "Heimkehrende Schiffe erleiden weitere {{hp}} HP.",
  radiationHpHome: "Kehrt heim.",
  radiationHpStays: "Bleibt am Ziel.",
  radiationHpDose: "Flugstrahlung: {{hp}} HP pro Schiff.",
  radiationHpHealth: "{{count}}× {{hull}} · {{health}}% HP · {{hp}} / {{max}} HP",
  radiationHpDock: "Überlebende Schiffe behalten ihre Schäden. Bringe sie selbst zur bezahlten Reparatur in die Werkstatt.",
  radiationHpFree: "Überlebende Schiffe behalten ihre Schäden. Bringe sie selbst zur bezahlten Reparatur in die Werkstatt.",
  radiationHpCombat: "Kampf kann weiteren Schaden verursachen.",
  radiationDock: "Die Route kreuzt Strahlung: Jedes Schiff verliert etwa {{pct}}% seiner Hülle. Schäden bleiben bis zur bezahlten Reparatur.",
  radiationPatched: "Die Route kreuzt Strahlung: Jedes Schiff verliert etwa {{pct}}% seiner Hülle. Schäden bleiben bis zur bezahlten Reparatur.",
  fleetsave: "Schiffe im Flug können nicht überfallen werden. Dein Planet schon.",
  range: "Entfernung {{d}}",
  arrive: "Ankunft",
  homeLabel: "Rückkehr",
  exposedShort: "Flotte abwesend: {{duration}}",
  lootSub: "Beute ~{{band}}",
  bay: "Flugplatz",
  bayThis: "dieser belegt 1",
  bayNone: "keiner frei",
  stays: "Bleibt daheim",
  staysUnits_one: "{{count}} Einheit",
  staysUnits_other: "{{count}} Einheiten",
  staysPower: "Wert bewaffneter Einheiten {{value}}",
  cargoEach: "je {{amount}} Fracht",
  cargoAdds: "+{{amount}} Fracht",
  paceBrief: "weniger Treibstoff · langsamer Abschnitt ≤12 h",
  priceRules: "Flugregeln",
  awayFor: "{{world}} · {{duration}} ohne diese Flotte",
  awayOpen: "{{world}} · ohne diese Flotte bis zur Rückkehr",
  pirateRecall: "Du kannst diesen Überfall vor dem Gefecht einmal zurückrufen.",
  shieldShort: "Dein Startschild endet",
  recoveryShieldShort: "Dein Erholungsschild und +50 % Produktion enden",
  escort: "Kommandantenschiff begleitet die Flotte",
  escortLabel: "Kommandantenschiff",
  escortBonusAkinci: "Schaden +{{pct}} %",
  escortBonusMuhafiz: "Rumpf und Schilde +{{pct}} %",
  escortBonusKilavuz: "Flugzeit −{{time}} % · Treibstoff −{{fuel}} %",
  escortRule: "Es feuert nie und wird nie getroffen. Geht die Schlacht verloren, kommt es {{minutes}} Min. in die Reparatur.",
  escortRuleDefence: "Es feuert nie und wird nie getroffen. Nur eine vernichtende Niederlage der Linie schickt es für {{minutes}} Min. in die Reparatur.",
  escortGain: "Bringt {{min}}–{{max}} Schiffs-EP je nach Größe der Schlacht, {{idle}} ohne Kampf. Nach jeder Rückkehr {{service}} Min. Wartung.",
  escortMonument: "Fällt das Monument an dich, hält die Flotte es und das Schiff fliegt allein heim.",
  escortRepair: "In Reparatur · {{clock}}",
  escortService: "In Wartung · {{clock}}",
  escortYarik: "Fliegt im Yarık",
  escortAway: "Begleitet eine andere Flotte",
} as const;

export const transfer = {
  /** What the flight burns, beside the figure. T6. */
  fuel: "Treibstoff für den Flug",
  cooldown: "Entladen – noch {{duration}}",
  homewardFuel: "Halber Tarif – zwischen eigenen Welten. Ein Angriff zahlt voll.",
  cargoFuelAdjusted: "Treibstoff reserviert. Die Deuteriumladung wurde von {{before}} auf {{after}} reduziert.",
  /** Under the pace rungs: what a slower TRANSFER buys — time in the air. */
  paceHint: "Schiffe im Flug können nicht geplündert werden. Langsamere Flotten kommen später an und kehren mit derselben Geschwindigkeit zurück. Ein niedrigeres Tempo senkt die Treibstoffkosten. Jeder verlangsamte Abschnitt darf höchstens 12 Stunden dauern.",
  fuelShort: "kurz {{short}}",
  eyebrow: "Welttransfer",
  returnEta: "Zurück am Start in {{duration}} · {{time}}",
  eta: "ETA",
  capacity: "Fracht",
  fleet: "Schiff",
  homeDefence: "{{ships}} Raumschiff bleibt am Ursprung · {{power}} Feuerkraft",
  afterDelivery: "Nach der Lieferung",
  cargoShips: "Frachter",
  otherShips: "Andere Schiffe",
  stay: "Dort bleiben",
  return: "Zurückkehren",
  returnHint: "Rückkehrende Schiffe entladen zuerst. Der Rückflug wird jetzt bezahlt.",
  cargo: "Ressourcen",
  alloy: "Legierung",
  crystal: "Kristall",
  deuterium: "Deuterium",
  commit: "Übertragen",
  /** B14: what stops a transfer, on the held commit rather than a grey button. */
  noRoom: "Kein Platz im Ziel-Hangar",
  overLoad: "Mehr als der Laderaum trägt",
  sending: "Versand",
  launched: "Übertragung gestartet · {{duration}}",
  /** The recall rule and the two limits on what moves. Faz 2A.4 made "one way" false. */
  recallOnce: "Im Flug einmal zurückrufbar.",
  rules: "Im Flug einmal rückrufbar. Bodenverteidigung kann nicht fliegen; jedes Schiff mit Laderaum kann Ressourcen transportieren.",
  hullNone: "Keine auf dieser Welt",
  holdReady: "Ausgewählte Schiffe transportieren Ressourcen. Laderaum: {{capacity}}.",
  destinationLabel: "Zielhangar",
  holdNeedsLoad: "Wähle oben ein Schiff mit Laderaum aus.",
  holdNoCarrier: "Diese Welt hat kein Schiff mit Laderaum.",
  /** Caption on the destination's room bar, which draws the figures itself. */
  /** Screen-reader sentence for the pips beside a hull. */
  hullPacked: "{{packed}} von {{held}} {{name}} gepackt",
  /** Caption on a cargo slider's spend bar: what this transfer takes. */
  cargoSending: "Senden",
} as const;

/**
 * THE CAPACITY CARD. Owner instruction: the design explains itself and the words
 * are captions on shapes that have already made the point.
 */
export const capacity = {
  fit: "mehr Platz frei",
  full: "VOLL",
  /* The two ends of a room card's bar, each under the part it describes. */
  used: "verwendet",
  free: "frei",
  /** Screen-reader only: the bar is a picture, and a picture needs a sentence. */
  reading: "{{used}} von {{total}} verwendet",
} as const;

/**
 * KOLONİ ARIZALARI — what broke, what it is taking, and what putting it right costs.
 *
 * THE VOICE IS THE FACT, NOT THE ALARM. Every one of these sentences names a thing that
 * has STOPPED and says what that stops; none of them says "warning" or "critical". A
 * colony breaking down is an ordinary part of holding three worlds, and copy that
 * shouted would either train the player to ignore it or make four broken things feel
 * like a catastrophe when they are a Tuesday.
 */
export const faults = {
  protection: {
    paused: "Störungsschutz pausiert · {{time}} verbleibend",
    active: "Keine neuen Störungen für {{time}}",
    rule: "Starte einen beliebigen Gebäudeausbau, um den Störungsschutz dieser Kolonie auf 12 Stunden zu erneuern.",
    existing: "Bestehende Störungen müssen repariert werden. Kampfschaden und Loyalitätsverlust gelten weiterhin.",
  },
  title: "Fehler",
  mark: "Fehler liegt vor",
  launchBlock: {
    SILENT_SPACE: "Im Stillen Raum geschlossen – nach der Rückkehr offen",
    SHIPYARD_REVOLT: "Werftaufstand – nichts kann starten",
    PROSPECTOR_FAULT: "Prospektor Center ist ausgefallen",
  },
  /** The strip under the build queues, and the row it collapses to when idle. */
  strip: {
    title: "Reparaturen",
    capacity: "{{count}} Trupps",
    lane: "Trupp {{slot}}",
  },
  tab: "Aktive Störungen",
  /** One line per fault: the name a player sees on the row and the sheet. */
  name: {
    REFINERY_OUTAGE: "Legierungsausfall",
    EXTRACTOR_OUTAGE: "Kristallausfall",
    PLANT_OUTAGE: "Deuteriumausfall",
    VAULT_LEAK: "Speicherleck",
    CORE_OUTAGE: "Kernausfall",
    TELESCOPE_FAULT: "Teleskopfehler",
    SHIPYARD_REVOLT: "Werftaufstand",
    PROSPECTOR_FAULT: "Schürferausfall",
  },
  /** What it stops, in the player's terms. One sentence, no hedging. */
  stopped: {
    REFINERY_OUTAGE: "Die Legierungsraffinerie ist ausgefallen. Dieser Planet produziert keine Legierung.",
    EXTRACTOR_OUTAGE: "Der Kristallextraktor ist ausgefallen. Dieser Planet produziert keine Kristalle.",
    PLANT_OUTAGE: "Die Deuteriumraffinerie ist ausgefallen. Dieser Planet produziert kein Deuterium.",
    VAULT_LEAK: "Ausgetretene Ressourcen bilden ein Trümmerfeld im Orbit. Kommandanten mit ausreichender Teleskopreichweite können es sehen und die Ressourcen bergen.",
    CORE_OUTAGE: "Der Befehlskern ist ausgefallen. Aegis und Bodenverteidigung sind deaktiviert. Schiffe auf diesem Planeten verteidigen ihn weiterhin.",
    TELESCOPE_FAULT: "Das Teleskop ist ausgefallen. Dieser Planet nutzt bis zum Reparaturabschluss nur die Grundsichtweite.",
    SHIPYARD_REVOLT: "Von diesem Planeten können keine neuen Missionen starten. Bereits fliegende Schiffe können weiterhin zurückkehren.",
    PROSPECTOR_FAULT: "Prospektoren können von diesem Planeten nicht starten. Prospektoren auf Missionen können weiterhin zurückgerufen werden.",
  },
  toll: {
    title: "Was es dich kostet",
    rate: "{{amount}}/h",
    what: {
      REFINERY_OUTAGE: "Legierung fällt aus",
      EXTRACTOR_OUTAGE: "Kristall fällt aus",
      PLANT_OUTAGE: "Deuterium fällt aus",
      VAULT_LEAK: "leckt in den Orbit",
    },
  },
  loyalty: {
    title: "Die Loyalität dieser Welt",
    battleLoss: "Teilniederlage −15 · entscheidende Niederlage −30 · Todesstern −{{strike}}",
    why_one: "Sinkt durch {{count}} Störung. Bei null verlierst du die Kolonie und die Flotte darauf.",
    why_other: "Sinkt durch {{count}} Störungen. Bei null verlierst du die Kolonie und die Flotte darauf.",
    stake: "Bei null fällt die Kolonie ab: Die Flotte darauf und Schiffe in Reparatur gehen mit. Flotten im Flug landen in deiner Hauptwelt.",
    bar: "{{value}}%",
    left: "{{time}} übrig",
  },
  price: {
    title: "Die Reparatur",
    range: "{{min}}–{{max}} Min.",
    drawn: "Die genaue Dauer steht beim Start fest.",
  },
  repair: "Reparieren",
  crewOn: "Ein Trupp ist dran",
  noCancel: "Eine gestartete Reparatur kann nicht abgebrochen werden.",
  lanesFull: "Alle {{count}} Trupps sind im Einsatz",
  short: "Nicht genug im Lager",
  crewsFree: "{{free}}/{{count}} Trupps frei",
  started: "Reparatur gestartet.",
  failed: "Das konnte nicht gestartet werden.",
} as const;
