/**
 * Modèles de fiche pour l'administration (gratuits, sans intelligence artificielle) : en ajoutant un matériel ou un service,
 * l'équipe remplit d'un clic les champs vides avec un texte type, puis corrige avant d'enregistrer.
 */

type ModeleMateriel = {
  /** Caractéristiques à compléter (« Clé : » laissée vide après les deux-points). */
  caracteristiques: string[]
  /** Arguments repris dans la description. */
  atouts: string
  /** Ce que Hud Hud fait à la remise. */
  service: string
}

const modeles: Record<string, ModeleMateriel> = {
  telephones: {
    caracteristiques: ['Écran', 'Processeur', 'Stockage', 'Mémoire', 'Caméras', 'Batterie', 'Double SIM', 'Coloris'],
    atouts: 'Un téléphone fiable pour les appels, WhatsApp, les photos et les applications du quotidien.',
    service: 'Nous l’activons avec vous à la remise et transférons vos contacts, photos et WhatsApp depuis votre ancien appareil.',
  },
  'ordinateurs-portables': {
    caracteristiques: ['Processeur', 'Mémoire', 'Stockage', 'Écran', 'Carte graphique', 'Système', 'Autonomie', 'Poids'],
    atouts: 'Un ordinateur portable prêt pour le travail, les études et la bureautique.',
    service: 'Nous l’installons avec vous : comptes, logiciels, transfert de vos fichiers et antivirus.',
  },
  'ordinateurs-bureau': {
    caracteristiques: ['Processeur', 'Mémoire', 'Stockage', 'Écran', 'Système', 'Connectique'],
    atouts: 'Un poste de bureau solide pour le travail quotidien et la gestion.',
    service: 'Nous l’installons sur place ou à l’atelier, avec vos logiciels et vos imprimantes.',
  },
  'accessoires-informatiques': {
    caracteristiques: ['Compatibilité', 'Connexion', 'Dimensions', 'Coloris'],
    atouts: 'Un accessoire pratique qui complète votre ordinateur ou votre téléphone.',
    service: 'Nous vérifions avec vous la compatibilité avec votre appareil avant l’achat.',
  },
  'stockage-composants': {
    caracteristiques: ['Capacité', 'Format', 'Interface', 'Vitesse', 'Compatibilité'],
    atouts: 'Plus d’espace et plus de vitesse pour votre ordinateur.',
    service: 'La pose à l’atelier est possible, avec le transfert de votre système et de vos fichiers.',
  },
  'petit-electromenager': {
    caracteristiques: ['Puissance', 'Capacité', 'Fonctions', 'Dimensions', 'Coloris'],
    atouts: 'Un appareil simple et pratique pour la maison.',
    service: 'Nous le testons devant vous à la remise.',
  },
  'gros-electromenager': {
    caracteristiques: ['Capacité', 'Classe énergétique', 'Puissance', 'Dimensions', 'Coloris'],
    atouts: 'Un appareil robuste pour la famille, pensé pour un usage quotidien.',
    service: 'Livraison et installation possibles à Dakar et dans la banlieue ; nous vérifions le branchement avec vous.',
  },
  'accessoires-electromenager': {
    caracteristiques: ['Compatibilité', 'Dimensions', 'Matière'],
    atouts: 'La pièce ou l’accessoire qui prolonge la vie de votre appareil.',
    service: 'Nous vérifions avec vous la référence de votre appareil avant l’achat.',
  },
  'box-routeurs': {
    caracteristiques: ['Norme Wi-Fi', 'Débit', 'Ports', 'Portée', 'Utilisateurs'],
    atouts: 'Un Wi-Fi stable et rapide à la maison ou au bureau.',
    service: 'Nous l’installons et le configurons sur place : nom du réseau, mot de passe, couverture des pièces.',
  },
  'switches-cablage': {
    caracteristiques: ['Ports', 'Débit', 'PoE', 'Format', 'Longueur'],
    atouts: 'Le matériel pour un réseau propre et fiable.',
    service: 'Câblage et pose possibles par nos techniciens.',
  },
  'kits-videosurveillance': {
    caracteristiques: ['Résolution', 'Vision de nuit', 'Stockage', 'Accès mobile', 'Alimentation', 'Étanchéité'],
    atouts: 'Surveillez votre maison ou votre commerce depuis votre téléphone, de jour comme de nuit.',
    service: 'Pose et configuration sur place, avec l’accès sur votre téléphone.',
  },
  alarmes: {
    caracteristiques: ['Connexion', 'Alimentation', 'Portée', 'Alerte', 'Accessoires inclus'],
    atouts: 'Protégez vos locaux et soyez prévenu tout de suite en cas d’intrusion.',
    service: 'Installation et programmation sur place par nos techniciens.',
  },
  'ampoules-prises': {
    caracteristiques: ['Connexion', 'Puissance', 'Application', 'Assistant vocal'],
    atouts: 'Commandez vos lumières et vos appareils depuis votre téléphone.',
    service: 'Nous le configurons avec vous sur votre application.',
  },
  'thermostats-capteurs': {
    caracteristiques: ['Connexion', 'Alimentation', 'Application', 'Mesures'],
    atouts: 'Gardez un œil sur votre maison où que vous soyez.',
    service: 'Nous le configurons avec vous sur votre application.',
  },
  'assistants-vocaux': {
    caracteristiques: ['Connexion', 'Son', 'Assistant', 'Langues'],
    atouts: 'Musique, rappels et maison connectée à la voix.',
    service: 'Nous le configurons avec vous sur votre Wi-Fi.',
  },
  'accessoires-domotique': {
    caracteristiques: ['Compatibilité', 'Connexion', 'Alimentation'],
    atouts: 'L’accessoire qui complète votre maison connectée.',
    service: 'Nous vérifions la compatibilité avec votre installation.',
  },
  imprimantes: {
    caracteristiques: ['Technologie', 'Fonctions', 'Vitesse', 'Connexion', 'Consommables', 'Format'],
    atouts: 'Une imprimante fiable pour la maison, l’école ou le bureau.',
    service: 'Nous l’installons sur vos ordinateurs et vos téléphones, en Wi-Fi ou en USB.',
  },
  'caisses-paiement': {
    caracteristiques: ['Écran', 'Impression', 'Connexion', 'Logiciel', 'Accessoires'],
    atouts: 'Encaissez plus vite et suivez vos ventes au quotidien.',
    service: 'Installation et prise en main sur place, avec votre logiciel de caisse.',
  },
  'telephonie-pro': {
    caracteristiques: ['Lignes', 'Écran', 'Connexion', 'Portée', 'Autonomie'],
    atouts: 'Des communications claires pour votre équipe.',
    service: 'Configuration et mise en service par nos techniciens.',
  },
  'tv-video': {
    caracteristiques: ['Taille', 'Résolution', 'Système', 'Connectique', 'Son'],
    atouts: 'Vos films, séries et chaînes en grand format.',
    service: 'Installation possible, avec la configuration de vos applications.',
  },
  audio: {
    caracteristiques: ['Connexion', 'Autonomie', 'Réduction de bruit', 'Micro', 'Coloris'],
    atouts: 'Un son net pour la musique, les appels et les vidéos.',
    service: 'Nous l’associons avec votre téléphone à la remise.',
  },
  'photo-video': {
    caracteristiques: ['Capteur', 'Vidéo', 'Objectif', 'Stabilisation', 'Autonomie', 'Accessoires inclus'],
    atouts: 'Le matériel pour réussir vos photos et vos vidéos.',
    service: 'Prise en main expliquée à la remise.',
  },
  jeux: {
    caracteristiques: ['Stockage', 'Manettes', 'Résolution', 'Accessoires inclus'],
    atouts: 'Des heures de jeu, seul ou en famille.',
    service: 'Nous la configurons avec vous à la remise.',
  },
  'stations-solaires': {
    caracteristiques: ['Capacité', 'Puissance de sortie', 'Prises', 'Recharge solaire', 'Temps de charge', 'Poids'],
    atouts: 'Gardez l’électricité pendant les coupures : téléphones, ordinateurs, box et éclairage.',
    service: 'Nous vous conseillons sur les appareils à brancher et le temps d’autonomie.',
  },
  multiprises: {
    caracteristiques: ['Prises', 'Ports USB', 'Protection', 'Longueur du câble'],
    atouts: 'Branchez tous vos appareils en toute sécurité.',
    service: 'Nous vous conseillons selon les appareils à protéger.',
  },
}

