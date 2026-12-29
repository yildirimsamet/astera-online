/**
 * ADI OLAN ŞEYLER VE OYUNUN ONLAR HAKKINDA KURDUĞU CÜMLELER.
 *
 * GEMİ ADLARI ÇEVRİLMEDİ, TÜRKÇE KARŞILIĞI KONULDU. Bunlar özel isim gibi durur
 * ama aslında sınıf adıdır: "Dart" bir oyuncuya ucuz, hızlı ve sürü hâlinde
 * demektir. Türkçe okuyan biri bunu "Dart"tan çıkaramaz, "Ok"dan çıkarır.
 * Seçimler sözlük karşılığı değil, Türkçede aynı askerî tınıyı veren adlar:
 *
 *   Dart → Ok · Lance → Mızrak · Bulwark → Sur · Courier → Kurye
 *   Bastion → Tabya · Thorn → Kirpi · Prospector → Kazıcı
 *
 * "Tabya" ve "Kurye" gerçek Türkçe askerî ve denizcilik terimleri; oyuncunun
 * kulağına yabancı gelmezler.
 *
 * UYDULARIN ADI, YAPTIKLARI İŞTEN GELİR — SÖZLÜKTEN DEĞİL. İlk turda hepsi
 * İngilizce adın birebir karşılığıydı ve beşi de kulağa saçma geliyordu: bir
 * muhabere rölesine "Röle", yörüngedeki bir üretim çarpanına "Dökümhane", maden
 * kulesine "Vinç", seyir işaretçisine "Fener". Doğru kelimelerdi ve yanlış
 * adlardı; hiçbiri oyuncuya o uydunun ne işe yaradığını söylemiyordu.
 *
 *   Uplink  → Anten    Teleskopla Radarın bağlandığı yer; ikisinin yanında durur
 *   Foundry → Körük    Körük ocağı harlar: üretim çarpanının tam karşılığı
 *   Derrick → Matkap   Delme işini iyileştirir, ve kelimeyi herkes bilir
 *   Beacon  → Kılavuz  Filoyu hızlandıran rehber; "fener"in yükü yok
 *   Thorn   → Kirpi    Ucuz, dikenli, savunmacı — Türkçe zırhlıyı zaten böyle adlandırır
 *
 * ROL CÜMLELERİNİN KURALI. Her biri iki şey söyler: bu ne kazandırır, ve neyi
 * kazandırmaz. İkinci yarı olmadan dört seçenek de "işine yarar" demiş olur ve
 * seçim seçim olmaktan çıkar. Cümleler tam kurulur; İngilizcedeki tireli kesik
 * yapı Türkçeye taşınmaz.
 */

