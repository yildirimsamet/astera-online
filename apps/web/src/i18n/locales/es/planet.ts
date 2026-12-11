/**
 * YOUR OWN WORLD — the four decision groups, the rows they are made of, the
 * detail sheet behind each row, and the launch planner.
 */

export const planet = {
  tacticalStock: {
    "stock": "Reserva {{used}}/{{total}}",
    "charges": "Cargas {{used}}/{{total}}",
    "ready": "Listas: {{count}}",
    "loading": "En producción: {{count}}",
    "paused": "En pausa: {{count}}",
    "flight": "En vuelo: {{count}}",
    "empty": "Vacía"
  },

  radiationProtection: {
    aegisReduction: "Protección de Aegis: {{rate}} PV/min.",
    "planet": "Protección radiológica del planeta",
    "planetInfo": "Acerca de la protección radiológica del planeta",
    "aegisSource": "Aegis · Nivel {{level}}. Cada nivel activo reduce en 1 PV/min el daño por radiación a las naves de este planeta.",
    "planetScope": "Protege las naves del hangar, del taller y las flotas de clan presentes. La protección propia de cada nave reduce aún más el daño restante. Aegis no protege las naves en monumentos.",
    "emptyShield": "Con 0 PV, Aegis no protege de la radiación. La protección vuelve al alcanzar al menos 1 PV.",
    "restores": "La protección vuelve en {{time}}",
    "ship": "Protección radiológica de la nave",
    "shipInfo": "Acerca de la protección radiológica de la nave",
    "immune": "Inmune",
    "immuneInfo": "Las unidades mineras y las defensas terrestres no sufren daño por radiación.",
    "shipResearch": "Protección radiológica · Nivel {{level}}: reduce un {{percent}} % el daño por radiación de esta nave.",
    "shipScope": "Esta protección también funciona en monumentos. En un planeta, Aegis aporta protección adicional."
},
  radiationBomb: {
    colonyEffects: "Colonias: −{{loyalty}} puntos de lealtad · hasta {{faults}} averías nuevas.",
    colonyRules: "Estos efectos adicionales solo se aplican a colonias. Con lealtad cero, la colonia se vuelve neutral. Las averías nuevas requieren Núcleo de nivel 6 o superior en la colonia objetivo y ninguna protección contra averías. Las averías activas no se repiten. Aegis no evita la pérdida de lealtad ni las averías.",
    colonyResult: "Lealtad de la colonia: {{before}}% → {{after}}%.",
    colonySeceded: "La lealtad llegó a cero; la colonia se vuelve neutral.",
    faultResult: "Averías nuevas: {{faults}}.",
    strengthLabel: "Daño antes de protección",
    durationLabel: "Duración del efecto",
    honor: 'Con Honor activo, el daño real otorga como máximo 2,5 Honor por bomba. Presionar a objetivos débiles puede costar Honor.',
    sources: 'Fuentes de radiación',
    "refund": "Reparaciones canceladas y reembolsadas por completo.",
    "intercepted": "Bomba de radiación N{{level}} interceptada.",

  "radiation": "Radiación",
  "unit": "PV/min",
  "rate": "{{rate}} PV/min",
  "perShip": "Daño sin protección · máximo 50 HP/min",
  "protectedRate": "Tras la protección: {{rate}} HP/min por nave",
  "decrease": "En {{time}} → {{rate}} PV/min",
  "permanent": "Radiación permanente",
  "title": "Bomba de radiación",
  "level": "Nivel {{level}}",
  "build": "Producir N{{level}}",
  "ready": "Lista para lanzar",
  "building": "En producción · {{time}}",
  "paused": "Producción pausada",
  "flying": "En vuelo · espacio ocupado",
  "empty": "Sin existencias · 0/1",
  "stock": "Una por nivel. Los niveles se producen en paralelo; las bombas en vuelo ocupan su espacio.",
  "effect": "Cada bomba crea 30 minutos de radiación en su objetivo. El daño de varios impactos se suma. El daño total está limitado a 50 HP/min antes de aplicar la protección.",
  "workshop": "Las reparaciones y el desmantelamiento se detienen cuando la radiación supera la protección de Aegis. Las reparaciones en curso se cancelan y se devuelven todos los recursos pagados.",
  "launch": "Lanzar N{{level}}",
  "flight": "Vuelo: {{time}}",
  "noRecall": "No se puede retirar. Si el planeta obtiene protección antes del impacto, la bomba no tiene efecto.",
  "target": "Objetivo: {{target}}",
  "launched": "Bomba de radiación lanzada",
  "started": "Producción de bomba de radiación iniciada",
  "need": "Requiere núcleo 13 y astillero 5",
  "noBomb": "Primero produce una bomba en este planeta.",
  "environment": "Radiación base",
  "bombSource": "Bomba · N{{level}}",
  "sourceEnd": "Quedan {{time}}",
  "launchTitle": "Ataque de radiación",
  "impact": "Impacto de radiación",
  "hit": "N{{level}} ha impactado. La radiación dura 30 minutos.",
  "ineffective": "El objetivo estaba protegido al impactar. La bomba se consumió."
},
  abandon: {
    "action": "Abandonar colonia",
    "title": "Abandonar colonia",
    "cancel": "Conservar colonia",
    "confirm": "Abandonar",
    "pending": "Abandonando…",
    "irreversible": "Esta colonia se vuelve neutral y libera una plaza de colonia. No puedes deshacer esta acción.",
    "keeps": "Los edificios, satélites, recursos y defensas terrestres permanecen en el planeta. Las Estrellas de la Muerte listas y las cargas interceptoras también se quedan.",
    "ships": "Salvo los Prospectores, las naves estacionadas y en reparación se trasladan a tu capital. Conservan sus daños.",
    "prospectors_one": "El Prospector de aquí se pierde con la colonia.",
    "prospectors_other": "Los {{count}} Prospectores de aquí se pierden con la colonia.",
    "queue": "Las órdenes de construcción, producción y reparación se cancelan sin reembolso.",
    "rule": "Todos los vuelos y misiones relacionados con esta colonia deben terminar primero.",
    "checking": "Comprobando misiones activas…",
    "blocked": "Todavía no puedes abandonar esta colonia",
    "recheck": "Comprobar de nuevo",
    "checkFailed": "No se pudieron comprobar las misiones activas. Inténtalo cuando vuelva la conexión.",
    "success": "Has abandonado {{planet}} · la colonia ahora es neutral",
    "reasons": {
      "FLIGHT": "Un vuelo relacionado con esta colonia sigue activo. Espera a que termine.",
      "MINING": "Una misión minera o de recuperación sigue activa. Espera a que vuelvan las naves.",
      "PIRATE": "Un ataque a piratas sigue activo. Espera a que vuelva la flota.",
      "TRADE": "Una misión comercial sigue activa. Espera a que vuelvan las naves.",
      "CONVOY": "Una misión de convoy intergaláctico sigue activa. Espera a que vuelva la flota.",
      "CLAN_WAR": "Esta colonia tiene naves en una operación conjunta del clan. Retíralas o espera a que regresen.",
      "CLAN_SUPPORT": "Hay naves de apoyo viajando, estacionadas o regresando. Retira el apoyo enviado o devuelve el recibido y espera a que aterrice.",
      "MONUMENT": "Una flota o sonda de esta colonia está en una misión de monumento. Retira la flota o espera a la sonda.",
      "STRATEGIC": "Una producción estratégica, ataque o interceptación sigue activa. Espera a que termine.",
      "AWAY_SHIPS": "Algunas naves de esta colonia siguen fuera. Espera a que regresen todas.",
      "RECOVERY": "Esta colonia se recupera o tiene protección de ocupación. Espera a que termine ese período.",
      "SECESSION": "La lealtad de esta colonia ha llegado a cero y se está separando. Espera la actualización de propiedad."
    }
  },
  recovery: "Recuperación en curso · los sistemas regresan en {{duration}}",
  empActive: "EMP · Égida a cero y sin regeneración durante {{duration}}; las defensas terrestres no disparan ni reciben daño.",
  capacityNext: "Con {{name}}: {{total}} por mundo",
  /**
   * THE COUNTER TO THE THING ABOVE. T10 · T12.
   *
   * Its own block rather than a `deathStar` sub-key: they are two controls on two
   * different tabs, and the day either is reworded the other must not move with
   * it. `docs/interface.md` I1 — every requirement is a door and names itself.
   */
  interceptor: {
    capacity: "Capacidad: {{used}} / {{total}} cargas",
    eyebrow: "Batería antiestratégica",
    tally: "{{used}} de {{total}} cargas disponibles",
    none: "Sin cargo cargado",
    building: "Cargando · {{duration}}",
    paused: "Carga pausada durante la recuperación",
    ready: "Cargas listas: {{count}}",
    noRadar: "Cargado · El anillo de radar está fuera de línea",
    build: "Cargo de carga",
    started: "Cargando carga",
    short: "Detiene una Estrella de la Muerte o una bomba de radiación.",
    hint: "Detiene una Estrella de la Muerte o una bomba de radiación en el anillo de intercepción Radar o al identificarla con el Telescopio. Cada disparo consume una carga de la batería del planeta objetivo.",
    colonyHint: "Cada Estrella de la Muerte que pasa le quita {{loss}} de lealtad a esta colonia y provoca 1 avería aleatoria.",
    noRadarHint:
      "La carga sigue cargada, pero este mundo no tiene anillo de interceptación de radar. Restaurar su enlace ascendente y radar 3; La vista telescópica de otro mundo todavía puede activarlo.",
    needRadar: "Radar L{{level}}",
    needUplink: "Enlace ascendente en órbita",
    needOperational: "Operativo mundial",
    buildSecond: "Cargar otra carga",
  },
  probeBattery: {
    eyebrow: "Batería antisondas",
    none: "No instalada",
    building: "Instalando · {{duration}}",
    ready: "Lista · aquí las sondas se detectan con más facilidad",
    next: "Siguiente carga {{duration}}",
    recent: "Últimos {{minutes}} min: {{count}} derribadas",
    empty: "Sin carga · siguiente {{duration}}. Sin carga, tu mundo es como si no tuviera batería.",
    offline: "Fuera de servicio · {{reason}}",
    offlineEmp: "hay un EMP activo",
    offlineRecovery: "el mundo se está recuperando",
    offlineRadar: "necesita Radar efectivo {{level}}",
    short: "Derriba las sondas que detecta mientras se acercan.",
    hint: "Mientras tenga una carga, este mundo detecta sondas con más facilidad: {{base}} % + 13 % × (Radar − Astillero del emisor), como máximo {{max}} %. Una sonda detectada es derribada mientras se acerca y no trae informe. Detecta una sonda de un Astillero como el tuyo el {{example}} % de las veces. Nivel {{level}}: {{capacity}} cargas, una recargada gratis cada {{minutes}} minutos; cada nivel suma un {{step}} % a la detección. Sin carga, tu mundo es como si no tuviera batería.",
    build: "Instalar la batería",
    started: "Instalando la batería",
    level: "Nv {{level}}",
    upgrade: "Mejorar · Nv {{level}}",
    upgradeNote: "Nv {{level}}: {{capacity}} cargas · detección +{{step}} %",
    upgrading: "Mejora a Nv {{level}} · {{duration}}",
    upgradeStarted: "Mejorando la batería",
  },

  deathStar: {
    empDuration: "Duración del EMP",
    loyaltyDamage: "Lealtad colonial por impacto",
    /** The one line beside the rule's "?" on the forge (G2-g). */
    rule: "Deja la Égida del objetivo en cero y silencia sus defensas terrestres.",
    tally: "{{used}} de {{total}} armas disponibles",
    none: "No hay Estrella de la Muerte en este mundo",
    building: "Edificio · {{duration}}",
    paused: "Compilación pausada durante la recuperación",
    ready: "Listo para iniciar",
    stock: "{{ready}} listo · {{building}} edificio · {{held}}/{{capacity}}",
    build: "Construir",
    started: "Comenzó la construcción de la Estrella de la Muerte",
    hint: "Deja la Égida del objetivo en cero. Durante 1 hora la Égida no se recarga y las defensas terrestres no participan en ningún combate. Cada impacto en una colonia le quita {{loss}} de lealtad y provoca 1 avería aleatoria. Si golpeas {{hits}} veces seguidas una colonia con 100 de lealtad, cae y queda neutral.",
    needCore: "Núcleo L{{level}}",
    needShipyard: "Astillero L{{level}}",
    needOperational: "Operativo mundial",
    buildTime: "{{duration}} · un arma · sin recuperación",

    needs: 'Requiere {{need}}',
  },
  tabs: {
    label: "Categorías de planetas",
    defendProblem: "Defender",
    defendQuestion: "Mejora aquí la Égida, el almacén y las defensas terrestres.",
    orbitProblem: "Intel",
    orbitQuestion: "Crea las herramientas que te ayudarán a ver a tus rivales.",
    reachProblem: "Flota",
    reachQuestion: "Desarrolla tus naves y alcance aquí.",
    growProblem: "Fábricas",
    growQuestion: "Haga crecer sus recursos y el límite de nivel de construcción aquí.",
    tacticalProblem: "Táctico",
    tacticalQuestion: "Construye y administra herramientas tácticas aquí.",
    bays: "Secciones tácticas",
    weaponsBay: "Armas",
    labBay: "Laboratorio",
  },


  queue: {
    /** The end of all the work in one lane, which no screen used to carry. */
    waiting: "En cola",
    /** An idle lane, folded to one line while another works (G2-c). */
    freeSlots_one: "{{count}} hueco libre",
    freeSlots_other: "{{count}} huecos libres",
    ends: "finaliza {{time}}",
    segment: "{{name}} · {{duration}}",
    cancelOne: "Cancelar {{name}}",
    title: "Colas de construcción",
    idle: "Nada en construcción",
    capacity: "{{count}} ranuras cada una",
    construction: "Construcción",
    yard: "Astillero",
    repair: "Reparaciones",
    slotFree: "Gratis",
    empty: "No hay trabajo comprometido",
    committing: "confirmando…",
    staged: "comienza cuando se reclama",
    queued_one: "{{count}} pedido en cola",
    queued_other: "{{count}} pedidos en cola",
    unitsQueued_one: "{{count}} unidad en cola",
    unitsQueued_other: "{{count}} unidades en cola",
    afterQueue: "Después de la cola",
    cancel: "Cancelar",
    cancelling: "Cancelando…",
    refund:
      "Reembolso: {{alloy}} aleación · {{crystal}} cristal · {{deuterium}} Deuterio",
    cancelled:
      "Pedido cancelado · Aleación {{alloy}}, cristal {{crystal}} y deuterio {{deuterium}} devueltos",

    /**
     * THE SECOND BEAT ON A CANCEL. Owner report.
     *
     * The price of cancelling was on a `title` attribute — a hover tooltip, on a
     * phone — so the half that burns was not merely unconfirmed, it was never on
     * screen at all. It leads with what is DESTROYED: a refund figure alone reads
     * as a gain, because the player is being handed resources.
     */
    confirm: {
      eyebrow: "Cancelar un pedido",
      lead: "{{share}}% de lo que costó este pedido se destruye. El resto vuelve ahora.",
      lost: "Destruido",
      kept: "Devuelto",
      progress: "Se pierde el progreso de este pedido. Un pedido nuevo empieza desde el principio.",
      commit: "Cancelar el pedido",
      back: "Guárdalo",
    },
  },

  capacity: {
    hangarBand: "Sala de flota",
    hangarFull: "El hangar está lleno: la sala {{used}} / {{total}} está comprometida. Levanta el Hangar para construir más naves.",
    hullUse:
      "Cada uno utiliza el espacio {{bulk}} · {{used}} / {{total}} comprometidos después de la cola.",
    full: "No hay espacio: {{used}} / {{total}} el espacio ya está comprometido. Eleve primero la capacidad relevante.",
  },

  /** What each structure is for, in one line, where the row states it. */
  roles: {
    vault:
      "Determina la capacidad de cada recurso. Los ataques no pueden llevarse el menor valor entre el 10 % de capacidad y 8 horas de producción.",
    shipyard:
      "Desbloquea naves y acelera la producción de naves y defensas terrestres. Mejora la precisión y el sigilo de las sondas.",
    refinery:
      "Aumenta la producción de aleación por hora; la almacén se mide en horas, por lo que lo que contiene crece con ella. La mayoría de los edificios y naves gastan esto.",
    extractor:
      "Aumenta la producción de cristales por hora; la almacén se mide en horas, por lo que lo que contiene crece con ella. Los naves, los instrumentos y la investigación avanzados gastan cristal.",
    coreCapped_one:
      "{{count}} La mejora del edificio está bloqueada hasta que se eleve el Núcleo de Mando.",
    coreCapped_other:
      "{{count}} las mejoras del edificio están bloqueadas hasta que se eleve el Núcleo de Mando.",
    coreClear:
      "Las estructuras, excepto el Hangar, no pueden superar el nivel del núcleo de este mundo. Acelera instrumentos y satélites excepto el Enlace ascendente.",
  },

  defend: {
    escapeMinimum: "La retirada táctica requiere al menos {{minimum}} naves de combate aquí · {{count}} de {{minimum}} listas",
    strategicBand: "Defensa estratégica",
    strategicNote:
      "Una carga destruye la siguiente Estrella de la Muerte detectada por el Radar 3 o identificada en la mira del Telescopio. La carga se gasta cuando dispara.",
    /** Taktik geri çekilme: el umbral del propio defensor y el combustible que cuesta. */
    escapeReady:
      "Retirada táctica · un ataque con {{ratio}}× el poder de esta línea (naves y cañones activos) que la aniquilaría no encuentra tus naves · el despegue quema {{fuel}} de Deuterio",
    escapeShort:
      "Retirada táctica · tus naves huirían de un ataque con {{ratio}}× el poder de esta línea (naves y cañones activos), pero el despegue necesita {{fuel}} de Deuterio y el depósito tiene {{stock}}",
    buildBand: "Defensas",
    lineFold: "Línea defensiva",
    shieldNote:
      "Égida absorbe el daño antes de que llegue a tus unidades y se regenera el 35% de su máximo cada hora.",
    /* The figures moved into `CapacityBar`; the band keeps the RULE. */
    groundNote:
      "Las armas terrestres nunca abandonan el mundo. Las Espinas contrarrestan Baluartes, los Arpones Hostigadores y los Bastiones Lanzas.",
    thornNone:
      "Cañones ligeros con ventaja contra cascos clase Baluarte; vulnerable a los cascos clase Lanza.",
    thornStanding:
      "{{count}} de pie. Fuerte contra cascos clase Baluarte; débil contra cascos clase Lanza.",
    thornGain: "Espinas",
    harpoonNone: "Defensa terrestre Lanza. Fuerte contra Hostigadores y débil contra Baluartes.",
    harpoonStanding: "{{count}} desplegados. Fuerte contra Hostigadores y débil contra Baluartes.",
    harpoonGain: "Arpones",
    bastionNone:
      "Cañones pesados ​​con ventaja contra cascos clase Lanza; vulnerable a los hostigadores.",
    bastionStanding:
      "{{count}} en pie. Fuerte contra cascos clase Lanza; débil contra hostigadores. Después del combate, el 60% de los cañones terrestres destruidos se restauran, redondeando hacia abajo.",
    groundGain: "Unidades terrestres",
    aegisPointer: "Un escudo es hardware: <0>{{name}}</0> está en órbita.",
  },

  orbit: {
    contextLabel: "Red orbital",
    networkBand: "Conexión",
    networkNote:
      "El Uplink gasta un zócalo para desbloquear el telescopio y el radar.",
    intelBand: "Instrumentos planetarios",
    intelNote: "Ganan niveles y nunca consumen una órbita.",
    inOrbitBand: "en orbita",
    inOrbitNote: "Cada uno ocupa un slot. Construidos una vez, no tienen niveles.",
    onPlanetBand: "En el planeta",
    onPlanetNote:
      "No se necesita ranura. Estos tienen niveles: súbelos tanto como te lo permita tu Núcleo de Mando.",
    slotsFree_one: "{{count}} ranura aún libre arriba",
    slotsFree_other: "{{count}} espacios aún libres arriba\nLa órbita",
    slotsNone: "está llena",
    slotsUsed: "{{used}}/{{total}}",
    slotsNext: "+1 en el núcleo L{{level}}",
    rackLabel: "Ranuras de órbita",
    slotEmpty: "Vacío",
    inactiveSatellite:
      "Propiedad, pero inactiva hasta que el Núcleo de Mando vuelva a abrir esta ranura orbital.",
    inactiveUplink:
      "L{{owned}} es propiedad, pero está inactiva hasta que un enlace ascendente esté activo nuevamente.",
    inactiveCore:
      "L{{owned}} propiedad · L{{active}} activo hasta que se restaure el Núcleo de Mando.",
    alreadyInOrbit: "ya en órbita",
  },

  reach: {
    orbitBand: "Satélites de operaciones",
    orbitNote:
      "Una torre de perforación mejora a los prospectores de este mundo; un Beacon acelera sus flotas de incursión y transferencia. Cada satélite utiliza una ranura orbital.",
    family: {
      OFFENSIVE: {
        label: "Cascos ofensivos",
        note: "Los asaltantes compran velocidad y los delanteros compran ataque. Las filas van desde el Nivel 1 al Nivel 4.",
      },
      DEFENSIVE: {
        label: "Cascos defensivos",
        note: "Las fortalezas compran durabilidad con velocidad; los escoltas mantienen un ritmo más rápido. Filas ordenadas por niveles.",
      },
      CARGO: {
        label: "Cascos de carga",
        note: "Los transportes desarmados intercambian la velocidad de la ruta con la capacidad de retención y necesitan escoltas supervivientes.",
      },
      SPECIALIST: {
        label: "Cascos especializados",
        note: "Respuestas estrechas a un problema visible; su prima se desperdicia contra el objetivo equivocado.",
      },
      PHYSICAL: {
        label: "Naves de guerra",
        note: "Ocho roles que se equilibran por posición, alcance y formación. Sin bonificación de clase.",
      },
    },
    frontierBand: "Investigación de fronteras",
    frontierNote:
      "La investigación utiliza la cola de todo tu comandante. Construction y Yard siguen funcionando por separado.",
    isotopeName: "Espectrometría de isótopos",
    isotopeTag: "Desbloquea la minería de deuterio",
    isotopeRole:
      "Muestra el deuterio en rocas isotópicas y te permite enviarles buscadores. El botín de regreso ingresa a Obras.",
    denseName: "Pilas de combustible densas",
    denseTag: "Desbloquea Propulsión de naves",
    denseRole:
      "Para descubrirla, llena tu bodega en una incursión y deja botín en el objetivo. Completarla desbloquea Propulsión de naves.",
    graviticName: "Cargas Gravíticas",
    graviticTag: "Desbloquea el Anulador",
    graviticRole:
      "Ataca un mundo defendido con Égida activa para descubrir esta investigación. Su escudo debe absorber al menos {{share}} de tu daño. No necesitas ganar. Desbloquea el Anulador, que aplica cinco veces su ataque a los escudos.",
    gridName: "Cuadrícula de intercepción",
    gridTag: "Derriba una Estrella de la Muerte",
    gridRole:
      "Una carga cargada destruye la próxima Estrella de la Muerte detectada por el Radar 3 o identificada en la mira del Telescopio · requiere un enlace ascendente",
    stockpileName: "Reserva estratégica",
    stockpileTag: "Mantén una segunda arma en la plataforma.",
    stockpileRole:
      "Una segunda Estrella de la Muerte, construida después de la primera · la espera no ha cambiado",
    waspDoctrineName: "Doctrina Avispa",
    lanceDoctrineName: "Doctrina Lanza/Breacher",
    bulwarkDoctrineName: "Doctrina Baluarte",
    groundDoctrineName: "Doctrina de Emplazamiento",
    generalName: "Armas y armaduras",
    generalTag: "Mejora naves de combate y de carga",
    doctrineTag: "Mejor ataque y armadura.",
    doctrineRole:
      "Aumenta el ataque y la resistencia de las defensas terrestres. Ventajas de clase, capacidad terrestre y recuperación no cambian.",
    yardName: "Automatización de astilleros",
    yardTag: "Construye naves más rápido",
    yardRole:
      "Reduce el tiempo de construcción de cada casco · El Astillero aún marca la curva",
    holdsName: "Bodegas del prospector",
    holdsTag: "Las naves mineras llevan más",
    holdsRole: "Aumenta cada bodega de Prospector y se multiplica con la bonificación de capacidad x2 de la torre de perforación.",
    cargoName: "Bodegas de carga",
    cargoTag: "Cada bodega lleva más",
    cargoRole: "Aumenta el botín de incursiones, las transferencias mundiales y los convoyes comerciales por igual",
    synthesisName: "Síntesis de deuterio",
    synthesisTag: "Eleva el techo de la Refinería",
    synthesisRole:
      "Cada nivel de investigación abre tres niveles más de Refinería de Deuterio en cada mundo que tengas",
    researchNeedCore: "Elevar el núcleo de comando a L{{level}}",
    researchAct: "Investigación",
    researchComplete: "investigado",
    researchAt: "Investigable en {{duration}}",
    researchIsotopeFirst: "Primero investiga la espectrometría de isótopos",
    researchDenseFirst: "Investiga primero las pilas de combustible densas",
    researchGraviticFirst: "Investiga primero las cargas gravíticas",
    researchWarAt: "El acto de guerra se abre en {{duration}}",
    researchCargoInsight: "Llena tu carga en una incursión mientras quede el botín",
    researchShieldInsight:
      "Haz que una Égida absorba al menos {{share}} del daño de tu banda.",
    warshipsBand: "Buques de guerra",
    warshipsNote: "Estos cascos atacan y defienden. Los enfrentamientos de clases determinan a qué objetivos contrarrestan.",
    supportBand: "Soporte",
    supportNote:
      "Los transportistas y corredores realizan incursiones o transfieren carga, pero no pueden atacar. Permanecen protegidos sólo mientras sobreviven los cascos de combate.",
    miningBand: "Minería",
    miningNote: "Los buscadores viajan solo a asteroides o campos de escombros revelados y devuelven su botín a las Obras.",
    ownedGain: "Tienes",
    hullAwayCount: "{{count}} de distancia",
    hullLocationCounts: "{{home}} entra · {{away}} sale",
    hullTier: "Nivel{{tier}}",
    prospectorLimit: "{{owned}} / {{max}} · límite",
  },

  grow: {
    multiplierBand: "Satélite de producción",
    multiplierNote:
      "La Fundición aumenta la producción de aleaciones, cristales y deuterio de este mundo en un 6% y consume un zócalo en la red de órbita compartida.",
  },

  projectSheet: {
    frontier: "Investigación de fronteras",
    complete: "Investigación completa",
    cost: "Costo de investigación",
    once: "Se coloca una vez en la cola de investigación de todo comandante.",
  },

  /** Why a row cannot be pressed yet. Each is a door, so each names its fix. */
  blocked: {
    core: "Núcleo L{{level}}",
    uplink: "Enlace en órbita",
    orbitSlot: "un espacio orbital libre",
    shipyard: "Astillero L{{level}}",
    research: "{{research}} {{level}}",
    requirements: "Requiere: {{requirements}}",
    maxed: "en su nivel más alto",
    queueFull: "Ya hay 3 pedidos esperando. Termine o cancele uno para agregar esto.",
    queueFullShort: "Cola llena",
  },

  /** What a purchase says once it has landed. */
  done: {
    raised: "{{name}} ahora es L{{level}}",
    instrument: "{{name}} en línea en L{{level}}",
    satellite: "{{name}} está en órbita",
    built: "{{count}} × {{name}} construido",
    researched: "{{name}} completo",
    queued: "{{name}} L{{level}} en cola",
    queuedSimple: "{{name}} en cola",
    unitsQueued: "{{count}} × {{name}} en cola",
  },

  buildSheet: {
    specialRole: {
      title: 'Función especial',
      nullifierEffect: 'Aegis activo · {{multiplier}} daño',
      nullifierLimit: 'El daño adicional solo golpea el escudo; nunca pasa a las naves ni a los cañones terrestres. Sin escudo, usa su ataque normal.',
      collectorEffect: 'Hasta {{amount}} recursos por nave superviviente',
      collectorUse: 'Añádelo a una flota de ataque con naves de combate. Recoge los restos de esa batalla y lleva los recursos a casa.',
      collectorLimit: 'No aumenta la capacidad de botín ni recoge restos al defender. No puedes enviarlo a asteroides ni a campos de escombros.',
    },
    eyebrowGround: "Defensa terrestre · nunca sale",
    eyebrowMobile: "Casco móvil",
    howMany: "¿Cuantos",
    fewer: "Menos {{name}}",
    more: "Más {{name}}",
    quantity: "{{name}} cantidad",
    max: "Máximo {{name}}",
    maxShort: "Máximo",
    /* The way back down from Max, in one press. */
    reset: "Restablecer el recuento de {{name}}",
    resetShort: "Restablecer",
    build: "Construir {{count}}",
    capped:
      "Ya tienes {{count}}: el límite. Las naves que están fuera todavía cuentan, por lo que no puedes construir otra.",
    heldOfMax: "{{owned}} de {{max}} retenido. Los que están fuera también cuentan.",
    defenceAfter: "Defensa local cuando esté completa: {{count}} unidades",
    maxOf: 'Máx · {{value}}',
    byPurse: 'límite de recursos',
    byHangar: 'límite del hangar',
    byGround: 'límite en tierra',
    byBerth: 'límite de amarres',
    cycle: 'Ciclo de clases',
    yardFill: 'Cola del astillero {{used}}/{{total}}',
    standing: '{{value}} instalados',
  },
} as const;

