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
    CORE: { name: 'Núcleo de comando', tag: 'Sube el nivel máximo', role: "Limita el nivel de las estructuras, excepto el Hangar. En la capital abre espacios para colonias en los niveles 9, 13 y 16.", detail: "Limita el nivel de las estructuras de este mundo, excepto el Hangar, que tiene su propio límite. Algunos niveles añaden espacios de vuelo, órbita y defensa terrestre. Acelera la instalación de instrumentos y satélites, excepto el Enlace ascendente. El tiempo de mejora de un edificio depende de su tipo y nivel. El núcleo de la capital determina el tiempo y algunos requisitos de investigación. Sus niveles 9, 13 y 16 abren los tres espacios de colonia." },
    REFINERY: { name: 'Refinería de aleaciones', tag: 'Produce aleación', role: 'Aleación por hora y almacenamiento de aleaciones', detail: 'Cada nivel aumenta los ingresos de aleación pasiva y la cantidad que se puede almacenar. La aleación paga la mayor parte de la construcción y los cascos, por lo que esto acorta muchas esperas futuras.' },
    EXTRACTOR: { name: 'Extractor de cristales', tag: 'Produce cristal', role: 'Cristal por hora y almacenamiento de cristal', detail: 'Cada nivel aumenta los ingresos y el almacenamiento de cristales pasivos. El cristal es la mitad más rara del hardware, los instrumentos y los costos de investigación avanzados.' },
    VAULT: { name: "Almacén", tag: 'Amplía el almacén', role: 'Amplía el almacenamiento de recursos y deja un 10% de margen para las próximas actualizaciones de productores de cristales y aleaciones correspondientes. El 10% inferior, con un límite de 8 horas de producción, está a salvo de redadas.', detail: 'La Almacén crece primero según su escala de horas de producción creada por su autor. En niveles altos, si ese piso es demasiado pequeño, la Almacén L se expande para contener el 110% del costo de aleación de Refinería de aleación L→L+1 y el costo de cristal Extractor de cristal L→L+1; la ventana horaria resultante también se aplica al deuterio. Una incursión no puede alcanzar el 10% inferior de la almacén u 8 horas de producción de ese recurso, lo que sea menor. La Almacén no lucha ni reduce el daño recibido.' },
    SHIPYARD: { name: 'Astillero', tag: 'Abre mejores naves', role: 'Desbloquea cascos · acelera la construcción de naves y defensa terrestre · establece la precisión y el sigilo de la sonda', detail: 'Los niveles más altos abren nuevas clases de cascos y completan naves y defensas terrestres más rápido. También agudizan las lecturas de sus sondas y hacen que sus propias sondas sean más difíciles de detectar. Los niveles de astillero no añaden espacios en la cola.' },
    HANGAR: { name: 'Hangar', tag: 'Espacio para la flota', role: 'Espacio de flota en este mundo · se mejora con cualquier Núcleo de Mando', detail: "Cada nave ocupa espacio en el Hangar según su tamaño, también cuando está fuera del planeta. Las defensas terrestres no ocupan ese espacio. Un Hangar lleno impide construir o recibir más naves; conserva las existentes. Los niveles superiores pueden requerir mejorar el Almacén para reunir su coste." },
    DEUTERIUM_PLANT: { name: 'Refinería de deuterio', tag: 'Produce deuterio', role: 'Deuterio por hora y almacenamiento de combustible · su techo lo fija Deuterio Síntesis', detail: 'Cada nivel aumenta la producción pasiva de deuterio y la cantidad que se puede almacenar. El deuterio alimenta los lanzamientos de flotas; investiga el siguiente nivel de Síntesis de Deuterio cuando la refinería alcance su nivel máximo.' },
  },

  instrument: {
    TELESCOPE: {
      name: 'Telescopio',
      tag: 'Ve movimiento lejano',
      role:
        'Identifica movimiento dentro de su alcance; Los espacios de reloj se convierten en 1, 2, 3 y 4 en L1, L3, L5 y L7. Silencioso.',
      roleNone:
        'Identifica el movimiento distante y te permite observar en silencio un mundo elegido para saber si su flota está en casa. Requiere un enlace ascendente en órbita.',
      roleOwned:
        'Amplía el área donde se identifican las embarcaciones en movimiento y proporciona espacios de vigilancia silenciosa. Da inteligencia, no protección.',
      detail: 'Más niveles amplían la vista de contacto en movimiento y revelan los asteroides que pasan cuando ingresan a esa área; una roca revelada permanece conocida hasta que desaparece. L1, L3, L5 y L7 proporcionan una, dos, tres y cuatro ranuras de vigilancia silenciosa. Un Telescopio nunca avisa que una flota está apuntando hacia ti.',
    },
    RADAR: {
      name: 'Radar',
      tag: 'Detecta lo que viene',
      role:
        'Detecta movimiento dentro de su círculo, mejora la detección de sondas y marca las amenazas dirigidas a este mundo con una hora de llegada.',
      roleNone:
        /*
          IT SAYS "MOST", BECAUSE A BARE WORLD IS NOT BLIND TO SCOUTS.
          `detectChance` has a floor: a world with no Radar still catches about one
          probe in seven and is told. That is deliberate — the scan notification is
          what teaches a new commander the Radar exists at all. The copy said
          "unseen", which was simply false, and a sentence that oversells a purchase
          is the one thing a decision surface may not do.
        */
        'Requiere un enlace ascendente en órbita. Sin radar, las flotas entrantes no avisan de su llegada y la mayoría de las sondas pasan desapercibidas.',
      roleOwned:
        'Detecta movimiento dentro de su círculo sin ETA y marca las amenazas dirigidas a este mundo con una hora de llegada. L2 agrega rodamiento, L4 tamaño aproximado y L5 el mundo de origen y la flota completa.',
      detail: "El Radar detecta flotas entrantes y mejora la detección de sondas. El nivel 1 muestra la llegada. El nivel 2 añade dirección; el nivel 4 estima la fuerza. El nivel 5 revela origen y naves. Los niveles también aumentan el alcance.",
    },
    AEGIS: {
      name: 'Égida',
      tag: 'Escudo para tu planeta',
      role: 'Un escudo planetario que recibe daño antes que las unidades y se regenera el 35% de su máximo cada hora.',
      roleNone:
        'Absorbe el daño de las incursiones antes que los naves y los cañones terrestres, luego se regenera sin recursos. No proporciona ninguna inteligencia.',
      roleOwned:
        'Absorbe el daño de las incursiones antes que naves y cañones terrestres y regenera el 35% de su máximo cada hora. No proporciona ninguna inteligencia.',
      detail: "Cada nivel aumenta los PV máximos del escudo. Aegis activo recibe el daño de combate antes que las naves y las defensas terrestres. Cada nivel activo también reduce en 1 PV/min el daño por radiación a las naves de este planeta. Con cero PV, la protección contra radiación se detiene. Tras agotarse en combate, la recarga empieza en 15 minutos; un EMP puede retrasarla más. La recarga no cuesta recursos. Sin unidades aptas para el combate, Aegis no puede defender el planeta por sí solo. No proporciona información de inteligencia.",
    },
    VEIL: {
      name: 'Velo',
      tag: 'Oculta de telescopios',
      role: "Degrada lo que cualquier telescopio puede leer sobre ti.",
      roleNone:
        'Puede hacer que el estado de tu flota sea ilegible para un telescopio contrario. Oculta información pero no inventa lecturas falsas ni detiene las investigaciones.',
      roleOwned:
        'Puede hacer que el estado de tu flota sea ilegible para un telescopio contrario. Oculta información pero no inventa lecturas falsas ni detiene las investigaciones.',
      detail: 'Un Velo más fuerte anula las lecturas más fuertes del Telescopio y reduce la precisión de la sonda del Astillero. Oculta tu estado; no inventa datos falsos ni bloquea una sonda entrante.',
    },
  },

  satellite: {
    UPLINK: {
      name: 'Enlace ascendente',
      tag: 'Abre telescopio, radar',
      role:
        'Requerido para instalar un telescopio o radar en este mundo. Utiliza una ranura de órbita y no proporciona bonificación de producción ni de defensa.',
      blurb:
        'Un relé de comunicaciones que desbloquea el telescopio y el radar. No amplía la vista por sí solo.',
      detail: 'Instálalo una vez para que la construcción de telescopios y radares esté disponible en este mundo. Utiliza una ranura de órbita y nunca necesita niveles propios.',
    },
    FOUNDRY: {
      name: 'Fundición',
      tag: 'Más producción',
      role:
        'Aumenta la producción de aleaciones pasivas, cristales y deuterio de este mundo en un 6 %.',
      blurb:
        'Apoya la producción desde órbita, aumentando los tres flujos de recursos horarios junto con las obras y las capacidades de almacenamiento derivadas de ellos.',
      detail: 'La Fundición aplica un multiplicador de 1,06 a la producción pasiva de aleaciones, cristales y deuterio en este mundo. Los límites de Obras y almacenamiento derivados de dichas tarifas aumentan con ella; la cantidad protegida contra redadas de la Almacén no. No afecta a las bodegas mineras ni a la carga de asalto.',
    },
    DERRICK: {
      name: 'Torre de perforación',
      tag: 'Mejor nave minera',
      role:
        'Le otorga a cada Prospector de este mundo 2 veces la capacidad de carga y 1,5 veces la velocidad de desplazamiento.',
      blurb:
        'Apoya las naves mineras de este mundo desde la órbita. Las bodegas más grandes aumentan cada recorrido, mientras que los viajes más rápidos mejoran sus posibilidades de llegar a tiempo a un asteroide en disputa.',
      detail: 'Multiplica la capacidad de carga del Prospector por 2× y la velocidad por 1,5×. La investigación de Prospector Holds vuelve a multiplicar la retención mejorada. El Derrick cambia únicamente de embarcación minera; la carga de asalto no se ve afectada.',
    },
    BEACON: {
      name: 'Baliza',
      tag: 'Flotas más rápidas',
      role:
        'Hace que las flotas de incursiones, transferencias, comercio y ayuda a clanes lanzadas aquí viajen 1,2 veces más rápido en ambas piernas.',
      blurb:
        'Una marca de navegación para flotas de incursión, transferencia, comercio y ayuda a clanes. Vuelos más cortos significan una ventana más corta con su defensa fuera de casa.',
      detail: 'Su multiplicador de velocidad de 1,2 se aplica a las flotas de incursión, transferencia, comercio y ayuda a clanes de ida y vuelta lanzadas aquí. No afecta a las flotas de asentamientos ni a los Prospectores, y no cambia el costo de ataque, armadura, carga o combustible.',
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
    SKIRMISHER: { name: 'Hostigador', tag: 'Fuerte contra Baluarte; débil vs lanza' },
    BULWARK: { name: 'Baluarte', tag: 'Fuerte contra Lanza; débil vs hostigador' },
    LANCE: { name: 'Lanza', tag: 'Fuerte contra Hostigador; débil vs baluarte' },
    SUPPORT: { name: 'Soporte', tag: 'Desarmado; cubierto mientras los buques de guerra viven' },
    PHYSICAL: { name: "Físico", tag: "Sin bonificación de clase; deciden la posición y el alcance" },
  },

  hull: {
    DART: {
      name: 'Dardo', tag: 'Asaltante de velocidad frágil', role: "La nave de combate inicial más rápida. Tiene poca resistencia de casco.",
      pitch: "Su alta velocidad reduce el tiempo lejos del planeta. La poca resistencia aumenta el riesgo de perder la nave.",
      detail: "Una nave de la clase Hostigador de bajo coste. Tiene ventaja contra la clase Baluarte y desventaja contra la clase Lanza. Su velocidad sirve para ataques cortos. Comprueba las clases defensivas del objetivo antes de enviarla, porque su casco resiste poco.",
    },
    PIKE: {
      name: 'Lucio', tag: 'Casco de lanza de entrada', role: 'Al precio de Dart, ataca más fuerte y tiene menos casco, con ventaja de clase contra los hostigadores.',
      pitch: 'El ataque supera la resistencia del casco: una salva de apertura más fuerte compra un nave más frágil.',
      detail: 'Pike es una lanza de entrada que caza hostigadores como Dart y Thorn. Al precio de Dart, compra más ataque y menos casco, y vuela más lento. Los cascos baluarte y los bastiones lo contrarrestan, por lo que una flota exclusivamente de picas tiene una respuesta clara y eficaz.',
    },
    RAMPART: {
      name: 'Muralla', tag: 'Fortaleza de entrada', role: 'Al precio de Warden, compra más durabilidad, pero ataca menos y ralentiza más la flota.',
      pitch: 'Absorbe el fuego de Lanza de manera eficiente; vulnerable a los enjambres de hostigadores.',
      detail: 'Un casco de línea lento clase Baluarte. Compra supervivencia en lugar de ataque y es mejor cuando el tiempo de viaje importa menos que mantener la formación.',
    },
    WARDEN: {
      name: 'Guardián', tag: 'Escolta móvil', role: 'Al precio de Rampart, ataca más fuerte y vuela más rápido, pero tiene menos casco.',
      pitch: 'Intercambia parte de la durabilidad de la fortaleza por ataque y ritmo de flota mixta.',
      detail: 'Warden es una escolta móvil de Baluarte con el mismo precio de recursos que Rampart. Su ataque bruto y su velocidad son mayores y la resistencia de su casco es menor. Rampart se adapta a una pared estática; Warden se adapta a una flota mixta que necesita ritmo.',
    },
    COURIER: {
      name: 'Mensajero', tag: 'Transporte ligero rápido', role: 'Casco de carga de entrada; Rápido, ligeramente protegido y desarmado.',
      pitch: 'Mantiene el ritmo de las flotas de fortalezas y lanzas, pero ralentiza las formaciones de hostigadores más rápidas.',
      detail: 'Un casco de apoyo para botín, transferencias y asentamientos. No causa daño y está protegido sólo mientras sobreviven las escoltas de combate.',
    },
    VIPER: {
      name: 'Víbora', tag: 'Asaltante eficiente', role: 'Velocidad de nivel dos y mejor supervivencia que Dart.',
      pitch: "Más ataque y resistencia que Dart con la misma velocidad base.",
      detail: 'Un hostigador de nivel dos sin investigación. Dart sigue siendo más barato, mientras que ambos cascos comparten la misma velocidad bruta. Viper convierte su mayor compromiso en más ataque, casco, carga y mejor eficiencia de combate con igual costo.',
    },
    TALON: {
      name: 'Garra', tag: 'Delantero pesado', role: 'Al precio de Viper, ataca mucho más fuerte, tiene menos casco, vuela más lento y contrarresta a los hostigadores.',
      pitch: 'El ataque excede la fuerza del casco; un nave más frágil equilibra su mayor daño.',
      detail: 'Un casco de daño clase Lanza para astilleros desarrollados. Los contadores de Baluarte siguen importando más que su ventaja de nivel.',
    },
    STRONGHOLD: {
      name: 'Fortaleza', tag: 'Casco de línea pesada', role: 'Al precio de Sentinel, tiene la mayor durabilidad de nivel dos, pero menos ataque y velocidad.',
      pitch: 'Construye un muro cuando la supervivencia importa más que la hora de llegada.',
      detail: 'Baluarte con perfil de fortaleza. Su casco alto ancla a las flotas, mientras que los hostigadores y la larga exposición siguen siendo costos claros.',
    },
    SENTINEL: {
      name: 'Centinela', tag: 'Escolta de nivel dos', role: 'Al precio de Stronghold, ataca más fuerte y vuela más rápido, pero tiene menos casco.',
      pitch: 'Cambia la durabilidad de la fortaleza por el ritmo de ataque y flota.',
      detail: 'Una escolta de Baluarte móvil que protege los transportes sin forzar el perfil de viaje de Fortaleza.',
    },
    WAYFARER: {
      name: 'Caminante', tag: 'Transporte equilibrado', role: 'Más capacidad que Mensajero; más lento pero aún flexible.',
      pitch: 'La elección intermedia entre Mensajero rápido y Atlas de alta capacidad.',
      detail: 'Un transporte de apoyo de nivel dos para incursiones y transferencias más grandes. Permanece desarmado y depende de escoltas de combate.',
    },
    TEMPEST: {
      name: 'Tempestad', tag: 'Asaltante de velocidad avanzado', role: 'Hostigador de nivel tres controlado por la investigación; comparte la velocidad de combate bruta más rápida con Dart, Viper y Corsair.',
      pitch: 'Velocidad al final del juego con eficiencia mejorada, todavía no es un nave de línea.',
      detail: 'Un asaltante avanzado desbloqueado por Ingeniería y Potencia de nave. Mantiene un perfil frágil para que las defensas y los contraataques de niveles inferiores sigan siendo relevantes.',
    },
    BALLISTA: {
      name: 'Balista', tag: 'Delantero avanzado', role: 'Al precio de Tempest, ataca mucho más fuerte, tiene menos casco y vuela más lento que una lanza de nivel tres.',
      pitch: 'El ataque supera la fuerza del casco, pero un daño elevado no lo salvará de la pared derecha del Baluarte.',
      detail: 'Un casco de ataque de nivel tres que requiere ingeniería y potencia naval. Recompensa a un objetivo informado, no a la producción ciega de una sola flota.',
    },
    LEVIATHAN: {
      name: 'Leviatán', tag: 'Fortaleza avanzada', role: 'Al precio de Praetorian, compra más casco, pero menos ataque y velocidad para un muro de nivel tres.',
      pitch: 'Un muro al final del juego que hace que cada vuelo sea un compromiso prolongado.',
      detail: 'Una fortaleza de nivel tres que se desbloquea a través de Ingeniería y Armadura de naves. Los hostigadores siguen siendo su eficaz contraataque.',
    },
    PRAETORIAN: {
      name: 'Pretoriano', tag: 'Escolta avanzada', role: 'Al precio de Leviatán, ataca más fuerte y vuela más rápido, pero tiene menos casco.',
      pitch: 'Intercambia parte de la durabilidad de la fortaleza por ataque y ritmo de flota mixta.',
      detail: 'Una escolta Baluarte de nivel tres que requiere ingeniería y armadura de nave. Protege la carga sin convertirse en la opción más lenta posible.',
    },
    ATLAS: {
      name: 'Atlas', tag: 'Transporte pesado de tercer nivel', role: 'La bodega de nivel tres más grande; lento, voluminoso y basado en la investigación.',
      pitch: "Transporta grandes cantidades de recursos. No tiene armas; acompáñalo con naves de combate en los ataques.",
      detail: 'Un transporte de apoyo de nivel tres desbloqueado por Ingeniería y Propulsión. No causa ningún daño y hace que la planificación del acompañamiento sea esencial.',
    },
    NULLIFIER: {
      name: 'Anulador',
      tag: 'Rompe escudos activos',
      role: 'Un especialista en lanzas dirigido por ataques: el ataque supera la fuerza del casco, con cinco veces su efecto normal contra un escudo activo.',
      pitch: 'Aplasta una Égida sin convertir el daño adicional en muertes de unidades. Débil cuando no hay ningún escudo en pie.',
      detail: 'Su carga de especialista causa cinco veces el efecto normal a una Égida activa. Una vez que cae el escudo, esa bonificación no se extiende a los naves ni a los cañones, por lo que los objetivos sin escudo desperdician su prima.',
    },
    /** D200. `{{salvage}}` is `SALVAGE.perCollector`, filled in by `names.ts`. */
    GARBAGE_COLLECTOR: {
      name: 'Recolector de basura',
      tag: 'Levanta {{salvage}} de los restos del naufragio',
      role: 'Casco de apoyo especial: no dispara nada y recoge los restos después de la batalla en la que voló.',
      pitch: 'Vuela detrás de la línea como un transporte y realiza los últimos disparos. Mantenga los buques de guerra a su lado: una vez que caen, es una presa.',
      detail: 'Cuando termina la batalla, cada coleccionista que aún esté vivo levanta hasta {{salvage}} de los restos del naufragio (en la propia mezcla de aleación, cristal y deuterio) antes de que el resto se convierta en un campo público. El botín aterriza almacenado con la flota. No añade nada a la bodega, no puede volar sin un buque de guerra, no puede enviarse a un campo de restos de naufragio o a un asteroide y no recoge nada mientras defiende.',
    },
    CATACLYSM: {
      name: 'Cataclismo', tag: 'Delantero capitalino', role: 'Al precio de Corsair, ataca mucho más fuerte, tiene menos casco y vuela más lento que una lanza de nivel cuatro.',
      pitch: 'El ataque excede la fuerza del casco; un nave más frágil y contadores de clase equilibran su dura salva.',
      detail: 'Un casco de lanza capital detrás de Ingeniería, Poder y Armadura. Su eficiencia es mayor, pero la defensa clase Baluarte sigue siendo una mejor respuesta que reflejarla.',
    },
    CORSAIR: {
      name: 'Corsario',
      tag: 'Asaltante de capital',
      role: 'El único hostigador del nivel superior: lo que rompe un muro de Baluarte.',
      pitch: 'Al precio de Cataclysm, es más rápido y más resistente, pero ataca menos y tiene un agarre menor.',
      detail: 'Corsair es el único hostigador de nivel cuatro y comparte el peldaño más alto de velocidad de combate con Dart, Viper y Tempest. Tiene menos ataque bruto que Cataclysm pero gana la ventaja de Hostigador contra los muros de la Ciudadela; Los objetivos clase Lanza lo contrarrestan.',
    },
    CITADEL: {
      name: 'Ciudadela', tag: 'Fortaleza capital', role: 'Al precio de Paladin, tiene más casco, menos ataque y la velocidad de combate de nivel cuatro más lenta.',
      pitch: 'El muro más resistente, pagado en coste y tiempo de exposición.',
      detail: 'Un casco de Baluarte capital detrás de Ingeniería, Armadura y Poder. Ancla la defensa pero sigue siendo vulnerable a los contraataques del Hostigador.',
    },
    PALADIN: {
      name: 'Paladín',
      tag: 'Escolta capitalina',
      role: 'Al precio de Citadel, ataca más fuerte y vuela más rápido, pero tiene menos casco.',
      pitch: 'Una escolta de nivel cuatro que intercambia parte de la durabilidad de la fortaleza por ataque y ritmo de flota.',
      detail: 'El Paladín es de clase Baluarte, por lo que detiene las Lanzas y cae ante los Hostigadores. En su lugar, gasta la prima que una Ciudadela paga por armaduras en armas, la única opción entre los dos extremos del nivel cuatro.',
    },
    ARGOSY: {
      name: 'Argosy',
      tag: 'Transportista de capital',
      role: 'La bodega más profunda del juego y el más lento de los transportes.',
      pitch: "Ofrece la mayor capacidad de carga. Su baja velocidad puede alargar el viaje de la flota.",
      detail: 'El Argosy es un transporte de nivel cuatro. Clase de apoyo, por lo que está protegido mientras los cascos de combate viven y quedan indefensos una vez que la línea desaparece. El ritmo del comerciante está ligado a este casco: el agarre más lento del catálogo lo marca.',
    },
    BASTION: {
      name: 'Bastión',
      tag: 'Cañón de tierra pesado',
      role: 'Defensa terrestre · nunca puede abandonar el planeta',
      pitch: 'Defensa terrestre pesada con ventaja contra cascos clase Lanza; vulnerable a los hostigadores.',
      detail: 'Los bastiones nunca abandonan el planeta. Su clase Baluarte les da una ventaja contra los cascos de clase Lanza, mientras que los Hostigadores reciben la ventaja contra ellos. Después del combate, el 60% de los cañones terrestres destruidos se restauran, redondeando hacia abajo.',
    },
    HARPOON: {
      name: 'Arpón', tag: 'Cañón de tierra Lanza', role: 'Defensa terrestre · emplazamiento Lanza estacionario',
      pitch: 'Rompe formaciones de Hostigadores; vulnerable a Baluartes.',
      detail: 'Los Arpones nunca abandonan el planeta. Su clase Lanza les da ventaja contra Hostigadores, mientras que los Baluartes los contrarrestan. Usan capacidad terrestre; el 60 % de los cañones destruidos se reconstruye tras el combate, redondeando hacia abajo.',
    },
    THORN: {
      name: 'Espina',
      tag: 'Cañón de tierra ligero',
      role: 'Defensa terrestre · ligera, barata y nunca se va',
      pitch: 'Defensa terrestre de bajo costo con ventaja contra Baluartes; vulnerable a las lanzas.',
      detail: 'Las espinas nunca abandonan el planeta. Su clase Hostigador les da una ventaja contra los cascos de clase Baluarte, mientras que los cascos de clase Lanza reciben la ventaja contra ellos. Utilizan capacidad terrestre; El 60% de los cañones terrestres destruidos se restauran después del combate, redondeando hacia abajo.',
    },
    PROSPECTOR: {
      name: 'Prospector',
      tag: 'Minas de asteroides',
      role: 'Extrae asteroides con una base de 200 · no puede unirse a una flota de incursión',
      pitch: 'Intercepta un asteroide en movimiento y devuelve lo que puede transportar a Producción. No puede atacar ni transferir.',
      detail: "Cada planeta puede tener dos Prospectores sin investigación. Bodegas de Prospector de nivel 3 abre un tercer espacio. El regreso cargado usa la mitad de la velocidad de ida. La Torre de perforación y la investigación aumentan la capacidad; la torre también aumenta la velocidad. Usan espacio del Hangar, pero no defienden el planeta.",
    },
    SHIELD: {
      name: "Vanguardia",
      tag: "Sostiene la primera línea",
      role: "La nave de guerra más resistente. Un escudo cubre su frente y los enemigos cercanos le disparan a ella.",
      pitch: "Recibe los primeros golpes para que las naves de detrás puedan disparar. Vuela despacio y su escudo no cubre su espalda.",
      detail: "La Vanguardia cuesta el doble que una nave de guerra estándar, pero ocupa un solo espacio del Hangar. Su blindaje reduce los impactos pequeños. Un pulso del Disruptor le arranca el escudo y el blindaje.",
    },
    SNIPER: {
      name: "Francotirador",
      tag: "Disparo pesado a distancia",
      role: "Hace un único disparo pesado desde el mayor alcance al enemigo más resistente que alcanza.",
      pitch: "Castiga a las naves pesadas desde lejos. Si un enemigo se acerca mucho, su daño baja y cae rápido.",
      detail: "El Francotirador mantiene la distancia y apunta al enemigo con más casco y escudo. Las naves rápidas aún pueden acercarse. Pon una Vanguardia delante de él.",
    },
    ASSASSIN: {
      name: "Asesino",
      tag: "Cazador oculto de la retaguardia",
      role: "Se oculta en el flanco y luego ataca la retaguardia enemiga. Su primer golpe pega más fuerte.",
      pitch: "Alcanza a Francotiradores, Bombarderos y Médicos detrás del frente. Una vez descubierto, cae rápido.",
      detail: "El Asesino queda a la vista cuando ataca o cuando un enemigo se acerca lo bastante para verlo. Las Vanguardias y las torretas Espina lo detectan antes. Comparte con el Enjambre el viaje más rápido de las naves de guerra.",
    },
    SWARM: {
      name: "Enjambre",
      tag: "Cinco drones rápidos",
      role: "Un Enjambre es un grupo de cinco drones rápidos que cargan contra el enemigo más cercano.",
      pitch: "Muchos golpes pequeños abruman a una nave sola. El daño de área alcanza a varios drones a la vez.",
      detail: "Un Enjambre ocupa cinco espacios del Hangar, uno por dron. Cada dron cae rápido; los Bombarderos y las torretas Espina los reducen. Los drones perdidos cuentan como daño al grupo.",
    },
    BULWARK: {
      name: "Baluarte",
      tag: "Muro blindado cercano",
      role: "Un casco pesado de corto alcance cuyo blindaje fijo frena impactos pequeños y barre dos objetivos.",
      pitch: "Detiene cargas de Enjambres. Vulnerable a disparos pesados de Francotirador y Corrosores.",
      detail: "En lugar de barrera, el Baluarte lleva blindaje plano que resta una cantidad fija a cada impacto. El fuego rápido rebota, pero los disparos pesados lo perforan.",
    },
    SHREDDER: {
      name: "Corrosor",
      tag: "Apoyo corrosivo de blindaje",
      role: "Dispara un pulso corrosivo de alcance medio que reduce temporalmente el blindaje enemigo en área.",
      pitch: "Abre líneas blindadas al fuego del Enjambre. Frágil por sí solo y con daño directo modesto.",
      detail: "El Corrosor no rompe líneas solo, pero al disolver el blindaje del Baluarte vuelve letal al Enjambre. Mantenlo protegido en la franja media.",
    },
    BOMBER: {
      name: "Bombardero",
      tag: "Daño de área a distancia",
      role: "Lanza proyectiles que alcanzan a todas las naves cerca del impacto, apuntando al grupo enemigo más denso.",
      pitch: "Fuerte contra flotas apiñadas, drones y torretas. Débil cuando un enemigo se acerca.",
      detail: "El Bombardero dispara despacio desde lejos. Sus proyectiles tardan en llegar, así que las naves rápidas pueden escapar de la explosión. Un Vórtice puede juntar antes a los enemigos.",
    },
    REPAIR: {
      name: "Médico",
      tag: "Repara naves en combate",
      role: "Restaura el casco y el escudo de los aliados heridos cercanos. Su propia arma es débil.",
      pitch: "Mantiene la primera línea en pie más tiempo. En un combate largo se queda sin energía.",
      detail: "El Médico repara al aliado más herido a su alcance. Se queda detrás del frente, donde los Asesinos lo cazan.",
    },
    VORTEX: {
      name: "Vórtice",
      tag: "Atrae y frena a los enemigos",
      role: "Abre un pozo de gravedad que atrae a los enemigos cercanos hacia su centro y los frena.",
      pitch: "Reúne naves dispersas para los Bombarderos y retiene a los incursores rápidos. Su propio daño es bajo.",
      detail: "Un pozo dura unos segundos. Las torretas de tierra están ancladas y no se pueden atraer. El Vórtice dispara a distancia y cae rápido de cerca.",
    },
    EMP: {
      name: "Disruptor",
      tag: "Arranca escudos y blindaje",
      role: "Dispara un pulso de energía que quema escudos, rompe el blindaje y silencia las armas un momento.",
      pitch: "Abre Vanguardias y cúpulas Égida para el resto de la flota. Casi inútil contra naves sin escudo ni blindaje.",
      detail: "El Disruptor apunta a naves con escudo y blindaje. Su pulso golpea una cúpula Égida más fuerte que el fuego normal. Su propio daño es bajo.",
    },
    HUNTER: {
      name: "Cazador",
      tag: "Caza naves ligeras",
      role: "Un interceptor rápido que ataca primero a las naves enemigas e inflige mucho daño a los cascos ligeros.",
      pitch: "Destroza Enjambres, Francotiradores, Asesinos y Bombarderos. Débil contra edificios y barreras.",
      detail: "El Cazador busca naves cercanas antes que edificios y golpea con mucha más fuerza a las ligeras. Las escoltas pesadas y el daño en área lo frenan.",
    },
    GUARDIAN: {
      name: "Guardián",
      tag: "Cubre a los aliados con su cúpula",
      role: "Una escolta pesada que se queda junto a las naves aliadas y despliega una cúpula protectora a su alrededor.",
      pitch: "Los Francotiradores y Bombarderos bajo su cúpula están a salvo del fuego que llega de fuera. Su propio daño es bajo.",
      detail: "El Guardián se coloca junto a los aliados que reciben más fuego y despliega su cúpula. La cúpula detiene los disparos de fuera; un enemigo que entra dispara libremente. Desgastada, la cúpula cae un tiempo; un EMP la apaga al instante.",
    },
    LANCER: {
      name: "Lancero",
      tag: "Perfora cascos pesados",
      role: "Un perforador de largo alcance diseñado para romper naves pesadas y torres defensivas a distancia.",
      pitch: "Atraviesa Escudos, Guardianes, Vórtices y naves EMP. Vulnerable ante enjambres ligeros y Cazadores.",
      detail: "El Lancero dispara tiros lentos y perforantes desde lejos. Castiga naves blindadas y torres, mientras que las naves ligeras y rápidas lo superan.",
    },
    HOOK: {
      name: "Garfio",
      tag: "Arrastra su objetivo a tu línea",
      role: "Una cazadora que atrapa una nave con su cable y la arrastra a tu línea.",
      pitch: "Saca Francotiradores y Reparadores de la retaguardia. Un frente lleno o un Enjambre desperdicia su cable.",
      detail: "El cable toma el primer casco en su camino. Una nave atrapada sigue disparando. El cable se rompe si cae el Garfio.",
    },
    MIRROR: {
      name: "Espejo",
      tag: "Devuelve disparos",
      role: "Una nave resistente cuyo escudo frontal devuelve disparos rectos de largo alcance.",
      pitch: "Fuerte contra Francotiradores y Lanceros. Débil ante Cazadores, Asesinos y Bombarderos por el lado.",
      detail: "Solo cubre el frente. Los disparos cercanos, las explosiones y los golpes no se devuelven; desgastan el escudo.",
    },
    COLOSSUS: {
      name: "Coloso",
      tag: "Barre el arco frontal con su rayo",
      role: "La nave más grande: tras una carga larga, su rayo barre un arco amplio.",
      pitch: "Quema flotas apretadas y edificios. Gira demasiado lento contra naves rápidas cercanas.",
      detail: "El arco que barrerá se ve durante la carga. Una nave fuera del arco no recibe daño.",
    },
  },

  resource: {
    alloy: 'aleación',
    crystal: 'cristal',
    deuterium: 'Deuterio',
  },

  /** The four things a season can hand you, announced the moment they open. */
  unlock: {
    TELESCOPE: {
      title: 'Telescopio desbloqueado',
      body: 'Un enlace ascendente y un telescopio identifican el movimiento más lejos y le permiten observar un planeta.',
    },
    RADAR: {
      title: 'Radar desbloqueado',
      body: 'Sondas de captura de enlace ascendente y radar; desde L1 su círculo también marca las amenazas dirigidas a ti con su hora de llegada.',
    },
    EXPLORER: {
      title: 'Explorador desbloqueado',
      body: "Envía una sonda para conocer la flota y los recursos del objetivo. El informe puede incluir estimaciones; el objetivo puede detectar el escaneo.",
    },
    VEIL: { title: 'Velo desbloqueado', body: 'El estado de su flota puede ser DESCONOCIDO para cualquiera que esté mirando.' },
  },
} as const;

