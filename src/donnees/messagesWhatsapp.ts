import { contact } from '../mise-en-page/contact'
import type { CommandeConsole, DossierConsole, StatutCommande, StatutDossier } from './console'
import { totalCommande } from './console'
import { dateFr } from './dates'
import { nettoyageClimSeul, phraseDeplacement, phraseForfaitClim } from './deplacement'
import { fcfa } from './format'

/**
 * Messages WhatsApp prêts à envoyer au client, selon l'étape du dossier ou de la commande.
 * Gratuit : l'administration ouvre WhatsApp avec le texte écrit, puis appuie sur « Envoyer ».
 * Le jour où l'envoi automatique (API WhatsApp de Meta) sera branché, ces mêmes textes serviront de modèles.
 */
export type ModeleMessage = { id: string; titre: string; texte: string }

const signature = 'L’équipe Hud Hud Business Services'
const prenom = (nom: string) => nom.trim().split(/\s+/)[0] || 'Madame, Monsieur'
const lienSuivi = (code: string) => `${location.origin}/client/suivi/${code}`
/** « Ordinateur portable » devient « ordinateur portable » ; « iPhone 14 » ou « PC » restent tels quels. */
const minuscule = (t: string) => (/^[A-ZÀ-Ý][a-zà-ÿ]/.test(t) ? t[0].toLowerCase() + t.slice(1) : t)

