import { Briefcase, Calendar, History, MessageSquare } from 'lucide-react'
import type { ReactNode } from 'react'
import { PageConnexion } from '../../components/Connexion'
import { Encart } from '../../components/ui'
import { contact } from '../../mise-en-page/contact'
import { lireNumero } from '../devis/telephone'

const points = [
  [Briefcase, 'Suivi de vos dossiers en temps réel'],
  [Calendar, 'Commandes de matériel et abonnements TPE'],
  [MessageSquare, 'Factures et garanties écrites au même endroit'],
  [History, 'Historique de vos interventions'],
] as const

export const PageCompte = ({ children }: { children: ReactNode }) => (
  <PageConnexion
    accueil="/client"
    site="Espace Client"
    accroche="Suivez vos demandes en toute simplicité"
    points={points}
    bas={`Besoin d’aide ? ${contact.telephone}`}
  >
    {children}
  </PageConnexion>
)

/** À retirer quand les comptes seront reliés au serveur. */
export const NoteCompte = ({ children }: { children?: ReactNode }) => (
  <Encart ton="attente" rond={false}>
    Démonstration : les comptes restent dans ce navigateur. N’utilisez pas un vrai mot de passe. {children}
  </Encart>
)

export type Verification = { nom: string; contact: string; nouveau?: boolean }

/** Téléphone sénégalais remis en forme, ou courriel. */
export function lireContact(saisie: string): { contact: string } | { erreur: string } {
  const texte = saisie.trim()
  if (texte.includes('@'))
    return /^\S+@\S+\.\S{2,}$/.test(texte) ? { contact: texte } : { erreur: 'Courriel non reconnu. Exemple : nom@exemple.sn.' }
  const lu = lireNumero(texte)
  return 'erreur' in lu ? lu : { contact: lu.numero }
}
