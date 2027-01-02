// Documents et photo d’un équipement : liste, dépôt et ouverture (client et équipe).
import { FileText, Upload } from 'lucide-react'
import { useState, type ChangeEvent } from 'react'
import { Bouton } from '../../components/Bouton'
import espaces from '../../components/espaces.module.css'
import { Encart, Liste } from '../../components/ui'
import { dateFr } from '../../donnees/dates'
import { messageErreur, typesDocument, type Equipement, type TypeDocument } from '../../donnees/equipements'
import { appeler, deposerFichierEquipement, effacerFichierEquipement, lienFichierEquipement } from '../../serveur'
import { Options } from './Details'
import styles from './Parc.module.css'

const acceptes = 'image/jpeg,image/png,application/pdf'

export function Documents({ e, qui, apres }: { e: Equipement; qui: 'compte' | 'admin'; apres: () => Promise<unknown> }) {
  const [type, setType] = useState<TypeDocument>('facture')
  const [erreur, setErreur] = useState('')
  const [envoi, setEnvoi] = useState(false)
  // Document dont le retrait attend une confirmation.
  const [aRetirer, setARetirer] = useState<string | null>(null)

  async function deposer(evenement: ChangeEvent<HTMLInputElement>, photo: boolean) {
    const fichier = evenement.target.files?.[0]
    evenement.target.value = ''
    if (!fichier) return
    setEnvoi(true)
    setErreur('')
    try {
      const chemin = await deposerFichierEquipement(qui, e.id, fichier)
      await appeler(qui, 'ajouter_document_equipement', {
        p_equipement: e.id,
        p_chemin: chemin,
        p_type: photo ? '' : type,
        p_nom: fichier.name,
      })
      await apres()
    } catch (x) {
      setErreur(messageErreur(x))
    }
    setEnvoi(false)
  }

  // Le client ne retire que ce qu'il a ajouté ; l'équipe peut tout retirer (vérifié aussi par le serveur).
  const retirable = (source: string) => qui === 'admin' || source === 'client'

  async function retirer(id: string) {
    setEnvoi(true)
    setErreur('')
    try {
      const chemin = await appeler<string>(qui, 'retirer_document_equipement', { p_id: id })
      await effacerFichierEquipement(qui, chemin).catch(() => undefined)
      setARetirer(null)
      await apres()
    } catch (x) {
      setErreur(messageErreur(x))
    }
    setEnvoi(false)
  }

  async function ouvrir(chemin: string) {
    // Onglet ouvert au clic, rempli ensuite : sinon le navigateur le bloque.
    const onglet = window.open('', '_blank')
    const lien = await lienFichierEquipement(qui, chemin)
    if (onglet && lien) onglet.location.replace(lien)
    else {
      onglet?.close()
      setErreur('Le fichier n’a pas pu être ouvert.')
    }
  }

  return (
    <>
      {e.documents.length === 0 ? (
        <p>Aucun document enregistré.</p>
      ) : (
        <ul className={styles.documents}>
          {e.documents.map((d) => (
            <li key={d.id}>
              <FileText size={16} aria-hidden="true" />
              <span>
                <b>{typesDocument[d.type]}</b> · {d.nom}
                <small>
                  {dateFr(d.cree_le, false)} · ajouté par {d.source === 'hudhud' ? 'Hud Hud' : 'le client'}
                </small>
              </span>
              <div className={styles.boutonsDocument}>
                <Bouton variante="contour" taille="petit" onClick={() => void ouvrir(d.chemin)} aria-label={`Ouvrir ${d.nom}`}>
                  Ouvrir
                </Bouton>
                {retirable(d.source) &&
                  (aRetirer === d.id ? (
                    <>
                      <Bouton variante="marine" taille="petit" chargement={envoi} onClick={() => void retirer(d.id)} aria-label={`Confirmer le retrait de ${d.nom}`}>
                        Confirmer le retrait
                      </Bouton>
                      <Bouton variante="contour" taille="petit" disabled={envoi} onClick={() => setARetirer(null)}>
                        Garder
                      </Bouton>
                    </>
                  ) : (
                    <Bouton variante="contour" taille="petit" disabled={envoi} onClick={() => setARetirer(d.id)} aria-label={`Retirer ${d.nom}`}>
                      Retirer
                    </Bouton>
                  ))}
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className={styles.depot}>
        <Liste label="Type du document à ajouter" value={type} onChange={(x) => setType(x.target.value as TypeDocument)}>
          <Options libelles={typesDocument} />
        </Liste>
        <label className={espaces.fichier} aria-disabled={envoi}>
          <Upload size={16} aria-hidden="true" />
          Ajouter un document (PDF ou image)
          <input type="file" className="visuellement-cache" accept={acceptes} disabled={envoi} onChange={(x) => void deposer(x, false)} />
        </label>
        <label className={espaces.fichier} aria-disabled={envoi}>
          <Upload size={16} aria-hidden="true" />
          {e.photo ? 'Changer la photo de l’équipement' : 'Ajouter une photo de l’équipement'}
          <input type="file" className="visuellement-cache" accept="image/jpeg,image/png" disabled={envoi} onChange={(x) => void deposer(x, true)} />
        </label>
      </div>
      {envoi && <p role="status">Envoi en cours…</p>}
      {erreur && (
        <Encart ton="erreur" rond={false} role="alert">
          {erreur}
        </Encart>
      )}
    </>
  )
}
