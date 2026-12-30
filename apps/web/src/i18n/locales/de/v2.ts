/** Gözlemevi-v2-Bausteine — die Texte der neuen Komponenten (docs/ui-v2/gozlemevi.md). */

/** B9: gedrückt halten zum Senden. */
export const hold = {
  hint: 'Gedrückt halten oder zum Bestätigen zweimal Enter drücken',
  confirm: '{{label}} · sicher?',
  /** Shown on the face after a release that came too soon. */
  release: 'Zum Bestätigen gedrückt halten',
  verb: 'Halten',
};

/** B12: eine Bauschlange als Ringe. */
export const lane = {
  /** Ein leerer Platz in der Schlange. */
  free: '+ Freier Platz',
  paused: 'Pausiert',
};

/** B1: eine Ressourcenanzeige in der oberen Leiste. */
export const meter = {
  /** Read by a screen reader: the stock against the store. */
  reading: '{{resource}}: {{value}} von {{cap}}',
  /** The same, when the store is full. */
  full: '{{resource}}: {{value}} von {{cap}}, Lager voll',
  need: '{{resource}}: {{have}} von {{need}}, {{short}} fehlen',
  short: '{{amount}} fehlen',
};

/** B5: das Kräftelineal. */
export const ruler = {
  /** In place of the defence strip when nothing was ever measured. */
  unknown: 'Keine Sonde: ihre Verteidigung ist unbekannt',
  /** The button that closes that gap. */
  probe: 'Sonde senden',
};

/** Das v2-Blatt: sein Griff. */
export const handle = {
  /** Opens the sheet one height further. */
  expand: 'Erweitern',
  /** At the top: settles it one height lower. */
  collapse: 'Einklappen',
};

/** B4: das Dock, fünf Tabs in fester Reihenfolge. */
export const dock = {
  /** The navigation landmark, for a screen reader. */
  label: 'Hauptnavigation',
  galaxy: 'Galaxie',
  base: 'Basis',
  fleet: 'Flotte',
  intel: 'Aufklärung',
  clan: 'Clan',
  /** The count on Galaxy: signals near the base whose card has not been opened. */
  signals: 'Wartendes Signal: {{count}}',
  /** The dot on Base, read aloud. */
  baseWaiting: 'Etwas zu reparieren',
  /** The count on Base: attacks not yet seen in the battle log. */
  raided: 'Neue Angriffe auf deine Basis: {{count}}',
  /** A tab that has just opened, until it is first pressed. */
  fresh: 'Neu',
  /** A tab the ship has not opened yet, read aloud. */
  locked: 'Gesperrt',
  /** Beside the Fleet ring: your own craft in the air. */
  airborne: 'In der Luft: {{count}}',
  /** The count on Intel: reports you have not seen. */
  reports: 'Neue Berichte: {{count}}',
  /** The count on Clan. */
  attention: 'Wartet auf dich: {{count}}',
};

/** B2: die Jetzt-Zeile, der eine wichtigste Timer. */
export const now = {
  /** The line, for a screen reader. */
  label: 'Dringendster Timer',
  /** The sheet one tap under it: every timer. */
  sheet: 'Timer',
  /** Under the sheet's name: the order the timers are listed in (G1-c). */
  order: 'Feinde zuerst, dann das Nächste',
  work: 'Bau wird fertig',
  research: 'Forschung wird fertig',
  /** An order behind the head of its lane: no clock yet (2026-10-06). */
  queued: "Beginnt, wenn der vorige fertig ist",
  event: 'Ereignis endet',
  shield: 'Dein Schild endet',
  shieldDetail: 'Danach können dich Angriffe erreichen',
  silentSpace: "Umzug in den Stillen Raum",
  silentSpaceDetail: "Starte Bau, Forschung, Produktion oder Angriff",
  /** F0.9: a planned maintenance window, a day ahead and under way. */
  maintenance: "Wartung {{from}}–{{to}}",
  maintenanceDetail: "Kein Angriff kann währenddessen landen",
  maintenanceOn: "Wartung läuft",
  maintenanceOnDetail: "Das Spiel öffnet sich von selbst",
  /** The clock time beside a countdown in the sheet. */
  at: 'um {{time}}',
};

/** K1: das Glocken-Blatt, drei Tabs. */
export const bell = {
  /** The sheet's name: all three tabs answer it. */
  title: 'Was geschah',
  /** The tab list, for a screen reader. */
  label: 'Signale, Chronik und Chat',
  signals: 'Signale',
  chronicle: 'Chronik',
  chat: 'Chat',
  /** The dot on Chat, read aloud. */
  chatUnread: '{{count}} ungelesen',
};

/** B1: die obere Leiste. */
export const topBar = {
  /** The shield's time on the commander chip: whole hours, rounded down. */
  hours: '{{h}}h',
};

