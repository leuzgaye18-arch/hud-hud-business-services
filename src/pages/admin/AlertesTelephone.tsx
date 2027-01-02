import { BellRing } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Bouton } from '../../components/Bouton'
import { useNotifier } from '../../components/Notifications'
import { Badge, Carte, PastilleIcone } from '../../components/ui'
import {
  activerAlertes,
  AlertesRefusees,
  desactiverAlertes,
  lireDerniereAlerte,
  lireEtatAlertes,
  testerAlertes,
  type EtatAlertes,
} from '../../donnees/alertesTelephone'
import { dateFr } from '../../donnees/dates'
import styles from './AlertesTelephone.module.css'

const explications: Record<EtatAlertes, string> = {
  indisponible: 'Ce navigateur ne reçoit pas de notifications. Utilisez Chrome sur Android, ou l’application installée sur iPhone.',
  installer:
    'Sur iPhone et iPad, Apple n’envoie les notifications qu’aux applications installées : touchez Partager, puis « Sur l’écran d’accueil », et ouvrez l’administration depuis cette icône.',
  refusees:
    'Les notifications sont bloquées pour ce site. Autorisez-les dans les réglages du téléphone ou du navigateur (Notifications), puis revenez ici.',
  inactives: 'Recevez une notification sur cet appareil à chaque nouvelle demande de devis, même application fermée.',
  actives: 'Cet appareil reçoit une notification à chaque nouvelle demande de devis. Touchez-la pour ouvrir le dossier.',
}

/** Alertes téléphone de l'équipe : chaque appareil s'abonne séparément. */
export function AlertesTelephone() {
  const notifier = useNotifier()
  const [etat, setEtat] = useState<EtatAlertes | 'lecture'>('lecture')
  const [envoi, setEnvoi] = useState(false)
  const [derniere, setDerniere] = useState<string | null>(null)

  useEffect(() => {
    lireEtatAlertes()
      .then(setEtat)
      .catch(() => setEtat('inactives'))
  }, [])

  useEffect(() => {
    if (etat === 'actives') void lireDerniereAlerte().then(setDerniere)
  }, [etat])

  const agir = async (action: () => Promise<void>) => {
    setEnvoi(true)
    try {
      await action()
    } catch (e) {
      if (e instanceof AlertesRefusees) {
        notifier('Notifications refusées', 'Autorisez les notifications pour ce site, puis réessayez.', 'erreur')
      } else {
        notifier('Action impossible', 'Vérifiez votre connexion, puis réessayez.', 'erreur')
      }
    } finally {
      setEtat(await lireEtatAlertes().catch(() => 'inactives' as const))
      setEnvoi(false)
    }
  }

  if (etat === 'lecture') return null
  return (
    <Carte>
      <div className={styles.carte}>
        <PastilleIcone icone={BellRing} ton={etat === 'actives' ? 'succes' : 'orange'} />
        <div className={styles.texte}>
          <h2>
            Alertes sur cet appareil{' '}
            <Badge ton={etat === 'actives' ? 'succes' : 'neutre'}>{etat === 'actives' ? 'Activées' : 'Désactivées'}</Badge>
          </h2>
          <p>{explications[etat]}</p>
          {etat === 'actives' && derniere && <p className={styles.derniere}>Dernière alerte reçue : {dateFr(derniere)}</p>}
        </div>
        <div className={styles.actions}>
          {etat === 'inactives' && (
            <Bouton chargement={envoi} onClick={() => void agir(activerAlertes)}>
              Activer les alertes
            </Bouton>
          )}
          {etat === 'actives' && (
            <>
              <Bouton
                variante="marine"
                chargement={envoi}
                onClick={() =>
                  void agir(async () => {
                    const { envoye: n, courriel, whatsapp } = await testerAlertes()
                    notifier(
                      n ? 'Alerte d’essai envoyée' : 'Aucun appareil joint',
                      n ? 'Elle doit apparaître dans quelques secondes.' : 'Désactivez puis réactivez les alertes sur cet appareil.',
                      n ? 'succes' : 'erreur',
                    )
                    if (courriel === 'envoye') notifier('Courriel d’essai envoyé', 'Regardez la boîte de réception de l’adresse d’alerte (et les indésirables).')
                    if (courriel === 'echec')
                      notifier('Courriel non envoyé', 'Resend a refusé l’envoi : vérifiez la clé et l’adresse dans les secrets Supabase.', 'erreur')
                    if (whatsapp === 'envoye') notifier('WhatsApp d’essai envoyé', 'Il doit arriver sur le numéro configuré dans CallMeBot.')
                    if (whatsapp === 'echec')
                      notifier('WhatsApp non envoyé', 'CallMeBot a refusé l’envoi : vérifiez le numéro et la clé dans le secret CALLMEBOT_WHATSAPP.', 'erreur')
                  })
                }
              >
                Envoyer une alerte d’essai
              </Bouton>
              <Bouton variante="contour" disabled={envoi} onClick={() => void agir(desactiverAlertes)}>
                Désactiver
              </Bouton>
            </>
          )}
        </div>
      </div>
    </Carte>
  )
}