/** The ladder behind one row: what this thing becomes. */
export const itemSheet = {
  coreTierGuide: "Niveles del Núcleo y del planeta",
  coreTierCurrent: "Núcleo N{{level}} → Nivel planetario {{tier}}",
  coreTierRule: "Tu planeta sube un nivel por cada tres niveles del Núcleo. La fila resaltada muestra tu nivel actual.",
  coreTierLevel: "Nivel del Núcleo",
  coreTierPlanet: "Nivel planetario",
  coreTierRange: "N{{from}}–N{{to}}",
  eyebrowNotInOrbit: "No en órbita",
  eyebrowInOrbit: "En órbita",
  eyebrowNotInstalled: "No instalado",
  eyebrowLevel: "Nivel {{level}}",
  actPutInOrbit: "Poner en órbita",
  actAlreadyInOrbit: "Ya en órbita",
  actInstall: "Instalar",
  actRaise: "Subir a L{{level}}",
  lockedNote: "Bloqueado: necesita {{reason}}.",
  howItWorks: "Cómo funciona",
  ladderHeading: "Lo que compra cada nivel",
  rungLevel: "L{{level}}",
  nextLook: "Nuevo aspecto en L{{level}}",
  queueFill: "Cola de obras {{used}}/{{total}}",
  affordIn: "Suficiente en {{duration}}",
  short: "Recursos insuficientes",
  orbitalDoesHeading: "Qué hace",
  orbitalOnce: "Se compra una vez; nunca se mejora",
  orbitalFree: "{{free}} de {{total}} libres",
  slotHeading: "Ranura orbital",
  slotAfter_one: "Ocupa la ranura punteada; queda {{count}} libre.",
  slotAfter_other: "Ocupa la ranura punteada; quedan {{count}} libres.",
  nextSlotCore: "El Núcleo de comando {{level}} abre otra.",
  orbitalNoSlot: "No hay ranura libre: el Núcleo de comando {{level}} abre la siguiente",
  orbitalNoSlotMax: "No hay ranura libre: todas las que abre el Núcleo de comando están ocupadas",
} as const;