/** Der Ansicht-Chip: Ebenen, Ereignisführer und die Galaxie-Überschrift. */
export const view = {
  /** H1 (2026-11-16): the round keys under the finds on the galaxy's right. */
  tools: 'Galaxie-Werkzeuge',
  chip: 'Ansicht',
  title: 'Ansicht',
  layers: 'Ebenen',
  telescope: 'Teleskop-Reichweite',
  telescopeDetail: 'Wo deine Welten den Flottenstatus sehen',
  radar: 'Radar-Reichweite',
  radarDetail: "Zeigt nur den Bereich. Dein Radar läuft auch, wenn das aus ist.",
  buildRadar: "Radarstation bauen",
  buildRadarDetail: "Sieh Flotten, die auf dich zielen, und wann sie landen",
  events: 'Leitfaden zu Galaxie-Ereignissen',
  /** The round button under the View chip: the disc's old Home mark. */
  home: 'Zu deiner Welt fliegen',
  youAreHere: 'Du bist hier',
};

/** B3: der Kontextplatz, immer nur eine Karte. */
export const slot = {
  incoming: 'Angriff im Anflug',
  prepare: 'Verteidigung vorbereiten',
  look: 'Ansehen',
  event: 'Galaxie-Ereignis',
  show: 'Zeigen',
  lands: 'landet in {{time}}',
  ends: 'endet in {{time}}',
  pill: 'Angriffe im Anflug: {{count}}',
  dismiss: 'Schließen',
};

/** E4: the Fleet page — in flight, at home, the Hangar. */
export const fleetPage = {
  views: "Flottenansichten",
  air: "In der Luft",
  home: "Daheim",
  bays: "Flugplätze",
  hangar: "Hangar",
  pace: "{{pct}} % Tempo",
  recall: "Zurückrufen",
  recallHome: "Daheim in {{time}}",
  recalling: "Kehrt um…",
  emptyAir: "Nichts in der Luft. Tippe in der Galaxie auf eine Welt, einen Felsen oder einen Piraten, um Schiffe zu senden.",
  emptyAirBase: "Nichts in der Luft. Tippe in der Galaxie auf eine Welt oder einen Felsen, um Schiffe zu senden.",
  focusWorld: "{{world}} in der Galaxie zeigen",
  shipsHome_one: "{{count}} Schiff daheim",
  shipsHome_other: "{{count}} Schiffe daheim",
  away: "{{count}} unterwegs",
  noShips: "Keine Schiffe daheim",
  capital: "Hauptwelt",
  colony: "Kolonie",
  roomFact: "Ein voller Hangar stoppt die Werft.",
  roomRule: "Platz für jedes Schiff einer Welt – daheim, unterwegs und in der Werft. Ein voller Hangar stoppt die Werft und eingehende Transfers; eine zurückgerufene Flotte passt immer.",
  ground: "Bodenverteidigung",
  ceiling: "bis {{shown}} mit diesem Kern",
  full: "Voll",
};

/** The battle report scene (B15), the mock's "KISMİ ZAFER" page. */
export const reportScene = {
  damageTitle: "Beschädigt davongekommen",
  damageLot: "{{name}} ×{{count}} · {{pct}} % Schaden",
  toDock: "Manuell in die Werkstatt",
  patched: "Schaden bleibt",
  landing: "Überlebende Schiffe kehren beschädigt in den Hangar zurück. Bringe sie selbst in die Werkstatt.",
  eyebrow: "Kampfbericht · {{planet}}",
  rounds_one: "{{count}} Runde",
  rounds_other: "{{count}} Runden",
  you: "Du",
  /** C16a: who stood on a neutral world, as the scene names a side. */
  neutralSide: "Neutrale Garnison",
  destroyed: "{{count}} zerstört",
  hidden: "Was ihnen bleibt und der Rest des Feldes bleibt verborgen; ein Bericht nennt nur, was du zerstört hast.",
  whyDecisive: "Woher die Verluste kamen",
  verdictDecisive: "Weder Verteidiger noch Schild blieben übrig: die ganze Beute lag offen.",
  verdictPartial: "Mindestens {{share}} % des Verteidigungswerts schieden aus dem Kampf aus, doch die Verteidigung stand noch: ein Teil der Beute wurde frei.",
  verdictRepelled: "Weniger als {{share}} % des Verteidigungswerts schieden aus dem Kampf aus: keine Beute.",
  whyPartial: "Warum nur teilweise?",
  whyRepelled: "Warum abgewehrt?",
  why: "Die meisten Verluste waren {{lost}}: {{by}} ist gegen sie stark, und {{bring}} ist gegen {{by}} stark.",
  balance: "Bilanz",
  balanceLoot: "Beute {{amount}}",
  balanceFuel: "Treibstoff −{{amount}}",
  balanceLost: "verloren {{list}}",
  balanceNone: "nichts verloren",
  cargoFull: "Laderaum voll",
  intel: "{{planet}}s Verteidigung steht seit {{time}} in der Akte",
  loyalty: "Kolonie-Loyalität −{{amount}}",
  watch: "Ansehen",
  share: "An den Clan",
  shareLine: "{{word}} bei {{planet}} · Beute {{loot}} · verloren {{lost}}",
  again: "Erneut angreifen",
} as const;

