import { ScrollText, Search } from 'lucide-react'
import { useState } from 'react'
import {
  Badge,
  Carte,
  Champ,
  EnTetePage,
  EtatVide,
  Filtres,
  Page,
} from '../../components/ui'
import {
  categoriesJournal,
  useAdmin,
  type CategorieJournal,
} from '../../donnees/admin'
import { dateHeure } from '../../donnees/format'
import styles from './admin.module.css'

type Filtre = 'tous' | CategorieJournal

const options: { valeur: Filtre; libelle: string }[] = [
  { valeur: 'tous', libelle: 'Tout' },
  { valeur: 'affectation', libelle: 'Affectations' },
  { valeur: 'statut', libelle: 'Statuts' },
  { valeur: 'catalogue', libelle: 'Catalogue' },
  { valeur: 'facturation', libelle: 'Facturation' },
]

/** Journal d'audit des opérations effectuées dans la console d'administration. */
export function Journal() {
  const { journal } = useAdmin()
  const [categorie, setCategorie] = useState<Filtre>('tous')
  const [recherche, setRecherche] = useState('')

  const q = recherche.trim().toLowerCase()
  const visibles = journal.filter(
    (e) =>
      (categorie === 'tous' || e.categorie === categorie) &&
      (!q || e.message.toLowerCase().includes(q) || e.acteur.toLowerCase().includes(q)),
  )

  return (
    <Page>
      <EnTetePage
        fil={[
          { libelle: 'Admin', vers: '/admin' },
          { libelle: 'Journal' },
        ]}
        titre="Journal d’activité"
      >
        Traçabilité chronologique des affectations, changements de statut, ajustements de stock et opérations de facturation.
      </EnTetePage>

      <Carte>
        <Champ
          label="Rechercher dans le journal"
          masquerLabel
          icone={Search}
          placeholder="Rechercher un dossier, un technicien ou un produit…"
          value={recherche}
          onChange={(e) => setRecherche(e.target.value)}
        />
        <Filtres
          label="Filtrer par catégorie"
          options={options}
          valeur={categorie}
          onChange={setCategorie}
        />
      </Carte>

      {visibles.length === 0 ? (
        <Carte>
          <EtatVide icone={ScrollText} titre="Aucune entrée correspondante">
            Modifiez la recherche ou le filtre pour afficher d’autres opérations.
          </EtatVide>
        </Carte>
      ) : (
        <div className={styles.liste}>
          {visibles.map((e) => (
            <div key={e.id} className={styles.entree}>
              <div className={styles.entreeMeta}>
                <Badge ton={categoriesJournal[e.categorie].ton}>
                  {categoriesJournal[e.categorie].nom}
                </Badge>
                <span>{dateHeure(e.date)}</span>
                <span>· {e.acteur}</span>
              </div>
              <p>{e.message}</p>
            </div>
          ))}
        </div>
      )}
    </Page>
  )
}
