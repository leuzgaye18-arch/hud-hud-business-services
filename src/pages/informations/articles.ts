import { contact } from '../../mise-en-page/contact'
import { zones } from '../../mise-en-page/zones'

export type ClePage = 'conditions' | 'confidentialite' | 'garantie' | 'zones' | 'reclamations'

type PageTexte = { rubrique: 'Informations légales' | 'Informations'; titre: string; articles: [string, string][] }

const parZone: Record<string, string> = {
  Plateau: 'Interventions à domicile et en entreprise, avec prestataires validés disponibles dans le quartier.',
  'Mermoz - Sacré-Cœur': 'Interventions à domicile et en entreprise, suivi de dossier et rapport technique inclus.',
}

/** Textes de la maquette, à faire relire par Hud Hud avant la mise en service. */
export const lirePages = (): Record<ClePage, PageTexte> => ({
  conditions: {
    rubrique: 'Informations légales',
    titre: 'Conditions générales de vente',
    articles: [
      [
        'Objet',
        'Les présentes conditions régissent les ventes de matériel et de services informatiques proposés par Hud Hud Business Services à Dakar et dans sa région. Passer commande implique l’acceptation de ces conditions.',
      ],
      [
        'Produits et prix',
        'Les prix sont indiqués en francs CFA (FCFA), toutes taxes comprises. Le prix applicable est celui affiché au moment de la commande. Les produits reconditionnés sont signalés comme tels, avec leur niveau de qualité.',
      ],
      [
        'Commande',
        'La commande est confirmée lorsque le client reçoit le message de confirmation portant son numéro de commande. Hud Hud peut refuser ou annuler une commande en cas d’indisponibilité du produit.',
      ],
      [
        'Paiement',
        'Le paiement s’effectue par Orange Money, Wave, carte bancaire, ou à la livraison ou en boutique. La facture est disponible dans Mon Espace dès la confirmation du paiement.',
      ],
      [
        'Livraison et retrait',
        'La livraison à domicile est proposée à Dakar et en banlieue, avec un délai indicatif de 24 h à 48 h et des frais de 2 500 FCFA. Le retrait en boutique est gratuit, à Pikine-Icotaf Texaco, sous 24 h.',
      ],
      [
        'Garantie',
        'Le matériel reconditionné est garanti 6 mois par Hud Hud, le matériel neuf 12 mois par le constructeur. La garantie est remise par écrit avec la facture.',
      ],
      [
        'Retours et réclamations',
        `Un produit peut être retourné sous 72 h à compter de la réception, dans son état d’origine. Toute réclamation se fait sur WhatsApp au ${contact.whatsapp} ou par e-mail à ${contact.courriel}.`,
      ],
      [
        'Données personnelles',
        'Les données collectées servent uniquement au traitement des commandes et au suivi des interventions. Les détails figurent dans la politique de confidentialité.',
      ],
    ],
  },
  confidentialite: {
    rubrique: 'Informations légales',
    titre: 'Politique de confidentialité',
    articles: [
      [
        'Données collectées',
        'Nous collectons votre nom, votre numéro de téléphone, votre adresse et les informations liées à votre demande ou à votre commande, uniquement lorsque vous nous les communiquez.',
      ],
      [
        'Utilisation',
        'Ces données servent à traiter vos demandes de devis, vos interventions, vos livraisons et vos factures, et à vous contacter pour le suivi de votre dossier.',
      ],
      [
        'Partage',
        'Vos données ne sont jamais vendues. Elles sont partagées uniquement avec le prestataire affecté à votre intervention et avec nos partenaires de paiement et de livraison.',
      ],
      [
        'Conservation',
        'Les données sont conservées pendant la durée nécessaire au suivi de votre dossier et aux obligations légales, puis supprimées ou anonymisées.',
      ],
      [
        'Vos droits',
        `Vous pouvez demander l’accès, la correction ou la suppression de vos données en écrivant à ${contact.courriel} ou via WhatsApp.`,
      ],
      [
        'Sécurité',
        'Les accès sont limités au personnel autorisé et chaque action sensible est tracée dans le journal d’administration.',
      ],
    ],
  },
  garantie: {
    rubrique: 'Informations légales',
    titre: 'Garantie écrite',
    articles: [
      [
        'Engagement',
        'Chaque intervention Hud Hud est accompagnée d’une garantie écrite remise avec le rapport technique final et la facture.',
      ],
      [
        'Durée',
        'Le matériel reconditionné est garanti 6 mois. Les réparations et installations sont garanties pour la durée indiquée sur le rapport d’intervention.',
      ],
      [
        'Ce qui est couvert',
        'La garantie couvre le défaut constaté sur la pièce remplacée ou sur la prestation réalisée, dans des conditions normales d’utilisation.',
      ],
      [
        'Exclusions',
        'Sont exclus les dommages liés à un choc, à un liquide, à une surtension ou à une intervention réalisée par un tiers après notre passage.',
      ],
      [
        'Faire jouer la garantie',
        'Contactez-nous depuis Mon Espace ou par WhatsApp en indiquant le numéro de dossier. Un prestataire est affecté pour diagnostiquer le problème.',
      ],
      [
        'Preuve',
        'Le rapport technique final et la facture, disponibles dans Mon Espace, font foi de la date et de la nature de l’intervention.',
      ],
    ],
  },
  zones: {
    rubrique: 'Informations',
    titre: 'Zones desservies',
    articles: [
      ...zones.map((z): [string, string] => [
        z,
        parZone[z] ?? 'Interventions à domicile et en entreprise, selon les disponibilités des prestataires de la zone.',
      ]),
      [
        'Hors zone',
        'Votre quartier n’apparaît pas ? Envoyez-nous une demande de devis : l’administration vérifie la faisabilité et vous répond.',
      ],
    ],
  },
  reclamations: {
    rubrique: 'Informations',
    titre: 'Réclamations',
    articles: [
      [
        'Faire une réclamation',
        'Depuis Mon Espace, remplissez « Assistance & réclamations », ou écrivez-nous sur WhatsApp en indiquant le numéro de dossier.',
      ],
      [
        'Informations utiles',
        'Précisez le motif, la date de l’intervention et, si possible, joignez une photo. Cela nous permet de traiter votre demande plus vite.',
      ],
      [
        'Traitement',
        'Votre réclamation est étudiée par l’administration Hud Hud, qui peut affecter un prestataire pour une nouvelle intervention.',
      ],
      ['Suivi', 'Vous suivez l’avancement de votre réclamation dans Mon Espace et recevez une réponse écrite à la clôture.'],
      ['Contact', `Téléphone : ${contact.telephone} · WhatsApp : ${contact.whatsapp} · ${contact.courriel}`],
    ],
  },
})