export const vocabulary = {
  building: {
    CORE: {
      name: 'Noyau de commande',
      tag: 'Relève le plafond',
      role: "Fixe la limite de niveau des structures, sauf le Hangar. Sur la capitale, ouvre des places de colonie aux niveaux 9, 13 et 16.",
      detail: "Fixe la limite de niveau des structures de ce monde, sauf le Hangar, qui a sa propre limite. Certains niveaux ajoutent des rampes de vol, des places orbitales et de la capacité de défense au sol. Accélère l’installation des instruments et des satellites, sauf la Liaison montante. Le temps d’amélioration d’un bâtiment dépend de son type et de son niveau. Le noyau de la capitale détermine le temps de recherche et certaines conditions. Les niveaux 9, 13 et 16 de la capitale ouvrent les trois places de colonie.",
    },
    REFINERY: {
      name: 'Raffinerie d\'alliages',
      tag: 'Produit de l’alliage',
      role: 'Alliage par heure et stockage d\'alliage',
      detail: 'Chaque niveau augmente les revenus de l\'alliage passif et le montant pouvant être stocké. L\'alliage finance la plupart des constructions et des coques, ce qui réduit de nombreuses attentes futures.',
    },
    EXTRACTOR: {
      name: 'Extracteur de cristaux',
      tag: 'Produit du cristal',
      role: 'Cristal par heure et stockage de cristaux',
      detail: 'Chaque niveau augmente les revenus et le stockage de cristal. Le cristal est la ressource la plus rare pour les équipements, les instruments et les recherches avancées.',
    },
    VAULT: {
      name: 'Magasin',
      tag: 'Agrandit le magasin',
      role: 'Étend le stockage des ressources et laisse une marge de 10 % pour les prochaines mises à niveau correspondantes du producteur d\'alliages et de cristaux. Les 10 % les plus pauvres, plafonnés à 8 heures de production, sont à l’abri des raids.',
      detail: 'Le magasin grandit d’abord grâce à son échelle d’heures de production créée. À des niveaux élevés, si cet étage est trop petit, le magasin L s\'agrandit pour contenir 110 % du coût de l\'alliage de la raffinerie d\'alliage L → L + 1 et du coût du cristal de l\'extracteur de cristal L → L + 1 ; la fenêtre horaire qui en résulte s\'applique également au Deutérium. Un raid ne peut pas atteindre le moindre des 10 % inférieurs du magasin ou 8 heures de production de cette ressource. Le magasin ne combat ni ne réduit les dégâts reçus.',
    },
    SHIPYARD: {
      name: 'Chantier spatial',
      tag: 'Ouvre des vaisseaux',
      role: 'Déverrouille les coques · accélère la construction des navires et de la défense au sol · définit la précision et la furtivité des sondes',
      detail: 'Les niveaux supérieurs ouvrent de nouvelles classes de coque et terminent les navires et les défenses au sol plus rapidement. Ils affinent également les lectures de vos sondes et rendent vos propres sondes plus difficiles à attraper. Les niveaux de chantier naval n’ajoutent aucun emplacement de file d’attente.',
    },
    HANGAR: {
      name: 'Hangar',
      tag: 'Place pour la flotte',
      role: 'Espace de flotte sur ce monde · s\'améliore à tout niveau du Noyau de commandement',
      detail: 'Chaque navire occupe de l\'espace dans le hangar selon sa taille, y compris les navires loin de chez eux ; les défenses terrestres non. Un hangar plein ne construit et ne reçoit plus de navires, mais ne perd rien de ce qu\'il contient déjà. Chaque échelon coûte un tiers de la flotte à laquelle il fait de la place ; les échelons supérieurs coûtent donc plus qu\'un monde sans Magasin amélioré ne peut contenir d\'un coup.',
    },
    DEUTERIUM_PLANT: {
      name: 'Raffinerie de deutérium',
      tag: 'Fabrique du Deutérium',
      role: 'Deutérium par heure et stockage du combustible · son plafond est fixé par synthèse de deutérium',
      detail: 'Chaque niveau augmente la production passive de deutérium et la quantité pouvant être stockée. Lancements de flottes de carburants au deutérium ; recherchez le prochain échelon de synthèse de deutérium lorsque la raffinerie atteint son plafond de niveau.',
    },
  },

  instrument: {
    TELESCOPE: {
      name: 'Télescope',
      tag: 'Voit les mouvements',
      role:
        'Identifie le mouvement à sa portée ; les emplacements de montre deviennent 1, 2, 3 et 4 en L1, L3, L5 et L7. Silencieux.',
      roleNone:
        'Identifie les mouvements distants et vous permet d\'observer silencieusement un monde choisi pour savoir si sa flotte est chez elle. Nécessite une liaison montante en orbite.',
      roleOwned:
        'Étend la zone où les engins en mouvement sont identifiés et fournit des emplacements de surveillance silencieux. Cela donne de l\'intelligence, pas de protection.',
      detail: 'Plus de niveaux étendent la vue par contact mobile et révèlent les astéroïdes qui passent lorsqu\'ils entrent dans cette zone ; un rocher révélé reste connu jusqu\'à ce qu\'il disparaisse. L1, L3, L5 et L7 offrent un, deux, trois et quatre emplacements de montre silencieuse. Un télescope ne vous avertit jamais qu\'une flotte vous vise.',
    },
    RADAR: {
      name: 'Radar',
      tag: 'Repère ce qui arrive',
      role:
        'Détecte les mouvements à l\'intérieur de son cercle, améliore la détection des sondes et marque les menaces visant ce monde avec une heure d\'arrivée.',
      roleNone:
        'Nécessite une liaison montante en orbite. Sans radar, les flottes entrantes ne donnent aucun avertissement d\'arrivée et la plupart des sondes passent inaperçues.',
      roleOwned:
        'Détecte les mouvements à l\'intérieur de son cercle sans ETA et marque les menaces visant ce monde avec une heure d\'arrivée. L2 ajoute le roulement, L4 la taille brute et L5 le monde d\'origine et la flotte complète.',
      detail: "Le Radar détecte les flottes entrantes et améliore la détection des sondes. Le niveau 1 indique l’arrivée. Le niveau 2 ajoute la direction ; le niveau 4 estime la puissance. Le niveau 5 révèle l’origine et les vaisseaux. Les niveaux augmentent aussi la portée.",
    },
    AEGIS: {
      name: 'Aegis',
      tag: 'Bouclier planétaire',
      role: 'Un bouclier planétaire qui subit des dégâts avant les unités et régénère 35% de son maximum chaque heure.',
      roleNone:
        'Absorbe les dégâts du raid avant les navires et les canons au sol, puis se régénère sans ressources. Il ne fournit aucune intelligence.',
      roleOwned:
        'Absorbe les dégâts du raid avant les navires et les canons au sol et régénère 35 % de son maximum chaque heure. Il ne fournit aucune intelligence.',
      detail: "Chaque niveau augmente les PV maximaux du bouclier. Aegis actif absorbe les dégâts de combat avant les vaisseaux et les défenses terrestres. Chaque niveau actif réduit aussi de 1 PV/min les dégâts de radiation des vaisseaux sur cette planète. À zéro PV, la protection contre la radiation cesse. Après un épuisement au combat, la recharge commence après 15 minutes ; un EMP peut la retarder davantage. La recharge ne coûte aucune ressource. Sans unités aptes au combat, Aegis ne peut pas défendre seul la planète. Il ne fournit aucun renseignement.",
    },
    VEIL: {
      name: 'Voile',
      tag: 'Cache aux télescopes',
      role: 'Dégrade ce que n\'importe quel télescope peut lire sur vous.',
      roleNone:
        'Peut rendre le statut de votre flotte illisible pour un télescope adverse. Il cache des informations mais n\'invente pas de fausses lectures ni n\'arrête les sondes.',
      roleOwned:
        'Peut rendre le statut de votre flotte illisible pour un télescope adverse. Il cache des informations mais n\'invente pas de fausses lectures ni n\'arrête les sondes.',
      detail: 'Un voile plus fort annule les lectures plus fortes du télescope et réduit la précision de la sonde du chantier naval. Cela cache votre état ; il n\'invente pas de fausses données et ne bloque pas une sonde entrante.',
    },
  },

  satellite: {
    UPLINK: {
      name: 'Liaison montante',
      tag: 'Ouvre télescope, radar',
      role:
        'Nécessaire pour installer un télescope ou un radar sur ce monde. Il utilise un emplacement orbital et n\'offre aucun bonus de production ou de défense.',
      blurb:
        'Un relais de communication qui déverrouille le télescope et le radar. Il n\'étend pas la vue par lui-même.',
      detail: 'Installez-le une fois pour rendre la construction de télescopes et de radars disponible sur ce monde. Il utilise un emplacement orbital et n’a jamais besoin de niveaux propres.',
    },
    FOUNDRY: {
      name: 'Fonderie',
      tag: 'Plus de production',
      role:
        'Augmente la production mondiale d’alliages passifs, de cristaux et de deutérium de 6 %.',
      blurb:
        'Prend en charge la production depuis l\'orbite, augmentant les trois flux de ressources horaires ainsi que les travaux et les capacités de stockage qui en découlent.',
      detail: 'La Fonderie applique un multiplicateur de 1,06 à la production passive d\'alliages, de cristaux et de deutérium sur ce monde. Les limites de Travaux et de stockage dérivées de ces tarifs augmentent avec cela ; le montant protégé contre les raids du magasin ne le fait pas. Cela n’affecte pas les cales minières ni les marchandises de raid.',
    },
    DERRICK: {
      name: 'Derrick',
      tag: 'Renforce les mineurs',
      role:
        'Donne à chaque prospecteur possédé par ce monde une capacité de charge de 2 × et une vitesse de déplacement de 1,5 ×.',
      blurb:
        'Prend en charge les vaisseaux miniers de ce monde depuis l’orbite. Des prises plus grandes augmentent à chaque trajet, tandis qu\'un voyage plus rapide améliore leurs chances d\'atteindre un astéroïde contesté à temps.',
      detail: 'Il multiplie la capacité de charge du Prospector par 2× et sa vitesse par 1,5×. La recherche Prospector Holds multiplie à nouveau la prise améliorée. Le Derrick change uniquement de vaisseau minier ; la cargaison de raid n’est pas affectée.',
    },
    BEACON: {
      name: 'Balise',
      tag: 'Flottes plus rapides',
      role:
        'Permet aux flottes de raid, de transfert, de commerce et d\'aide aux clans lancées ici de voyager 1,2 fois plus vite sur les deux jambes.',
      blurb:
        'Une marque de navigation pour les flottes de raid, de transfert, de commerce et d\'aide aux clans. Des vols plus courts signifient une fenêtre plus courte avec votre défense loin de chez vous.',
      detail: 'Son multiplicateur de vitesse de 1,2 s\'applique aux flottes de raid, de transfert, de commerce et d\'aide aux clans aller et retour lancées ici. Cela n\'affecte pas les flottes des colonies ou les prospecteurs, et cela ne change aucun coût d\'attaque, de blindage, de fret ou de carburant.',
    },
  },

  /** Muharebeyi belirleyen üç rol, artı avı olan dördüncü. */
  combatClass: {
    SKIRMISHER: { name: 'Tirailleur', tag: 'Fort contre rempart ; faible contre Lance' },
    BULWARK: { name: 'Rempart', tag: 'Fort contre Lance ; faible contre tirailleur' },
    LANCE: { name: 'Lance', tag: 'Fort contre tirailleur ; faible contre rempart' },
    SUPPORT: { name: 'Soutien', tag: 'Sans armes; couvert pendant que les navires de guerre sont en vie' },
    PHYSICAL: { name: "Physique", tag: "Aucun bonus de classe ; la position et la portée décident" },
  },

  hull: {
    DART: {
      name: 'Dard',
      tag: 'Raid de vitesse fragile',
      role: "Le vaisseau de combat de départ le plus rapide. Sa coque est peu résistante.",
      pitch: "Sa vitesse élevée réduit le temps passé loin de la planète. Sa faible résistance augmente le risque de perdre le vaisseau.",
      detail: "Un vaisseau de combat de classe Tirailleur à faible coût. Il est avantagé contre la classe Rempart et désavantagé contre la classe Lance. Sa vitesse convient aux raids courts. Vérifie les classes de défense avant l’envoi : sa coque est peu résistante.",
    },
    PIKE: {
      name: 'Brochet',
      tag: 'Coque de lance d\'entrée',
      role: 'Au prix du Dart, il attaque plus fort et a moins de coque, avec un avantage de classe contre les tirailleurs.',
      pitch: 'L\'attaque dépasse la force de la coque : une salve d\'ouverture plus dure achète un navire plus fragile.',
      detail: 'Pike est une lance d\'entrée de gamme qui chasse les tirailleurs tels que Dart et Thorn. Au prix du Dart, il achète plus d’attaque et moins de coque, et vole plus lentement. Les coques de rempart et les bastions le contrent, donc une flotte entièrement composée de brochets a une réponse claire et efficace.',
    },
    RAMPART: {
      name: 'Rempart',
      tag: 'Forteresse d\'entrée',
      role: 'Au prix du Gardien, il achète plus de durabilité, mais attaque moins et ralentit davantage la flotte.',
      pitch: 'Absorbe efficacement le feu de la Lance ; vulnérables aux essaims de tirailleurs.',
      detail: 'Une coque de ligne lente de classe Bulwark. Cela permet d\'acheter la survie plutôt que l\'attaque et est préférable lorsque le temps de trajet compte moins que le maintien de la formation.',
    },
    WARDEN: {
      name: 'Directeur',
      tag: 'Escorte mobile',
      role: 'Au prix de Rampart, il attaque plus fort et vole plus vite, mais a moins de coque.',
      pitch: 'Échange une partie de la durabilité de la forteresse contre un rythme d\'attaque et de flotte mixte.',
      detail: 'Warden est une escorte mobile de Bulwark avec le même prix en ressources que Rampart. Son attaque brute et sa vitesse sont plus élevées et la résistance de sa coque est inférieure. Rempart convient à un mur statique ; Warden convient à une flotte mixte qui a besoin de tempo.',
    },
    COURIER: {
      name: 'Courrier',
      tag: 'Transport léger et rapide',
      role: 'Coque de chargement d\'entrée ; rapide, légèrement protégé et non armé.',
      pitch: 'Suit le rythme des flottes de forteresses et de lances, mais ralentit les formations de tirailleurs les plus rapides.',
      detail: 'Une coque de support pour le butin, les transferts et le règlement. Il n\'inflige aucun dégât et n\'est protégé que pendant la survie des escortes de combat.',
    },
    VIPER: {
      name: 'Vipère',
      tag: 'Raider efficace',
      role: 'Vitesse de niveau deux et meilleure survie que Dart.',
      pitch: "Plus d’attaque et de résistance que la Flèche, à la même vitesse de base.",
      detail: 'Un tirailleur de niveau deux sans recherche. Le Dart reste moins cher, alors que les deux coques partagent la même vitesse brute. Viper transforme son engagement plus important en plus d\'attaque, de coque, de fret et en une meilleure efficacité de combat à coût égal.',
    },
    TALON: {
      name: 'Talon',
      tag: 'Attaquant lourd',
      role: 'Au prix du Viper, il attaque beaucoup plus fort, a moins de coque, vole plus lentement et contrecarre les tirailleurs.',
      pitch: 'L\'attaque dépasse la force de la coque ; un navire plus fragile équilibre ses dégâts plus élevés.',
      detail: 'Une coque de dégâts de classe Lance pour les chantiers développés. Les pions Rempart comptent toujours plus que leur avantage de rang.',
    },
    STRONGHOLD: {
      name: 'Bastion',
      tag: 'Coque lourde',
      role: 'Au prix de Sentinel, il a la plus grande durabilité de niveau deux, mais moins d’attaque et de vitesse.',
      pitch: 'Construit un mur lorsque la survie compte plus que l\'heure d\'arrivée.',
      detail: 'Un rempart au profil de forteresse. Sa coque haute ancre les flottes, tandis que les tirailleurs et leur longue exposition restent des coûts évidents.',
    },
    SENTINEL: {
      name: 'Sentinelle',
      tag: 'Escorte de niveau deux',
      role: 'Au prix de Stronghold, il attaque plus fort et vole plus vite, mais a moins de coque.',
      pitch: 'Échange la durabilité de la forteresse contre le rythme de l\'attaque et de la flotte.',
      detail: 'Une escorte de rempart mobile qui protège les transports sans forcer le profil de voyage de la forteresse.',
    },
    WAYFARER: {
      name: 'Voyageur',
      tag: 'Transport équilibré',
      role: 'Plus de capacité que le Courrier ; plus lent mais toujours flexible.',
      pitch: 'Le choix intermédiaire entre le Courrier rapide et l’Atlas haute capacité.',
      detail: 'Un transport de soutien de niveau deux pour les raids et transferts plus importants. Elle reste désarmée et dépend des escortes de combat.',
    },
    TEMPEST: {
      name: 'Tempête',
      tag: 'Raider de vitesse avancé',
      role: 'Tirailleur de niveau trois, sécurisé par la recherche ; partage la vitesse de combat brute la plus rapide avec Dart, Viper et Corsair.',
      pitch: 'Vitesse de fin de partie avec une efficacité améliorée, toujours pas un vaisseau de ligne.',
      detail: 'Un raider avancé débloqué par Engineering et Ship Power. Il conserve un profil fragile, de sorte que les murs et les comptoirs des niveaux inférieurs restent pertinents.',
    },
    BALLISTA: {
      name: 'Baliste',
      tag: 'Attaquant avancé',
      role: 'Au prix de Tempest, il attaque beaucoup plus fort, a moins de coque et vole plus lentement qu\'une Lance de niveau trois.',
      pitch: 'L\'attaque dépasse la force de la coque, mais des dégâts élevés ne la sauveront pas du mur droit du rempart.',
      detail: 'Une coque d\'attaque de niveau trois nécessitant de l\'ingénierie et de la puissance du navire. Il récompense une cible informée, et non une production aveugle mono-flotte.',
    },
    LEVIATHAN: {
      name: 'Leviathan',
      tag: 'Forteresse avancée',
      role: 'Au prix du Prétorien, il achète plus de coque, mais moins d\'attaque et de vitesse pour un mur de niveau trois.',
      pitch: 'Un mur de fin de partie qui fait de chaque vol un engagement à long terme.',
      detail: 'Une forteresse de niveau trois débloquée grâce à l\'ingénierie et à l\'armure du navire. Les tirailleurs restent son contre-attaque efficace.',
    },
    PRAETORIAN: {
      name: 'Prétorien',
      tag: 'Escorte avancée',
      role: 'Au prix du Léviathan, il attaque plus fort et vole plus vite, mais a moins de coque.',
      pitch: 'Échange une partie de la durabilité de la forteresse contre un rythme d\'attaque et de flotte mixte.',
      detail: 'Une escorte de rempart de niveau trois nécessitant une ingénierie et un blindage de navire. Il protège la cargaison sans devenir le choix le plus lent possible.',
    },
    ATLAS: {
      name: 'Atlas',
      tag: 'Transport lourd de troisième niveau',
      role: 'La plus grande cale de niveau trois ; lent, volumineux et axé sur la recherche.',
      pitch: "Transporte de grandes quantités de ressources. Il est désarmé ; accompagne-le de vaisseaux de combat pendant un raid.",
      detail: 'Un transport de soutien de niveau trois débloqué par l\'ingénierie et la propulsion. Il n\'inflige aucun dégât et rend la planification de l\'escorte essentielle.',
    },
    NULLIFIER: {
      name: 'Annulateur',
      tag: 'Brise les boucliers actifs',
      role: 'Un spécialiste de la Lance axé sur l\'attaque : l\'attaque dépasse la force de la coque, avec cinq fois son effet normal contre un bouclier actif.',
      pitch: 'Écrase une égide sans transformer les dégâts supplémentaires en unités tuées. Faible lorsqu\'aucun bouclier n\'est debout.',
      detail: 'Sa charge spécialisée inflige cinq fois l\'effet normal à une égide active. Une fois le bouclier tombé, ce bonus ne se répercute pas sur les navires ou les canons, donc les cibles non protégées gaspillent sa prime.',
    },
    /** D200. `{{salvage}}` `SALVAGE.perCollector`'dır; `names.ts` doldurur. */
    GARBAGE_COLLECTOR: {
      name: 'Éboueur',
      tag: 'Remonte {{salvage}} de l\'épave',
      role: 'Coque de soutien spéciale : ne tire rien et récupère l\'épave après la bataille dans laquelle elle a volé.',
      pitch: 'Vole derrière la ligne comme un moyen de transport et prend les derniers tirs. Gardez les navires de guerre à côté de lui : une fois qu’ils tombent, il devient une proie.',
      detail: 'Lorsque la bataille se termine, chaque collectionneur encore en vie soulève le {{salvage}} de l\'épave – dans le mélange d\'alliage, de cristal et de deutérium de l\'épave – avant que le reste ne dérive comme un champ public. Le transport atterrit en stock avec la flotte. Il n\'ajoute rien à la cale, ne peut pas voler sans navire de guerre, ne peut pas être envoyé sur un champ d\'épaves ou un astéroïde, et ne récupère rien en se défendant.',
    },
    CATACLYSM: {
      name: 'Cataclysme',
      tag: 'L\'attaquant de la capitale',
      role: 'Au prix du Corsair, il attaque beaucoup plus fort, a moins de coque et vole plus lentement qu\'une Lance de rang quatre.',
      pitch: 'L\'attaque dépasse la force de la coque ; un navire plus fragile et des compteurs de classe équilibrent sa dure salve.',
      detail: 'Une coque de Lance capitale derrière l\'ingénierie, la puissance et l\'armure. Son efficacité est plus élevée, mais la défense de classe Bulwark reste une meilleure réponse que son miroir.',
    },
    CORSAIR: {
      name: 'Corsaire',
      tag: 'Pillard de la capitale',
      role: 'Le seul tirailleur du niveau supérieur – ce qui brise un mur de rempart.',
      pitch: 'Au prix de Cataclysm, il est plus rapide et plus résistant, mais attaque moins et a une emprise plus petite.',
      detail: 'Corsair est le seul tirailleur de niveau quatre et partage la vitesse de combat brute la plus élevée avec Dart, Viper et Tempest. Il a moins d\'attaque brute que Cataclysm mais bénéficie de l\'avantage du Tirailleur contre les murs de la Citadelle ; Les cibles de classe Lance le contrent.',
    },
    CITADEL: {
      name: 'Citadelle',
      tag: 'Forteresse capitale',
      role: 'Au prix du Paladin, il a plus de coque, moins d\'attaque et la vitesse de combat de niveau quatre la plus lente.',
      pitch: 'Le mur le plus solide, payé en coût et en temps d\'exposition.',
      detail: 'Une coque de rempart capitale derrière l\'ingénierie, le blindage et la puissance. Il ancre la défense mais reste vulnérable aux pions Skirmisher.',
    },
    PALADIN: {
      name: 'Paladin',
      tag: 'Escorte capitale',
      role: 'Au prix de Citadel, il attaque plus fort et vole plus vite, mais a moins de coque.',
      pitch: 'Une escorte de niveau quatre qui échange une partie de la durabilité de la forteresse contre le rythme de l\'attaque et de la flotte.',
      detail: 'Le Paladin est de classe Bulwark, il arrête donc les Lances et tombe aux mains des Tirailleurs. Il dépense à la place la prime qu\'une Citadelle paie pour l\'armure sur les armes – la seule option entre les deux extrêmes du niveau quatre.',
    },
    ARGOSY: {
      name: 'Argosy',
      tag: 'Transporteur de capitaux',
      role: 'La cale la plus profonde du jeu, et le plus lent des transports.',
      pitch: "Offre la plus grande capacité de cargaison. Sa faible vitesse peut allonger le trajet de la flotte.",
      detail: 'L\'Argosy est un moyen de transport de niveau quatre. Classe de soutien, elle est donc protégée pendant que les coques de combat sont en vie et sans défense une fois la ligne disparue. L\'allure du marchand est liée à cette coque : la cale la plus lente du catalogue la fixe.',
    },
    BASTION: {
      name: 'Bastion',
      tag: 'Canons lourds au sol',
      role: 'Défense terrestre · ne peut jamais quitter la planète',
      pitch: 'Défense terrestre lourde avec un avantage contre les coques de classe Lance ; vulnérable aux tirailleurs.',
      detail: 'Les bastions ne quittent jamais la planète. Leur classe Bulwark leur donne un avantage contre les coques de classe Lance, tandis que les tirailleurs reçoivent l\'avantage contre eux. Après le combat, 60 % des canons terrestres détruits sont restaurés, arrondis à l\'inférieur.',
    },
    HARPOON: {
      name: 'Harpon', tag: 'Canon terrestre Lance', role: 'Défense au sol · emplacement Lance immobile',
      pitch: 'Perce les formations d’Escarmoucheurs ; vulnérable aux Remparts.',
      detail: 'Les Harpons ne quittent jamais la planète. Leur classe Lance leur donne l’avantage contre les Escarmoucheurs, tandis que les Remparts les contrent. Ils utilisent la capacité au sol ; 60 % des canons détruits sont reconstruits après le combat, arrondi à l’inférieur.',
    },
    THORN: {
      name: 'Épine',
      tag: 'Canons légers au sol',
      role: 'Défense au sol · léger, bon marché et ne quitte jamais',
      pitch: 'Défense au sol à faible coût avec un avantage contre les remparts ; vulnérable aux Lances.',
      detail: 'Les épines ne quittent jamais la planète. Leur classe Skirmisher leur donne un avantage contre les coques de classe Bulwark, tandis que les coques de classe Lance reçoivent l\'avantage contre eux. Ils utilisent la capacité au sol ; 60 % des canons terrestres détruits sont restaurés après le combat, arrondi à l\'inférieur.',
    },
    PROSPECTOR: {
      name: 'Prospecteur',
      tag: 'Mines d\'astéroïdes',
      role: 'Les astéroïdes miniers avec une base de 200 · ne peuvent pas rejoindre une flotte de raid',
      pitch: 'Intercepte un astéroïde en mouvement et renvoie ce qu\'il peut transporter aux Travaux. Il ne peut ni attaquer ni transférer.',
      detail: "Chaque planète peut posséder deux Prospecteurs. La recherche Soutes de Prospecteur au niveau 3 ouvre un troisième emplacement. Un retour chargé se fait à la moitié de la vitesse aller. Le Derrick et la recherche augmentent la capacité ; le Derrick améliore aussi la vitesse. Les Prospecteurs occupent le Hangar mais ne défendent pas la planète.",
    },
    SHIELD: {
      name: "Avant-garde",
      tag: "Tient la ligne de front",
      role: "Le vaisseau de guerre le plus robuste. Un bouclier couvre son avant, et les ennemis proches tirent sur lui.",
      pitch: "Il encaisse les premiers coups pour que les vaisseaux derrière lui puissent tirer. Il vole lentement, et son bouclier ne couvre pas son arrière.",
      detail: "L’Avant-garde coûte deux fois un vaisseau de guerre standard mais n’occupe qu’une place de Hangar. Son blindage atténue les petits impacts. Une impulsion du Perturbateur lui arrache bouclier et blindage.",
    },
    SNIPER: {
      name: "Tireur d’élite",
      tag: "Tir lourd à longue portée",
      role: "Tire un seul coup lourd depuis la plus grande portée sur l’ennemi le plus robuste qu’il peut atteindre.",
      pitch: "Punit les vaisseaux lourds de loin. Si un ennemi s’approche de très près, ses dégâts baissent et il tombe vite.",
      detail: "Le Tireur d’élite garde ses distances et vise l’ennemi qui a le plus de coque et de bouclier. Les vaisseaux rapides peuvent quand même l’approcher. Place une Avant-garde devant lui.",
    },
    ASSASSIN: {
      name: "Assassin",
      tag: "Chasseur caché de l’arrière-garde",
      role: "Reste caché sur le flanc, puis frappe l’arrière-garde ennemie. Son premier coup frappe plus fort.",
      pitch: "Atteint les Tireurs d’élite, Bombardiers et Soigneurs derrière le front. Une fois repéré, il tombe vite.",
      detail: "L’Assassin est révélé quand il attaque ou quand un ennemi s’approche assez pour le voir. Les Avant-gardes et les tourelles Épine le repèrent plus tôt. Il partage avec l’Essaim le trajet le plus rapide des vaisseaux de guerre.",
    },
    SWARM: {
      name: "Essaim",
      tag: "Cinq drones rapides",
      role: "Un Essaim est une meute de cinq drones rapides qui chargent l’ennemi le plus proche.",
      pitch: "Beaucoup de petits coups submergent un vaisseau isolé. Les dégâts de zone touchent plusieurs drones à la fois.",
      detail: "Un Essaim occupe cinq places de Hangar, une par drone. Chaque drone tombe vite ; les Bombardiers et les tourelles Épine les éclaircissent. Les drones perdus comptent comme des dégâts à la meute.",
    },
    BULWARK: {
      name: "Rempart",
      tag: "Mur blindé rapproché",
      role: "Une coque lourde à courte portée dont le blindage fixe amortit les petits tirs et balaye deux cibles.",
      pitch: "Écrase les charges d’Essaims. Vulnérable aux tirs lourds des Tireurs et aux Corrosifs.",
      detail: "Sans barrière frontale, le Rempart porte un blindage fixe qui retire une valeur constante à chaque coup. Les tirs rapides ricochent, mais les tirs lourds le percent.",
    },
    SHREDDER: {
      name: "Corrosif",
      tag: "Soutien anti-blindage",
      role: "Tire une impulsion corrosive à moyenne portée qui dissout temporairement le blindage ennemi en zone.",
      pitch: "Ouvre les lignes blindées au feu des Essaims. Fragile seul et de dégâts directs modestes.",
      detail: "Le Corrosif ne perce pas seul, mais en fondant le blindage du Rempart il rend l’Essaim dévastateur. Garde-le protégé à moyenne portée.",
    },
    BOMBER: {
      name: "Bombardier",
      tag: "Dégâts de zone à distance",
      role: "Lance des obus qui touchent chaque vaisseau proche de l’impact, en visant le groupe ennemi le plus dense.",
      pitch: "Fort contre les flottes serrées, les drones et les tourelles. Faible quand un ennemi s’approche.",
      detail: "Le Bombardier tire lentement depuis loin. Ses obus mettent du temps à arriver, donc les vaisseaux rapides peuvent échapper à l’explosion. Un Vortex peut d’abord regrouper les ennemis.",
    },
    REPAIR: {
      name: "Soigneur",
      tag: "Répare les vaisseaux au combat",
      role: "Restaure la coque et le bouclier des alliés blessés proches. Sa propre arme est faible.",
      pitch: "Garde la ligne de front debout plus longtemps. Dans un long combat, son énergie s’épuise.",
      detail: "Le Soigneur répare l’allié le plus blessé à sa portée. Il reste derrière le front, où les Assassins le chassent.",
    },
    VORTEX: {
      name: "Vortex",
      tag: "Attire et ralentit les ennemis",
      role: "Ouvre un puits de gravité qui attire les ennemis proches vers son centre et les ralentit.",
      pitch: "Regroupe les vaisseaux dispersés pour les Bombardiers et retient les pillards rapides. Ses propres dégâts sont faibles.",
      detail: "Un puits dure quelques secondes. Les tourelles au sol sont ancrées et ne peuvent pas être attirées. Le Vortex tire à distance et tombe vite de près.",
    },
    EMP: {
      name: "Perturbateur",
      tag: "Arrache boucliers et blindage",
      role: "Tire une impulsion d’énergie qui brûle les boucliers, brise le blindage et réduit les armes au silence un instant.",
      pitch: "Ouvre les Avant-gardes et les dômes Aegis au reste de la flotte. Presque inutile contre les vaisseaux sans bouclier ni blindage.",
      detail: "Le Perturbateur vise les vaisseaux à bouclier et blindés. Son impulsion frappe un dôme Aegis plus fort qu’un tir normal. Ses propres dégâts sont faibles.",
    },
    HUNTER: {
      name: "Chasseur",
      tag: "Chasse les vaisseaux légers",
      role: "Un intercepteur rapide qui engage d’abord les vaisseaux ennemis et inflige de lourds dégâts aux coques légères.",
      pitch: "Déchire les Essaims, Tireurs, Assassins et Bombardiers. Faible contre les bâtiments et les barrières.",
      detail: "Le Chasseur cherche les vaisseaux proches avant les bâtiments et frappe les légers bien plus fort. Les escortes lourdes et les dégâts de zone le contrent.",
    },
    GUARDIAN: {
      name: "Gardien",
      tag: "Couvre les alliés de son dôme",
      role: "Une escorte lourde qui reste près des vaisseaux alliés et déploie un dôme protecteur autour d’elle.",
      pitch: "Les Tireurs et les Bombardiers sous son dôme sont à l’abri des tirs venus de l’extérieur. Ses propres dégâts sont faibles.",
      detail: "Le Gardien se place près des alliés les plus visés et déploie son dôme. Le dôme arrête les tirs venus de l’extérieur ; un ennemi qui entre tire librement. Usé, le dôme tombe un moment ; un EMP le coupe aussitôt.",
    },
    LANCER: {
      name: "Lancier",
      tag: "Perce les coques lourdes",
      role: "Un perceur à longue portée conçu pour briser les vaisseaux lourds et les tours défensives de loin.",
      pitch: "Transperce Boucliers, Gardiens, Vortex et vaisseaux IEM. Vulnérable aux essaims légers et aux Chasseurs.",
      detail: "Le Lancier tire des salves lentes et perçantes à longue distance. Il punit les vaisseaux blindés et les tours, tandis que les coques légères rapides le débordent.",
    },
    HOOK: {
      name: "Grappin",
      tag: "Tire sa cible dans ta ligne",
      role: "Un chasseur qui attrape un vaisseau avec son câble et le tire dans ta ligne.",
      pitch: "Sort les Tireurs et les Réparateurs de l’arrière. Une première ligne dense ou un Essaim gaspille son câble.",
      detail: "Le câble prend la première coque sur son chemin. Un vaisseau attrapé continue de tirer. Le câble casse si le Grappin tombe.",
    },
    MIRROR: {
      name: "Miroir",
      tag: "Renvoie les tirs",
      role: "Un vaisseau solide dont le bouclier avant renvoie les tirs droits à longue portée.",
      pitch: "Fort contre les Tireurs et les Lanciers. Faible face aux Chasseurs, Assassins et Bombardiers venus de côté.",
      detail: "Il ne couvre que l’avant. Les tirs proches, les explosions et les coups ne sont pas renvoyés ; ils usent le bouclier.",
    },
    COLOSSUS: {
      name: "Colosse",
      tag: "Balaie l’arc devant lui avec son rayon",
      role: "Le plus grand vaisseau : après une longue charge, son rayon balaie un large arc.",
      pitch: "Brûle les flottes serrées et les bâtiments. Il tourne trop lentement contre les vaisseaux rapides proches.",
      detail: "L’arc balayé est visible pendant la charge. Un vaisseau hors de l’arc n’est pas touché.",
    },
  },

  resource: {
    alloy: 'alliage',
    crystal: 'cristal',
    deuterium: 'Deutérium',
  },

  unlock: {
    TELESCOPE: {
      title: 'Télescope débloqué',
      body: 'Une liaison montante et un télescope identifient les mouvements plus loin et vous permettent d\'observer une planète.',
    },
    RADAR: {
      title: 'Radar débloqué',
      body: 'Une liaison montante et des sondes de capture radar ; à partir de L1, son cercle marque également les menaces qui vous sont adressées avec leur heure d\'arrivée.',
    },
    EXPLORER: {
      title: 'Explorateur débloqué',
      body: "Envoie une sonde pour observer la flotte et les ressources de la cible. Le rapport peut contenir des estimations ; la cible peut détecter le scan.",
    },
    VEIL: {
      title: 'Voile débloqué',
      body: 'L\'état de votre flotte peut indiquer INCONNU à toute personne qui vous regarde.',
    },
  },
} as const;

