import { CheckCircle2, MessagesSquare, ShieldQuestion } from 'lucide-react'
import { useState } from 'react'
import { Bouton } from '../../components/Bouton'
import { FilATrois } from '../../components/FilATrois'
import { Badge, Carte, Encart, Zone } from '../../components/ui'
import { dateFr } from '../../donnees/dates'
import { rechargerEspace } from '../../donnees/espaceClient'
import { fcfa } from '../../donnees/format'
import { ecrireFil, repondreFil, validerTravaux, type FilClient, type ParcoursDossier } from '../../donnees/parcoursClient'
import { useAppel } from '../../donnees/suiviMission'
import styles from './Suivi.module.css'

/**
 * Note 0047 · ce que le suivi ajoute au dossier : la réponse de Hud Hud sur la compatibilité,
 * la validation des travaux par le client (7 jours) et la conversation à trois, si elle est proposée.
 */
export function ParcoursSuivi({ code }: { code: string }) {
  const { donnees: p, relire } = useAppel<ParcoursDossier>('public', 'parcours_dossier', { p_code: code })
  if (!p) return null
  const apres = async () => {
    await relire()
    rechargerEspace()
  }
  return (
    <>
      {p.compatibilite && <Compatibilite c={p.compatibilite} equipement={p.equipement} />}
      {p.validation && <Validation code={code} v={p.validation} apres={apres} />}
      {p.fil !== 'aucun' && <Conversation code={code} etat={p.fil} apres={apres} />}
    </>
  )
}

function Compatibilite({ c, equipement }: { c: NonNullable<ParcoursDossier['compatibilite']>; equipement: string | null }) {
  const appareil = equipement ?? 'l’appareil'
  if (c.etat === 'a_verifier')
    return (
      <Carte titre="Vérification avant installation">
        <p className={styles.ligneIcone}>
          <ShieldQuestion size={18} aria-hidden="true" />
          Hud Hud vérifie que {appareil} peut être installé, à partir de sa fiche et de sa photo. La réponse arrive ici, avec le motif.
        </p>
      </Carte>
    )
  if (c.etat === 'compatible')
    return (
      <Carte titre="Installation possible">
        <p className={styles.ligneIcone}>
          <CheckCircle2 size={18} aria-hidden="true" />
          Hud Hud a vérifié {appareil}
          {c.le ? ` le ${dateFr(c.le)}` : ''} : il peut être installé. Un technicien va être choisi.
        </p>
        {c.motif && <p className={styles.motif}>« {c.motif} »</p>}
      </Carte>
    )
  return (
    <Carte titre="Installation impossible">
      <Encart ton="attente" rond={false}>
        {appareil.charAt(0).toUpperCase() + appareil.slice(1)} ne peut pas être installé. Le dossier est fermé, sans frais.
      </Encart>
      {c.motif && <p className={styles.motif}>Motif donné par Hud Hud : « {c.motif} »</p>}
      {c.produit && (
        <div className={styles.propose}>
          <p>
            Hud Hud vous propose à la place : <b>{c.produit.nom}</b> · {fcfa(c.produit.prix)}
          </p>
          <Bouton variante="contour" to={`/client/boutique/${c.produit.id}`}>
            Voir l’article
          </Bouton>
        </div>
      )}
    </Carte>
  )
}