/** K6: the switch at the top of the Base — this world, or the commander's research. */
export const baseSwitch = {
  label: 'Basis',
  world: 'Planet',
  research: 'Forschung',
  ship: 'Schiff',
} as const;

/** E8 · K9: the research constellation. */
export const researchMap = {
  label: 'Forschungskarte',
  /** The strategic three while their release switch is off: the server refuses them. */
  /** A prerequisite already held, said on the card. */
  needs: 'Braucht {{name}}',
  /** The next rung of a ladder that opens a hull, and the one rung of a permission. */
  opensAt: 'Stufe {{level}} öffnet',
  opens: 'Öffnet',
} as const;

export const roomBar = {
  hangar: 'Hangarraum',
  ground: 'Bodenraum',
  home: 'daheim {{value}}',
  away: 'unterwegs {{value}}',
  queued: 'in der Schlange {{value}}',
  incoming: 'dieser Auftrag {{value}}',
  free: 'frei {{value}}',
  reading: '{{label}}: {{used}} von {{total}} belegt',
  returnFits: 'Eine heimkehrende Flotte passt immer: Schiffe unterwegs behalten ihren Platz.',
  gunsStay: 'Geschütze verlassen die Welt nie.',
  nextCore: 'Befehlskern {{level}} macht daraus {{from}} → {{to}}.',
};

export const away = {
  eyebrow: '{{duration}} weg',
  title: 'Während du weg warst',
  all: 'Alle ({{count}})',
  done: 'Zurück zur Galaxie',
  taken: '{{loot}} geraubt · {{lost}} Einheiten verloren',
  held: '{{lost}} Einheiten beim Halten verloren',
  looted: '+{{loot}} erbeutet · {{lost}} Schiffe verloren',
  scan_one: 'Ein Scan hat dich gefunden',
  scan_other: '{{count}} Scans haben dich gefunden',
  scanDetail: 'Jemand macht sich ein Bild von dir.',
  convoySecured: 'Konvoi-Beute gesichert',
  convoyDelivered: 'Konvoi-Beute geliefert',
  convoyDetail_one: '+{{resources}} Ressourcen · {{count}} Beuteschiff',
  convoyDetail_other: '+{{resources}} Ressourcen · {{count}} Beuteschiffe',
  accrued: '+{{alloy}} Legierung · +{{crystal}} Kristall',
  accruedDetail: 'Hergestellt, während du weg warst',
  door: {
    report: 'Bericht öffnen',
    intel: 'Radar öffnen',
    base: 'Zur Basis',
    orbit: 'Installieren',
    signals: 'Signale öffnen',
    dossier: 'Akte öffnen',
    repair: 'Reparieren',
  },
  sighting: 'Die Flotte von {{planet}} ist unterwegs',
  sightingBack: 'Zurück ~{{time}} · vom Teleskop gesehen',
  sightingSeen: 'Vom Teleskop gesehen',
  careLoyalty: 'Loyalität {{loyalty}} %',
  careFaults_one: '{{count}} Störung offen',
  careFaults_other: '{{count}} Störungen offen',
};

export const outline = {
  label: 'Übersicht',
  worlds: 'Welten',
  air: 'In der Luft',
  airEmpty: 'Nichts in der Luft — starte von der Karte einer Welt.',
  queues: 'Warteschlangen',
  research: 'Forschung',
  idle_one: 'Leer · {{count}} Platz frei',
  idle_other: 'Leer · {{count}} Plätze frei',
  filled: '{{count}} von {{total}}',
  threat_one: '{{count}} Angriff unterwegs',
  threat_other: '{{count}} Angriffe unterwegs',
};

