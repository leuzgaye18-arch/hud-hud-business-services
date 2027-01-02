import { MonitorSmartphone, Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Bouton } from '../../components/Bouton'
import { PageConsole } from '../../components/espaces'
import { Carte, Champ, Encart, EnTetePage, EtatVide, Liste, Zone } from '../../components/ui'
import { useAdmin } from '../../donnees/administration'
import {
  categories,
  messageErreur,
  statuts,
  statutsOperation,
  typesOperation,
  useLecture,
  type Equipement,
} from '../../donnees/equipements'
import { jourIso } from '../../donnees/dates'
import { sansAccent } from '../../donnees/format'
import { appeler, serveurActif } from '../../serveur'
import { ErreurLecture, Etats, Historique, Informations, Options } from '../parc/Details'
import { Documents } from '../parc/Documents'
import { Etiquette } from '../parc/Etiquette'
import { Formulaire } from '../parc/Formulaire'
import styles from '../parc/Parc.module.css'
import { useEssai } from './commun'

/** Passeports des équipements : création, rattachement au client, installation, rapports, état, QR code. */
export function Equipements() {
  const { comptes } = useAdmin()
  const { donnees, erreur, relire } = useLecture<Equipement[]>('admin', 'admin_equipements', serveurActif)
  const [recherche, setRecherche] = useState('')
  const [categorie, setCategorie] = useState('')
  const [etat, setEtat] = useState('')
  /** 'nouveau' : formulaire de création ; sinon l’identifiant de la fiche ouverte. */
  const [ouvert, setOuvert] = useState('')
  const [modification, setModification] = useState(false)
  const essai = useEssai()

  const entete = (
    <EnTetePage
      titre="Équipements clients"
      actions={
        serveurActif && (
          <Bouton taille="large" onClick={() => setOuvert('nouveau')}>
            <Plus size={16} aria-hidden="true" /> Nouveau passeport
          </Bouton>
        )
      }
    >
      Passeports numériques : installation, interventions, garanties, documents et QR code.
    </EnTetePage>
  )
  if (!serveurActif)
    return (
      <PageConsole>
        {entete}
        <EtatVide icone={MonitorSmartphone} titre="Base de données non branchée">
          Les passeports demandent le serveur : il n’y a pas de version de démonstration.
        </EtatVide>
      </PageConsole>
    )

  const liste = donnees ?? []
  const texte = sansAccent(recherche.trim())
  const visibles = liste.filter(
    (e) =>
      (!texte || sansAccent([e.nom, e.marque, e.modele, e.numero_serie, e.client?.nom, e.client?.telephone].join(' ')).includes(texte)) &&
      (!categorie || e.categorie === categorie) &&
      (!etat || e.statut === etat),
  )
  const e = liste.find((x) => x.id === ouvert)
  const clients = (comptes ?? []).filter((c) => c.role === 'client')
  // Même numéro de série ailleurs : à vérifier, pas forcément une erreur (revente, double saisie).
  const doublons = e?.numero_serie ? liste.filter((x) => x.id !== e.id && x.numero_serie.toLowerCase() === e.numero_serie.toLowerCase()) : []

  const executer = (action: () => Promise<unknown>, reussite: string) =>
    essai(
      async () => {
        try {
          await action()
          await relire()
          return ''
        } catch (x) {
          return messageErreur(x)
        }
      },
      'Enregistré',
      reussite,
    )

  /** Envoie un formulaire de la fiche, puis le vide si l’enregistrement a réussi. */
  const soumettre = (action: (donnees: FormData) => Promise<unknown>, reussite: string) => async (evenement: FormEvent<HTMLFormElement>) => {
    evenement.preventDefault()
    const formulaire = evenement.currentTarget
    const donneesFormulaire = new FormData(formulaire)
    if (await executer(() => action(donneesFormulaire), reussite)) formulaire.reset()
  }
  const ajouterOperation = soumettre(
    (f) => appeler('admin', 'admin_operation_equipement', { p_equipement: e!.id, p_valeurs: Object.fromEntries(f) }),
    'Opération ajoutée.',
  )
  const verifier = (decision: 'valider' | 'refuser', motif = '') =>
    executer(
      () => appeler('admin', 'admin_verifier_equipement', { p_id: e!.id, p_decision: decision, p_motif: motif }),
      decision === 'valider' ? 'Appareil vérifié : son passeport est créé.' : 'Appareil refusé et archivé.',
    )
  const refuser = soumettre((f) => appeler('admin', 'admin_verifier_equipement', { p_id: e!.id, p_decision: 'refuser', p_motif: String(f.get('motif')) }), 'Appareil refusé et archivé.')
  const aVerifier = liste.filter((x) => x.statut === 'a_verifier').length

  const lierDossier = soumettre((f) => appeler('admin', 'admin_lier_demande_equipement', { p_code: String(f.get('code')), p_equipement: e!.id }), 'Dossier rattaché.')

  return (
    <PageConsole>
      {entete}
      {erreur && (
        <ErreurLecture relire={relire}>Les passeports n’ont pas pu être chargés (migration 0035 exécutée ?).</ErreurLecture>
      )}
      {!e && aVerifier > 0 && etat !== 'a_verifier' && (
        <Encart ton="info" rond={false}>
          {aVerifier} appareil{aVerifier > 1 ? 's' : ''} déclaré{aVerifier > 1 ? 's' : ''} par les clients attend{aVerifier > 1 ? 'ent' : ''} votre vérification.{' '}
          <Bouton variante="contour" taille="petit" onClick={() => setEtat('a_verifier')}>
            Voir les appareils à vérifier
          </Bouton>
        </Encart>
      )}
      {ouvert === 'nouveau' && (
        <Carte titre="Nouveau passeport">
          <Formulaire
            admin
            comptes={clients}
            annuler={() => setOuvert('')}
            enregistrer={async (v) => {
              const id = await appeler<string>('admin', 'admin_enregistrer_equipement', { p_id: null, p_valeurs: v })
              await relire()
              setOuvert(id)
            }}
          />
        </Carte>
      )}

      {e ? (
        <>
          <div className={styles.actions}>
            <Bouton
              variante="contour"
              onClick={() => {
                setOuvert('')
                setModification(false)
              }}
            >
              ← Retour à la liste
            </Bouton>
          </div>
          <div className={styles.colonnes}>
            <div className={styles.colonne}>
              <Carte titre={e.nom}>
                <Etats e={e} />
                <p>{e.client ? `${e.client.nom} · ${e.client.telephone}` : 'Aucun compte client rattaché'}</p>
                {!!doublons.length && (
                  <Encart ton="attente" rond={false}>
                    Numéro de série aussi présent sur : {doublons.map((x) => `${x.nom} (${x.client?.nom ?? 'sans compte'})`).join(', ')}.
                  </Encart>
                )}
                {modification ? (
                  <Formulaire
                    admin
                    key={e.id}
                    equipement={e}
                    comptes={clients}
                    annuler={() => setModification(false)}
                    enregistrer={async (v) => {
                      await appeler('admin', 'admin_enregistrer_equipement', { p_id: e.id, p_valeurs: v })
                      await relire()
                      setModification(false)
                    }}
                  />
                ) : (
                  <>
                    <Informations e={e} />
                    <Bouton variante="contour" onClick={() => setModification(true)}>
                      Modifier la fiche
                    </Bouton>
                  </>
                )}
              </Carte>
              {e.statut === 'a_verifier' && (
                <Carte titre="Vérification Hud Hud">
                  <p className={styles.note}>
                    Déclaré par le client. Contrôlez les informations et les photos (appareil et plaque signalétique) dans
                    Documents avant de créer le passeport.
                  </p>
                  <Bouton variante="succes" onClick={() => void verifier('valider')}>
                    Valider et créer le passeport
                  </Bouton>
                  <form className={styles.formulaire} onSubmit={refuser}>
                    <Zone label="Motif du refus" name="motif" required minLength={5} maxLength={500} />
                    <Bouton type="submit" variante="contour">
                      Refuser et archiver
                    </Bouton>
                  </form>
                </Carte>
              )}
              <Carte titre="Historique technique">
                <Historique operations={e.operations} />
              </Carte>
              <Carte titre="Ajouter une opération">
                <form className={styles.formulaire} onSubmit={ajouterOperation}>
                  <Liste label="Type" name="type" defaultValue="installation">
                    <Options libelles={typesOperation} />
                  </Liste>
                  <Liste label="Statut" name="statut" defaultValue="terminee">
                    <Options libelles={statutsOperation} />
                  </Liste>
                  <Champ label="Date" name="le" type="date" required defaultValue={jourIso(0)} />
                  <Champ label="Technicien" name="technicien" maxLength={120} />
                  <Zone label="Description ou rapport" name="description" maxLength={1500} large />
                  <Bouton type="submit">Ajouter à l’historique</Bouton>
                </form>
              </Carte>
              <Carte titre="Rattacher un dossier de réparation">
                <form className={styles.formulaire} onSubmit={lierDossier}>
                  <Champ label="Code du dossier" name="code" required placeholder="HH-2026-0000" />
                  <Bouton type="submit" variante="contour">
                    Rattacher
                  </Bouton>
                </form>
              </Carte>
            </div>
            <div className={styles.colonne}>
              <Carte titre="QR code">
                <Etiquette e={e} />
              </Carte>
              <Carte titre="Documents">
                <Documents e={e} qui="admin" apres={relire} />
              </Carte>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className={styles.filtres}>
            <Champ label="Rechercher" type="search" value={recherche} onChange={(x) => setRecherche(x.target.value)} placeholder="Nom, série, client" />
            <Liste label="Catégorie" value={categorie} onChange={(x) => setCategorie(x.target.value)}>
              <option value="">Toutes</option>
              <Options libelles={categories} />
            </Liste>
            <Liste label="État" value={etat} onChange={(x) => setEtat(x.target.value)}>
              <option value="">Tous</option>
              <Options libelles={statuts} />
            </Liste>
          </div>
          {!donnees && !erreur ? (
            <p role="status">Chargement…</p>
          ) : (
            <p role="status" className={styles.note}>
              {visibles.length} équipement{visibles.length > 1 ? 's' : ''}
            </p>
          )}
          <ul className={styles.grille}>
            {visibles.map((x) => (
              <li key={x.id}>
                <button type="button" className={styles.carte} onClick={() => setOuvert(x.id)}>
                  <b>{x.nom}</b>
                  <span>{[categories[x.categorie], x.marque, x.modele].filter(Boolean).join(' · ')}</span>
                  <span className={styles.note}>{x.client?.nom ?? 'Sans compte client'}</span>
                  <Etats e={x} />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </PageConsole>
  )
}
