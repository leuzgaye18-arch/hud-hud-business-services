import depannageMobile from '../../assets/banniere/depannage-mobile.webp'
import depannage from '../../assets/banniere/depannage.webp'
import materielMobile from '../../assets/banniere/materiel-mobile.webp'
import materiel from '../../assets/banniere/materiel.webp'
import reseauBanniereMobile from '../../assets/banniere/reseau-mobile.webp'
import reseauBanniere from '../../assets/banniere/reseau.webp'
import cameras from '../../assets/photos/cameras.webp'
import domotique from '../../assets/photos/domotique.webp'
import maintenanceTpe from '../../assets/photos/maintenance-tpe.webp'
import maintenance from '../../assets/photos/maintenance.webp'
import reparationElectromenager from '../../assets/photos/reparation-electromenager.webp'
import reparationElectromenagerAtelier from '../../assets/photos/reparation-electromenager-atelier.webp'
import reparationImprimantes from '../../assets/photos/reparation-imprimantes.webp'
import reparationInformatique from '../../assets/photos/reparation-informatique.webp'
import reparationTelephones from '../../assets/photos/reparation-telephones.webp'
import reseau from '../../assets/photos/reseau.webp'
import type { Service } from './CarteService'

export const diapos = [
  {
    surtitre: 'DÉPANNAGE & MAINTENANCE',
    titre: ['Réparé à ', 'prix connu', 'suivi en direct.'],
    texte:
      'On vous donne le prix en FCFA avant de toucher à l’appareil. Ensuite, vous suivez la réparation étape par étape avec votre code QR.',
    points: ['Diagnostic offert dès 25 000 FCFA', 'Garantie 3 à 12 mois'],
    photo: depannage,
    photoMobile: depannageMobile,
    progression: { libelle: 'Diagnostic en cours', valeur: '80 %', part: 80 },
    validation: { titre: 'Garantie active', texte: 'Rapport technique remis' },
  },
  {
    surtitre: 'BOUTIQUES & ÉQUIPEMENTS',
    titre: ['Du matériel ', 'fiable', 'prêt à travailler.'],
    texte:
      'Ordinateurs, téléphones, tablettes et accessoires, neufs ou reconditionnés, vérifiés par nos techniciens.',
    points: ['Reconditionné Qualité A', 'Retrait ou livraison à Dakar'],
    photo: materiel,
    photoMobile: materielMobile,
    progression: { libelle: 'Contrôle qualité', valeur: '100 %', part: 100 },
    validation: { titre: 'En stock à Dakar', texte: 'Prêt au retrait' },
  },
  {
    surtitre: 'RÉSEAU & ABONNEMENTS ENTREPRISES',
    titre: ['Votre réseau ', 'suivi', 'toute l’année.'],
    texte:
      'Câblage, baies de brassage et visites d’entretien prévues à l’avance. Une seule personne à appeler pour votre entreprise.',
    points: ['Intervention prioritaire', '11 zones couvertes'],
    photo: reseauBanniere,
    photoMobile: reseauBanniereMobile,
    progression: { libelle: 'Maintenance planifiée', valeur: 'J-3', part: 65 },
    validation: { titre: 'Réponse en priorité', texte: 'Une seule personne à appeler' },
  },
]

export const engagements = [
  {
    chiffre: '100%',
    titre: 'Prix estimé avant intervention',
    texte: 'Vous connaissez la fourchette en FCFA. Pas de surprise sur la facture.',
  },
  {
    chiffre: '4 étapes',
    titre: 'Suivi validé par code QR',
    texte: 'Vous voyez où en est l’appareil, sans avoir à appeler.',
  },
  {
    chiffre: '3 à 12 mois',
    titre: 'Garantie écrite Hud Hud',
    texte: 'Pièces garanties et compte rendu de la réparation remis à la fin.',
  },
  {
    chiffre: '11 zones',
    titre: 'Dakar, Pikine, Guédiawaye, Rufisque',
    texte: 'On vient chez vous, ou vous déposez l’appareil à l’atelier.',
  },
]

/** Devis déjà réglé sur la clim et le nettoyage (forfait). */
const NETTOYAGE_CLIM = 'electromenager&modele=clim&panne=nettoyage_clim'

