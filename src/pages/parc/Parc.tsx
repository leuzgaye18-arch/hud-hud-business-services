import { Bell, MonitorSmartphone, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { Bouton } from '../../components/Bouton'
import { Carte, Champ, Encart, EnTetePage, EtatVide, Liste, Page } from '../../components/ui'
import { dateFr } from '../../donnees/dates'
import {
  alertesParc,
  categories,
  maintenanceAPrevoir,
  messageErreur,
  sousGarantie,
  statuts,
  useLecture,
  type Equipement,
  type Parc as DonneesParc,
  type Proposition,
} from '../../donnees/equipements'
import { sansAccent } from '../../donnees/format'
import { useMagasin } from '../../donnees/magasin'
import { appeler, compteOuvert } from '../../serveur'
import { ErreurLecture, Etats } from './Details'
import { Formulaire } from './Formulaire'
import styles from './Parc.module.css'

/** Filtre d’état : les statuts enregistrés, plus deux états calculés. Sans choix, les archives sont masquées. */
function selonEtat(e: Equipement, etat: string) {
  if (!etat) return e.statut !== 'archive'
  if (etat === 'garantie') return sousGarantie(e)
  if (etat === 'maintenance') return maintenanceAPrevoir(e)
  return e.statut === etat
}

/** « Mon parc d’équipements » : les passeports du compte Google connecté. */
export function Parc() {
  const { session } = useMagasin()
  const reel = Boolean(session?.google) && compteOuvert()
  const { donnees, erreur, relire } = useLecture<DonneesParc>('compte', 'mes_equipements', reel)
  const [ajout, setAjout] = useState(false)
  const [probleme, setProbleme] = useState('')
  const [recherche, setRecherche] = useState('')
  const [filtres, setFiltres] = useState({ categorie: '', marque: '', site: '', etat: '' })
  const naviguer = useNavigate()

  if (!session) return <Navigate to="/client/connexion" replace />
  const entete = (
    <EnTetePage
      titre="Mon parc d’équipements"
      actions={
        <>
          {reel && !ajout && (
            <Bouton taille="large" onClick={() => setAjout(true)}>
              <Plus size={16} aria-hidden="true" /> Ajouter un appareil
            </Bouton>
          )}
          <Bouton variante="contour" taille="large" to="/client/carnet">
            Carnet des interventions
          </Bouton>
        </>
      }
    >
      Le passeport de chaque appareil : garantie, historique et documents, même sans compte pour le technicien grâce au QR code.
    </EnTetePage>
  )
  if (!reel)
    return (
      <Page>
        {entete}
        <EtatVide
          icone={MonitorSmartphone}
          titre="Connexion Google nécessaire"
          action={
            <Bouton variante="marine" to="/client/connexion">
              Se connecter
            </Bouton>
          }
        >
          Le parc est enregistré sur votre compte. Il n’existe pas en compte de démonstration.
        </EtatVide>
      </Page>
    )

  const liste = donnees?.equipements ?? []
  const texte = sansAccent(recherche.trim())
  const visibles = liste.filter(
    (e) =>
      (!texte || sansAccent([e.nom, e.marque, e.modele, e.numero_serie].join(' ')).includes(texte)) &&
      (!filtres.categorie || e.categorie === filtres.categorie) &&
      (!filtres.marque || e.marque === filtres.marque) &&
      (!filtres.site || e.site === filtres.site) &&
      selonEtat(e, filtres.etat),
  )
  const alertes = alertesParc(liste)
  // Maquette V2 : trois chiffres en tête de page.
  const suivis = liste.filter((e) => e.statut !== 'archive')
  const lieux = new Set(suivis.map((e) => e.site).filter(Boolean)).size
  const aControler = suivis.filter((e) => e.statut === 'a_controler' || e.statut === 'a_verifier')
  const garanties = suivis.filter(sousGarantie)
  const prochaineFin = garanties.map((e) => e.garantie_fin!).sort()[0]
  const valeurs = (champ: 'marque' | 'site') => [...new Set(liste.map((e) => e[champ]).filter(Boolean))].sort()

  async function enregistrerAchat(p: Proposition) {
    setProbleme('')
    try {
      const id = await appeler<string>('compte', 'enregistrer_achat', { p_ligne: p.ligne, p_unite: p.unite })
      naviguer(`/client/parc/${id}`)
    } catch (x) {
      setProbleme(messageErreur(x))
    }
  }

  const choisir = (cle: keyof typeof filtres, label: string, options: [string, string][]) => (
    <Liste label={label} value={filtres[cle]} onChange={(x) => setFiltres({ ...filtres, [cle]: x.target.value })}>
      <option value="">{cle === 'etat' ? 'Tous sauf archivés' : 'Tout'}</option>
      {options.map(([v, nom]) => (
        <option key={v} value={v}>
          {nom}
        </option>
      ))}
    </Liste>
  )

  return (
    <Page>
      {entete}
      {erreur && (
        <ErreurLecture relire={relire}>Votre parc n’a pas pu être chargé.</ErreurLecture>
      )}
      {probleme && (
        <Encart ton="erreur" rond={false} role="alert">
          {probleme}
        </Encart>
      )}
      {!donnees && !erreur && <p role="status">Chargement de votre parc…</p>}
      {donnees && (
        <ul className={styles.chiffres} aria-label="Votre parc en chiffres">
          <li>
            <span>Appareils suivis</span>
            <b>{suivis.length}</b>
            <small>{lieux > 1 ? `Dans ${lieux} lieux` : lieux === 1 ? 'Dans 1 lieu' : 'Aucun lieu renseigné'}</small>
          </li>
          <li data-alerte={aControler.length > 0 || undefined}>
            <span>À contrôler ou à vérifier</span>
            <b>{aControler.length}</b>
            <small>{aControler.length ? aControler[0]!.nom : 'Rien à signaler'}</small>
          </li>
          <li>
            <span>Sous garantie</span>
            <b>{garanties.length}</b>
            <small data-ton="succes">{prochaineFin ? `Prochaine fin : ${dateFr(prochaineFin)}` : 'Aucune garantie en cours'}</small>
          </li>
        </ul>
      )}
      {ajout && (
        <Carte titre="Déclarer un appareil">
          <p className={styles.note}>
            Hud Hud vérifie chaque appareil déclaré avant de créer son passeport. Après l’envoi, ajoutez une photo de
            l’appareil et de sa plaque signalétique.
          </p>
          <Formulaire
            contrats={donnees?.contrats}
            annuler={() => setAjout(false)}
            enregistrer={async (v) => {
              const id = await appeler<string>('compte', 'enregistrer_equipement', { p_id: null, p_valeurs: v })
              naviguer(`/client/parc/${id}`)
            }}
          />
        </Carte>
      )}
      {!!alertes.length && (
        <Carte
          titre={
            <>
              <Bell size={16} aria-hidden="true" /> À suivre ({alertes.length})
            </>
          }
        >
          <ul className={styles.alertes}>
            {alertes.map((a) => (
              <li key={a.id}>
                <Link to={`/client/parc/${a.equipement.id}`}>{a.equipement.nom}</Link> : {a.texte}
              </li>
            ))}
          </ul>
        </Carte>
      )}
      {!!donnees?.propositions.length && (
        <Carte titre="Achats livrés à ajouter au parc">
          <ul className={styles.documents}>
            {donnees.propositions.map((p) => (
              <li key={`${p.ligne}-${p.unite}`}>
                <MonitorSmartphone size={16} aria-hidden="true" />
                <span>
                  <b>{p.nom}</b>
                  <small>
                    Commande {p.commande} du {dateFr(p.le, false)}
                  </small>
                </span>
                <Bouton variante="marine" taille="petit" onClick={() => void enregistrerAchat(p)} aria-label={`Créer le passeport de ${p.nom}`}>
                  Créer le passeport
                </Bouton>
              </li>
            ))}
          </ul>
        </Carte>
      )}
      {donnees && liste.length === 0 && !ajout && (
        <EtatVide icone={MonitorSmartphone} titre="Aucun équipement enregistré" action={<Bouton onClick={() => setAjout(true)}>Ajouter un équipement</Bouton>}>
          Ajoutez un appareil acheté chez Hud Hud ou ailleurs.
        </EtatVide>
      )}
      {!!liste.length && (
        <>
          <div className={styles.filtres}>
            <Champ label="Rechercher" type="search" value={recherche} onChange={(x) => setRecherche(x.target.value)} placeholder="Nom, marque, numéro de série" />
            {choisir('categorie', 'Catégorie', Object.entries(categories))}
            {choisir('marque', 'Marque', valeurs('marque').map((v) => [v, v]))}
            {choisir('site', 'Site', valeurs('site').map((v) => [v, v]))}
            {choisir('etat', 'État', [...Object.entries(statuts), ['garantie', 'Sous garantie'], ['maintenance', 'Maintenance à prévoir']])}
          </div>
          <p role="status" className={styles.note}>
            {visibles.length} équipement{visibles.length > 1 ? 's' : ''}
          </p>
          <ul className={styles.grille}>
            {visibles.map((e) => (
              <li key={e.id}>
                <Link to={`/client/parc/${e.id}`} className={styles.carte}>
                  <b>{e.nom}</b>
                  <span>{[categories[e.categorie], e.marque, e.modele].filter(Boolean).join(' · ')}</span>
                  {e.site && <span className={styles.note}>{e.site}</span>}
                  <Etats e={e} />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </Page>
  )
}
