// Fonction Edge « alerte-equipe » : notification sur les téléphones de l'équipe (Web Push)
// et, si les secrets Resend sont réglés, courriel à l'adresse d'alerte de l'équipe.
//
// Deux appels possibles :
//  - { code }       envoyé par la base à chaque nouvelle demande (migration 0012). Pas de secret :
//                   la demande doit exister, dater de moins de 10 minutes et ne pas avoir déjà été signalée.
//  - { essai: true } envoyé depuis l'administration par un administrateur connecté : alerte d'essai
//                   vers ses propres appareils, et courriel d'essai à l'adresse d'alerte.
//
// Secrets à créer dans Supabase (Edge Functions → Secrets) : VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY.
// Courriel (facultatif) : RESEND_API_KEY et ALERTE_COURRIEL (adresse qui reçoit les alertes).
// ALERTE_EXPEDITEUR (facultatif) : « Hud Hud <alertes@votre-domaine> » une fois le domaine vérifié chez Resend ;
// sans lui, l'expéditeur de test de Resend est utilisé (il n'envoie qu'à l'adresse du compte Resend).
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
const html = (t: string) =>
  t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

type Abonnement = { endpoint: string; p256dh: string; auth: string }
type Message = { titre: string; texte: string; url: string; tag: string; lignes: [string, string][] }

/** Courriel d'alerte. Rend 'envoye', 'non_configure' ou 'echec' ; une panne ici ne bloque jamais la notification. */
async function envoyerCourriel(m: Message): Promise<'envoye' | 'non_configure' | 'echec'> {
  const cle = Deno.env.get('RESEND_API_KEY')
  const destinataire = Deno.env.get('ALERTE_COURRIEL')
  if (!cle || !destinataire) return 'non_configure'
  const lien = `${ORIGINE_SITE}${m.url}`
  const corps = `<!doctype html><html lang="fr"><body style="margin:0;background:#f8fafc;font-family:Arial,sans-serif;color:#0b2545">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px">
<tr><td style="padding:20px 24px;background:#0b2545;border-radius:14px 14px 0 0;color:#ffffff;font-size:13px;letter-spacing:.5px">HUD HUD · ALERTE ÉQUIPE</td></tr>
<tr><td style="padding:24px">
<h1 style="margin:0 0 8px;font-size:20px;line-height:26px">${html(m.titre)}</h1>
<p style="margin:0 0 16px;font-size:15px;line-height:22px;color:#334155">${html(m.texte)}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;line-height:20px">
${m.lignes
  .map(
    ([nom, valeur]) =>
      `<tr><td style="padding:6px 0;color:#64748b;width:130px;vertical-align:top">${html(nom)}</td><td style="padding:6px 0;white-space:pre-line">${html(valeur)}</td></tr>`,
  )
  .join('\n')}
</table>
<p style="margin:24px 0 0"><a href="${html(lien)}" style="display:inline-block;padding:12px 20px;background:#f4792a;color:#0b2545;font-weight:bold;text-decoration:none;border-radius:10px">Ouvrir le dossier dans l’administration</a></p>
</td></tr></table>
<p style="font-size:12px;color:#94a3b8">Courriel automatique envoyé à l’équipe Hud Hud. La photo et les coordonnées du client sont dans l’administration.</p>
</td></tr></table></body></html>`
  try {
    const reponse = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${cle}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: Deno.env.get('ALERTE_EXPEDITEUR') || 'Hud Hud <onboarding@resend.dev>',
        to: destinataire.split(',').map((a) => a.trim()).filter(Boolean),
        subject: m.titre,
        html: corps,
        text: `${m.titre}\n\n${m.texte}\n\n${m.lignes.map(([n, v]) => `${n} : ${v}`).join('\n')}\n\n${lien}`,
      }),
    })
    if (!reponse.ok) console.error('Courriel refusé par Resend', reponse.status, await reponse.text())
    return reponse.ok ? 'envoye' : 'echec'
  } catch (e) {
    console.error('Courriel non envoyé', e)
    return 'echec'
  }
}

/**
 * WhatsApp d'alerte par CallMeBot (gratuit, pour s'écrire à soi-même).
 * Secret CALLMEBOT_WHATSAPP : « numéro:clé », plusieurs séparés par des virgules
 * (chaque numéro reçoit sa propre clé de CallMeBot). Une panne ici ne bloque rien.
 */