export function modelesDossier(d: DossierConsole): ModeleMessage[] {
  const bonjour = `Bonjour ${prenom(d.client)},`
  const suivi = `Suivez votre dossier à tout moment : ${lienSuivi(d.code)}`
  const prix = d.tarif ? fcfa(d.tarif) : d.estimation
  const appareil = minuscule(d.appareil)
  const creneau = d.rdvLe ? minuscule(dateFr(d.rdvLe)) : d.creneau && !/confirmer/i.test(d.creneau) ? d.creneau : ''
  const atelier = contact.adresse.split(',')[0]
  const rendezVous =
    d.mode === 'livraison'
      ? 'Un livreur passe récupérer votre appareil : nous vous appelons pour fixer l’heure. Récupération : 2 500 FCFA, retour chez vous offert.'
      : d.mode === 'depot'
        ? `Vous pouvez déposer votre appareil à notre atelier : ${atelier}, aux heures d’ouverture.`
        : `${creneau ? `Rendez-vous prévu : ${creneau}.` : 'Nous vous confirmons le rendez-vous très vite.'} ${
            nettoyageClimSeul(d) ? phraseForfaitClim : phraseDeplacement(d.zone)
          }`
  return [
    {
      id: 'recue',
      titre: 'Demande reçue + code de suivi',
      texte: [
        bonjour,
        `nous avons bien reçu votre demande pour : ${d.appareil} (${d.service}).`,
        '',
        `Votre code de suivi : *${d.code}*`,
        suivi,
        '',
        `Estimation : ${d.estimation}. Le prix exact vous est confirmé avant toute réparation.`,
        'Un conseiller vous recontacte pour fixer le rendez-vous.',
        '',
        signature,
      ].join('\n'),
    },
    {
      id: 'acceptee',
      titre: 'Technicien affecté',
      texte: [
        bonjour,
        `un technicien vérifié par Hud Hud prend en charge votre dossier *${d.code}* (${d.appareil}).`,
        rendezVous,
        '',
        suivi,
        '',
        signature,
      ].join('\n'),
    },
    {
      id: 'route',
      titre: d.mode === 'livraison' ? 'Appareil récupéré' : d.mode === 'depot' ? 'Appareil reçu à l’atelier' : 'Technicien en route',
      texte: [
        bonjour,
        d.mode === 'livraison'
          ? `notre livreur a bien récupéré votre ${appareil} (dossier *${d.code}*). Il part à l’atelier Hud Hud.`
          : d.mode === 'depot'
            ? `votre ${appareil} est bien déposé à notre atelier (dossier *${d.code}*). Merci !`
            : `votre technicien Hud Hud est en route pour votre dossier *${d.code}*.`,
        d.mode === 'livraison' || d.mode === 'depot'
          ? 'Nous vous prévenons dès que la réparation commence.'
          : 'Merci de rester joignable sur ce numéro.',
        '',
        suivi,
        '',
        signature,
      ].join('\n'),
    },
    {
      id: 'diagnostic',
      titre: 'Diagnostic et prix',
      texte: [
        bonjour,
        `le diagnostic de votre ${appareil} (dossier *${d.code}*) est en cours.`,
        `Prix annoncé : ${prix}. Aucune réparation ne commence sans votre accord.`,
        '',
        d.tarif
          ? `Acceptez ou refusez le devis en un clic ici : ${lienSuivi(d.code)}`
          : 'Répondez *OUI* à ce message pour valider, ou posez-nous vos questions.',
        '',
        signature,
      ].join('\n'),
    },
    {
      id: 'cours',
      titre: 'Réparation en cours',
      texte: [
        bonjour,
        `la réparation de votre ${appareil} (dossier *${d.code}*) est en cours.`,
        'Nous vous prévenons dès qu’elle est terminée.',
        '',
        suivi,
        '',
        signature,
      ].join('\n'),
    },
    {
      id: 'terminee',
      titre: 'Intervention terminée',
      texte: [
        bonjour,
        d.mode === 'livraison'
          ? `bonne nouvelle : votre ${appareil} est réparé (dossier *${d.code}*). Nous vous le livrons sans frais : nous vous appelons pour l’heure.`
          : d.mode === 'depot'
            ? `bonne nouvelle : votre ${appareil} est réparé (dossier *${d.code}*). Il vous attend à notre atelier : ${atelier}.`
            : `bonne nouvelle : l’intervention sur votre ${appareil} (dossier *${d.code}*) est terminée.`,
        'Le rapport du technicien et la garantie Hud Hud sont disponibles sur votre page de suivi :',
        lienSuivi(d.code),
        '',
        'Votre avis nous aide beaucoup : vous pouvez noter l’intervention sur cette même page.',
        'Merci de votre confiance !',
        '',
        signature,
      ].join('\n'),
    },
    {
      id: 'suspendue',
      titre: 'Dossier en pause',
      texte: [
        bonjour,
        `votre dossier *${d.code}* (${d.appareil}) est momentanément en pause.`,
        'Nous revenons vers vous très vite avec une solution. Vous pouvez nous écrire ici à tout moment.',
        '',
        signature,
      ].join('\n'),
    },
    {
      id: 'annulee',
      titre: 'Demande annulée',
      texte: [
        bonjour,
        `votre demande *${d.code}* (${d.appareil}) a été annulée.`,
        `Pour une nouvelle demande de devis : ${location.origin}/client/devis`,
        '',
        signature,
      ].join('\n'),
    },
    ...(d.mode === 'sur_place' || !d.mode || (d.mode === 'livraison' && d.rdvLe)
      ? [
          {
            id: 'rappelRdv',
            titre: 'Rappel du rendez-vous',
            texte: [
              bonjour,
              d.mode === 'livraison'
                ? `petit rappel : le livreur Hud Hud passe récupérer votre ${appareil} (dossier *${d.code}*)${creneau ? ` ${creneau}` : ' très bientôt'}.`
                : `petit rappel : votre rendez-vous Hud Hud pour votre ${appareil} (dossier *${d.code}*) est prévu${creneau ? ` : ${creneau}` : ' très bientôt'}.`,
              d.mode === 'livraison'
                ? 'Il vous appelle avant d’arriver. Pour changer l’heure, répondez simplement à ce message.'
                : 'Le technicien vous appelle avant d’arriver. Pour changer l’heure, répondez simplement à ce message.',
              '',
              signature,
            ].join('\n'),
          },
        ]
      : []),
    {
      id: 'relancePrix',
      titre: 'Relance : prix en attente',
      texte: [
        bonjour,
        `nous vous avons communiqué le prix de la réparation de votre ${appareil} (dossier *${d.code}*) : ${prix}.`,
        'Pouvons-nous lancer la réparation ? Acceptez ou refusez le devis en un clic sur votre suivi, ou posez-nous vos questions ici.',
        '',
        lienSuivi(d.code),
        '',
        signature,
      ].join('\n'),
    },
    ...(d.mode === 'livraison' || d.mode === 'depot'
      ? [
          {
            id: 'pret',
            titre: 'Appareil prêt',
            texte: [
              bonjour,
              d.mode === 'depot'
                ? `votre ${appareil} est réparé et vous attend à notre atelier : ${contact.adresse}. Pensez à venir avec votre code de suivi *${d.code}*.`
                : `votre ${appareil} est réparé (dossier *${d.code}*). Le livreur vous le rapporte sans frais : à quelle heure êtes-vous disponible ?`,
              '',
              suivi,
              '',
              signature,
            ].join('\n'),
          },
        ]
      : []),
    // Migration 0030 : acompte demandé (montant du serveur ou calculé par l'administration) et pièce commandée arrivée.
    ...(d.acompteDu && !d.acompte && !d.paiement
      ? [
          {
            id: 'acompte',
            titre: 'Acompte à régler',
            texte: [
              bonjour,
              `le devis de votre ${appareil} est de ${prix}. Pour commander les pièces et commencer la réparation, nous demandons un acompte de *${fcfa(d.acompteDu)}* (déduit du total).`,
              `Vous pouvez le régler par Wave ou Orange Money au ${contact.whatsapp}, ou en espèces à notre atelier. Nous vous confirmons la réception.`,
              '',
              suivi,
              '',
              signature,
            ].join('\n'),
          },
        ]
      : []),
    ...(d.attentePiece?.arrivee
      ? [
          {
            id: 'piece_arrivee',
            titre: 'Pièce arrivée',
            texte: [bonjour, `bonne nouvelle : la pièce attendue pour votre ${appareil} est arrivée. La réparation reprend dès aujourd’hui.`, '', suivi, '', signature].join('\n'),
          },
        ]
      : []),
    {
      id: 'libre',
      titre: 'Message libre',
      texte: `${bonjour}\nici Hud Hud Business Services au sujet de votre dossier ${d.code} (${d.appareil}).\n\n`,
    },
  ]
}

