import { Check, Circle, MonitorCheck } from 'lucide-react'
import { useCallback, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bouton } from '../../components/Bouton'
import { Carte, Champ, Encart, Liste, Zone } from '../../components/ui'
import type { Equipement } from '../../donnees/equipements'
import { rechargerEspace } from '../../donnees/espaceClient'
import type { AdresseClient } from '../../donnees/organisations'
import { demanderInstallation } from '../../donnees/parcoursClient'
import { zones } from '../../mise-en-page/zones'
import { ChoixAdresse } from '../espace/ChoixAdresse'
import styles from './Parc.module.css'

/**
 * Note 0047 · « Faire installer cet équipement ».
 * Parcours B (appareil déjà à vous) : infos techniques et photo d'abord, puis Hud Hud vérifie la compatibilité.
 * Parcours A (acheté chez Hud Hud) : pas de vérification, la demande part directement.
 */
export function FaireInstaller({ e, ouvert, changer }: { e: Equipement; ouvert: boolean; changer: (o: boolean) => void }) {
  const naviguer = useNavigate()
  const hudhud = e.origine === 'hudhud'
  const infos = hudhud || Boolean(e.marque.trim() || e.modele.trim())
  const photo = hudhud || Boolean(e.photo)
  const pret = infos && photo
  const [v, setV] = useState({ zone: '', adresse: '', creneau: '', note: '' })
  const [erreur, setErreur] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const prendre = useCallback((a: AdresseClient) => setV((x) => ({ ...x, zone: a.zone, adresse: a.repere })), [])

  async function envoyer(ev: FormEvent) {
    ev.preventDefault()
    if (!v.zone) return setErreur('Choisissez votre quartier.')
    setEnvoi(true)
    setErreur('')
    const r = await demanderInstallation(e.id, v)
    setEnvoi(false)
    if (r.erreur) return setErreur(r.erreur)
    rechargerEspace()
    naviguer(`/client/suivi/${r.code}`, { state: { installation: true } })
  }

  return (
    <Carte titre="Faire installer cet équipement">
      {hudhud ? (
        <p>Acheté chez Hud Hud : pas de vérification, un technicien vient le poser. Hud Hud vous appelle pour le créneau et le tarif.</p>
      ) : (
        <>
          <p>Hud Hud vérifie d’abord que l’appareil peut être installé, à partir de sa fiche. Vous recevez la réponse sur le suivi, avec le motif.</p>
          <ul className={styles.etapesInstall} aria-label="Avant de demander">
            <li data-fait={infos || undefined}>
              {infos ? <Check size={16} aria-hidden="true" /> : <Circle size={16} aria-hidden="true" />}
              Marque ou modèle indiqué{infos ? '' : ' : utilisez « Modifier » ci-dessus'}
            </li>
            <li data-fait={photo || undefined}>
              {photo ? <Check size={16} aria-hidden="true" /> : <Circle size={16} aria-hidden="true" />}
              Photo de l’appareil{photo ? '' : ' : ajoutez-la dans « Documents »'}
            </li>
          </ul>
        </>
      )}
      {!ouvert ? (
        <Bouton variante="marine" onClick={() => changer(true)} disabled={!pret}>
          <MonitorCheck size={16} aria-hidden="true" /> Demander l’installation
        </Bouton>
      ) : (
        <form className={styles.formInstall} onSubmit={envoyer} noValidate>
          <ChoixAdresse id="adresse-installation" vide={!v.zone && !v.adresse} choisir={prendre} />
          <Liste label="Quartier" value={v.zone} onChange={(x) => setV({ ...v, zone: x.target.value })} required>
            <option value="">Choisir…</option>
            {zones.map((z) => (
              <option key={z}>{z}</option>
            ))}
          </Liste>
          <Champ label="Adresse ou point de repère" value={v.adresse} maxLength={300} onChange={(x) => setV({ ...v, adresse: x.target.value })} placeholder="Ex. : villa 12, près de la pharmacie" />
          <Champ label="Moment qui vous arrange (facultatif)" value={v.creneau} maxLength={80} onChange={(x) => setV({ ...v, creneau: x.target.value })} placeholder="Ex. : samedi matin" />
          <Zone label="Précision pour l’installation (facultatif)" value={v.note} maxLength={500} onChange={(x) => setV({ ...v, note: x.target.value })} placeholder="Ex. : fixer la caméra au-dessus du portail" />
          {erreur && (
            <Encart ton="erreur" role="alert">
              {erreur}
            </Encart>
          )}
          <div className={styles.rangee}>
            <Bouton type="submit" disabled={envoi}>
              {envoi ? 'Envoi…' : 'Envoyer la demande'}
            </Bouton>
            <Bouton variante="contour" onClick={() => changer(false)}>
              Annuler
            </Bouton>
          </div>
        </form>
      )}
    </Carte>
  )
}