export const services: Service[] = [
  {
    photo: reparationInformatique,
    meta: '01. 24h – 48h · Garantie 3 mois pièces & main-d’œuvre',
    titre: 'Réparation informatique',
    devis: 'ordinateur',
    texte:
      'Diagnostic complet, remplacement écran, batterie, SSD, carte mère et désoxydation d’ordinateurs portables et de bureau.',
    prix: '15 000 FCFA',
  },
  {
    photo: reparationTelephones,
    meta: '02. 2h – 24h · Garantie 3 mois',
    titre: 'Réparation de téléphones',
    devis: 'telephone-tablette',
    texte:
      'Remplacement d’écran certifié, connecteur de charge, batterie et récupération de données mobiles.',
    prix: '10 000 FCFA',
  },
  {
    photo: reseau,
    meta: '03. 1 – 2 jours · Garantie 6 mois',
    titre: 'Installation et configuration réseau',
    devis: 'reseau-wifi',
    texte:
      'Câblage RJ45 structuré, Wi-Fi professionnel multi-étages, routeurs, VPN et brassage baie.',
    prix: '25 000 FCFA',
  },
  {
    photo: maintenance,
    meta: '04. Sous 24h · Garantie 1 mois',
    titre: 'Maintenance informatique',
    devis: 'maintenance-tpe',
    texte:
      'Nettoyage intérieur, remise en forme du système, sauvegarde de vos fichiers et antivirus pour les PME.',
    prix: '12 000 FCFA',
  },
  {
    photo: cameras,
    cadrage: '50% 12%',
    meta: '05. 1 jour · Garantie 12 mois matériel & pose',
    titre: 'Caméras de surveillance',
    devis: 'camera',
    texte:
      'Pose de caméras IP HD vision nocturne, enregistreur NVR et accès sécurisé sur téléphone.',
    prix: '35 000 FCFA',
  },
  {
    photo: domotique,
    meta: '06. 1 – 3 jours · Garantie 12 mois',
    titre: 'Domotique et sécurité numérique',
    devis: 'domotique-onduleur',
    texte:
      'Contrôle d’accès biométrique, alarmes connectées, onduleurs et sécurisation des accès réseau.',
    prix: '30 000 FCFA',
  },
  {
    photo: maintenanceTpe,
    meta: '07. Sous 4h · Garantie tant que le contrat court',
    titre: 'Maintenance préventive TPE',
    devis: 'maintenance-tpe',
    texte:
      'Une visite par mois, contrôle du matériel et réponse en priorité pour les commerces et PME.',
    prix: '45 000 FCFA',
  },
  // Migration 0033.
  {
    photo: reparationImprimantes,
    meta: '08. 24h – 72h · Garantie 3 mois',
    titre: 'Réparation d’imprimantes',
    devis: 'imprimante',
    texte: 'Jet d’encre, laser et imprimantes de tickets : bourrage, têtes bouchées, cartouches non reconnues, Wi-Fi et entretien.',
    prix: '10 000 FCFA',
  },
  {
    photo: reparationElectromenagerAtelier,
    meta: '09. 24h – 72h · Garantie 3 mois pièces & main-d’œuvre',
    titre: 'Réparation d’électroménagers',
    devis: 'electromenager',
    texte: 'Réfrigérateurs, lave-linge, climatiseurs, fours et micro-ondes : diagnostic, pièces, recharge de gaz et entretien.',
    prix: '15 000 FCFA',
  },
  {
    photo: reparationElectromenager,
    meta: '10. 1 h par clim, déplacement compris · Garantie 3 mois',
    titre: 'Nettoyage de climatiseur',
    devis: NETTOYAGE_CLIM,
    texte: 'Filtres, unité intérieure et extérieure, évacuation de l’eau et contrôle du gaz. Forfait par clim, déplacement compris ; recharge de gaz en plus.',
    prix: '20 000 FCFA',
  },
]

/** Un service ajouté depuis l'administration prend la photo d'atelier. */
export const photoDe = (nom: string) => services.find((s) => s.titre === nom)?.photo ?? maintenance
export const cadrageDe = (nom: string) => services.find((s) => s.titre === nom)?.cadrage

export const temoignages = [
  {
    citation:
      'Avant Hud Hud, impossible de savoir combien coûterait une carte mère ou quand l’ordinateur serait prêt. Là, j’ai suivi chaque étape par code QR jusqu’à la facture finale.',
    auteur: 'Awa Mbaye',
    role: 'Gérante, Cabinet Teranga Conseil (Plateau)',
  },
  {
    citation:
      'Installation de nos 4 caméras IP réalisée en une journée avec câblage propre et maintenance mensuelle. Aucun arrêt de caisse depuis 6 mois.',
    auteur: 'Dr. Ousmane Faye',
    role: 'Pharmacie Océan (Almadies)',
  },
  {
    citation:
      'J’ai apprécié de pouvoir écouter les indications en wolof pour mon père avant la venue du technicien aux Parcelles. Service sérieux et ponctuel.',
    auteur: 'Mariama Sow',
    role: 'Particulier (Parcelles Assainies)',
  },
]

/** Service de la demande de devis pour un nom de service publié depuis l'administration. */
export function devisDe(nom: string) {
  const connu = services.find((s) => s.titre === nom)?.devis
  if (connu) return connu
  const n = nom.toLowerCase()
  if (/t[ée]l[ée]phone|tablette|mobile/.test(n)) return 'telephone-tablette'
  if (/imprimante/.test(n)) return 'imprimante'
  if (/nettoyage|entretien/.test(n) && /clim/.test(n)) return NETTOYAGE_CLIM
  if (/[ée]lectrom[ée]nager|r[ée]frig[ée]rateur|frigo|lave-linge|climatis|\bclim\b/.test(n)) return 'electromenager'
  if (/tpe|maintenance/.test(n)) return 'maintenance-tpe'
  if (/cam[ée]ra|surveillance/.test(n)) return 'camera'
  if (/r[ée]seau|wi-?fi/.test(n)) return 'reseau-wifi'
  if (/domotique|onduleur|alarme|s[ée]curit/.test(n)) return 'domotique-onduleur'
  if (/informatique|ordinateur/.test(n)) return 'ordinateur'
  return undefined
}
