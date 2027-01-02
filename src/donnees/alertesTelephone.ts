import { installee, iphone } from '../application'
import { clientAdmin, serveurActif } from '../serveur'

/**
 * Alertes téléphone de l'équipe (Web Push) : une notification à chaque nouvelle demande de devis.
 * La clé publique VAPID est faite pour être publique ; la clé privée reste dans les secrets Supabase
 * (fonction Edge « alerte-equipe », voir supabase/functions/alerte-equipe et la migration 0012).
 */
const CLE_PUBLIQUE_VAPID = 'BCz2xg-sQ4AnlpqnVYZr3SvokxW2-2SPrUJaclU2Pw6gvrhTTiwx4o4Ly20ommMXPEQbJcGIVeKr5GMdl-vaOgc'

/**
 * indisponible : navigateur sans notifications ;
 * installer : iPhone ou iPad où l'application n'est pas encore sur l'écran d'accueil (exigé par Apple) ;
 * refusees : notifications bloquées dans les réglages ;
 * inactives / actives : selon que cet appareil reçoit les alertes.
 */
export type EtatAlertes = 'indisponible' | 'installer' | 'refusees' | 'inactives' | 'actives'

const prisEnCharge = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

const versOctets = (b64: string) => {
  const brut = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(brut, (c) => c.charCodeAt(0))
}

const enregistrement = () => navigator.serviceWorker.register('/sw.js')

/** Nom lisible de l'appareil, pour s'y retrouver dans la liste des abonnés. */
const nomAppareil = () => {
  const ua = navigator.userAgent
  const systeme = iphone ? 'iPhone / iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'Mac' : 'Autre'
  const navigateur = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : ''
  return `${systeme}${navigateur ? ` · ${navigateur}` : ''}${installee ? ' · application' : ''}`
}

export async function lireEtatAlertes(): Promise<EtatAlertes> {
  if (!prisEnCharge()) return iphone && !installee ? 'installer' : 'indisponible'
  if (Notification.permission === 'denied') return 'refusees'
  const abonnement = await (await navigator.serviceWorker.getRegistration('/'))?.pushManager.getSubscription()
  if (!abonnement || Notification.permission !== 'granted') return 'inactives'
  if (!serveurActif) return 'actives'
  const { data, error } = await (await clientAdmin()).rpc('admin_alertes_actives', { p_endpoint: abonnement.endpoint })
  if (error) throw error
  return data ? 'actives' : 'inactives'
}

/** Date de la dernière alerte reçue par cet appareil (migration 0044) ; null si aucune ou si la note n'est pas passée. */
export async function lireDerniereAlerte(): Promise<string | null> {
  if (!serveurActif || !prisEnCharge()) return null
  const abonnement = await (await navigator.serviceWorker.getRegistration('/'))?.pushManager.getSubscription()
  if (!abonnement) return null
  const { data, error } = await (await clientAdmin()).rpc('admin_derniere_alerte', { p_endpoint: abonnement.endpoint })
  return error ? null : ((data as string | null) ?? null)
}

export class AlertesRefusees extends Error {}

export async function activerAlertes() {
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') throw new AlertesRefusees()
  const reg = await enregistrement()
  await navigator.serviceWorker.ready
  const abonnement =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: versOctets(CLE_PUBLIQUE_VAPID) }))
  if (!serveurActif) return
  const { keys } = abonnement.toJSON()
  const { error } = await (await clientAdmin()).rpc('admin_activer_alertes', {
    p_endpoint: abonnement.endpoint,
    p_p256dh: keys?.p256dh,
    p_auth: keys?.auth,
    p_appareil: nomAppareil(),
  })
  if (error) throw error
}

export async function desactiverAlertes() {
  const abonnement = await (await navigator.serviceWorker.getRegistration('/'))?.pushManager.getSubscription()
  if (!abonnement) return
  if (serveurActif) {
    const { error } = await (await clientAdmin()).rpc('admin_desactiver_alertes', { p_endpoint: abonnement.endpoint })
    if (error) throw error
  }
  await abonnement.unsubscribe()
}

type Canal = 'envoye' | 'non_configure' | 'echec'
/** envoye : appareils joints ; courriel et whatsapp : 'envoye', 'non_configure' ou 'echec' (absents avant la mise à jour de la fonction). */
export type ResultatEssai = { envoye: number; courriel?: Canal; whatsapp?: Canal }

/** Envoie une alerte d'essai à cet administrateur (en démonstration : affichée sur place). */
export async function testerAlertes(): Promise<ResultatEssai> {
  if (!serveurActif) {
    const reg = await enregistrement()
    await navigator.serviceWorker.ready
    await reg.showNotification('Alerte d’essai Hud Hud', {
      body: 'Démonstration : voici à quoi ressemblera une alerte de nouvelle demande.',
      icon: '/icones/admin-192.png',
      data: { url: '/admin/dossiers' },
    })
    return { envoye: 1 }
  }
  const { data, error } = await (await clientAdmin()).functions.invoke('alerte-equipe', { body: { essai: true } })
  if (error) throw error
  const r = (data ?? {}) as Partial<ResultatEssai>
  return { envoye: r.envoye ?? 0, courriel: r.courriel, whatsapp: r.whatsapp }
}
