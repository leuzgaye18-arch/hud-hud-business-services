import { PhoneCall } from 'lucide-react'
import { useState } from 'react'
import { Bouton } from '../../components/Bouton'
import styles from '../../components/espaces.module.css'
import { Badge, Carte, Champ, Liste } from '../../components/ui'
import { useAdmin } from '../../donnees/administration'
import type { DossierConsole } from '../../donnees/console'
import { dateFr } from '../../donnees/dates'
import { demanderContact, retirerContact, useAppel, type ContactAdmin } from '../../donnees/suiviMission'
import { useEssai } from './commun'

const durees = [
  [24, '24 heures'],
  [48, '48 heures'],
  [72, '3 jours'],
  [168, '7 jours'],
] as const

/**
 * Migrations 0039 et 0045 : contact direct entre le client et le technicien, par mission.
 * Le gérant le demande avec un motif et une durée ; le client accepte sur son suivi (ou l'a accepté
 * d'avance dans son compte). Le numéro n'est donné qu'au technicien affecté, pendant la mission.
 */
export function ContactDirectAdmin({ d }: { d: DossierConsole }) {
  const { role } = useAdmin()
  const essai = useEssai()
  const gerant = role !== 'secretaire'
  const { donnees: c, relire } = useAppel<ContactAdmin>('admin', 'admin_contact_dossier', { p_code: d.code })
  const [motif, setMotif] = useState('')
  const [heures, setHeures] = useState(48)

  if (!c) return null
  const reponse =
    c.reponse === 'accepte'
      ? 'Le client a accepté'
      : c.reponse === 'refuse'
        ? 'Le client a refusé'
        : c.preference
          ? 'Accord général du client'
          : 'Réponse du client attendue'
  const nouvelle = !c.demande || c.expire || c.autre_technicien

  const demander = async () => {
    if (await essai(() => demanderContact(d.code, motif, heures), 'Demande enregistrée', 'Le client peut accepter ou refuser sur son suivi de dossier.')) {
      setMotif('')
      void relire()
    }
  }
  const retirer = async () => {
    if (await essai(() => retirerContact(d.code), 'Contact direct retiré', 'Le technicien ne voit plus le numéro du client.')) void relire()
  }

  return (
    <Carte titre="Contact direct avec le technicien">
      <div className={styles.groupe}>
        <Badge ton={c.ouvert ? 'succes' : 'neutre'}>{c.ouvert ? 'Numéro visible par le technicien' : 'Numéro caché au technicien'}</Badge>
        {c.demande && <Badge ton={c.reponse === 'refuse' ? 'erreur' : c.reponse || c.preference ? 'info' : 'attente'}>{reponse}</Badge>}
        {!c.demande && c.preference && <Badge ton="info">Accord général du client : oui</Badge>}
      </div>
      {c.demande ? (
        <div className={styles.petit}>
          <p>
            Demandé par {c.par ?? 'le gérant'}
            {c.le && ` le ${dateFr(c.le)}`}
            {c.pour && ` pour ${c.pour}`}. Motif : {c.motif}
          </p>
          <p>
            {c.expire
              ? 'Le délai est passé : le numéro est de nouveau caché.'
              : c.autre_technicien
                ? 'Un autre technicien est maintenant affecté : le numéro reste caché. Faites une nouvelle demande si besoin.'
                : `Valable jusqu’au ${c.jusqu ? dateFr(c.jusqu) : '—'}, et seulement pendant la mission.`}
          </p>
        </div>
      ) : (
        <p className={styles.petit}>
          Par défaut, le technicien ne voit pas le numéro du client. Le gérant peut le demander pour cette mission, avec un motif ; le client accepte ou refuse sur son
          suivi de dossier.
        </p>
      )}
      {gerant && c.technicien && nouvelle && (
        <div className={styles.rangee}>
          <Champ
            label="Motif de la demande"
            maxLength={300}
            value={motif}
            onChange={(e) => setMotif(e.target.value)}
            placeholder="Ex. : accès au bâtiment, rendez-vous à préciser"
          />
          <Liste label="Durée" value={String(heures)} onChange={(e) => setHeures(Number(e.target.value))}>
            {durees.map(([h, nom]) => (
              <option key={h} value={h}>
                {nom}
              </option>
            ))}
          </Liste>
          <Bouton variante="marine" onClick={() => void demander()} disabled={motif.trim().length < 5}>
            <PhoneCall size={14} aria-hidden="true" />
            Autoriser le contact direct
          </Bouton>
        </div>
      )}
      {gerant && !c.technicien && <p className={styles.petit}>Affectez d’abord un technicien pour pouvoir demander le contact direct.</p>}
      {gerant && c.demande && (
        <div className={styles.rangee}>
          <Bouton variante="contour" onClick={() => void retirer()}>
            Retirer l’autorisation
          </Bouton>
        </div>
      )}
    </Carte>
  )
}