/** Un modèle précis du dossier (rappel, relance…), s'il s'applique à ce dossier. */
export const modeleDossier = (d: DossierConsole, id: string) => modelesDossier(d).find((m) => m.id === id)

const conseilDossier: Record<StatutDossier, string> = {
  nouvelle: 'recue',
  attente: 'recue',
  sollicite: 'recue',
  acceptee: 'acceptee',
  diagnostic: 'diagnostic',
  cours: 'cours',
  suspendue: 'suspendue',
  terminee: 'terminee',
  annulee: 'annulee',
}

/** Le message qui correspond à l'étape actuelle du dossier. */
export const conseilPourDossier = (d: DossierConsole) => (d.enRoute && d.statut === 'acceptee' ? 'route' : conseilDossier[d.statut])

export function modelesCommande(c: CommandeConsole): ModeleMessage[] {
  const bonjour = `Bonjour ${prenom(c.client)},`
  const espace = `Retrouvez-la dans Mon Espace, rubrique Commandes : ${location.origin}/client/commandes`
  // Les frais de livraison ne sont pas des articles ; ils disent seulement si la commande est livrée.
  const estFrais = (nom: string) => /^(Livraison|Retrait)/.test(nom)
  const articles = c.lignes.filter(([nom]) => !estFrais(nom)).map(([nom]) => `• ${nom}`).join('\n')
  const livraison = c.lignes.some(([nom]) => nom.startsWith('Livraison'))
  return [
    {
      id: 'aPreparer',
      titre: 'Commande confirmée',
      texte: [
        bonjour,
        `merci pour votre commande *${c.numero}* de ${fcfa(totalCommande(c))} :`,
        articles,
        '',
        `Paiement : ${c.paiement}.${c.creneau ? ` Créneau choisi : ${c.creneau}.` : ''}`,
        'Nos techniciens vérifient chaque article avant la remise.',
        espace,
        '',
        signature,
      ].join('\n'),
    },
    {
      id: 'preparation',
      titre: 'En préparation',
      texte: [
        bonjour,
        `votre commande *${c.numero}* est en préparation : nous contrôlons chaque article.`,
        'Nous vous écrivons dès qu’elle est prête.',
        '',
        signature,
      ].join('\n'),
    },
    {
      id: 'prete',
      titre: livraison ? 'Prête : livraison' : 'Prête : retrait en boutique',
      texte: [
        bonjour,
        `votre commande *${c.numero}* est prête.`,
        livraison
          ? `Nous vous la livrons à l’adresse indiquée (${c.adresse})${c.creneau ? `, créneau : ${c.creneau}` : ''}. Merci de rester joignable.`
          : `Vous pouvez la retirer à notre boutique : ${contact.adresse}${c.creneau ? ` (créneau : ${c.creneau})` : ''}.`,
        '',
        signature,
      ].join('\n'),
    },
    {
      id: 'livree',
      titre: 'Commande remise',
      texte: [
        bonjour,
        `votre commande *${c.numero}* vous a bien été remise. Merci de votre confiance !`,
        `Votre facture ${c.facture} et la garantie sont dans Mon Espace : ${location.origin}/client/commandes`,
        'Une question sur votre matériel ? Répondez simplement à ce message.',
        '',
        signature,
      ].join('\n'),
    },
    {
      id: 'annulee',
      titre: 'Commande annulée',
      texte: [
        bonjour,
        `votre commande *${c.numero}* a été annulée. Si vous avez déjà payé, nous vous recontactons pour le remboursement.`,
        `Notre boutique reste ouverte : ${location.origin}/client/boutique`,
        '',
        signature,
      ].join('\n'),
    },
    {
      id: 'libre',
      titre: 'Message libre',
      texte: `${bonjour}\nici Hud Hud Business Services au sujet de votre commande ${c.numero}.\n\n`,
    },
  ]
}

/** Le message qui correspond à l'étape actuelle de la commande. */
export const conseilPourCommande = (c: CommandeConsole): string => c.statut satisfies StatutCommande