export const gains = {
  rangeUnits: '{{count}} unités',
  /** A building card's range, where the unit word does not fit the line (G2-b). */
  rangeShort: '{{count}} unités',

  core: {
    label: 'Construire un plafond',
    level: 'L{{level}}',
    releases_one: 'Libère la mise à niveau bloquée {{count}}',
    releases_other: 'Libère les mises à niveau bloquées {{count}}',
    raisesCap: 'Relève le plafond des bâtiments',
  },
  hangar: {
    label: 'Places de flotte',
    value: '{{room}} places',
    none: 'Pas de hangar',
    ceiling: 'Jusqu\'à {{room}} au niveau supérieur',
  },
  refinery: {
    label: 'Alliage par heure',
    rate: '{{amount}}/h',
    storage: 'Stockage {{now}} → {{next}}',
  },
  extractor: {
    label: 'Cristal par heure',
    rate: '{{amount}}/h',
    storage: 'Stockage {{now}} → {{next}}',
  },
  vault: {
    label: 'Profondeur du magasin',
    value: 'Magasin {{store}}h · {{safe}}h protégé',
    brief: '{{store}} h',
  },
  shipyard: {
    timeLabel: "Durée de production",
    timeReduced: "{{percent}} de moins",
    scope: "Vaisseaux et défenses terrestres. Amélioration du niveau {{from}} au niveau {{to}}.",
    rowNote: "Chaque pourcentage est comparé au niveau précédent.",
    unlocksHull: "Condition du chantier remplie : {{hull}}. Des recherches peuvent aussi être nécessaires.",
  },

  telescope: {
    slotsLabel: 'Planètes que vous pouvez observer',
    rangeLabel: 'Jusqu\'où tu peux voir',
    maxed: 'Niveau supérieur : emplacements de montre {{slots}} et unités {{range}} de viseur à contact mobile ; assez pour traverser la galaxie',
    reachAndCooldown: 'Atteint {{range}} · un emplacement se réaligne dans {{hours}}h',
    nextSlot: 'Le niveau suivant ajoute un emplacement {{ordinal}}',
    ordinalSecond: '2ème',
    ordinalThird: '3ème',
    ordinalFourth: '4ème',
    cooldown: 'Un emplacement se réaligne dans {{hours}}h',
  },
  radar: {
    scansLabel: 'Détecte les analyses',
    scansNo: 'Non',
    scansYes: 'Oui',
    scansBearing: 'oui, avec roulement',
    sweepLabel: 'Zone de contact · avertissement chronométré',
    sweepNone: 'aucun',
    reaches: 'Contact {{sense}} (pas d\'ETA) · Avertissement temporisé {{warn}}',
    maxed: 'Niveau supérieur ; les avertissements révèlent également le monde d\'origine et la flotte exacte',
    l1: "Améliore la détection des sondes. Avertit de l’arrivée lorsqu’une flotte entrante entre dans la portée du Radar.",
    bearing: 'L2 révèle également la direction de l\'approche',
    interception: "L3 permet à ce monde de charger des charges d’interception (Antenne requise)",
    estimate: 'Affiche tôt la taille approximative de la force qui s\'approche',
    origin: 'L\'avertissement nomme le monde d\'origine et la flotte exacte',
  },
  aegis: {
    label: 'Bouclier maximum',
    unlocks: 'Absorbe les dégâts avant les unités · régénère {{percent}}% du maximum chaque heure',
  },
  veil: {
    label: 'Aveugle un télescope jusqu\'à',
    none: 'aucun',
    level: 'L{{level}}',
    unlocks: 'Réduit la précision d\'une sonde à {{percent}} à chantier naval égal',
  },

  foundry: {
    label: 'Production horaire de ressources',
    now: 'sortie de courant',
    next: '+{{percent}}%',
    unlocks: 'S\'applique à la production d\'alliages, de cristaux et de deutérium sur ce monde.',
  },
  uplink: {
    label: 'Télescope et Radar',
    now: 'fermé',
    next: 'débloqué',
    unlocks: 'Un télescope et un radar peuvent être installés sur ce monde',
  },
  derrick: {
    label: 'Chaque prospecteur porte',
    now: '1×',
    next: '{{factor}}×',
    unlocks: 'Les prospecteurs voyagent également {{factor}}× plus rapidement',
  },
  beacon: {
    label: 'Flotte de raid, de transfert, de commerce et d\'aide',
    now: 'vitesse normale',
    next: '{{factor}}× plus rapide',
    unlocks: 'Aller et retour – une fenêtre plus courte avec votre défense à l’extérieur',
  },
  research: {
    powerLabel: 'Attaque de navire de guerre',
    powerScope:
      "Augmente l’attaque de tous les vaisseaux de guerre de votre flotte. Les transports et les défenses au sol ne sont pas affectés.",
    armorLabel: 'Résistance de la coque du navire',
    armorScope:
      "Augmente la résistance maximale de la coque et la capacité du bouclier personnel de tous les vaisseaux mobiles, transports inclus. Les défenses au sol ne sont pas affectées.",
    speedLabel: 'Vitesse de la flotte',
    speedScope:
      'Tous les navires de votre flotte. Une flotte mixte vole toujours à la vitesse améliorée de son membre le plus lent ; Les prospecteurs et sondeurs ne sont pas affectés.',
    engineeringLabel: 'Accès au niveau de coque',
    engineeringTier: 'Niveau {{tier}}',
    engineeringScope:
      'L\'ingénierie I ouvre le niveau 3 et l\'ingénierie II ouvre le niveau 4. Les coques individuelles peuvent également nécessiter des charges de puissance, de blindage, de propulsion ou gravitiques.',
    groundLabel: 'Force de défense au sol',
    groundScope: '{{bastion}}, {{harpoon}} et {{thorn}} sur chaque monde que vous possédez.',
    yardLabel: 'Temps de construction des navires',
    robotsLabel: 'Temps de construction de la structure',
    holdsLabel: 'Prise de prospecteur',
    holdsScope: 'Se multiplie avec un Derrick en orbite.',
    cargoLabel: 'Cargaison de raid',
    cargoScope: 'Butin uniquement – ​​les transferts mondiaux et le minage restent inchangés.',
    industrialLabel: 'Coût et durée de réparation',
    industrialScope: "Station de réparation uniquement — la construction des vaisseaux est inchangée.",
    refineryLabel: 'Plafond de raffinerie',
    stockpileLabel: "Étoiles de la Mort par monde",
    gridLabel: "Charges par monde",
    /* İzin bir kapı açar; merdiven gibi çizmek olmayan bir miktar uydurmak olur. */
    opensLabel: 'Déverrouille',
    open: 'Ouvrir',
    shut: 'Fermé',
    isotopeOpens: 'Les astéroïdes isotopiques deviennent des cibles minières sélectionnables.',
    denseOpens: 'La recherche sur la propulsion des navires devient disponible.',
    graviticOpens: 'Les exigences de recherche spécialisée du Nullifier sont satisfaites.',
    lunarCaptureOpens: "Vous pouvez construire des lunes sur vos mondes, et les grandes batailles au-dessus de vos mondes peuvent en faire naître une.",
  },
  plant: {
    label: 'Deutérium',
    value: '{{rate}}/h',
    storage: 'Stockage de carburant {{now}} → {{next}}',
  },
} as const;

