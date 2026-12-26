import { Camera, CircleCheck, Recycle } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Bouton, BoutonExterne } from '../../components/Bouton'
import { Chargement } from '../../components/Chargement'
import { Badge, Carte, Champ, EnTetePage, Encart, Liste, Lignes, Page, Zone } from '../../components/ui'
import { ecrire, etatConsole, journaliser, useConsole } from '../../donnees/console'
import { dateFr } from '../../donnees/dates'
import { fcfa } from '../../donnees/format'
import { etatsReprise, statutsReprise, typesReprise, type EtatReprise, type RepriseSuivie, type TypeReprise } from '../../donnees/reprises'
import { lienWhatsapp } from '../../mise-en-page/contact'
import { consulterReprise, envoyerReprise, ErreurEnvoi, repondreReprise, serveurActif } from '../../serveur'
import { ChoixImage } from '../devis/ChoixImage'
import { lireNumero } from '../devis/telephone'
import { PageIntrouvable } from '../PageIntrouvable'
import styles from './Reprise.module.css'

const fil = [{ libelle: 'Accueil', vers: '/client' }, { libelle: 'Reprise' }]

/** Migration 0029 : le client propose son ancien appareil ; l'équipe lui fait une offre en argent. */
export function Reprise() {
  const aller = useNavigate()
  const [type, setType] = useState<TypeReprise>('telephone')
  const [modele, setModele] = useState('')
  const [etat, setEtat] = useState<EtatReprise | ''>('')
  const [detail, setDetail] = useState('')
  const [photo, setPhoto] = useState<File>()
  const [apercu, setApercu] = useState('')
  const [nom, setNom] = useState('')
  const [numero, setNumero] = useState('')
  const [erreurs, setErreurs] = useState<Record<string, string>>({})
  const [envoi, setEnvoi] = useState(false)

  useEffect(() => {
    if (!photo) return setApercu('')
    const lien = URL.createObjectURL(photo)
    setApercu(lien)
    return () => URL.revokeObjectURL(lien)
  }, [photo])

  async function envoyer(e: FormEvent) {
    e.preventDefault()
    const tel = lireNumero(numero)
    const manque: Record<string, string> = {}
    if (modele.trim().length < 2) manque.modele = 'Indiquez la marque et le modèle, par exemple « Samsung Galaxy A52 ».'
    if (!etat) manque.etat = 'Choisissez l’état de l’appareil.'
    if (!photo) manque.photo = 'Ajoutez une photo de l’appareil.'
    if (nom.trim().length < 2) manque.nom = 'Indiquez votre nom.'
    if ('erreur' in tel) manque.numero = tel.erreur
    setErreurs(manque)
    if (Object.keys(manque).length || 'erreur' in tel) return
    if (!serveurActif) {
      // Démo : la proposition rejoint la liste de reprises de l'administration de démonstration.
      const code = `RP-2026-${String(etatConsole().reprises.length + 1).padStart(4, '0')}-DEMO`
      ecrire({
        reprises: [
          { id: `rp${Date.now()}`, code, type, modele: modele.trim(), etat: etat as EtatReprise, detail: detail.trim(), photo: '', nom: nom.trim(), telephone: tel.numero, statut: 'recue', noteOffre: '', creeLe: new Date().toISOString() },
          ...etatConsole().reprises,
        ],
      })
      journaliser('REPRISE', code, `Appareil proposé : ${modele.trim()}.`, 'Client')
      return aller(`/client/reprise/${code}`)
    }
    setEnvoi(true)
    try {
      const code = await envoyerReprise({ type, modele: modele.trim(), etat: etat as EtatReprise, detail: detail.trim(), photo: photo!, nom: nom.trim(), telephone: tel.numero })
      aller(`/client/reprise/${code}`)
    } catch (err) {
      setEnvoi(false)
      setErreurs({ envoi: err instanceof ErreurEnvoi ? err.message : 'Votre proposition n’est pas partie. Vérifiez votre connexion et réessayez.' })
    }
  }

  return (
    <Page serre>
      <EnTetePage fil={fil} titre="Faire reprendre mon appareil">
        Vendez-nous votre ancien téléphone, ordinateur, tablette ou console. Nous regardons la photo et vous faisons une offre en
        argent, payée en espèces, Wave ou Orange Money au dépôt de l’appareil.
      </EnTetePage>
      <form className={styles.formulaire} onSubmit={(e) => void envoyer(e)} noValidate>
        <Carte titre="Votre appareil">
          <div className={styles.champs}>
            <Liste label="Type d’appareil" value={type} onChange={(e) => setType(e.target.value as TypeReprise)}>
              {(Object.keys(typesReprise) as TypeReprise[]).map((t) => (
                <option key={t} value={t}>
                  {typesReprise[t]}
                </option>
              ))}
            </Liste>
            <Champ label="Marque et modèle" maxLength={120} placeholder="iPhone 11 · 64 Go" value={modele} erreur={erreurs.modele} onChange={(e) => setModele(e.target.value)} />
            <Liste label="État" value={etat} erreur={erreurs.etat} onChange={(e) => setEtat(e.target.value as EtatReprise)}>
              <option value="">Choisissez</option>
              {(Object.keys(etatsReprise) as EtatReprise[]).map((t) => (
                <option key={t} value={t}>
                  {etatsReprise[t]}
                </option>
              ))}
            </Liste>
          </div>
          <Zone label="Précisions (facultatif)" maxLength={1000} placeholder="Chargeur fourni, batterie qui tient la journée…" value={detail} onChange={(e) => setDetail(e.target.value)} />
          <div className={styles.photo}>
            {apercu && <img src={apercu} alt="Photo de l’appareil proposé" />}
            <ChoixImage
              appareilPhoto
              className={styles.boutonPhoto}
              onImage={(f) => {
                setPhoto(f)
                setErreurs({ ...erreurs, photo: '' })
              }}
              onRefus={() => setErreurs({ ...erreurs, photo: 'Ce fichier n’est pas une image.' })}
            >
              <Camera size={18} aria-hidden="true" /> {photo ? 'Changer la photo' : 'Ajouter une photo'}
            </ChoixImage>
            {erreurs.photo && (
              <p className={styles.erreur} role="alert">
                {erreurs.photo}
              </p>
            )}
          </div>
        </Carte>
        <Carte titre="Vos coordonnées">
          <div className={styles.champs}>
            <Champ label="Votre nom" autoComplete="name" maxLength={80} value={nom} erreur={erreurs.nom} onChange={(e) => setNom(e.target.value)} />
            <Champ label="Numéro WhatsApp" autoComplete="tel" inputMode="tel" placeholder="77 123 45 67" value={numero} erreur={erreurs.numero} onChange={(e) => setNumero(e.target.value)} />
          </div>
          <p className={styles.discret}>Nous vous écrivons sur ce numéro quand l’offre est prête. Il n’est jamais affiché sur la page de suivi.</p>
        </Carte>
        {erreurs.envoi && <Encart ton="erreur" role="alert">{erreurs.envoi}</Encart>}
        <Bouton type="submit" variante="succes" taille="large" disabled={envoi}>
          {envoi ? 'Envoi…' : 'Recevoir une offre'}
        </Bouton>
      </form>
    </Page>
  )
}

