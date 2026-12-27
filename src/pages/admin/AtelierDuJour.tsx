import { ClipboardCheck, HandCoins, PackageCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { BoutonExterne, Bouton } from '../../components/Bouton'
import styles from '../../components/espaces.module.css'
import { useNotifier } from '../../components/Notifications'
import { Carte } from '../../components/ui'
import { acompteDemande, lienWhatsappVers, useAdmin } from '../../donnees/administration'
import { acompteEnAttente } from '../../donnees/atelier'
import { type DossierConsole } from '../../donnees/console'
import { fcfa } from '../../donnees/format'
import { modeleDossier } from '../../donnees/messagesWhatsapp'
import { serveurActif } from '../../serveur'

/** Migration 0030 : pièces arrivées (prévenir le client), acomptes attendus, inventaire à valider. */
export function AtelierDuJour() {
  const { dossiers, clientsMensuels = [], inventaires = [], attentesPieces = [], role } = useAdmin()
  // Migration 0032 : un client inscrit sur la liste d’attente est prévenu depuis la carte « Pièce arrivée : clients à prévenir ».
  const inscrits = new Set(attentesPieces.filter((a) => a.code).map((a) => a.code))
  const arrivees = dossiers.filter((d) => d.attentePiece?.arrivee && d.statut !== 'terminee' && d.statut !== 'annulee' && !inscrits.has(d.code))
  const acomptes = dossiers
    .map((d) => ({ d, du: acompteDemande(d, clientsMensuels) }))
    .filter(({ d, du }) => acompteEnAttente(d, du))
  const inventaire = inventaires.find((i) => i.statut === 'a_valider')
  if (!arrivees.length && !acomptes.length && !inventaire) return null
  return (
    <Carte>
      <h2 className={`${styles.fort} ${styles.avecIcone}`}>
        <PackageCheck size={18} aria-hidden="true" /> Atelier : à faire
      </h2>
      {arrivees.length > 0 && (
        <>
          <p className={styles.etiquette}>Pièces arrivées : prévenir le client ({arrivees.length})</p>
          <ul className={styles.relances}>
            {arrivees.map((d) => (
              <li key={d.code}>
                <div>
                  <Link to={`/admin/dossiers?dossier=${d.code}`} className={styles.fort}>
                    {d.code} · {d.client}
                  </Link>
                  <p className={styles.discret}>
                    {d.appareil}
                    {d.attentePiece?.note && ` · ${d.attentePiece.note}`}
                  </p>
                </div>
                <Prevenir d={d} id="piece_arrivee" />
              </li>
            ))}
          </ul>
        </>
      )}
      {acomptes.length > 0 && (
        <>
          <p className={`${styles.etiquette} ${styles.avecIcone}`}>
            <HandCoins size={14} aria-hidden="true" /> Acomptes attendus ({acomptes.length})
          </p>
          <ul className={styles.relances}>
            {acomptes.map(({ d, du }) => (
              <li key={d.code}>
                <div>
                  <Link to={`/admin/dossiers?dossier=${d.code}`} className={styles.fort}>
                    {d.code} · {d.client}
                  </Link>
                  <p className={styles.discret}>
                    {fcfa(du)} sur un devis de {fcfa(d.tarif ?? 0)} · la réparation attend l’acompte
                  </p>
                </div>
                <Prevenir d={{ ...d, acompteDu: du }} id="acompte" />
              </li>
            ))}
          </ul>
        </>
      )}
      {inventaire && (
        <p className={`${styles.orange} ${styles.avecIcone}`}>
          <ClipboardCheck size={14} aria-hidden="true" />
          Inventaire du {new Date(inventaire.compteLe).toLocaleDateString('fr-FR')} par {inventaire.comptePar} : {inventaire.ecarts} écart(s)
          {role === 'secretaire' ? ', en attente du gérant.' : ' à valider.'}{' '}
          <Link to="/admin/inventaire">Ouvrir l’inventaire</Link>
        </p>
      )}
    </Carte>
  )
}

function Prevenir({ d, id }: { d: DossierConsole; id: string }) {
  const notifier = useNotifier()
  const modele = modeleDossier(d, id)
  if (!modele) return null
  return (
    <div className={styles.boutonsLigne}>
      {serveurActif ? (
        <BoutonExterne href={lienWhatsappVers(d.telephone, modele.texte)}>Message WhatsApp</BoutonExterne>
      ) : (
        <Bouton variante="succes" onClick={() => notifier('Démonstration', `Numéro fictif ${d.telephone} : le message n’est pas envoyé.`, 'info')}>
          Message WhatsApp
        </Bouton>
      )}
    </div>
  )
}