/** WHAT YOU GET IF YOU PRESS IT. */
export const gains = {
  rangeUnits: '{{count}} unidades',
  /** A building card's range, where the unit word does not fit the line (G2-b). */
  rangeShort: '{{count}}',

  core: {
    label: 'Construir techo',
    level: 'L{{level}}',
    releases_one: 'lanza la actualización bloqueada de {{count}}',
    releases_other: 'Lanza {{count}} actualizaciones bloqueadas',
    raisesCap: 'Eleva el nivel del techo de los edificios',
  },
  hangar: {
    label: 'Sala de flota',
    value: '{{room}} plazas',
    none: 'Sin hangar',
    ceiling: 'Hasta {{room}} en el nivel máximo',
  },
  refinery: {
    label: 'Aleación por hora',
    rate: '{{amount}}/h',
    storage: 'Almacenamiento {{now}} → {{next}}',
  },
  extractor: {
    label: 'Cristal por hora',
    rate: '{{amount}}/h',
    storage: 'Almacenamiento {{now}} → {{next}}',
  },
  vault: {
    label: 'Profundidad de la almacén',
    value: '{{store}}h almacén · {{safe}}h protegido',
    brief: '{{store}} h',
  },
  shipyard: {
    timeLabel: "Tiempo de producción",
    timeReduced: "{{percent}} menos",
    scope: "Naves y defensas terrestres. Mejora del nivel {{from}} al nivel {{to}}.",
    rowNote: "Cada porcentaje se compara con el nivel anterior.",
    unlocksHull: "Requisito de astillero cumplido: {{hull}}. Puede requerir investigación adicional.",
  },

  telescope: {
    slotsLabel: 'Planetas que puedes observar',
    rangeLabel: '¿Hasta dónde puedes ver?',
    maxed: 'Nivel superior: {{slots}} ranuras de reloj y {{range}} unidades de mira de contacto móvil; suficiente para abarcar la galaxia',
    reachAndCooldown: 'Alcanza {{range}} · una ranura se realinea en {{hours}}h',
    nextSlot: 'El siguiente nivel agrega una ranura {{ordinal}}',
    ordinalSecond: '2do',
    ordinalThird: '3º',
    ordinalFourth: '4to',
    cooldown: 'Una ranura se realinea en {{hours}}h',
  },
  radar: {
    scansLabel: 'Detecta escaneos',
    scansNo: 'no',
    scansYes: 'sí',
    scansBearing: 'sí, con rodamiento',
    sweepLabel: 'Área de contacto · aviso cronometrado',
    sweepNone: 'ninguno',
    reaches: '{{sense}} contacto (sin ETA) · {{warn}} advertencia temporizada',
    maxed: 'Nivel superior; Las advertencias también revelan el mundo de origen y la flota exacta.',
    l1: "Mejora la detección de sondas. Avisa de la llegada cuando una flota entrante entra en el alcance del Radar.",
    bearing: 'L2 también revela la dirección de aproximación',
    interception: "L3 permite cargar cargas interceptoras en este mundo (requiere enlace ascendente)",
    estimate: 'Muestra el tamaño aproximado de la fuerza que se aproxima temprano',
    origin: 'La advertencia nombra el mundo de origen y la flota exacta.',
  },
  aegis: {
    label: 'Escudo máximo',
    unlocks: 'Absorbe el daño antes que las unidades · regenera {{percent}}% del máximo cada hora',
  },
  veil: {
    label: 'Ciega un telescopio hasta',
    none: 'ninguno',
    level: 'L{{level}}',
    unlocks: "Reduce la precisión de una sonda a {{percent}} en el mismo Astillero",
  },

  foundry: {
    label: 'Producción de recursos por hora',
    now: 'salida actual',
    next: '+{{percent}}%',
    unlocks: 'Se aplica a la producción de aleaciones, cristales y deuterio en este mundo.',
  },
  uplink: {
    label: 'Telescopio y Radar',
    now: 'cerrado',
    next: 'abierto',
    unlocks: 'Se puede instalar un telescopio y un radar en este mundo.',
  },
  derrick: {
    label: 'Cada prospector lleva',
    now: '1×',
    next: '{{factor}}×',
    unlocks: 'Los buscadores también viajan {{factor}}× más rápido',
  },
  beacon: {
    label: 'Flotas de incursión, transferencia, comercio y ayuda',
    now: 'velocidad normal',
    next: '{{factor}}× más rápido',
    unlocks: 'Ida y vuelta: una ventana más corta con tu defensa fuera de casa',
  },
  /** Every research row names the quantity or permission the player actually buys. */
  research: {
    powerLabel: 'Ataque de buque de guerra',
    powerScope:
      "Aumenta el ataque de todas las naves de guerra de tu flota. Los transportes y las defensas terrestres no se ven afectados.",
    armorLabel: 'Resistencia del casco del nave',
    armorScope:
      "Aumenta la resistencia máxima del casco y la capacidad del escudo personal de todas las naves móviles, incluidos los transportes. Las defensas terrestres no se ven afectadas.",
    speedLabel: 'Velocidad de la flota',
    speedScope:
      'Todos los naves de tu flota. Una flota mixta todavía vuela a la velocidad (mejorada) de su miembro más lento; Los buscadores y las sondas no se ven afectados.',
    engineeringLabel: 'Acceso al nivel del casco',
    engineeringTier: 'Nivel {{tier}}',
    engineeringScope:
      'Ingeniería I abre el Nivel 3 e Ingeniería II abre el Nivel 4. Los cascos individuales también pueden requerir potencia, armadura, propulsión o cargas gravíticas.',
    groundLabel: 'Fuerza de defensa terrestre',
    groundScope: '{{bastion}}, {{harpoon}} y {{thorn}} en cada mundo que tengas.',
    yardLabel: 'Tiempo de construcción del nave',
    robotsLabel: 'Tiempo de construcción de la estructura',
    holdsLabel: 'Retención del prospector',
    holdsScope: 'Se multiplica con una Derrick en órbita.',
    cargoLabel: 'Carga de asalto',
    cargoScope: 'Solo botín: las transferencias mundiales y la minería no cambian.',
    industrialLabel: 'Coste y tiempo de reparación',
    industrialScope: "Solo la Estación de Reparación: la construcción de naves no cambia.",
    refineryLabel: 'Techo de refinería',
    stockpileLabel: "Estrellas de la Muerte por mundo",
    gridLabel: "Cargas por mundo",
    /* A permission opens a door; drawing it as a ladder would invent a quantity. */
    opensLabel: 'Desbloqueos',
    open: 'Abierto',
    shut: 'Bloqueado',
    isotopeOpens: 'Los asteroides isotópicos se convierten en objetivos mineros seleccionables.',
    denseOpens: 'La investigación sobre propulsión de naves está disponible.',
    graviticOpens: 'Se cumple el requisito de investigación especializada del Anulador.',
    lunarCaptureOpens: "Puedes construir lunas en tus mundos, y las grandes batallas sobre tus mundos pueden hacer nacer una.",
  },
  plant: {
    label: 'Deuterio',
    value: '{{rate}}/h',
    storage: 'Almacenamiento de combustible {{now}} → {{next}}',
  },
} as const;