export const directives = {
  inboundTitle: 'Flotte entrante · {{duration}}',
  inboundDetail:
    "Tu peux dépenser les ressources exposées, envoyer ta flotte ou renforcer ta défense. Les vaisseaux en vol ne peuvent pas défendre cette planète.",
  inboundAction: 'Dépensez-le maintenant',

  undefendedTitle: 'Ce monde n\'a pas de défense terrestre',
  undefendedDetail:
    '{{amount}} est exposé aux raids. Construisez des épines ou des bastions pour une défense permanente.',
  undefendedAction: 'Construire la défense',

  exposedTitle: '{{amount}} peut vous être retiré',
  exposedDetail: "Le Magasin protège {{now}} ressources des raids. Le niveau suivant en protège {{next}}.",
  exposedAction: "Améliorer le Magasin",

  scannedTitle_one: 'Quelqu\'un t\'a scanné',
  scannedTitle_other: '{{count}} effectue une analyse contre vous',
  scannedDetail:
    'Ils essaient de connaître votre stock et vos défenses. Un Voile réduit ce que leur sonde peut révéler.',
  scannedAction: 'Voir le journal',

  windowTitle: 'La flotte de {{name}} est absente',
  windowDetailUnknownJustNow: 'Vu à l\'instant. Vous ne savez pas quand il reviendra.',
  windowDetailUnknown: 'Vu il y a {{age}}. Vous ne savez pas quand il reviendra.',
  windowDetailEta:
    'Revenons à environ {{duration}}. Leur planète retient tout ce qu’ils ont laissé derrière eux.',
  windowAction: 'Ouvre la fenêtre',

  storageFullTitle: '{{amount}} ne peut pas être collecté',
  storageFullDetail: 'Votre magasin est plein, les œuvres n’ont donc nulle part où se vider. Dépensez quelque chose et réclamez-le.',
  storageFullAction: 'Dépensez-le',

  kindThreat: 'Menace',
  kindOpportunity: 'Opportunité',

  /** The fold. One word each way: the card is small enough that a label is the control. */
  hide: 'Cacher',
  show: 'Montrer',
} as const;