/** The row. One decision, presented as a decision. */
export const upgradeRow = {
  about: "Acerca de {{name}}",
  nextTierAlt: "{{name}} en el siguiente nivel",
  becomes: "se convierte en",
  /** Where a ladder ends, so one rung of it can be judged against the whole. */
  ceiling: "de {{value}}",
  affordableIn: "Asequible en <0>{{duration}}</0> a tu tarifa actual",
  /**
   * HOW LONG THE WORK ITSELF TAKES — a different clock from `affordableIn`.
   *
   * That one is a property of the wallet and only ever appeared when the player
   * was SHORT; this is a property of the item and shows whether or not they can
   * pay. A commander who can already afford a Citadel used to get no clock at all,
   * which is precisely when the wait is the only thing left to decide.
   */
  takes: "{{duration}}",
  takesLabel: "Toma {{duration}} para construir",
  instant: "Al instante · ≤5 min",
  instantLabel: "Al instante: las mejoras de 5 minutos o menos no tardan nada",
  /** A row whose level has a top: research ladders are the only ones so far. T12. */
  ladder: "L{{level}} / {{max}}",
  level: "Nivel {{level}}",
} as const;

/** The control at the right-hand edge of every row. */
export const action = {
  verbRaise: "Subir",
  verbBuild: "Construir",
  verbInstall: "Instalar",
  verbClaim: "Recoger",
  verbSend: "Enviar",
  short: "Corto",
  shortfallAlloy: "{{amount}} más aleación",
  shortfallCrystal: "{{amount}} más cristal",
  shortfallDeuterium: "{{amount}} más Deuterio",
  shortfallJoin: "y",
  shortfallLabel: "Corto: necesita {{parts}}",
  statAttack: "Ataque",
  statHull: "Durabilidad",
  statSpeed: "Velocidad",
  statSpeedFixed: "arreglado",
  statCargo: "Carga",
  statCargoNone: "—",
  /** What a Garbage Collector lifts off its battle's wreck. It takes the Cargo cell. D200. */
  statSalvage: "Salvamento",
  statRoom: "A granel",
  statFuel: "Combustible",
  /** The rate carries its own span: the row form of the strip prints no labels. */
  statFuelPer: "Combustible por 1000 de distancia",
  statFuelNone: "—",
} as const;

