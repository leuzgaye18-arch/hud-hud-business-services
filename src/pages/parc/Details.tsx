// Blocs de la fiche communs au client, à l’équipe et au technicien : informations, historique, états.
import { Bouton } from '../../components/Bouton'
import { Badge, Encart, Lignes } from '../../components/ui'
import { dateFr } from '../../donnees/dates'
import { categories, etats, statutsOperation, typesOperation, type Equipement, type Operation } from '../../donnees/equipements'
import { fcfa } from '../../donnees/format'
import styles from './Parc.module.css'

export const Etats = ({ e }: { e: Equipement }) => (
  <span className={styles.etats}>
    {etats(e).map((x) => (
      <Badge key={x.libelle} ton={x.ton}>
        {x.libelle}
      </Badge>
    ))}
  </span>
)

const date = (d: string | null | undefined) => (d ? dateFr(d, false) : null)

/** Seules les informations renseignées sont affichées. */
export function Informations({ e }: { e: Partial<Equipement> }) {
  const lignes = [
    ['Catégorie', e.categorie && categories[e.categorie]],
    ['Marque', e.marque],
    ['Modèle', e.modele],
    ['Numéro de série', e.numero_serie],
    ['Acquis le', date(e.acquis_le)],
    ['Acheté chez', e.fournisseur],
    ['Prix d’achat', e.prix_achat != null ? fcfa(e.prix_achat) : null],
    ['Facture ou commande', e.reference_achat],
    ['Site', e.site],
    ['Emplacement', e.emplacement],
    ['Installé le', date(e.installe_le)],
    ['Technicien responsable', e.technicien],
    ['Configuration', e.configuration],
    ['Accessoires', e.accessoires],
    ['Début de garantie', date(e.garantie_debut)],
    ['Fin de garantie', date(e.garantie_fin)],
    ['Garantie saisie par', e.garantie_fin ? (e.garantie_source === 'hudhud' ? 'Hud Hud' : 'le client') : null],
    ['Conditions de garantie', e.garantie_conditions],
    ['Prochaine maintenance', date(e.prochaine_maintenance)],
    ['Contrat de maintenance', e.contrat && `${e.contrat.formule}${e.contrat.statut === 'actif' ? '' : ' (arrêté)'}`],
  ]
    .filter(([, v]) => v)
    .map(([nom, valeur]) => ({ nom, valeur }))
  return <Lignes lignes={lignes} />
}

export function Historique({ operations, lienSuivi }: { operations: Operation[]; lienSuivi?: boolean }) {
  if (!operations.length) return <p>Aucune opération enregistrée pour l’instant.</p>
  return (
    <ol className={styles.historique}>
      {operations.map((o) => (
        <li key={o.id}>
          <p>
            <b>{dateFr(o.le, false)}</b> · {typesOperation[o.type]}{' '}
            <Badge ton={o.statut === 'terminee' ? 'succes' : o.statut === 'annulee' ? 'neutre' : 'orange'}>{statutsOperation[o.statut]}</Badge>
          </p>
          {o.description && <p>{o.description}</p>}
          {o.technicien && <p className={styles.note}>Technicien : {o.technicien}</p>}
          {lienSuivi && o.code && (
            <Bouton variante="contour" taille="petit" to={`/client/suivi/${o.code}`}>
              Voir le dossier {o.code}
            </Bouton>
          )}
        </li>
      ))}
    </ol>
  )
}

/** Les choix d’une liste déroulante à partir d’un dictionnaire « valeur : libellé ». */
export const Options = ({ libelles }: { libelles: Record<string, string> }) =>
  Object.entries(libelles).map(([v, nom]) => (
    <option key={v} value={v}>
      {nom}
    </option>
  ))

export const ErreurLecture = ({ relire, children }: { relire: () => unknown; children: string }) => (
  <Encart ton="erreur" rond={false} role="alert">
    {children}{' '}
    <Bouton variante="contour" taille="petit" onClick={() => void relire()}>
      Réessayer
    </Bouton>
  </Encart>
)