export const notifications = {
  arenaShipReady: "Ton vaisseau de commandement est prêt. Ouvre le hangar.",
  newcomerHourEnding: "Heure de fondation : encore {{time}} de production quintuplée. Lance ta prochaine construction maintenant.",
  newcomerHourEnded: "L’Heure de fondation est terminée.",
  newcomerHourSummary_one: "Heure de fondation terminée : tes usines ont produit {{alloy}} alliage et {{crystal}} cristal, et {{count}} construction s’est achevée. Elles reprennent leur rythme.",
  newcomerHourSummary_other: "Heure de fondation terminée : tes usines ont produit {{alloy}} alliage et {{crystal}} cristal, et {{count}} constructions se sont achevées. Elles reprennent leur rythme.",
  arenaRepairReady: "Les réparations de ton vaisseau de commandement sont terminées. Ouvre le hangar.",
  arenaServiceReady: "La maintenance de ton vaisseau de commandement est terminée. Ouvre le hangar.",
  arenaTeamShare: "Ta part d’équipe est prête : {{loot}}. Récupère-la au hangar.",
  arenaTeamShareReady: "Ta part d’équipe est prête. Récupère-la au hangar.",
  arenaSortieTowed: "Ta connexion a coupé ; ton vaisseau de commandement a été remorqué hors du Yarık.",
  arenaSortieDead: "Ton vaisseau de commandement a été abattu dans le Yarık et est en réparation.",
  arenaSortieClosed: "Le Yarık s’est fermé avec ton vaisseau de commandement dedans ; il s’est brisé et est en réparation.",
  arenaSortieLoot: "Perdu dans la soute : {{loot}}.",

  incomingFallback: 'Flotte entrante.',
  incomingLanded: 'atterri',
  incomingEta: 'ETA {{minutes}} min',
  incomingLandsIn: 'atterrit dans {{duration}}',
  incomingHead: 'Flotte entrante · {{clock}}',
  strategicIncomingHead: 'Arme stratégique entrante · {{clock}}',
  incomingEstimate: 'est. {{count}} navires',
  incomingFrom: 'de {{origin}}',
  incomingAdmiral: 'avec un vaisseau de commandant : {{ship}} {{level}}',
  /** Okuyanın hangi dünyası hedefte. Radar ürünü değil. */
  incomingAt: 'visant {{world}}',
  commanderAt: '{{username}} à {{planet}}',
  unknownCommander: 'quelqu\'un',
  raidedBy: 'Pillard : {{origin}} ·',
  composition: '{{count}} {{hull}}',
  join: ' · ',

  raidedFallback: 'Vous avez été perquisitionné.',
  repelledHead: 'Raid repoussé · {{cost}}',
  repelledLost: '{{count}} a perdu sa participation',
  repelledTheirs: '{{count}} d\'entre eux détruits',
  raided: 'Perquisitionné · {{detail}}',
  raidedWorks: 'production réduite pendant {{time}}',
  raidedTaken: '−{{amount}} pris',
  raidedLost_one: 'Unité {{count}} perdue',
  raidedLost_other: '{{count}} unités perdues',
  dockedClause_one: "{{count}} vaisseau à la Station de réparation",
  dockedClause_other: "{{count}} vaisseaux à la Station de réparation",
  patchedClause_one: "{{count}} réparé gratuitement",
  patchedClause_other: "{{count}} réparés gratuitement",
  damagedClause_one: "{{count}} rentre endommagé",
  damagedClause_other: "{{count}} rentrent endommagés",
  radiationLostAll_one: "La radiation a détruit ton vaisseau {{way}}",
  radiationLostAll_other: "La radiation a détruit les {{count}} vaisseaux {{way}}",
  radiationLost_one: "La radiation a détruit {{count}} vaisseau {{way}} · encore {{left}} en vol",
  radiationLost_other: "La radiation a détruit {{count}} vaisseaux {{way}} · encore {{left}} en vol",
  radiationWay: "en route",
  radiationWayTo: "en route vers {{name}}",
  raidedNothing: 'Perquisitionné · ils n\'ont rien obtenu',
  /** Taktik geri çekilme, défenseur : les vaisseaux ont décollé, ou le réservoir n’a pas suffi. */
  raidedEscaped_one: '{{count}} vaisseau a décollé',
  raidedEscaped_other: '{{count}} vaisseaux ont décollé',
  raidedStranded_one: 'le réservoir n’a pas suffi pour {{count}} vaisseau',
  raidedStranded_other: 'le réservoir n’a pas suffi pour {{count}} vaisseaux',
  /** Taktik geri çekilme, attaquant : la ligne s’est vidée — rien sur son contenu. */
  raidTargetFled: 'leurs vaisseaux ont décollé',

  raidResultFallback: 'Votre raid est résolu.',
  raidWiped: '{{target}} détenu · votre flotte a été détruite · {{count}} navires perdus',
  raidResult: '{{grade}} à {{target}} · {{detail}} · {{count}} navires perdus',
  raidNothing: 'rien de pris',
  spoilAlloy: '+Alliage {{amount}}',
  spoilCrystal: '+Cristal {{amount}}',
  spoilDeuterium: '+{{amount}} Deutérium',
  spoilSalvage: '+{{amount}} récupération',

  fleetFallback: 'Votre flotte est à la maison.',
  fleetHomeLooted: 'Accueil de la flotte{{where}} · Navires {{count}} · +{{amount}} pillés',
  fleetHomeEmpty: 'Accueil de la flotte{{where}} · {{count}} navires · les mains vides',
  rocketHomeLooted: 'Fusée cargo rentrée{{where}} · +{{amount}} pillés',
  rocketHomeEmpty: 'Fusée cargo rentrée{{where}} · plus aucun vaisseau, les mains vides',
  fleetHomeRecalled: "Flotte rentrée{{where}} · {{count}} vaisseaux · rappelée avant l'assaut",
  fleetHomeBare: 'Accueil de la flotte{{where}} · Navires {{count}}',
  /**
   * THE MERCHANT'S OWN HOMECOMING. D166.
   *
   * A swap is not a raid, so it never borrows the plunder wording — and a
   * convoy that bought nothing is a different fact from a fleet that found
   * nothing, which is why the empty case has its own line.
   */
  tradeHome: 'Convoi à la maison · Navires {{count}} · acheté {{landed}}',
  tradeHomeEmpty: 'Convoi de retour · Navires {{count}} · rien d\'acheté',
  /**
   * THE PIRATE LANE HAS ITS OWN HOMECOMING AND ITS OWN EMPTY TRIP. D177.
   *
   * A pirate is not a commander: there is no world to come back FROM by name
   * and no ledger that moved, so these never borrow the raid's wording. And a
   * flight that arrived at nothing is a different fact from one that fought and
   * lost — it names what was gone and how many craft are turning back, and never
   * who got there first.
   */
  targetGonePirate: 'Le pirate {{callsign}} a déjà été détruit · Les navires {{count}} font demi-tour',
  targetGoneAsteroid: 'La roche a été décapée avant votre arrivée · {{count}} foreurs revenant',
  targetGoneDebris: 'Le champ de l\'épave a déjà été nettoyé · Les forets {{count}} reviennent en arrière',
  pirateHome: 'Retour des pirates · {{count}} vaisseaux · +{{amount}} pillés',
  pirateHomeEmpty: 'Retour des pirates · {{count}} vaisseaux · les cales sont vides',
  pirateHomeRecalled: "Retour des pirates · {{count}} vaisseaux · rappelée avant l’engagement",
  pirateHomeBare: 'Retour des pirates · {{count}} vaisseaux',
  pirateHomeTowed_looted: 'Retour des pirates · {{count}} vaisseaux · +{{amount}} pillés · {{hull}} capturé',
  pirateHomeTowed_empty: 'Retour des pirates · {{count}} vaisseaux · {{hull}} capturés',
  fleetFrom: ' de {{origin}}',
  probeLost: 'Votre sonde a été perdue · ce vol n\'a pas pu être effectué',
  recalled: 'L\'engin {{count}} est revenu · ce vol n\'a pas pu être effectué',
  miningRecalledHome: '{{count}} Accueil des prospecteurs · rappel terminé',
  transferReturningCapacity: 'Transfert retour de {{target}} · capacité de destination remplie en vol',
  transferReturningOwnership: 'Transfert revenant de {{target}} · le monde a changé de mains en vol',

  salvageWord: 'Sauver',
  oreWord: 'Minerai',
  haulWasted: 'Accueil {{what}} · aucune capacité disponible · {{amount}} supprimé',
  haulNothing: '{{what}} rentre à la maison · plus rien à prendre',
  haulPartly: '{{what}} Accueil · {{landed}} · {{amount}} perdu, fonctionne à plein',
  haul: '{{what}} accueil · {{landed}}',

  scanDetected: 'Analyse détectée. Quelqu\'un recueille des renseignements sur votre monde.',
  scanShotDown: "Votre batterie anti-sondes a abattu une sonde au-dessus de {{world}} ({{count}} au total). Quelqu'un vous jauge.",

  probeFallback: 'Une sonde est à la maison. Son rapport est lisible.',
  probeHome: 'Accueil de la sonde · {{target}} est lisible{{caught}}',
  probeCaught: '· ils l\'ont attrapé',
  probeShotDown: "Sonde abattue au-dessus de {{target}} · une batterie anti-sondes s'y trouve",

  unlock: '{{title}} — {{body}}',
  deathStarFallback: 'Votre frappe de l\'Étoile de la Mort a été résolue.',
  deathStar: {
    FIRST_STRIKE: 'Impact EMP · Aegis vidée ; défenses terrestres désactivées pendant 1 heure',
    CAPTURED: 'Impact de l\'Étoile de la Mort · colonie capturée',
    INEFFECTIVE: 'Impact de l\'Étoile de la Mort · aucun effet',
    MOON_CRACKED: 'Impact de l\'Étoile de la Mort · lune fissurée ; sa porte et son scan fermés 3 heures',
    MOON_DESTROYED: 'Impact de l\'Étoile de la Mort · la lune a volé en éclats',
  },
  colonyCaptured: 'Colonie sécurisée · la protection de l\'occupation est active',
  colonyAbandoned: "Tu as abandonné {{planet}} · la colonie est désormais neutre",
  colonyAbandonedUnnamed: "Tu as abandonné une colonie · elle est désormais neutre",
  colonyLost: "{{planet}} a fait sécession et est devenue neutre",
  colonyLostUnnamed: "Une colonie a fait sécession et est devenue neutre",
  colonyLostShips_one: "{{count}} vaisseau stationné là-bas a été perdu",
  colonyLostShips_other: "{{count}} vaisseaux stationnés là-bas ont été perdus",
  deathStarColony: "Impact EMP · loyauté de la colonie {{before}} % → {{after}} %",
  deathStarSeceded: "Impact EMP · la colonie a fait sécession et est devenue neutre",
  colonyFault: '{{planet}} · {{fault}}',
  colonyLoyalty: "{{planet}} glisse — les choses de {{count}} sont cassées et il déclare son indépendance dans {{time}}. La flotte qui s’y trouve part avec.",
  settlementLost: 'Course à la colonisation perdue · les courriers et les marchandises reviennent',
  interceptedDefended: 'Votre grille a détruit une étoile de la mort {{range}} unités.',
  interceptedLost: 'Votre étoile de la mort a été détruite {{range}} unités avant sa cible.',
  interceptedFallback: 'Une étoile de la mort a été détruite en vol.',
  asteroidShowerStarted: 'Une pluie d\'astéroïdes a commencé dans la galaxie.',
  asteroidShowerEnded: 'La pluie d\'astéroïdes est terminée · L\'apparition des astéroïdes est revenue à la normale.',
  tradeShipStarted: 'Un vaisseau commercial est dans la galaxie · Alliage {{alloy}} = 1 deutérium.',
  tradeShipEnded: 'Le vaisseau commercial a quitté la galaxie.',
  intergalacticConvoyStarted: 'Le convoi intergalactique traverse la galaxie.',
  intergalacticConvoyEnded: 'Le convoi intergalactique est parti.',
  intergalacticConvoyResult: 'Attaque du convoi résolue · {{resources}} · coût : {{ships}} · retour en cours.',
  intergalacticConvoyHome: 'Le convoi est de retour · {{resources}} · coût : {{ships}}.',
  intergalacticConvoyNoResources: 'pas de ressources',
  intergalacticConvoyNoShip: 'aucun vaisseau',
} as const;