/** The situation engine: what a competent player would be thinking about now. */
export const directives = {
  inboundTitle: 'Flota entrante · {{duration}}',
  inboundDetail:
    "Puedes gastar los recursos expuestos, enviar tu flota o reforzar la defensa. Las naves en vuelo no pueden defender este planeta.",
  inboundAction: 'Gástalo ahora',

  undefendedTitle: 'Este mundo no tiene defensa terrestre.',
  undefendedDetail: '{{amount}} está expuesto a redadas. Construye espinas o bastiones para una defensa permanente.',
  undefendedAction: 'Construir defensa',

  exposedTitle: '{{amount}} te lo pueden quitar',
  exposedDetail: "El Almacén protege {{now}} recursos de los ataques. El siguiente nivel protege {{next}}.",
  exposedAction: "Mejorar el Almacén",

  scannedTitle_one: 'Alguien te escaneó',
  scannedTitle_other: '{{count}} escanea en tu contra',
  scannedDetail: 'Están intentando conocer tus acciones y defensas. Un Velo reduce lo que su sonda puede revelar.',
  scannedAction: 'Ver el registro\nLa flota de',

  windowTitle: "{{name}} está ausente",
  windowDetailUnknownJustNow: 'Visto hace un momento. No sabes cuando vuelve.',
  windowDetailUnknown: 'Visto hace {{age}}. No sabes cuando vuelve.',
  windowDetailEta:
    'De regreso aproximadamente {{duration}}. Su planeta guarda todo lo que dejaron atrás.',
  windowAction: 'Abrir la ventana',

  storageFullTitle: '{{amount}} no se puede recopilar',
  storageFullDetail:
    'Tu almacén está llena, por lo que las obras no tienen dónde vaciar. Gasta algo y reclámalo.',
  storageFullAction: 'Gastarlo',

  /** The card that carries the top directive. */
  kindThreat: 'Amenaza',
  kindOpportunity: 'Oportunidad',

  /** The fold. One word each way: the card is small enough that a label is the control. */
  hide: 'Ocultar',
  show: 'Mostrar',
} as const;

