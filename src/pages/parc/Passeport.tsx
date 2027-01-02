import { CalendarPlus, MonitorSmartphone, Pencil, Wrench } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Bouton } from '../../components/Bouton'
import { Carte, Encart, EnTetePage, EtatVide, Liste, Page } from '../../components/ui'
import { useEspaceClient } from '../../donnees/espaceClient'
import { messageErreur, useLecture, type Parc } from '../../donnees/equipements'
import { useMagasin } from '../../donnees/magasin'
import { appeler, choisirEquipement, compteOuvert, lienFichierEquipement } from '../../serveur'
import { ErreurLecture, Etats, Historique, Informations } from './Details'
import { Documents } from './Documents'
import { Etiquette } from './Etiquette'
import { Formulaire } from './Formulaire'
import { FaireInstaller } from './Installer'
import styles from './Parc.module.css'

/** Passeport numérique d’un équipement, réservé à son propriétaire connecté. */
export function Passeport() {
  const { id } = useParams()
  const { session } = useMagasin()
  const reel = Boolean(session?.google) && compteOuvert()
  const { donnees, erreur, relire } = useLecture<Parc>('compte', 'mes_equipements', reel)
  const espace = useEspaceClient()
  const [modification, setModification] = useState(false)
  const [dossier, setDossier] = useState('')
  const [probleme, setProbleme] = useState('')
  const [photo, setPhoto] = useState<string | null>(null)
  const naviguer = useNavigate()
  const [recherche, setRecherche] = useSearchParams()
  const e = donnees?.equipements.find((x) => x.id === id)
  // Note 0047 : « Faire installer » depuis l'espace ouvre directement le formulaire.
  const installer = recherche.get('installer') === '1'
  const changerInstaller = (o: boolean) => setRecherche(o ? { installer: '1' } : {}, { replace: true })

  useEffect(() => {
    setPhoto(null)
    if (e?.photo) void lienFichierEquipement('compte', e.photo).then(setPhoto)
  }, [e?.photo])

  if (!reel) return <Navigate to="/client/parc" replace />
  if (erreur)
    return (
      <Page>
        <ErreurLecture relire={relire}>Le passeport n’a pas pu être chargé.</ErreurLecture>
      </Page>
    )
  if (!donnees)
    return (
      <Page>
        <p role="status">Chargement du passeport…</p>
      </Page>
    )
  if (!e)
    return (
      <Page>
        <EtatVide icone={MonitorSmartphone} titre="Équipement introuvable" action={<Bouton to="/client/parc">Voir mon parc</Bouton>}>
          Il n’existe pas sur ce compte.
        </EtatVide>
      </Page>
    )

  // Anciennes interventions du compte, pas encore rattachées à un passeport.
  const deja = new Set(donnees.equipements.flatMap((x) => x.operations.map((o) => o.code)))
  const libres = espace?.etat === 'pret' ? espace.espace.demandes.filter((d) => d.complet && !deja.has(d.code)) : []

  function demander() {
    choisirEquipement(e!)
    naviguer('/client/devis')
  }

  async function rattacher() {
    setProbleme('')
    try {
      await appeler('compte', 'lier_demande_equipement', { p_code: dossier, p_equipement: e!.id })
      setDossier('')
      await relire()
    } catch (x) {
      setProbleme(messageErreur(x))
    }
  }

  return (
    <Page>
      <EnTetePage
        fil={[{ libelle: 'Mon parc', vers: '/client/parc' }, { libelle: e.nom }]}
        titre={e.nom}
        actions={
          e.statut === 'archive' ? undefined : (
            <>
              <Bouton taille="large" onClick={demander}>
                <Wrench size={16} aria-hidden="true" /> Signaler une panne
              </Bouton>
              <Bouton variante="marine" taille="large" onClick={demander}>
                <CalendarPlus size={16} aria-hidden="true" /> Demander une maintenance
              </Bouton>
            </>
          )
        }
      >
        <Etats e={e} />
      </EnTetePage>

      {e.statut === 'a_verifier' && (
        <Encart ton="info" rond={false} role="status">
          <b>Hud Hud vérifie cet appareil.</b> Ajoutez dans Documents une photo de l’appareil et une photo de sa plaque
          signalétique (marque, modèle, numéro de série). Une fois vérifié, son passeport est créé et son QR code
          s’active. Le numéro de série n’apparaît jamais sur la page publique du QR code.
        </Encart>
      )}

      <div className={styles.colonnes}>
        <div className={styles.colonne}>
          <Carte titre="Identification et garantie">
            {photo && <img className={styles.photo} src={photo} alt={`Photo de ${e.nom}`} />}
            {modification ? (
              <Formulaire
                equipement={e}
                contrats={donnees.contrats}
                annuler={() => setModification(false)}
                enregistrer={async (v) => {
                  await appeler('compte', 'enregistrer_equipement', { p_id: e.id, p_valeurs: v })
                  await relire()
                  setModification(false)
                }}
              />
            ) : (
              <>
                <Informations e={e} />
                <Bouton variante="contour" onClick={() => setModification(true)}>
                  <Pencil size={16} aria-hidden="true" /> Modifier
                </Bouton>
              </>
            )}
          </Carte>
          <Carte titre="Historique technique">
            <Historique operations={e.operations} lienSuivi />
            {!!libres.length && (
              <div className={styles.depot}>
                <Liste label="Rattacher une ancienne demande" value={dossier} onChange={(x) => setDossier(x.target.value)}>
                  <option value="">Choisir un dossier</option>
                  {libres.map((d) => (
                    <option key={d.code} value={d.code}>
                      {d.code} · {d.objet}
                    </option>
                  ))}
                </Liste>
                <Bouton variante="contour" disabled={!dossier} onClick={() => void rattacher()}>
                  Rattacher
                </Bouton>
              </div>
            )}
            {probleme && (
              <Encart ton="erreur" rond={false} role="alert">
                {probleme}
              </Encart>
            )}
          </Carte>
        </div>
        <div className={styles.colonne}>
          {e.statut !== 'archive' && <FaireInstaller e={e} ouvert={installer} changer={changerInstaller} />}
          {e.statut !== 'a_verifier' && (
            <Carte titre="QR code">
              <Etiquette e={e} />
            </Carte>
          )}
          <Carte titre="Documents">
            <Documents e={e} qui="compte" apres={relire} />
          </Carte>
        </div>
      </div>
    </Page>
  )
}