/** The portrait and the three verdicts at the top of your own planet. */
export const planetHero = {
  capital: "Capital mundial",
  colony: "Mundo colonial",
  /**
   * THE WORLD'S OWN TIER, UNDER ITS PORTRAIT. Owner report.
   *
   * The figure the whole galaxy is sorted by — the disc draws a world's size
   * from it, every dossier states it, and since D168 it decides who a commander
   * may fight. It was on screen everywhere EXCEPT a commander's own worlds.
   */
  tier: "Nivel {{tier}}",
  /** The one force unit, on the one world the commander knows exactly. D199. */
  firepower: "Potencia de fuego",
  perHourSuffix: "/h",
  /** E5: the orbit line under the world — "Orbit 1/2 · +1 at Core L15". */
  orbit: "Órbita",
  disrupted: "Producción detenida · allanada · {{countdown}}",
  defence: "Defensa",
  defenceNone: "Ninguno",
  defenceShips_one: "{{count}} nave",
  defenceShips_other: "{{count}} naves",
  defenceGuns_one: "{{count}} cañón",
  defenceGuns_other: "{{count}} cañones",
  defenceUnarmed_one: "{{count}} transporte en la línea",
  defenceUnarmed_other: "{{count}} transportes en la línea",
  defenceDocked_one: "{{count}} en la Estación de Reparación · no defiende",
  defenceDocked_other: "{{count}} en la Estación de Reparación · no defienden",
  fleetAway: "{{count}} en el aire",
  shield: "Escudo",
  shieldNone: "Ninguno",
  shieldNoAegis: "sin Aegis",
  shieldOffline: "Sin conexión",
  shieldCoreOffline: "Interrupción del núcleo de comando · Égida está oscuro",
  defenceCoreOffline: "Cañones terrestres fuera de línea · interrupción del núcleo de comando",
  shieldValue: "{{current}} / {{max}}",
  shieldMeter: "Carga de escudo Égida",
  shieldRegen: "+{{amount}}/h · antes de unidades",
  vaultSafe: "A salvo en la bóveda",
  storeLabel: "Almacén",
  storeRule: "Más Almacén, barras más largas; un asalto no se lleva la caja con escudo.",
  alloyStore: "{{held}} de aleación {{cap}}, {{safe}} protegido",
  crystalStore: "{{held}} de cristal {{cap}}, {{safe}} protegido",
  deuteriumStore: "{{held}} de {{cap}} deuterio, {{safe}} protegido",
  alloySafe: "{{amount}} aleación segura",
  crystalSafe: "{{amount}} caja fuerte de cristal",
  deuteriumSafe: "{{amount}} deuterio seguro",
  atRisk: "En riesgo",
  atRiskValue: "{{amount}} expuesto",
  /** E5 production row: how full the store is, and the part the Vault keeps from a raid. */
  storeShare: "almacén {{pct}}\u00a0%",
  safeShare: "a salvo {{pct}}\u00a0%",
  storeFull: "almacén lleno",
} as const;

