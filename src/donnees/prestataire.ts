import { useSyncExternalStore } from 'react'

export type StatutMission = 'proposee' | 'acceptee' | 'cours' | 'terminee'

export type Mission = {
  code: string
  client: string
  zone: string
  adresse: string
  service: string
  detail: string
  creneau: string
  remuneration: number
  statut: StatutMission
  compteRendu?: string
}

export type CreneauJour = { matin: boolean; apresMidi: boolean; soiree: boolean }

export type Message = {
  id: string
  auteur: 'coordination' | 'prestataire'
  nom: string
  texte: string
  date: string
}

export type Candidature = {
  nom: string
  telephone: string
  specialites: string[]
  zones: string[]
  experience: string
  presentation: string
  date: string
}

type Etat = {
  enPause: boolean
  zonesActives: string[]
  planning: Record<string, CreneauJour>
  missions: Mission[]
  messages: Message[]
  candidatures: Candidature[]
}

export const jours = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'] as const

export const specialitesDispo = [
  'Réparation informatique',
  'Réparation téléphones',
  'Réseau & Wi-Fi',
  'Caméras de surveillance',
  'Domotique & sécurité',
  'Maintenance préventive TPE',
] as const

export const statutsMission = {
  proposee: { nom: 'Proposée', ton: 'attente' },
  acceptee: { nom: 'Acceptée', ton: 'info' },
  cours: { nom: 'En cours', ton: 'orange' },
  terminee: { nom: 'Terminée', ton: 'succes' },
} as const satisfies Record<StatutMission, { nom: string; ton: string }>

const missionsInitiales: Mission[] = [
  {
    code: 'HH-2026-0045',
    client: 'Cabinet Teranga Conseil',
    zone: 'Plateau',
    adresse: 'Avenue Léopold Sédar Senghor, imm. 12',
    service: 'Maintenance informatique',
    detail: 'Contrôle mensuel de 4 PC portables, sauvegarde et vérification antivirus.',
    creneau: 'Demain · 9 h – 12 h',
    remuneration: 22000,
    statut: 'proposee',
  },
  {
    code: 'HH-2026-0044',
    client: 'Pharmacie Océan',
    zone: 'Almadies - Ngor',
    adresse: 'Route des Almadies, près du rond-point',
    service: 'Caméras de surveillance',
    detail: 'Réglage angle caméra extérieure n°3 et test accès mobile chiffré.',
    creneau: 'Demain · 14 h – 17 h',
    remuneration: 18000,
    statut: 'acceptee',
  },
  {
    code: 'HH-2026-0040',
    client: 'Résidence Les Flamboyants',
    zone: 'Mermoz - Sacré-Cœur',
    adresse: 'Rue MZ-45, Villa 8',
    service: 'Installation et configuration réseau',
    detail: 'Pose répéteur Wi-Fi 6 étage 1 et test débit dans chaque pièce.',
    creneau: 'Aujourd’hui · 14 h – 17 h',
    remuneration: 28000,
    statut: 'cours',
  },
  {
    code: 'HH-2026-0036',
    client: 'Atelier Keur Ndiaye',
    zone: 'Pikine',
    adresse: 'Icotaf Texaco, face pharmacie',
    service: 'Réparation informatique',
    detail: 'Remplacement SSD NVMe 512 Go, clonage Windows et contrôle batterie.',
    creneau: 'Hier · 10 h – 12 h',
    remuneration: 16000,
    statut: 'terminee',
    compteRendu: 'SSD installé, système cloné sans perte de données, démarrage en 11 secondes.',
  },
]

const planningInitial: Record<string, CreneauJour> = {
  Lundi: { matin: true, apresMidi: true, soiree: false },
  Mardi: { matin: true, apresMidi: true, soiree: false },
  Mercredi: { matin: true, apresMidi: true, soiree: true },
  Jeudi: { matin: true, apresMidi: true, soiree: false },
  Vendredi: { matin: true, apresMidi: false, soiree: false },
  Samedi: { matin: true, apresMidi: false, soiree: false },
}

const messagesInitiaux: Message[] = [
  {
    id: 'm1',
    auteur: 'coordination',
    nom: 'Coordination Hud Hud',
    texte: 'Bonjour Moussa, la mission HH-2026-0045 (Plateau, maintenance 4 postes) est disponible pour demain matin.',
    date: 'Aujourd’hui · 09:15',
  },
  {
    id: 'm2',
    auteur: 'prestataire',
    nom: 'Moussa Diallo',
    texte: 'Merci, je termine d’abord le Wi-Fi à Mermoz et je vous confirme dans l’heure.',
    date: 'Aujourd’hui · 09:42',
  },
  {
    id: 'm3',
    auteur: 'coordination',
    nom: 'Coordination Hud Hud',
    texte: 'Parfait. N’oubliez pas de valider l’étape dans le suivi dès votre arrivée chez le client.',
    date: 'Aujourd’hui · 09:50',
  },
]

const initial: Etat = {
  enPause: false,
  zonesActives: ['Plateau', 'Mermoz - Sacré-Cœur', 'Almadies - Ngor', 'Pikine'],
  planning: planningInitial,
  missions: missionsInitiales,
  messages: messagesInitiaux,
  candidatures: [],
}

const CLE = 'hudhud-prestataire-v1'

function lire(): Etat {
  try {
    return { ...initial, ...JSON.parse(localStorage.getItem(CLE) ?? '{}') }
  } catch {
    return initial
  }
}

let etat = lire()
const abonnes = new Set<() => void>()

function ecrire(changement: Partial<Etat>) {
  etat = { ...etat, ...changement }
  try {
    localStorage.setItem(CLE, JSON.stringify(etat))
  } catch {
    // Stockage indisponible : les changements valent pour la session courante.
  }
  abonnes.forEach((f) => f())
}

export const usePrestataire = () =>
  useSyncExternalStore(
    (f) => {
      abonnes.add(f)
      return () => abonnes.delete(f)
    },
    () => etat,
  )

export const changerStatutMission = (code: string, statut: StatutMission, compteRendu?: string) =>
  ecrire({
    missions: etat.missions.map((m) =>
      m.code === code ? { ...m, statut, ...(compteRendu !== undefined ? { compteRendu } : {}) } : m,
    ),
  })

export const refuserMission = (code: string) =>
  ecrire({ missions: etat.missions.filter((m) => m.code !== code) })

export const basculerCreneau = (jour: string, moment: keyof CreneauJour) =>
  ecrire({
    planning: {
      ...etat.planning,
      [jour]: { ...etat.planning[jour], [moment]: !etat.planning[jour][moment] },
    },
  })

export const basculerZone = (zone: string) =>
  ecrire({
    zonesActives: etat.zonesActives.includes(zone)
      ? etat.zonesActives.filter((z) => z !== zone)
      : [...etat.zonesActives, zone],
  })

export const basculerPause = () => ecrire({ enPause: !etat.enPause })

export const envoyerMessage = (texte: string) => {
  const heure = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
  ecrire({
    messages: [
      ...etat.messages,
      {
        id: `m-${Date.now()}`,
        auteur: 'prestataire',
        nom: 'Moussa Diallo',
        texte: texte.trim(),
        date: `Aujourd’hui · ${heure}`,
      },
    ],
  })
}

export const deposerCandidature = (c: Omit<Candidature, 'date'>) =>
  ecrire({
    candidatures: [{ ...c, date: new Date().toISOString() }, ...etat.candidatures],
  })