/** Suivi public d'une reprise : l'offre, et les boutons pour l'accepter ou la refuser. */
export function SuiviReprise() {
  const { code = '' } = useParams()
  const { reprises } = useConsole()
  const [serveur, setServeur] = useState<RepriseSuivie | null>()
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState('')
  const demo = serveurActif ? undefined : (reprises.find((r) => r.code === code.toUpperCase()) ?? null)

  useEffect(() => {
    if (!serveurActif) return
    let actif = true
    consulterReprise(code)
      .then((r) => actif && setServeur(r))
      .catch(() => actif && setServeur(null))
    return () => {
      actif = false
    }
  }, [code])

  const r: RepriseSuivie | null | undefined = demo ?? serveur
  if (r === undefined) return <Chargement />
  if (!r) return <PageIntrouvable />

  async function repondre(accepte: boolean) {
    setErreur('')
    if (!serveurActif) {
      const suite = { statut: accepte ? ('acceptee' as const) : ('refusee' as const), reponseLe: new Date().toISOString() }
      ecrire({ reprises: etatConsole().reprises.map((x) => (x.code === r!.code ? { ...x, ...suite } : x)) })
      journaliser('REPRISE', r!.code, accepte ? 'Offre de rachat acceptée.' : 'Offre de rachat refusée.', 'Client')
      return
    }
    setEnvoi(true)
    try {
      await repondreReprise(r!.code, accepte)
      setServeur(await consulterReprise(r!.code))
    } catch (e) {
      setErreur(e instanceof ErreurEnvoi ? e.message : 'Votre réponse n’est pas partie. Vérifiez votre connexion et réessayez.')
      setServeur(await consulterReprise(r!.code).catch(() => r))
    }
    setEnvoi(false)
  }

  const s = statutsReprise[r.statut]
  return (
    <Page serre>
      <EnTetePage fil={[...fil.slice(0, 1), { libelle: 'Reprise', vers: '/client/reprise' }, { libelle: r.code }]} titre="Suivi de ma reprise">
        Gardez ce lien : il vous permet de revenir voir l’offre à tout moment.
      </EnTetePage>
      <Carte titre={<span className={styles.titre}><Recycle size={16} aria-hidden="true" /> {r.modele}</span>}>
        <Lignes
          lignes={[
            { nom: 'Code', valeur: r.code, code: true },
            { nom: 'Appareil', valeur: `${typesReprise[r.type]} · ${etatsReprise[r.etat]}` },
            { nom: 'Proposé le', valeur: dateFr(r.creeLe) },
            { nom: 'Statut', valeur: <Badge ton={s.ton}>{s.nom}</Badge> },
          ]}
        />
      </Carte>
      {r.statut === 'recue' && <Encart>Notre équipe regarde votre photo. Vous recevez l’offre sur WhatsApp, en général dans la journée.</Encart>}
      {r.offre !== undefined && r.statut !== 'recue' && r.statut !== 'annulee' && (
        <Carte titre={r.statut === 'offre' ? 'Notre offre' : 'Offre'}>
          <p className={styles.offre}>{fcfa(r.offre)}</p>
          {r.noteOffre && <p>{r.noteOffre}</p>}
          {r.statut === 'offre' && (
            <div className={styles.boutons}>
              <Bouton variante="succes" taille="large" disabled={envoi} onClick={() => void repondre(true)}>
                J’accepte l’offre
              </Bouton>
              <Bouton variante="contour" taille="large" disabled={envoi} onClick={() => void repondre(false)}>
                Je refuse
              </Bouton>
            </div>
          )}
          {r.statut === 'acceptee' && (
            <p className={styles.vert} role="status">
              <CircleCheck size={16} aria-hidden="true" /> Offre acceptée{r.reponseLe ? ` le ${dateFr(r.reponseLe)}` : ''}. Apportez l’appareil à
              l’atelier (ou attendez notre appel) : vous êtes payé au dépôt, après une vérification rapide.
            </p>
          )}
          {r.statut === 'refusee' && <p role="status">Offre refusée. Vous pouvez nous écrire si vous souhaitez en discuter.</p>}
          {r.statut === 'rachetee' && (
            <p className={styles.vert} role="status">
              <CircleCheck size={16} aria-hidden="true" /> Appareil racheté{r.payeLe ? ` le ${dateFr(r.payeLe)}` : ''}. Merci de votre confiance.
            </p>
          )}
          {erreur && <Encart ton="erreur" role="alert">{erreur}</Encart>}
        </Carte>
      )}
      {r.statut === 'annulee' && <Encart ton="neutre">Cette reprise est close.</Encart>}
      <div className={styles.boutons}>
        <BoutonExterne href={lienWhatsapp(`Bonjour, au sujet de ma reprise ${r.code}.`)}>Nous écrire sur WhatsApp</BoutonExterne>
        <Link to="/client/reprise">Proposer un autre appareil</Link>
      </div>
    </Page>
  )
}