/** The commitment. Everything here is supporting detail for one line. */
export const launch = {
  /** When the world is covered again, under the exposure: the mock's "Dönüş 23:06". */
  fuel: "Combustible",
  eyebrow: "Ataque",
  /**
   * THE EYEBROW OF A COMMITMENT AGAINST A RECORD. D151.
   *
   * This sheet is where a fleet stops being recallable, and it named only the
   * action. A target under a live Telescope and a target last seen three days ago
   * opened the identical screen, so the age of the thing being bet on — which the
   * dossier had stamped on every fact row for two releases — was absent from the
   * one surface where it decides anything.
   */
  lastSeen: "visto por última vez {{age}}",
  /**
   * A PIRATE'S CREW AND ORBIT ARE CURRENT even after Telescope discovery is
   * remembered. The urgent clock is how long the target will still be out there.
   */
  goneIn: "desaparecido {{duration}}",
  back: "Atrás",
  launching: "Lanzando",
  commit: "Lanzamiento: sin recuperación",
  /** A raid on a world, which may be turned once while it flies (K8); a pirate raid keeps `commit`. */
  commitWorld: "Lanzar",
  /** B14: the held commit, and the price line under the ships (K8: a world raid turns). */
  holdWorld_one: "Lanzar {{count}} nave",
  holdWorld_other: "Lanzar {{count}} naves",
  holdPirate_one: "Lanzar {{count}} nave",
  holdPirate_other: "Lanzar {{count}} naves",
  recallNote:
    "Se puede recuperar una vez en vuelo: vuelve en el tiempo que ya ha volado. El combustible no se reembolsa.",
  chooseFleet: "Elige una flota",
  send: "Enviar naves {{count}}",
  launched: "Flota enviada. Regreso estimado: {{duration}}. Quedan {{count}} unidades para defender tu planeta.",
  whileAway: "Mientras esta flota está fuera",
  defending: "{{count}} unidades defendiendo casa",
  nothingSent: "Aún no se ha enviado nada",
  exposedFor: "Ausencia estimada de la flota: {{duration}}",
  oneWayUnknown: "—",
  pace: "Velocidad de vuelo",
  paceHint: "Una flota más lenta llega después y regresa a la misma velocidad. Una velocidad menor reduce el coste de combustible. Cada tramo ralentizado debe durar como máximo 12 horas.",
  paceFull: "Total",
  paceFuelValue: "{{amount}} deuterio",
  paceSaved: "{{amount}} de deuterio ahorrado",
  paceDelay: "{{duration}} más tarde",
  paceExtra: "{{amount}} de deuterio más",
  paceSooner: "{{duration}} antes",
  paceRounding: "El redondeo del combustible impide ahorrar con esta flota.",
  paceReset: "Esta flota viajará a velocidad máxima porque la velocidad elegida supera el límite de tiempo de vuelo.",
  /* The five reasons this commitment can be refused, each stated on the button. */
  noBay: "Ninguna bahía de vuelo libre",
  noFuel: "No hay suficiente deuterio",
  tooLate: "Se irá primero",
  /** Nothing standing at this world is fast enough to catch it. */
  unreachable: "Nada aquí puede atraparlo",
  /** Something could — just not the slowest ship in this selection. */
  tooSlow: "Deja atrás los naves lentos",
  /** A raid at a world has to be able to shoot back. The server refuses this too. */
  noEscort: "Añadir un buque de guerra",
  shipyardRevolt: "Revuelta en el astillero",
  cargo: "Carga",
  /** A ceiling on a wreck nobody has made yet, and only for collectors that live. D200. */
  salvage: "Tus recolectores levantan hasta {{amount}} de los restos del naufragio si sobreviven.",
  atHome: "{{count}} en casa",
  away: "{{fleet}} de distancia en un vuelo. Sólo se pueden enviar naves que se encuentren en este mundo.",
  awaySeparator: " · ",
  awayHull: "{{count}} {{name}}",
  fewer: "Menos {{name}}",
  more: "Más {{name}}",
  quantity: "{{name}} cantidad",
  max: "Máximo {{name}}",
  maxShort: "Máximo",
  noShips:
    "No hay naves en casa. Construye algunos en el astillero o espera a que regrese una flota.",
  warning:
    "Esta flota no defenderá tu planeta hasta su regreso. Quedan {{count}} unidades en casa.",
  /**
   * WHAT A RAID COSTS THE COMMANDER FOR THE REST OF THE DAY. D183.
   *
   * One sentence beside the exposure warning, because the two are halves of one
   * price. It says what is spent and what that opens — not how the rule works,
   * which is the sheet's own shape rather than a paragraph's job.
   */
  shieldWarning:
    "Esto renuncia a tu escudo inicial. Una vez que desaparezca, otros comandantes también podrán atacarte.",
  /** The same price, on the window a heavy defeat bought rather than on the first day. */
  recoveryShieldWarning:
    "Esto renuncia a tu escudo de recuperación y su +50% de producción. Una vez que desaparezca, otros comandantes también podrán atacarte.",
  radiationLethal_one: "La radiación de esta ruta destruye {{count}} nave antes de llegar. Mantener la envía igualmente.",
  radiationLethal_other: "La radiación de esta ruta destruye {{count}} naves antes de llegar. Mantener las envía igualmente.",
  radiationHpOutbound: "Radiación de ida: {{hp}} HP por nave.",
  radiationHpReturn: "Las naves que vuelven reciben otros {{hp}} HP.",
  radiationHpHome: "Vuelve a casa.",
  radiationHpStays: "Permanece en el destino.",
  radiationHpDose: "Radiación de vuelo: {{hp}} HP por nave.",
  radiationHpHealth: "{{count}}× {{hull}} · {{health}}% HP · {{hp}} / {{max}} HP",
  radiationHpDock: "Las naves supervivientes conservan sus daños. Trasládalas tú al taller para una reparación pagada.",
  radiationHpFree: "Las naves supervivientes conservan sus daños. Trasládalas tú al taller para una reparación pagada.",
  radiationHpCombat: "El combate puede causar daño adicional.",
  radiationDock: "La ruta cruza radiación: cada nave pierde aproximadamente el {{pct}}% de su casco. Los daños permanecen hasta una reparación pagada.",
  radiationPatched: "La ruta cruza radiación: cada nave pierde aproximadamente el {{pct}}% de su casco. Los daños permanecen hasta una reparación pagada.",
  fleetsave: "Los naves en vuelo no pueden ser asaltados. Tu planeta puede.",
  range: "distancia {{d}}",
  arrive: "Llegada",
  homeLabel: "Regreso",
  exposedShort: "flota fuera: {{duration}}",
  lootSub: "botín ~{{band}}",
  bay: "Plataforma",
  bayThis: "este ocupa 1",
  bayNone: "ninguna libre",
  stays: "Se queda",
  staysUnits_one: "{{count}} unidad",
  staysUnits_other: "{{count}} unidades",
  staysPower: "valor de unidades armadas {{value}}",
  cargoEach: "{{amount}} de carga c/u",
  cargoAdds: "+{{amount}} de carga",
  paceBrief: "menos combustible · tramo lento ≤12 h",
  priceRules: "Reglas del vuelo",
  awayFor: "{{world}} · {{duration}} sin esta flota",
  awayOpen: "{{world}} · sin esta flota hasta su regreso",
  pirateRecall: "Puedes retirar esta incursión una vez antes del combate.",
  shieldShort: "Tu escudo inicial se acaba",
  recoveryShieldShort: "Tu escudo de recuperación y la producción +50 % se acaban",
  escort: "La nave del comandante escolta a la flota",
  escortLabel: "Nave del comandante",
  escortBonusAkinci: "daño +{{pct}} %",
  escortBonusMuhafiz: "casco y escudos +{{pct}} %",
  escortBonusKilavuz: "viaje −{{time}} % · combustible −{{fuel}} %",
  escortRule: "Nunca dispara ni recibe impactos. Si se pierde la batalla, pasa {{minutes}} min en reparación.",
  escortRuleDefence: "Nunca dispara ni recibe impactos. Solo una derrota decisiva de la línea la manda a reparar {{minutes}} min.",
  escortGain: "Gana {{min}}–{{max}} PX de nave según el tamaño de la batalla, {{idle}} sin batalla. Cada regreso trae {{service}} min de mantenimiento.",
  escortMonument: "Si tomas el monumento, la flota lo retiene y la nave vuelve sola a casa.",
  escortRepair: "En reparación · {{clock}}",
  escortService: "En mantenimiento · {{clock}}",
  escortYarik: "Volando en el Yarık",
  escortAway: "Escoltando otra flota",
} as const;