/** The Repair Station (Kalıcı gemi hasarı, `plan.md` F4/F6). */
export const repairStation = {
  maintenance: {
    hangar: "Hangar",
    workshop: "Werkstatt",
    repair: "Reparatur",
    scrap: "Verschrotten",
    order: "Arbeitsauftrag",
    healthy: "Volle Hülle",
    ready: "Kampfbereit",
    critical: "Nicht kampffähig",
    healthExact: "{{pct}}% TP",
    healthAbove: "Über {{pct}}% TP",
    healthBelow: "Unter {{pct}}% TP",
    quantity: "{{name}} · {{health}} · Anzahl",
    increase: "{{name}} erhöhen",
    decrease: "{{name}} verringern",
    selectAll: "Alle {{name}} auswählen",
    all: "Alle",
    available: "{{count}} verfügbar",
    reserved: "Zur Reparatur reserviert",
    move: "Zur Werkstatt bringen",
    return: "Zum Hangar zurück",
    back: "Zurück",
    scrapSelected_one: "{{count}} Schiff verschrotten",
    scrapSelected_other: "{{count}} Schiffe verschrotten",
    moved: "Schiffe zur Werkstatt gebracht.",
    returned: "Schiffe zum Hangar zurückgebracht.",
    scrapped: "Schiffe verschrottet.",
    select: "Schiffe auswählen",
    stale: "Die Schiffshülle hat sich verändert. Auswahl löschen und erneut wählen.",
    clear: "Auswahl löschen",
    rule: "Schäden bleiben bis zur bezahlten Reparatur. Schiffe mit höchstens 5% TP können nicht kämpfen.",
    dockRule: "Die Verlegung hierher ist kostenlos. Angedockte Schiffe können weder fliegen noch verteidigen.",
    scrapRule: "Sofort und endgültig. Du erhältst die Hälfte der Produktionsressourcen entsprechend der verbleibenden Hülle.",
    returnedResources: "Zurückgegebene Ressourcen",
    radiation: "Strahlung sperrt Zugang, Reparatur und Verschrottung. Zur Evakuierung Schiffe zum Hangar zurückbringen.",
    radiationShort: "Wegen Strahlung gesperrt",
    homeHint: "Beschädigte Schiffe für die Werkstatt dieses Planeten auswählen.",
    selected: "{{count}} ausgewählt",
    empty: "Keine Schiffe in dieser Gruppe.",
  },
  order: "Reparatur · {{name}}",
  all: "gemischte Schiffe",
  title: "Reparaturstation",
  role: "Wähle Schiffe zum Reparieren oder Zerlegen.",
  idle: "Werkstatt leer. Wähle Schiffe aus dem Hangar.",
  waitingShips_one: "{{count}} Schiff wartet",
  waitingShips_other: "{{count}} Schiffe warten",
  repairingShips_one: "{{count}} in Reparatur",
  repairingShips_other: "{{count}} in Reparatur",
  damagedShips_one: "{{count}} beschädigtes Schiff",
  damagedShips_other: "{{count}} beschädigte Schiffe",
  queueFill: "Warteschlange {{used}}/{{total}}",
  outOfAction: "Schiffe in der Werkstatt können weder fliegen noch verteidigen. Hole wartende Schiffe in den Hangar zurück, um sie zu verlegen.",
  howItWorks: "So funktioniert’s",
  ruleFree: "Es gibt keine kostenlose Reparatur. Schäden bleiben bis zur bezahlten Reparatur.",
  rulePrice: "Preis: der beschädigte Anteil eines neuen Schiffs. Ein zu 40 % beschädigtes Schiff kostet 40 % eines neuen.",
  ruleTime: "Zeit: derselbe Anteil seiner Bauzeit. {{shipyard}}-Stufen und {{automation}} verkürzen sie.",
  ruleIndustrial: "Die Forschung {{industrial}} senkt Preis und Zeit auf 75 %, dann auf 50 %.",
  youPay: "Du zahlst jetzt {{pct}} %.",
  ruleQueue: "Aufträge laufen nacheinander, bis zu {{depth}} in der Warteschlange, getrennt von der Werft-Warteschlange.",
  ruleCancel: "Ein Abbruch erstattet den halben Preis; die Schiffe warten wieder.",
  damagedHeading: "Beschädigte Schiffe",
  selectBatch: "Erste {{max}} Zustandsgruppen wählen",
  selectAll: "Alle wählen",
  damaged: "{{pct}} % beschädigt",
  queueEmpty: "Nichts in Reparatur.",
  finishing: "Wird abgeschlossen…",
  startsIn: "beginnt in {{time}}",
  ends: "fertig in {{time}}",
  afterQueue: "Beginnt nach der Warteschlange, in {{time}}",
  repairSelected_one: "{{count}} Schiff reparieren",
  repairSelected_other: "{{count}} Schiffe reparieren",
  pick: "Schiffe zur Reparatur wählen",
  queueFullShort: "Warteschlange voll · {{used}}/{{total}}",
  tooMany: "Wähle höchstens {{max}} Gruppen mit gleichem Rumpfzustand pro Aktion.",
  tooManyShort: "Zu viele Gruppen",
  starting: "Startet…",
  cancel: "Abbrechen",
  docked_one: "{{count}} in Reparatur",
  docked_other: "{{count}} in Reparatur",
  started: "Reparatur gestartet",
  queue: "Reparaturstation",
};
