import { Star } from 'lucide-react'
import { useState } from 'react'
import { PageConsole } from '../../components/espaces'
import styles from '../../components/espaces.module.css'
import { EtatVide, Filtres } from '../../components/ui'
import { useAdmin } from '../../donnees/administration'
import type { DossierConsole } from '../../donnees/console'
import { EnTeteAdmin } from './commun'
import { AvisClient } from './Dossiers'

type Filtre = 'tous' | 'aPublier' | 'publies'
const aPublier = (d: DossierConsole) => Boolean(d.avis?.accord && d.avis.commentaire && !d.avis.publie)

/** Avis laissés par les clients sur leur page de suivi ; l'équipe choisit ceux affichés sur l'accueil. */
export function AvisClients() {
  const { dossiers } = useAdmin()
  const [filtre, setFiltre] = useState<Filtre>('tous')
  const avec = dossiers.filter((d) => d.avis)
  const liste = avec.filter((d) => (filtre === 'tous' ? true : filtre === 'publies' ? d.avis!.publie : aPublier(d)))
  const moyenne = avec.length ? (avec.reduce((s, d) => s + d.avis!.note, 0) / avec.length).toFixed(1).replace('.', ',') : '–'
  return (
    <PageConsole>
      <EnTeteAdmin>Avis clients</EnTeteAdmin>
      <div className={styles.stats} data-n="3">
        <p className={styles.stat}>
          Avis reçus
          <b>{avec.length}</b>
        </p>
        <p className={styles.stat} data-ton="orange">
          Note moyenne
          <b>{moyenne}/5</b>
        </p>
        <p className={styles.stat} data-ton="succes">
          Publiés sur le site
          <b>{avec.filter((d) => d.avis!.publie).length}</b>
        </p>
      </div>
      <Filtres
        label="Afficher"
        options={[
          { valeur: 'tous', libelle: `Tous (${avec.length})` },
          { valeur: 'aPublier', libelle: `À publier (${avec.filter(aPublier).length})` },
          { valeur: 'publies', libelle: 'Publiés' },
        ]}
        valeur={filtre}
        onChange={setFiltre}
      />
      {liste.length === 0 ? (
        <EtatVide icone={Star} titre="Aucun avis ici">
          Les clients notent l’intervention sur leur page de suivi, une fois le dossier terminé.
        </EtatVide>
      ) : (
        liste.map((d) => <AvisClient key={d.code} d={d} titre={`${d.code} · ${d.client} · ${d.service}`} />)
      )}
    </PageConsole>
  )
}