async function envoyerWhatsapp(m: Message): Promise<'envoye' | 'non_configure' | 'echec'> {
  const reglage = Deno.env.get('CALLMEBOT_WHATSAPP')
  const destinataires = (reglage ?? '')
    .split(',')
    .map((d) => d.trim().split(':'))
    .filter(([numero, cle]) => numero && cle)
  if (!destinataires.length) return 'non_configure'
  const texte = `*${m.titre}*\n${m.texte}\n\n${ORIGINE_SITE}${m.url}`
  const envois = await Promise.all(
    destinataires.map(async ([numero, cle]) => {
      try {
        const adresse = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(numero.trim())}&text=${encodeURIComponent(texte)}&apikey=${encodeURIComponent(cle.trim())}`
        const reponse = await fetch(adresse)
        const retour = await reponse.text()
        const bon = reponse.ok && !/error|invalid|not active/i.test(retour)
        if (!bon) console.error('WhatsApp refusé par CallMeBot', reponse.status, retour.slice(0, 300))
        return bon
      } catch (e) {
        console.error('WhatsApp non envoyé', e)
        return false
      }
    }),
  )
  return envois.some(Boolean) ? 'envoye' : 'echec'
}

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

  let message: Message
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
      texte: 'Les alertes fonctionnent. Vous serez prévenu à chaque nouvelle demande de devis.',
      url: '/admin/dossiers',
      tag: 'essai',
      lignes: [['Envoyée le', new Date().toLocaleString('fr-FR', { timeZone: 'Africa/Dakar' })]],
    }
  } else if (typeof corps?.difficulte === 'string') {
    // Migration 0046 : difficulté signalée par un technicien. Marquée d'abord : un second appel ne renvoie rien.
    const { data: x } = await base
      .from('difficultes_missions')
      .update({ alerte_envoyee_le: new Date().toISOString() })
      .eq('id', corps.difficulte.slice(0, 40))
      .is('alerte_envoyee_le', null)
      .gte('cree_le', new Date(Date.now() - 10 * 60_000).toISOString())
      .select('type, texte, demandes (code, zone, appareils (nom)), candidatures_prestataires (nom)')
      .maybeSingle()
    if (!x) return repondre({ envoye: 0, raison: 'difficulte_inconnue_ancienne_ou_deja_signalee' })
    const un = <T,>(v: T | T[] | null) => (Array.isArray(v) ? v[0] : v) ?? null
    const d = un(x.demandes as { code: string; zone: string; appareils: { nom: string } | { nom: string }[] | null } | null)
    const technicien = un(x.candidatures_prestataires as { nom: string } | { nom: string }[] | null)?.nom ?? 'Technicien'
    const types: Record<string, string> = {
      client_absent: 'Client absent',
      acces_impossible: 'Accès impossible',
      piece_manquante: 'Pièce manquante',
      securite: 'Problème de sécurité',
    }
    const type = types[x.type] ?? 'Autre difficulté'
    const code = d?.code ?? ''
    const { data } = await base.from('abonnements_push').select('endpoint, p256dh, auth')
    abonnes = data ?? []
    message = {
      titre: `Difficulté signalée · ${code}`,
      texte: `${type} · ${technicien} : ${x.texte}`.slice(0, 300),
      url: `/admin/missions/${encodeURIComponent(code)}`,
      tag: `difficulte-${code}`,
      lignes: [
        ['Dossier', code],
        ['Technicien', technicien],
        ['Difficulté', type],
        ['Appareil', un(d?.appareils ?? null)?.nom ?? '—'],
        ['Zone', d?.zone ?? '—'],
        ['Détail', x.texte],
      ],
    }
  } else if (typeof corps?.reserve === 'string') {
    // Migration 0047 : réserve du client sur les travaux. Marquée d'abord : un second appel ne renvoie rien.
    const { data: x } = await base
      .from('demandes')
      .update({ reserve_alerte_le: new Date().toISOString() })
      .eq('code', corps.reserve.slice(0, 40))
      .eq('validation_client', 'reserve')
      .is('reserve_alerte_le', null)
      .gte('validation_client_le', new Date(Date.now() - 10 * 60_000).toISOString())
      .select('code, zone, reserve_texte, appareils (nom)')
      .maybeSingle()
    if (!x) return repondre({ envoye: 0, raison: 'reserve_inconnue_ancienne_ou_deja_signalee' })
    const un = <T,>(v: T | T[] | null) => (Array.isArray(v) ? v[0] : v) ?? null
    const { data } = await base.from('abonnements_push').select('endpoint, p256dh, auth')
    abonnes = data ?? []
    message = {
      titre: `Réserve du client · ${x.code}`,
      texte: (x.reserve_texte ?? '').slice(0, 300),
      url: `/admin/missions/${encodeURIComponent(x.code)}`,
      tag: `reserve-${x.code}`,
      lignes: [
        ['Dossier', x.code],
        ['Appareil', un(x.appareils as { nom: string } | { nom: string }[] | null)?.nom ?? '—'],
        ['Zone', x.zone ?? '—'],
        ['Réserve', x.reserve_texte ?? ''],
      ],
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
      .select('code, zone, detail, estimation_min, estimation_max, appareils (nom, service)')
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
      lignes: [
        ['Dossier', d.code],
        ['Appareil', appareil?.nom ?? '—'],
        ['Zone', d.zone],
        ['Estimation', `${fcfa(d.estimation_min)} – ${fcfa(d.estimation_max)}`],
        ...(d.detail ? ([['Détail', d.detail]] as [string, string][]) : []),
      ],
    }
  }

  // Le courriel et le WhatsApp partent en même temps que les notifications.
  const courriel = envoyerCourriel(message)
  const whatsapp = envoyerWhatsapp(message)
  const { lignes: _lignes, ...notification } = message
  const charge = JSON.stringify(notification)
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
  // Date de la dernière alerte reçue par chaque appareil (migration 0044 ; sans elle, la mise à jour échoue sans gêner l'envoi).
  const recus = abonnes.filter((_, i) => resultats[i].status === 'fulfilled')
  if (recus.length)
    await base.from('abonnements_push').update({ derniere_alerte_le: new Date().toISOString() }).in('endpoint', recus.map((a) => a.endpoint))

  return repondre({
    envoye: resultats.filter((r) => r.status === 'fulfilled').length,
    echecs: resultats.filter((r) => r.status === 'rejected').length,
    retires: perimes.length,
    courriel: await courriel,
    whatsapp: await whatsapp,
  })
})