function Validation({ code, v, apres }: { code: string; v: NonNullable<ParcoursDossier['validation']>; apres: () => Promise<void> }) {
  const [reserve, setReserve] = useState<string | null>(null)
  const [erreur, setErreur] = useState('')
  const [envoi, setEnvoi] = useState(false)

  async function repondre(tout: boolean) {
    setEnvoi(true)
    const probleme = await validerTravaux(code, tout, reserve ?? '')
    setEnvoi(false)
    if (probleme) return setErreur(probleme)
    setReserve(null)
    await apres()
  }

  if (v.etat === 'attente')
    return (
      <Carte titre="Tout fonctionne ?">
        <p>
          Le technicien a terminé. Dites-nous si tout marche. Sans réponse avant le <b>{dateFr(v.jusqu)}</b>, les travaux comptent comme validés.
        </p>
        {reserve === null ? (
          <div className={styles.rangee}>
            <Bouton chargement={envoi} onClick={() => void repondre(true)}>
              Tout fonctionne
            </Bouton>
            <Bouton variante="contour" onClick={() => setReserve('')}>
              Signaler une réserve
            </Bouton>
          </div>
        ) : (
          <form
            className={styles.reserve}
            onSubmit={(e) => {
              e.preventDefault()
              void repondre(false)
            }}
            noValidate
          >
            <Zone
              label="Qu’est-ce qui ne va pas ?"
              placeholder="Ex. : l’imprimante fait encore un bruit au démarrage"
              value={reserve}
              maxLength={800}
              onChange={(e) => {
                setReserve(e.target.value)
                setErreur('')
              }}
              erreur={erreur}
            />
            <div className={styles.rangee}>
              <Bouton type="submit" chargement={envoi}>
                Envoyer la réserve
              </Bouton>
              <Bouton variante="contour" onClick={() => setReserve(null)}>
                Annuler
              </Bouton>
            </div>
          </form>
        )}
        {erreur && reserve === null && (
          <Encart ton="erreur" rond={false} role="alert">
            {erreur}
          </Encart>
        )}
      </Carte>
    )
  if (v.etat === 'reserve')
    return (
      <Carte titre="Votre réserve">
        <p className={styles.motif}>« {v.reserve} »</p>
        {v.reponse ? (
          <>
            <p>
              <Badge ton="succes">Réglée</Badge> Réponse de Hud Hud{v.reglee_le ? ` le ${dateFr(v.reglee_le)}` : ''} :
            </p>
            <p className={styles.motif}>{v.reponse}</p>
          </>
        ) : (
          <p role="status">Hud Hud a reçu votre réserve et vous répond ici.</p>
        )}
      </Carte>
    )
  return (
    <p className={styles.signature} role="status">
      <CheckCircle2 size={16} aria-hidden="true" />
      {v.etat === 'confirmee' ? `Vous avez confirmé que tout fonctionne${v.le ? `, le ${dateFr(v.le)}` : ''}.` : 'Travaux validés : aucune réserve en 7 jours.'}
    </p>
  )
}

export function Conversation({ code, etat, apres }: { code: string; etat: ParcoursDossier['fil']; apres: () => Promise<void> }) {
  const lire = etat === 'ouvert' || etat === 'ferme'
  const { donnees: fil, relire } = useAppel<FilClient>('public', 'fil_dossier', { p_code: code }, lire)
  const [erreur, setErreur] = useState('')
  const [envoi, setEnvoi] = useState(false)

  async function repondre(accepte: boolean) {
    setEnvoi(true)
    const probleme = await repondreFil(code, accepte)
    setEnvoi(false)
    if (probleme) return setErreur(probleme)
    await apres()
  }

  if (etat === 'refuse') return null
  if (etat === 'propose')
    return (
      <Carte titre="Parler aussi avec le technicien ?">
        <p className={styles.ligneIcone}>
          <MessagesSquare size={18} aria-hidden="true" />
          Hud Hud propose une conversation à trois pour cette mission : vous, le technicien et Hud Hud. Aucun numéro n’est partagé, et elle se ferme à la fin de la
          mission.
        </p>
        <div className={styles.rangee}>
          <Bouton chargement={envoi} onClick={() => void repondre(true)}>
            Accepter
          </Bouton>
          <Bouton variante="contour" onClick={() => void repondre(false)}>
            Non merci
          </Bouton>
        </div>
        {erreur && (
          <Encart ton="erreur" rond={false} role="alert">
            {erreur}
          </Encart>
        )}
      </Carte>
    )
  if (etat === 'ferme' && !fil?.messages.length) return null
  return (
    <Carte titre="Conversation avec le technicien et Hud Hud">
      {fil ? (
        <FilATrois
          messages={fil.messages}
          moi="client"
          ouvert={etat === 'ouvert'}
          vide="Posez votre question : le technicien et Hud Hud la lisent."
          ecrire={async (t) => {
            const probleme = await ecrireFil(code, t)
            if (!probleme) await relire()
            return probleme
          }}
        />
      ) : (
        <p role="status">Chargement de la conversation…</p>
      )}
    </Carte>
  )
}
