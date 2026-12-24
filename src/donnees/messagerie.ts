import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import {
  compterMesNonLus,
  compterNonLusAdmin,
  ecrireCoordination,
  ecrirePrestataire,
  lireMesMessages,
  lireMessagesPrestataire,
  type MessageFil,
} from '../serveur'

/**
 * Messagerie interne entre la coordination et les prestataires (migration 0014).
 * Le fil ouvert se relit toutes les 15 secondes, le compte des non lus chaque minute,
 * et les deux au retour sur l'onglet.
 */

export type { MessageFil }

const erreurs: Record<string, string> = {
  message_vide: 'Écrivez votre message.',
  message_trop_long: 'Message trop long : 2 000 caractères au plus.',
  mission_introuvable: 'Ce code ne correspond à aucune de vos missions. Vérifiez-le ou laissez le champ vide.',
  trop_de_messages: 'Trop de messages aujourd’hui. Appelez la coordination si c’est urgent.',
  prestataire_introuvable: 'Ce prestataire n’est plus validé : il ne peut pas recevoir de message.',
  acces_refuse: 'Votre accès n’est plus ouvert. Reconnectez-vous.',
}

export const erreurMessage = (e: unknown) =>
  erreurs[(e as { message?: string })?.message ?? ''] ?? 'Envoi impossible pour le moment. Vérifiez votre connexion et réessayez.'

/** Relit quand l'onglet est visible : tout de suite, toutes les `ms` millisecondes et au retour sur l'onglet. */
function useRelecture(relire: () => void, ms: number, actif: boolean) {
  const dernier = useRef(relire)
  useEffect(() => {
    dernier.current = relire
  })
  useEffect(() => {
    if (!actif) return
    const tour = () => document.visibilityState === 'visible' && dernier.current()
    tour()
    const minuterie = setInterval(tour, ms)
    document.addEventListener('visibilitychange', tour)
    return () => {
      clearInterval(minuterie)
      document.removeEventListener('visibilitychange', tour)
    }
  }, [ms, actif])
}

type Fil = { etat: 'chargement' | 'pret' | 'erreur'; messages: MessageFil[] }

/** Un fil ouvert à l'écran, et l'envoi d'un message dans ce fil. */
function useFil(lire: () => Promise<MessageFil[]>, ecrire: (texte: string, code: string) => Promise<MessageFil>, actif: boolean, cle: string) {
  const [fil, setFil] = useState<Fil>({ etat: 'chargement', messages: [] })
  const tour = useRef(0)

  useEffect(() => {
    tour.current++
    setFil({ etat: 'chargement', messages: [] })
  }, [cle])

  const relire = useCallback(() => {
    const moi = ++tour.current
    lire().then(
      (messages) => moi === tour.current && setFil({ etat: 'pret', messages }),
      // Une coupure garde le fil déjà affiché.
      () => moi === tour.current && setFil((f) => (f.etat === 'pret' ? f : { etat: 'erreur', messages: [] })),
    )
  }, [lire])

  useRelecture(relire, 15_000, actif)

  /** Rend un message d'erreur, ou une chaîne vide quand le message est parti. */
  const envoyer = useCallback(
    async (texte: string, code: string) => {
      try {
        const m = await ecrire(texte, code)
        tour.current++
        setFil((f) => ({ etat: 'pret', messages: [...f.messages.filter((x) => x.id !== m.id), m] }))
        return ''
      } catch (e) {
        return erreurMessage(e)
      }
    },
    [ecrire],
  )

  return { ...fil, envoyer, relire }
}

/* ---------- Côté prestataire ---------- */

let nonLusPrestataire = 0
const abonnesPrestataire = new Set<() => void>()
const changerNonLus = (n: number) => {
  nonLusPrestataire = n
  abonnesPrestataire.forEach((f) => f())
}

/** Pastille du menu prestataire : messages de la coordination pas encore lus. */
export function useNonLusPrestataire(actif: boolean) {
  useRelecture(() => void compterMesNonLus().then(changerNonLus, () => undefined), 60_000, actif)
  return useSyncExternalStore(
    (f) => {
      abonnesPrestataire.add(f)
      return () => abonnesPrestataire.delete(f)
    },
    () => (actif ? nonLusPrestataire : 0),
  )
}

const lireFilPrestataire = async () => {
  const messages = await lireMesMessages()
  changerNonLus(0)
  return messages
}

export const useFilPrestataire = (actif: boolean) => useFil(lireFilPrestataire, ecrireCoordination, actif, 'moi')

/* ---------- Côté administration ---------- */

let nonLusAdmin: Record<string, number> = {}
const abonnesAdmin = new Set<() => void>()
const changerNonLusAdmin = (n: Record<string, number>) => {
  nonLusAdmin = n
  abonnesAdmin.forEach((f) => f())
}

/** Relancée par MiseEnPageAdmin avec les autres données (ouverture, retour sur l'onglet, chaque minute). */
export const relireNonLusAdmin = () => void compterNonLusAdmin().then(changerNonLusAdmin, () => undefined)

/** Messages des prestataires pas encore lus par l'équipe, par prestataire. */
export const useNonLusAdmin = () =>
  useSyncExternalStore(
    (f) => {
      abonnesAdmin.add(f)
      return () => abonnesAdmin.delete(f)
    },
    () => nonLusAdmin,
  )

export function useFilAdmin(prestataire: string, actif: boolean) {
  const lire = useCallback(async () => {
    const messages = await lireMessagesPrestataire(prestataire)
    if (nonLusAdmin[prestataire]) {
      const { [prestataire]: _lu, ...reste } = nonLusAdmin
      changerNonLusAdmin(reste)
    }
    return messages
  }, [prestataire])
  const ecrire = useCallback((texte: string, code: string) => ecrirePrestataire(prestataire, texte, code), [prestataire])
  return useFil(lire, ecrire, actif, prestataire)
}

/** « 14:05 » aujourd'hui, sinon « 23/12 14:05 ». */
export function heureMessage(iso: string) {
  const d = new Date(iso)
  const heure = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
  return d.toDateString() === new Date().toDateString()
    ? heure
    : `${d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })} ${heure}`
}
