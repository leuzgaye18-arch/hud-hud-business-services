// Fonction Edge « alerte-equipe » : notification sur les téléphones de l'équipe (Web Push).
//
// Deux appels possibles :
//  - { code }       envoyé par la base à chaque nouvelle demande (migration 0012). Pas de secret :
//                   la demande doit exister, dater de moins de 10 minutes et ne pas avoir déjà été signalée.
//  - { essai: true } envoyé depuis l'administration par un administrateur connecté : alerte d'essai
//                   vers ses propres appareils seulement.
//
// Secrets à créer dans Supabase (Edge Functions → Secrets) : VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY.
// SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont fournis automatiquement par Supabase.
// Réglage de la fonction : « Verify JWT » désactivé (la base l'appelle sans jeton).

import webpush from 'npm:web-push@3.6.7'
import { createClient } from 'npm:@supabase/supabase-js@2'

const ORIGINE_SITE = 'https://hud-hud-business.vercel.app'
const entetesCors = {
  'Access-Control-Allow-Origin': ORIGINE_SITE,
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const repondre = (corps: unknown, statut = 200) =>
  new Response(JSON.stringify(corps), { status: statut, headers: { ...entetesCors, 'Content-Type': 'application/json' } })

const fcfa = (n: number) => `${n.toLocaleString('fr-FR').replace(/\u202f|\u00a0/g, ' ')} FCFA`

type Abonnement = { endpoint: string; p256dh: string; auth: string }

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: entetesCors })
  if (req.method !== 'POST') return repondre({ erreur: 'methode' }, 405)

  const publique = Deno.env.get('VAPID_PUBLIC_KEY')
  const privee = Deno.env.get('VAPID_PRIVATE_KEY')
  if (!publique || !privee) return repondre({ erreur: 'cles_vapid_manquantes' }, 500)
  webpush.setVapidDetails('mailto:contact@hudhud-services.sn', publique, privee)

  const base = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const corps = await req.json().catch(() => ({}))

  let message: { titre: string; texte: string; url: string; tag: string }
  let abonnes: Abonnement[] = []

  if (corps?.essai === true) {
    // Alerte d'essai : seulement pour l'administrateur qui la demande.
    const jeton = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
    const { data: utilisateur } = await base.auth.getUser(jeton)
    const id = utilisateur?.user?.id
    if (!id) return repondre({ erreur: 'non_connecte' }, 401)
    const { data: admin } = await base.from('administrateurs').select('user_id').eq('user_id', id).maybeSingle()
    if (!admin) return repondre({ erreur: 'acces_refuse' }, 403)
    const { data } = await base.from('abonnements_push').select('endpoint, p256dh, auth').eq('user_id', id)
    abonnes = data ?? []
    message = {
      titre: 'Alerte d’essai Hud Hud',
      texte: 'Les alertes fonctionnent sur cet appareil. Vous serez prévenu à chaque nouvelle demande de devis.',
      url: '/admin/dossiers',
      tag: 'essai',
    }
  } else {
    const code = typeof corps?.code === 'string' ? corps.code.slice(0, 40) : ''
    if (!code) return repondre({ erreur: 'code' }, 400)
    // Marque la demande d'abord : un second appel pour le même code ne renvoie rien.
    const { data: d } = await base
      .from('demandes')
      .update({ alerte_envoyee_le: new Date().toISOString() })
      .eq('code', code)
      .is('alerte_envoyee_le', null)
      .gte('creee_le', new Date(Date.now() - 10 * 60_000).toISOString())
      .select('code, zone, estimation_min, estimation_max, appareils (nom, service)')
      .maybeSingle()
    if (!d) return repondre({ envoye: 0, raison: 'demande_inconnue_ancienne_ou_deja_signalee' })
    const appareil = (Array.isArray(d.appareils) ? d.appareils[0] : d.appareils) as { nom: string; service: string } | null
    const { data } = await base.from('abonnements_push').select('endpoint, p256dh, auth')
    abonnes = data ?? []
    message = {
      titre: `Nouvelle demande · ${appareil?.service ?? 'Devis'}`,
      texte: `${appareil?.nom ?? 'Appareil'} · ${d.zone} · ${fcfa(d.estimation_min)} – ${fcfa(d.estimation_max)}. Dossier ${d.code}.`,
      url: `/admin/missions/${encodeURIComponent(d.code)}`,
      tag: d.code,
    }
  }

  const charge = JSON.stringify(message)
  const resultats = await Promise.allSettled(
    abonnes.map((a) =>
      webpush.sendNotification({ endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } }, charge, { TTL: 86_400, urgency: 'high' }),
    ),
  )
  // Un appareil désinstallé ou désabonné répond 404 ou 410 : on l'oublie.
  const perimes = abonnes.filter((_, i) => {
    const r = resultats[i]
    return r.status === 'rejected' && [404, 410].includes((r.reason as { statusCode?: number })?.statusCode ?? 0)
  })
  if (perimes.length) await base.from('abonnements_push').delete().in('endpoint', perimes.map((a) => a.endpoint))

  return repondre({
    envoye: resultats.filter((r) => r.status === 'fulfilled').length,
    echecs: resultats.filter((r) => r.status === 'rejected').length,
    retires: perimes.length,
  })
})
