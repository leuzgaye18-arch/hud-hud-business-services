import { QrCode } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Bouton } from '../../components/Bouton'
import { Badge, Carte, EnTetePage, EtatVide, Lignes, Page } from '../../components/ui'
import { categories, statuts, type Categorie, type StatutEquipement } from '../../donnees/equipements'
import { appeler, serveurActif } from '../../serveur'
import styles from './Parc.module.css'

type Fiche = {
  categorie: Categorie
  marque: string
  modele: string
  statut: StatutEquipement
  garantie_hudhud: boolean
  derniere_intervention: string | null
}

/** Page ouverte par le QR code : informations techniques seulement, sans donnée personnelle. */
export function FichePublique() {
  const { jeton = '' } = useParams()
  const [fiche, setFiche] = useState<Fiche | null | undefined>()
  const [erreur, setErreur] = useState(false)

  useEffect(() => {
    if (!serveurActif) return setFiche(null)
    appeler<Fiche | null>('public', 'fiche_equipement', { p_jeton: jeton }).then(setFiche, () => setErreur(true))
  }, [jeton])

  if (erreur || fiche === null)
    return (
      <Page serre>
        <EtatVide
          icone={QrCode}
          titre={erreur ? 'Fiche momentanément indisponible' : 'Fiche introuvable'}
          action={
            <Bouton variante="marine" to="/client/devis">
              Demander un dépannage
            </Bouton>
          }
        >
          {erreur ? 'Vérifiez votre connexion et rechargez la page.' : 'Ce code ne correspond à aucun équipement actif.'}
        </EtatVide>
      </Page>
    )
  if (!fiche)
    return (
      <Page serre>
        <p role="status">Chargement de la fiche…</p>
      </Page>
    )

  const [annee, mois] = fiche.derniere_intervention?.split('-') ?? []
  return (
    <Page serre>
      <EnTetePage titre={[fiche.marque, fiche.modele].filter(Boolean).join(' ') || categories[fiche.categorie]}>
        Équipement suivi par Hud Hud. Référence {jeton.slice(0, 8).toUpperCase()}
      </EnTetePage>
      <Carte titre="Informations techniques">
        <p>
          <Badge ton={fiche.statut === 'actif' ? 'succes' : 'attente'}>{statuts[fiche.statut]}</Badge>{' '}
          {fiche.garantie_hudhud && <Badge ton="info">Sous garantie Hud Hud</Badge>}
        </p>
        <Lignes
          lignes={[
            { nom: 'Catégorie', valeur: categories[fiche.categorie] },
            ...(mois ? [{ nom: 'Dernière intervention', valeur: `${mois}/${annee}` }] : []),
          ]}
        />
      </Carte>
      <div className={styles.actions}>
        <Bouton taille="large" to="/client/devis">
          Demander un dépannage
        </Bouton>
        <Bouton variante="contour" taille="large" to="/client/parc">
          Ouvrir mon passeport (connexion)
        </Bouton>
      </div>
    </Page>
  )
}
