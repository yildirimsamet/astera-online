/**
 * THE REWARD PANEL.
 *
 * Every sentence here answers one of two questions and nothing else: *what do I
 * have to do*, and *what do I get*. Nothing congratulates the player, nothing
 * urges them, and nothing counts down — this is a list of standing offers, not a
 * campaign to be nagged through.
 *
 * The names are the GOALS rather than the prizes ("Probes sent", never "Scout
 * Bonus I"), because the panel's real job is to point at parts of the loop a new
 * commander has not tried yet. A player reading this list should come away
 * knowing that probing, raiding, mining and salvaging exist.
 */
export const rewards = {
  empty: 'No hay objetivos de recompensa disponibles',
  emptyHint: 'Vuelve a cargar la lista de recompensas para comprobarlo.',
  summaryClaimed: "Hitos reclamados",
  eyebrow: 'Misiones y metas',
  title: 'Recompensas',
  intro:
    "Sin caducidad ni rachas. Va a tu almacén; lo no protegido puede ser saqueado.",

  waiting: '{{count}} recompensas por recoger',
  allTaken: 'Ya has recogido todas las recompensas disponibles. Habrá más cuando avances en la galaxia.',

  claim: 'Recoger',
  /** The supply pod over the list: the next ready payout, opened by a tap (C34). */
  welcome: {
    board: 'Nuevo comandante · 7 cajas',
    rule: 'La siguiente caja está lista {{gap}} horas después de abrir una, y te espera.',
    title: 'Caja de comandante {{box}}/{{of}}',
    opened: 'Abierta',
    ready: 'Lista',
    hold: 'Mantén',
    wait: 'en {{time}}',
    big: 'Caja grande',
    later: 'Recompensa fija',
    poured: 'A tu almacén: {{purse}}',
    skinRingHelios: 'Anillo Helios',
    skinEngineTitan: 'Impulso Titán',
    /** The week's two looks on their stage over the boxes, and as they are won (owner 2026-12-23). */
    prize: 'Recompensa especial',
    openNow: 'Ábrela ahora',
    inNext: 'En la siguiente caja',
    left_one: 'Falta {{count}} caja',
    left_other: 'Faltan {{count}} cajas',
    owned: 'Tuyo',
    whereRing: 'Rodea todos tus planetas',
    whereEngine: 'La llama de los motores de todas tus flotas',
    whereFlag: 'El líder del clan lo equipa para todas las flotas',
    wherePlanet: 'Úsalo en cualquier planeta, cámbialo cuando quieras',
    wonTitle: 'Nueva apariencia',
    wornRing: 'Ya en todos tus planetas',
    wornEngine: 'Ya en todas tus flotas',
    wornFlag: 'Ya en el estandarte de tu clan',
    wornPlanet: 'Ya equipado en tu planeta',
    seeGalaxy: 'Mostrar en la galaxia',
    goOn: 'Continuar',
  },
  /** GÜNLÜK GÖREVLER (owner, 2026-11-24): four acts, each paying a small purse once a UTC day. */
  /** The page's rooms, on a painted rail (owner 2026-12-31): one short word each. */
  tabs: {
    label: 'Secciones de recompensas',
    today: 'Hoy',
    trophy: 'Camino',
    boxes: 'Cajas',
    goals: 'Metas',
    share: 'Compartir',
  },
  trophyRoad: {
    title: 'Camino de Trofeos',
    subtitle: 'Combate contra jugadores reales para desbloquear recompensas, rangos y aspectos exclusivos.',
    peak: 'Máximo: {{peak}}',
    peakRule: 'Los hitos desbloqueados nunca se bloquean aunque pierdas trofeos.',
    current: 'Actual: {{trophies}}',
    dailyRate: 'Cofre Diario PvP: +{{gems}} Gemas',
    nextRank: 'Siguiente rango: {{rank}} ({{trophies}} trofeos · +{{gems}} Gemas/día)',
    topRank: 'Alcanzaste el rango más alto.',
    exclusive: 'Exclusivo · No está en venta',
    rankUnlock: 'Rango: {{rank}}',
    stripReady: '{{count}} listos',
    stripNext: 'Siguiente hito: {{stop}} trofeos',
    stripAllDone: 'Camino de Trofeos completo',
    open: 'Camino de Trofeos',
    ranks: {
      UNRANKED: 'Recluta',
      SCOUT: 'Explorador',
      RAIDER: 'Asaltante',
      FLEET_COMMANDER: 'Comandante de Flota',
      STAR_ADMIRAL: 'Almirante Estelar',
      GALAXY_LEGEND: 'Leyenda Galáctica',
    },
  },
  victoryChest: {
    title: 'Cofre de Victoria PvP Diario',
    starsProgress: '{{have}} / {{goal}} estrellas',
    openNow: 'Abrir cofre',
    goBattle: 'Ir al combate',
    guaranteed: 'Garantizado',
    surprise: 'Bono sorpresa',
    adOffer: 'Ver anuncio: +{{gems}} Gemas',
    adDone: 'Bono de anuncio cobrado',
    claimedToday: 'Abierto hoy',
    about: 'Probabilidades y reglas del Cofre',
    rule: 'Cuentan las estrellas contra bases de jugadores reales y las defensas exitosas de 0 estrellas (+1 estrella). Bases neutrales y piratas no cuentan. Sin rachas ni penalizaciones; reinicio diario a las 00:00 UTC.',
    pity: 'Garantía de Premio Mayor: {{have}}/{{max}} cofres',
    raidChip: 'Cofre PvP: {{have}}/{{goal}} ★',
    raidReady: '¡Cofre de Victoria listo!',
    surpriseTitle: {
      EXTRA_RESOURCES: '+50 % Recursos Extra',
      CAPSULES: 'Cápsula de Batalla Lista',
      GEM_POUCH: 'Bolsa de Gemas',
      COMMANDER_XP: 'Comandante +{{xp}} XP',
      JACKPOT: '¡Premio Mayor!',
    },
    oddsLabel: {
      EXTRA_RESOURCES: '+50 % recursos extra',
      CAPSULES: '1–2 cápsulas de batalla listas',
      GEM_POUCH: 'Bolsa de gemas (2× gemas de rango)',
      COMMANDER_XP: 'Sello Comandante +100 XP',
      JACKPOT: 'Premio Mayor (3× gemas y recursos)',
    },
  },
  /** What waits in the capsule on the front, and the goal that stands there when nothing does. */
  stageReady_one: '{{count}} recompensa lista',
  stageReady_other: '{{count}} recompensas listas',
  nextUp: 'Próxima meta',
  more: { title: 'Gana más', invite: 'Invita a un amigo' },
  daily: {
    title: 'Misiones diarias',
    granted: '+{{alloy}} aleación · +{{crystal}} cristal · +{{honor}} Honor',
    resets: 'Se renueva en {{time}}',
    about: 'Cómo funcionan las misiones diarias',
    rule: 'Cuenta lo que haces hoy; el día vuelve a empezar a las 00:00 UTC, en el mismo instante para todos. Recoge una misión terminada: la recompensa entra en el almacén de tu capital, donde pueden saquearla. Un día perdido no te cuesta nada.',
    jobsRule: 'Cuenta lo que haces hoy. Un asalto cuenta cuando termina la batalla, la ganes o la pierdas; no si te retiras en los primeros 30 segundos o si la flota vuelve sin luchar. Un vuelo de extracción cuenta cuando saca algo de su asteroide, y una sonda cuando sale. El día vuelve a empezar a las 00:00 UTC para todos, y la recompensa que no hayas recogido hasta entonces se pierde. Un día perdido no te cuesta nada más.',
    quests: {
      PROBES: 'Envía 3 sondas',
      RIFT: 'Vuela al Yarık',
      PIRATE: 'Caza a un pirata',
      ASTEROID: 'Explota un asteroide',
      RAID: 'Haz 1 asalto',
      MINE: 'Haz 2 vuelos de extracción',
      PROBE: 'Envía 1 sonda',
    },
  },
  takeAll: 'Tomar todo · {{count}}',
  go: 'Ir',
  openPod: 'Abrir la cápsula',
  claimed: 'Recogida',
  /** What is still between the player and this tier. Never a scolding. */
  toGo: 'Faltan {{count}}',
  locked: 'Bloqueado',

  /** The target on a tier row. `×3` and `L5` — never "3 probes", which reads wrong at 1. */
  goalCount: '×{{n}}',
  goalLevel: 'L{{n}}',
  /** The chain's standing, beside its name. */
  progressCount: '{{have}} / {{need}}',
  progressLevel: 'L{{have}}',
  progressDone: 'Completo',

  granted: '+{{alloy}} aleación · +{{crystal}} cristal',
  overCap:
    'Supera tu almacén: nada se pierde, pero no recogerás producción hasta gastar.',
  overCapBase:
    'Supera el límite de almacén: la recompensa se añade íntegra y no podrás vaciar los recolectores de tu base hasta hacer sitio.',

  /**
   * ONE ENTRY PER CHAIN, `name` + `tag`, the same shape every card in the game
   * uses (`docs/interface.md`): the name says what the goal IS, the tag says why
   * anybody would want it. A player scanning eleven of these needs both.
   */
  chains: {
    VAULT: { name: 'Bóveda mejorada', tag: 'Protege parte de los recursos que almacenas' },
    PIRATE: { name: 'Piratas derrotados', tag: 'Vence a distintos piratas y trae tus naves de vuelta' },
    PROBE: { name: 'Sondas enviadas', tag: 'Explora antes de atacar' },
    RAID: { name: 'Mundos asaltados', tag: 'Ataca mundos distintos' },
    RAID_V2: { name: 'Incursiones ganadas', tag: 'Gana incursiones de base con al menos 1 estrella' },
    TROPHIES: { name: 'Trofeos obtenidos', tag: 'Sube en la clasificación con batallas de base' },
    CORE: { name: 'Núcleo de Mando mejorado', tag: "Aumenta el límite de los edificios, salvo el Hangar" },
    CORE_V2: { name: 'Centro de Mando', tag: 'Mejora el Centro de Mando para desbloquear edificios y niveles' },
    SHIPYARD: { name: 'Astillero', tag: 'Abre cascos más pesados' },
    REFINERY: { name: 'Refinería de Aleaciones', tag: 'Más aleación cada hora' },
    EXTRACTOR: { name: 'Extractor de Cristal', tag: 'Más cristal cada hora' },
    SHIPS: { name: 'Dart construidos', tag: 'Se cuentan durante toda la temporada' },
    AEGIS: { name: 'Égida', tag: 'Un escudo sobre tu mundo' },
    MINE: { name: 'Asteroide explotado', tag: 'Llega hasta un asteroide en movimiento' },
    SALVAGE: { name: 'Restos recuperados', tag: 'Recoge lo que dejó una batalla' },
    SOCIAL: { name: 'Seguir a @JoinAstera', tag: 'Una sola vez por cuenta' },
  },

  /**
   * The one reward the game cannot see, so the card has to be an instruction
   * rather than a progress bar. Three steps, stated plainly, with the handle as a
   * real link — a player is not going to retype it.
   */
  /**
   * THE COMMUNITY BONUS, and it is written as an INSTRUCTION rather than as a
   * description, because it is the only thing in the game a player has to do
   * somewhere else. Three steps, in the order they have to happen, each one short
   * enough to be read on a phone with the app already open in another tab.
   */
  social: {
    how: 'Cómo conseguirlo',
    howFact: 'Tres pasos en X.',
    eyebrow: 'Bonificación comunitaria',
    handle: '@JoinAstera',
    url: 'https://x.com/JoinAstera',
    alloy: 'aleación',
    crystal: 'cristal',
    open: 'Abra @JoinAstera en X',
    step1: 'Siga a @JoinAstera: el botón a continuación lo abre en una nueva pestaña.',
    step2: 'Envíanos un mensaje directo con el nombre de tu comandante:',
    step3: 'Lo comprobamos a mano. Una vez que lo hagamos, la recompensa te espera aquí.',
    pending: 'Esperando tu mensaje',
    ready: 'Confirmado: reclama tu bono',
    /**
     * WHAT A PLAYER WHO ALREADY HAS IT READS, and it has to say more than "Taken"
     * — every other card in this panel says that about THIS season, and a new
     * galaxy brings all of them back. This one does not come back, so the card
     * says so plainly rather than leaving somebody following an account they
     * already follow and waiting for a reply that will never pay.
     */
    forever: 'Ya pagado. Este bono es una vez por cuenta: una nueva galaxia no lo recupera.',
  },
} as const;