/**
 * ZAMAN VE SAYILAR.
 *
 * Kısaltmalar Türkçenin kendi kısaltmaları: saat sa, dakika dk, saniye sn, gün g.
 * Geri sayımda yer çok dar olduğu için saat ve dakika tek harfe iniyor (s, d) —
 * bu, "1s 04d" biçiminin İngilizcedeki "1h 04m" ile aynı genişlikte kalmasını
 * sağlar ve şeritteki sayılar hizadan çıkmaz. Binler ayracı Türkçede nokta,
 * ondalık ayracı virgül; `numberLocale` bunu Intl'e devrediyor. Yüzde işareti
 * Türkçede sayının önüne gelir.
 */
export const units = {
  now: 'maintenant',
  live: 'en direct',
  ago: 'Il y a {{duration}}',
  imminent: 'à tout moment',
  todayAt: 'Aujourd’hui {{time}}',
  yesterdayAt: 'Hier {{time}}',
  hoursMinutes: '{{h}}h {{m}}m',
  hours: '{{h}}h',
  minutesSeconds: '{{m}}m {{s}}s',
  hoursMinutesSeconds: '{{h}}h {{m}}m {{s}}s',
  seconds: '{{s}}s',
  daysHours: '{{d}}d {{h}}h',
  minutes: '{{m}}m',
  numberLocale: 'fr-FR',
  thousands: '{{value}}K',
  millions: '{{value}}M',
  percent: '{{value}}%',
  times: '{{value}}×',
  rangeJoin: '–',
  plus: '+',
  minus: '−',
} as const;