export const transfer = {
  /** What the flight burns, beside the figure. T6. */
  fuel: "combustible para el vuelo",
  cooldown: "Descargando: quedan {{duration}}",
  homewardFuel: "Media tarifa: entre tus propios mundos. Un ataque paga completo.",
  cargoFuelAdjusted: "Combustible reservado. La carga de deuterio se redujo de {{before}} a {{after}}.",
  /** Under the pace rungs: what a slower TRANSFER buys — time in the air. */
  paceHint: "Las naves en vuelo no pueden ser saqueadas. Una flota más lenta llega después y regresa a la misma velocidad. Una velocidad menor reduce el coste de combustible. Cada tramo ralentizado debe durar como máximo 12 horas.",
  fuelShort: "corto {{short}}",
  eyebrow: "Transferencia mundial",
  returnEta: "Regreso al origen en {{duration}} · {{time}}",
  eta: "ETA",
  capacity: "Carga",
  fleet: "Nave",
  homeDefence: "{{ships}} nave permanece en origen · {{power}} potencia de fuego",
  afterDelivery: "Después de la entrega",
  cargoShips: "Cargueros",
  otherShips: "Otras naves",
  stay: "Quedarse allí",
  return: "Regresar",
  returnHint: "Las naves que regresan descargan primero. El combustible de regreso se paga ahora.",
  cargo: "Recursos",
  alloy: "Aleación",
  crystal: "Cristal",
  deuterium: "Deuterio",
  commit: "Transferir",
  /** B14: what stops a transfer, on the held commit rather than a grey button. */
  noRoom: "No hay sitio en el Hangar de destino",
  overLoad: "Más de lo que cabe en la bodega",
  sending: "Despacho",
  launched: "Transferencia iniciada · {{duration}}",
  /** The recall rule and the two limits on what moves. Faz 2A.4 made "one way" false. */
  recallOnce: "Puedes llamarla de vuelta una vez en vuelo.",
  rules: "Se puede recuperar una vez en vuelo. La defensa terrestre no se mueve; cualquier nave con bodega puede llevar recursos.",
  hullNone: "Ninguno en este mundo",
  holdReady: "Las naves seleccionadas llevan recursos. Bodega: {{capacity}}.",
  destinationLabel: "Hangar de destino",
  holdNeedsLoad: "Selecciona arriba una nave con bodega para llevar recursos.",
  holdNoCarrier: "Este mundo no tiene naves con bodega.",
  /** Caption on the destination's room bar, which draws the figures itself. */
  /** Screen-reader sentence for the pips beside a hull. */
  hullPacked: "{{packed}} de {{held}} {{name}} empaquetado",
  /** Caption on a cargo slider's spend bar: what this transfer takes. */
  cargoSending: "Enviando",
} as const;

