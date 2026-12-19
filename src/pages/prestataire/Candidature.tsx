import { CheckCircle2, MessageCircle, Send } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Bouton, BoutonExterne } from '../../components/Bouton'
import { useNotifier } from '../../components/Notifications'
import { Carte, Champ, Encart, EnTetePage, Liste, Page, Zone } from '../../components/ui'
import {
  deposerCandidature,
  specialitesDispo,
  usePrestataire,
} from '../../donnees/prestataire'
import { contact } from '../../mise-en-page/contact'
import { zones } from '../../mise-en-page/zones'
import { lireNumero } from '../devis/telephone'
import { deposerCandidatureServeur, ErreurEnvoi, serveurActif } from '../../serveur'
import styles from './prestataire.module.css'

/** Formulaire de candidature pour rejoindre le réseau de techniciens Hud Hud. */
export function Candidature() {
  const { candidatures } = usePrestataire()
  const notifier = useNotifier()
  const [nom, setNom] = useState('')
  const [telephone, setTelephone] = useState('')
  const [specialites, setSpecialites] = useState<string[]>([specialitesDispo[0]])
  const [zonesChoisies, setZonesChoisies] = useState<string[]>([zones[0]])
  const [experience, setExperience] = useState('2 à 5 ans')
  const [presentation, setPresentation] = useState('')
  const [erreur, setErreur] = useState<string | undefined>()
  const [envoye, setEnvoye] = useState(false)
  const [envoi, setEnvoi] = useState(false)

  const basculer = (liste: string[], val: string, setter: (next: string[]) => void) =>
    setter(liste.includes(val) ? liste.filter((x) => x !== val) : [...liste, val])

  async function soumettre(e: FormEvent) {
    e.preventDefault()
    if (envoi) return
    if (nom.trim().length < 2) {
      setErreur('Saisissez votre nom complet.')
      return
    }
    const tel = lireNumero(telephone)
    if ('erreur' in tel) {
      setErreur(tel.erreur)
      return
    }
    if (specialites.length === 0 || zonesChoisies.length === 0) {
      setErreur('Sélectionnez au moins une spécialité et une zone d’intervention.')
      return
    }
    setErreur(undefined)
    const dossier = {
      nom: nom.trim(),
      telephone: tel.numero,
      specialites,
      zones: zonesChoisies,
      experience,
      presentation: presentation.trim(),
    }

    if (serveurActif) {
      setEnvoi(true)
      try {
        await deposerCandidatureServeur(dossier)
      } catch (err) {
        setErreur(
          err instanceof ErreurEnvoi
            ? err.message
            : 'Envoi impossible pour le moment. Vérifiez votre connexion et réessayez.',
        )
        setEnvoi(false)
        return
      }
      setEnvoi(false)
    }

    deposerCandidature(dossier)
    setEnvoye(true)
    notifier(
      'Candidature enregistrée',
      serveurActif ? `${nom.trim()} (transmise à Hud Hud)` : `${nom.trim()} (démonstration locale)`,
    )
  }

  return (
    <Page serre>
      <EnTetePage
        fil={[
          { libelle: 'Prestataire', vers: '/prestataire' },
          { libelle: 'Devenir prestataire' },
        ]}
        titre="Rejoindre le réseau Hud Hud"
      >
        Vous êtes technicien informatique, réseau, vidéosurveillance ou téléphonie à Dakar ? Déposez votre candidature.
      </EnTetePage>

      {envoye ? (
        <Carte>
          <Encart ton="succes">
            <CheckCircle2 size={16} aria-hidden="true" /> Merci <strong>{nom}</strong> ! Votre candidature est enregistrée localement ({candidatures.length} déposée(s)).
          </Encart>
          <div className={styles.actions}>
            <BoutonExterne
              href={`${contact.whatsappLien}?text=${encodeURIComponent(`Bonjour Hud Hud, je souhaite rejoindre votre réseau prestataires. Nom : ${nom}. Spécialités : ${specialites.join(', ')}. Zones : ${zonesChoisies.join(', ')}.`)}`}
            >
              <MessageCircle size={16} aria-hidden="true" />
              Envoyer aussi sur WhatsApp
            </BoutonExterne>
            <Bouton variante="contour" taille="large" onClick={() => { setEnvoye(false); setNom(''); setTelephone(''); setPresentation('') }}>
              Nouvelle candidature
            </Bouton>
          </div>
        </Carte>
      ) : (
        <Carte titre="Votre profil technicien">
          <form className={styles.formulaire} onSubmit={soumettre} noValidate>
            <div className={styles.grille}>
              <Champ
                label="Nom complet"
                placeholder="Ex. Ibrahima Sarr"
                value={nom}
                onChange={(e) => { setNom(e.target.value); setErreur(undefined) }}
              />
              <Champ
                label="Téléphone (WhatsApp)"
                placeholder="+221 77 123 45 67"
                type="tel"
                value={telephone}
                onChange={(e) => { setTelephone(e.target.value); setErreur(undefined) }}
              />
            </div>

            <Liste label="Expérience" value={experience} onChange={(e) => setExperience(e.target.value)}>
              <option value="Moins de 2 ans">Moins de 2 ans</option>
              <option value="2 à 5 ans">2 à 5 ans</option>
              <option value="Plus de 5 ans">Plus de 5 ans</option>
            </Liste>

            <div>
              <p style={{ marginBottom: 8, color: 'var(--texte-titre)', font: '600 13px/18px var(--police-corps)' }}>
                Spécialités
              </p>
              <div className={styles.puces}>
                {specialitesDispo.map((s) => {
                  const actif = specialites.includes(s)
                  return (
                    <button
                      key={s}
                      type="button"
                      className={`${styles.puce} ${actif ? styles.puceActive : ''}`}
                      aria-pressed={actif}
                      onClick={() => basculer(specialites, s, setSpecialites)}
                    >
                      {s}
                    </button>
                  )
                })}
              </div>
            </div>

            <div>
              <p style={{ marginBottom: 8, color: 'var(--texte-titre)', font: '600 13px/18px var(--police-corps)' }}>
                Zones d’intervention
              </p>
              <div className={styles.puces}>
                {zones.map((z) => {
                  const actif = zonesChoisies.includes(z)
                  return (
                    <button
                      key={z}
                      type="button"
                      className={`${styles.puce} ${actif ? styles.puceActive : ''}`}
                      aria-pressed={actif}
                      onClick={() => basculer(zonesChoisies, z, setZonesChoisies)}
                    >
                      {z}
                    </button>
                  )
                })}
              </div>
            </div>

            <Zone
              label="Présentation & matériel personnel (optionnel)"
              placeholder="Outillage disponible, certifications, références…"
              rows={3}
              value={presentation}
              onChange={(e) => setPresentation(e.target.value)}
            />

            {erreur && <Encart ton="erreur" role="alert">{erreur}</Encart>}

            <div className={styles.actions}>
              <Bouton type="submit" variante="primaire" taille="large" disabled={envoi}>
                <Send size={16} aria-hidden="true" />
                {envoi ? 'Envoi en cours…' : 'Déposer ma candidature'}
              </Bouton>
            </div>
          </form>
        </Carte>
      )}
    </Page>
  )
}