/** The seven kinds of news, turned into the sentences a player reads. */
export const notifications = {
  arenaShipReady: "Tu nave de comandante está lista. Abre el hangar.",
  newcomerHourEnding: "Hora fundacional: quedan {{time}} de producción quíntuple. Empieza ya tu próxima construcción.",
  newcomerHourEnded: "La Hora fundacional ha terminado.",
  newcomerHourSummary_one: "Hora fundacional terminada: tus fábricas produjeron {{alloy}} de aleación y {{crystal}} de cristal, y terminó {{count}} construcción. Ahora vuelven a su ritmo.",
  newcomerHourSummary_other: "Hora fundacional terminada: tus fábricas produjeron {{alloy}} de aleación y {{crystal}} de cristal, y terminaron {{count}} construcciones. Ahora vuelven a su ritmo.",
  arenaRepairReady: "La reparación de tu nave de comandante ha terminado. Abre el hangar.",
  arenaServiceReady: "El mantenimiento de tu nave de comandante ha terminado. Abre el hangar.",
  arenaTeamShare: "Tu parte del equipo está lista: {{loot}}. Recógela en el hangar.",
  arenaTeamShareReady: "Tu parte del equipo está lista. Recógela en el hangar.",
  arenaSortieTowed: "Se cortó tu conexión; tu nave de comandante fue remolcada fuera del Yarık.",
  arenaSortieDead: "Tu nave de comandante fue derribada en el Yarık y está en reparación.",
  arenaSortieClosed: "El Yarık se cerró con tu nave de comandante dentro; se rompió y está en reparación.",
  arenaSortieLoot: "Perdido de la bodega: {{loot}}.",

  incomingFallback: 'Flota entrante.',
  incomingLanded: 'aterrizó',
  incomingEta: 'ETA {{minutes}} min',
  incomingLandsIn: 'aterriza en {{duration}}',
  incomingHead: 'Flota entrante · {{clock}}',
  strategicIncomingHead: 'Arma estratégica entrante · {{clock}}',
  incomingEstimate: 'est. {{count}} naves',
  incomingFrom: 'de {{origin}}',
  incomingAdmiral: 'con nave de comandante: {{ship}} {{level}}',
  /** Which of the reader's own worlds is under the crosshair. Never a radar product. */
  incomingAt: 'dirigido a {{world}}',
  commanderAt: '{{username}} en {{planet}}',
  unknownCommander: 'alguien',
  raidedBy: 'Asaltante: {{origin}} ·',
  composition: '{{count}} {{hull}}',
  join: ' · ',

  raidedFallback: 'Fuiste asaltado.',
  repelledHead: 'Incursión repelida · {{cost}}',
  repelledLost: '{{count}} perdió la tenencia',
  repelledTheirs: '{{count}} suyos destruidos',
  raided: 'Asaltado · {{detail}}',
  raidedWorks: 'producción reducida durante {{time}}',
  raidedTaken: '−{{amount}} tomado',
  raidedLost_one: '{{count}} unidad perdida',
  raidedLost_other: '{{count}} unidades perdidas',
  dockedClause_one: "{{count}} nave a la Estación de Reparación",
  dockedClause_other: "{{count}} naves a la Estación de Reparación",
  patchedClause_one: "{{count}} reparada gratis",
  patchedClause_other: "{{count}} reparadas gratis",
  damagedClause_one: "{{count}} vuelve dañada",
  damagedClause_other: "{{count}} vuelven dañadas",
  radiationLostAll_one: "La radiación destruyó tu nave {{way}}",
  radiationLostAll_other: "La radiación destruyó las {{count}} naves {{way}}",
  radiationLost_one: "La radiación destruyó {{count}} nave {{way}} · {{left}} en vuelo",
  radiationLost_other: "La radiación destruyó {{count}} naves {{way}} · {{left}} en vuelo",
  radiationWay: "en el camino",
  radiationWayTo: "camino de {{name}}",
  raidedNothing: 'Allanado · no consiguieron nada',
  /** Taktik geri çekilme, defensor: las naves despegaron, o el depósito no alcanzó. */
  raidedEscaped_one: '{{count}} nave despegó',
  raidedEscaped_other: '{{count}} naves despegaron',
  raidedStranded_one: 'el depósito no alcanzó para {{count}} nave',
  raidedStranded_other: 'el depósito no alcanzó para {{count}} naves',
  /** Taktik geri çekilme, atacante: la línea se vació — nada sobre lo que tenía. */
  raidTargetFled: 'sus naves despegaron',

  raidResultFallback: 'Tu incursión resuelta.',
  raidWiped: '{{target}} retenido · tu flota fue destruida · {{count}} naves perdidos',
  raidResult: '{{grade}} en {{target}} · {{detail}} · {{count}} naves perdidos',
  raidNothing: 'no se ha tomado nada',
  spoilAlloy: '+{{amount}} aleación',
  spoilCrystal: '+{{amount}} cristal',
  spoilDeuterium: '+{{amount}} Deuterio',
  /** What a raid's Garbage Collectors lifted off the wreck — never counted as loot. D200. */
  spoilSalvage: '+{{amount}} recuperación',

  fleetFallback: 'Tu flota está en casa.',
  fleetHomeLooted: 'Inicio de la flota{{where}} · {{count}} naves · +{{amount}} saqueados',
  fleetHomeEmpty: 'Inicio de la flota{{where}} · {{count}} naves · con las manos vacías',
  rocketHomeLooted: 'Cohete de carga en casa{{where}} · +{{amount}} saqueados',
  rocketHomeEmpty: 'Cohete de carga en casa{{where}} · sin naves y con las manos vacías',
  fleetHomeRecalled: 'Flota en casa{{where}} · {{count}} naves · retirada antes de atacar',
  /** Nothing looted, but the collectors' salvage follows it — so not "empty-handed". */
  fleetHomeBare: 'Inicio flota{{where}} · {{count}} naves',
  /**
   * THE MERCHANT'S OWN HOMECOMING. D166.
   *
   * A swap is not a raid, so it never borrows the plunder wording — and a
   * convoy that bought nothing is a different fact from a fleet that found
   * nothing, which is why the empty case has its own line.
   */
  tradeHome: 'Convoy a casa · {{count}} naves · comprado {{landed}}',
  tradeHomeEmpty: 'Convoy a casa · {{count}} naves · nada comprado',
  /**
   * THE PIRATE LANE HAS ITS OWN HOMECOMING AND ITS OWN EMPTY TRIP. D177.
   *
   * A pirate is not a commander: there is no world to come back FROM by name
   * and no ledger that moved, so these never borrow the raid's wording. And a
   * flight that arrived at nothing is a different fact from one that fought and
   * lost — it names what was gone and how many craft are turning back, and never
   * who got there first.
   */
  targetGonePirate: 'El pirata {{callsign}} ya fue destruido · Los naves {{count}} regresan',
  targetGoneAsteroid: 'La roca fue arrancada antes de que llegaras · {{count}} perforaciones dando vuelta atrás',
  targetGoneDebris: 'El campo del naufragio ya fue limpiado · {{count}} simulacros regresando',
  pirateHome: 'Regreso de los piratas · {{count}} naves · +{{amount}} saqueado',
  pirateHomeEmpty: 'Regreso de los piratas · {{count}} naves · con las bodegas vacías',
  pirateHomeRecalled: "Regreso de los piratas · {{count}} naves · retirada antes del combate",
  pirateHomeBare: 'Regreso de los piratas · {{count}} naves',
  pirateHomeTowed_looted: 'Regreso de los piratas · {{count}} naves · +{{amount}} saqueado · {{hull}} capturado',
  pirateHomeTowed_empty: 'Regreso de los piratas · {{count}} naves · {{hull}} capturados',
  fleetFrom: ' de {{origin}}',
  probeLost: 'Su sonda se perdió · ese vuelo no se pudo completar',
  recalled: '{{count}} nave regresada · ese vuelo no pudo completarse',
  miningRecalledHome: '{{count}} Inicio de prospectores · recuperación completa',
  transferReturningCapacity: 'Transferencia regresando de {{target}} · capacidad de destino completada en vuelo',
  transferReturningOwnership: 'Transferencia regresando de {{target}} · el mundo cambió de manos en vuelo',

  salvageWord: 'Salvamento',
  oreWord: 'Mineral',
  haulWasted: '{{what}} inicio · sin capacidad disponible · {{amount}} descartado',
  haulNothing: '{{what}} corre a casa · no queda nada que llevar',
  haulPartly: '{{what}} inicio · {{landed}} · {{amount}} perdido, funciona completo',
  haul: '{{what}} inicio · {{landed}}',

  scanDetected: 'Escaneo detectado. Alguien está recopilando información sobre tu mundo.',
  scanShotDown: "Tu batería antisondas derribó una sonda sobre {{world}} ({{count}} en total). Alguien te está midiendo.",

  probeFallback: 'Hay una sonda en casa. Su informe es legible.',
  probeHome: 'Inicio de la sonda · {{target}} es legible{{caught}}',
  probeCaught: '· lo pillaron',
  probeShotDown: "Sonda derribada sobre {{target}} · allí hay una batería antisondas",

  unlock: '{{title}} — {{body}}',
  deathStarFallback: 'Tu ataque a la Estrella de la Muerte resuelto.',
  deathStar: {
    FIRST_STRIKE: 'Impacto EMP · Égida agotada; defensas terrestres desactivadas durante 1 hora',
    CAPTURED: 'Impacto de la Estrella de la Muerte · colonia capturada',
    INEFFECTIVE: 'Impacto de la Estrella de la Muerte · sin efecto',
    MOON_CRACKED: 'Impacto de la Estrella de la Muerte · luna agrietada; su puerta y su escaneo cerrados 3 horas',
    MOON_DESTROYED: 'Impacto de la Estrella de la Muerte · la luna se hizo pedazos',
  },
  colonyCaptured: 'Colonia asegurada · la protección de ocupación está activa',
  colonyAbandoned: "Has abandonado {{planet}} · la colonia ahora es neutral",
  colonyAbandonedUnnamed: "Has abandonado una colonia · ahora es neutral",
  colonyLost: "{{planet}} se separó y quedó neutral",
  colonyLostUnnamed: "Una colonia se separó y quedó neutral",
  colonyLostShips_one: "se perdió {{count}} nave estacionada allí",
  colonyLostShips_other: "se perdieron {{count}} naves estacionadas allí",
  deathStarColony: "Impacto EMP · lealtad de la colonia {{before}} % → {{after}} %",
  deathStarSeceded: "Impacto EMP · la colonia se separó y quedó neutral",
  colonyFault: '{{planet}} · {{fault}}',
  colonyLoyalty: "{{planet}} se está deslizando - {{count}} cosas rotas y declara independencia en {{time}}. La flota que hay en ella se va también.",
  settlementLost: 'Se perdió la carrera por llegar a un acuerdo · los mensajeros y la carga están regresando',
  interceptedDefended: 'Tu red destruyó una unidad de la Estrella de la Muerte {{range}}.',
  interceptedLost: 'Tu Estrella de la Muerte fue destruida {{range}} unidades antes de su objetivo.',
  interceptedFallback: 'Una Estrella de la Muerte fue destruida en vuelo.',
  asteroidShowerStarted: 'Ha comenzado una lluvia de asteroides en la galaxia.',
  asteroidShowerEnded: 'La lluvia de asteroides ha terminado · la generación de asteroides ha vuelto a la normalidad.',
  tradeShipStarted: 'Una nave comercial está en la galaxia · {{alloy}} aleación = 1 deuterio.',
  tradeShipEnded: 'La nave comercial ha abandonado la galaxia.',
  intergalacticConvoyStarted: 'El Convoy Intergaláctico está cruzando la galaxia.',
  intergalacticConvoyEnded: 'El Convoy Intergaláctico ha partido.',
  intergalacticConvoyResult: 'Ataque de convoy resuelta · {{resources}} · premio: {{ships}} · regresando ahora.',
  intergalacticConvoyHome: 'Convoy ataca a casa · {{resources}} · premio: {{ships}}.',
  intergalacticConvoyNoResources: 'sin recursos',
  intergalacticConvoyNoShip: 'sin nave',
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
  now: 'ahora',
  live: 'en vivo',
  ago: 'Hace {{duration}}',
  imminent: 'en cualquier momento',
  todayAt: 'Hoy {{time}}',
  yesterdayAt: 'Ayer {{time}}',
  hoursMinutes: '{{h}}h {{m}}m',
  hours: '{{h}}h',
  minutesSeconds: '{{m}}m {{s}}s',
  hoursMinutesSeconds: '{{h}}h {{m}}m {{s}}s',
  seconds: '{{s}}s',
  daysHours: '{{d}}d {{h}}h',
  minutes: '{{m}}m',
  /** Which BCP-47 locale groups thousands and formats decimals. */
  numberLocale: 'es-ES',
  thousands: '{{value}}K',
  millions: '{{value}}M',
  percent: '{{value}}%',
  times: '{{value}}×',
  rangeJoin: '–',
  plus: '+',
  minus: '−',
} as const;