const parDefaut: ModeleMateriel = {
  caracteristiques: ['Marque', 'Modèle', 'Dimensions', 'Coloris'],
  atouts: 'Un matériel choisi et contrôlé par Hud Hud.',
  service: 'Nous le testons devant vous à la remise.',
}

/** Champs proposés pour un matériel ; seuls les champs encore vides sont remplis. */
export function modeleMateriel(nom: string, sousRubrique: string, etat: 'Neuf' | 'Reconditionné') {
  const m = modeles[sousRubrique] ?? parDefaut
  const reconditionne = etat === 'Reconditionné'
  const produit = nom.trim() || 'Ce matériel'
  return {
    garantie: reconditionne ? '6 mois Hud Hud' : '12 mois constructeur',
    qualite: reconditionne ? 'Qualité A' : '',
    caracteristiques: m.caracteristiques.map((c) => `${c} : `).join('\n'),
    description: [
      `${produit}, ${reconditionne ? 'reconditionné et contrôlé point par point dans notre atelier' : 'neuf et scellé'}. ${m.atouts}`,
      `${m.service} ${reconditionne ? 'Garantie 6 mois Hud Hud, pièces et main-d’œuvre.' : 'Garantie constructeur de 12 mois.'}`,
    ].join('\n\n'),
  }
}

/** Texte proposé pour un nouveau service de réparation ou d'installation (catalogue des services). */
export function modeleService(nom: string) {
  const n = nom.trim()
  const objet = n.replace(/^(r[ée]paration|installation|maintenance)\s+(de |d’|d'|des |du )?/i, '') || 'vos appareils'
  const installation = /^installation/i.test(n)
  return {
    description: installation
      ? `Étude sur place, fourniture et pose ${/^[aeiouéèh]/i.test(objet) ? 'd’' : 'de '}${objet}, réglages et prise en main expliquée.`
      : `Diagnostic, remplacement des pièces, réglages et entretien ${/^[aeiouéèh]/i.test(objet) ? 'd’' : 'de '}${objet}. Prix annoncé avant toute intervention.`,
    delai: installation ? '1 – 3 jours' : '24h – 72h',
    garantie: installation ? '12 mois matériel & pose' : '3 mois',
  }
}