/**
 * THE CAPACITY CARD. Owner instruction: the design explains itself and the words
 * are captions on shapes that have already made the point.
 */
export const capacity = {
  fit: "caben más",
  full: "LLENO",
  /* The two ends of a room card's bar, each under the part it describes. */
  used: "usado",
  free: "libre",
  /** Screen-reader only: the bar is a picture, and a picture needs a sentence. */
  reading: "{{used}} de {{total}} utilizado",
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
    paused: "Protección contra averías en pausa · quedan {{time}}",
    active: "Sin nuevas averías durante {{time}}",
    rule: "Inicia cualquier mejora de edificio para renovar 12 horas de protección en esta colonia.",
    existing: "Las averías existentes necesitan reparación. El daño de combate y la pérdida de lealtad siguen aplicándose.",
  },
  title: "Fallos",
  mark: "Fallo presente",
  launchBlock: {
    SILENT_SPACE: "Cerrado en el Espacio Silencioso: vuelve para usarlo",
    SHIPYARD_REVOLT: "Revuelta en los astilleros: nada puede lanzarse",
    PROSPECTOR_FAULT: "El centro del prospector está inactivo",
  },
  /** The strip under the build queues, and the row it collapses to when idle. */
  strip: {
    title: "Reparaciones",
    capacity: "{{count}} equipos",
    lane: "Equipo {{slot}}",
  },
  tab: "Averías activas",
  /** One line per fault: the name a player sees on the row and the sheet. */
  name: {
    REFINERY_OUTAGE: "Apagón de aleación",
    EXTRACTOR_OUTAGE: "Apagón de cristal",
    PLANT_OUTAGE: "Apagón de deuterio",
    VAULT_LEAK: "Fuga del almacén",
    CORE_OUTAGE: "Apagón del núcleo",
    TELESCOPE_FAULT: "Fallo del telescopio",
    SHIPYARD_REVOLT: "Motín del astillero",
    PROSPECTOR_FAULT: "Fallo de prospección",
  },
  /** What it stops, in the player's terms. One sentence, no hedging. */
  stopped: {
    REFINERY_OUTAGE: "La Refinería de aleaciones está detenida. Este planeta no produce aleación.",
    EXTRACTOR_OUTAGE: "El Extractor de cristales está detenido. Este planeta no produce cristal.",
    PLANT_OUTAGE: "La Refinería de deuterio está detenida. Este planeta no produce deuterio.",
    VAULT_LEAK: "Los recursos filtrados forman un campo de restos en órbita. Los comandantes cuyo Telescopio alcance este planeta pueden verlo y recoger sus recursos.",
    CORE_OUTAGE: "El Núcleo de comando está detenido. Égida y las defensas terrestres están desactivados. Las naves del planeta siguen defendiéndolo.",
    TELESCOPE_FAULT: "El Telescopio está detenido. Este planeta solo tiene el alcance visual básico hasta que termine la reparación.",
    SHIPYARD_REVOLT: "No pueden salir nuevas misiones de este planeta. Las naves que ya están en vuelo pueden regresar.",
    PROSPECTOR_FAULT: "No pueden salir Prospectores de este planeta. Los Prospectores que ya están en misión pueden retirarse.",
  },
  toll: {
    title: "Lo que te cuesta",
    rate: "{{amount}}/h",
    what: {
      REFINERY_OUTAGE: "aleación sin producir",
      EXTRACTOR_OUTAGE: "cristal sin producir",
      PLANT_OUTAGE: "deuterio sin producir",
      VAULT_LEAK: "se fuga a la órbita",
    },
  },
  loyalty: {
    title: "La lealtad de este mundo",
    battleLoss: "Derrota parcial −15 · derrota decisiva −30 · Estrella de la Muerte −{{strike}}",
    why_one: "Baja por {{count}} avería. A cero, pierdes la colonia y la flota que hay en ella.",
    why_other: "Baja por {{count}} averías. A cero, pierdes la colonia y la flota que hay en ella.",
    stake: "A cero la colonia se separa: la flota en ella y las naves en reparación se van con ella. Las flotas en vuelo aterrizan en tu capital.",
    bar: "{{value}}%",
    left: "Quedan {{time}}",
  },
  price: {
    title: "La reparación",
    range: "{{min}}–{{max}} min",
    drawn: "La duración exacta se fija al comenzar.",
  },
  repair: "Reparar",
  crewOn: "Un equipo trabaja en ello",
  noCancel: "Una reparación iniciada no puede cancelarse.",
  lanesFull: "Los {{count}} equipos están fuera",
  short: "No alcanza el almacén",
  crewsFree: "{{free}}/{{count}} equipos libres",
  started: "La reparación ha comenzado.",
  failed: "Eso no se pudo iniciar.",
} as const;
