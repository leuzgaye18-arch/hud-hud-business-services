import { FileText, Printer, Search, Star } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Bouton } from '../../components/Bouton'
import { Badge, Carte, EnTetePage, Etoiles, Page } from '../../components/ui'
import { dossiers, type Dossier } from '../../donnees/dossiers'
import { noter, useMagasin } from '../../donnees/magasin'
import { consulterDossier, noterDossierServeur, serveurActif } from '../../serveur'
import { ATELIER } from '../devis/services'
import styles from './Suivi.module.css'

/** Les 4 étapes du suivi : seules les phrases changent selon la façon dont l'appareil arrive chez Hud Hud. */
function etapesPour(mode: Dossier['mode'] = 'sur_place') {
  const priseEnCharge = {
    sur_place: ['Un technicien est affecté et se rend chez vous.', 'Un technicien sera affecté à votre dossier.'],
    livraison: ['Un livreur récupère votre appareil et l’apporte à l’atelier Hud Hud.', 'Un livreur passera récupérer votre appareil.'],
    depot: [`Votre appareil est attendu à l’atelier : ${ATELIER}.`, `Apportez votre appareil à l’atelier : ${ATELIER}.`],
  }[mode]
  const fin = { sur_place: 'Intervention terminée', livraison: 'Réparé et livré chez vous', depot: 'Prêt à récupérer à l’atelier' }[mode]
  return [
    ['Demande reçue', 'Votre dossier est enregistré et vérifié par la coordination Hud Hud.', 'Votre demande est enregistrée. Notre coordination va l’analyser.'],
    ['Prise en charge', ...priseEnCharge],
    ['Réparation ou maintenance', 'L’intervention technique et les tests qualité sont en cours d’exécution.', 'L’intervention démarrera après validation du devis.'],
    [fin, 'Contrôle final validé par Hud Hud. Rapport et facture disponibles.', 'Le rapport et la facture seront disponibles après intervention.'],
  ]
}

/** Figma : section « 03 · Suivi et avis » et l'erreur « dossier introuvable » (1325:194809). */
export function Suivi() {
  const { code = '' } = useParams()
  const naviguer = useNavigate()
  const demande = code.toUpperCase()
  const dossierDemo = dossiers.find((d) => d.code === demande)
  const [dossierServeur, setDossierServeur] = useState<Dossier | null>(null)
  const [chargement, setChargement] = useState(false)
  const [verifie, setVerifie] = useState('')

  useEffect(() => {
    if (!demande || dossierDemo || !serveurActif) {
      setDossierServeur(null)
      setChargement(false)
      setVerifie(demande)
      return
    }
    let actif = true
    setChargement(true)
    consulterDossier(demande)
      .then((res) => {
        if (!actif) return
        setDossierServeur(res?.dossier ?? null)
        if (res?.note) noter(demande, res.note)
      })
      .catch(() => {
        if (actif) setDossierServeur(null)
      })
      .finally(() => {
        if (!actif) return
        setChargement(false)
        setVerifie(demande)
      })
    return () => {
      actif = false
    }
  }, [demande, dossierDemo])

  const dossier = dossierDemo ?? dossierServeur
  const estServeur = !dossierDemo && Boolean(dossierServeur)
  const introuvable = demande !== '' && !chargement && verifie === demande && !dossier

  function chercher(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const saisi = String(new FormData(e.currentTarget).get('code')).trim().toUpperCase()
    if (saisi) naviguer(`/client/suivi/${encodeURIComponent(saisi)}`)
  }

  return (
    <Page>
      <EnTetePage titre="Suivi d’intervention en 4 étapes">
        Consultez l’avancement validé par notre coordination sans avoir à appeler le technicien.
      </EnTetePage>

      <Carte className={styles.recherche}>
        <form onSubmit={chercher} key={demande}>
          <div className={`${styles.champ} ${introuvable ? styles.invalide : ''}`}>
            <Search size={16} aria-hidden="true" />
            <input
              name="code"
              aria-label="Code de suivi"
              placeholder="HH-2026-0000-ABCDEF"
              defaultValue={demande}
              aria-invalid={introuvable}
              aria-describedby="suivi-erreur"
            />
          </div>
          <Bouton taille="large" type="submit">
            Consulter le dossier
          </Bouton>
        </form>
        {chargement && (
          <p role="status">Recherche du dossier {demande}…</p>
        )}
        {introuvable && (
          <p id="suivi-erreur" role="alert" className={styles.erreur}>
            Aucun dossier avec ce numéro. Vérifiez le code sur votre reçu (format HH-2026-0000-ABCDEF).
          </p>
        )}
        <div className={styles.recents}>
          <span>Dossiers récents :</span>
          {dossiers.map((d) => (
            <button
              key={d.code}
              type="button"
              className="etat-choix"
              aria-pressed={d.code === demande}
              onClick={() => naviguer(`/client/suivi/${d.code}`)}
            >
              {d.code}
            </button>
          ))}
        </div>
      </Carte>

      {dossier && <Detail dossier={dossier} estServeur={estServeur} />}
    </Page>
  )
}

const tonDe = { attente: 'succes', cours: 'orange', termine: 'succes' } as const

function Detail({ dossier, estServeur }: { dossier: Dossier; estServeur: boolean }) {
  const nouveau = dossier.etape === 1
  return (
    <>
      <Carte className={styles.resume}>
        <div className={styles.informations}>
          <div className={styles.code}>
            <h2>{dossier.code}</h2>
            <Badge ton={tonDe[dossier.statut]}>{dossier.badge}</Badge>
            <p>{dossier.lieu}</p>
          </div>
          <p className={styles.objet}>{dossier.objet}</p>
          <dl>
            <div>
              <dt>Devis estimatif :</dt>
              <dd>{dossier.devis}</dd>
            </div>
            <div>
              <dt>Montant confirmé :</dt>
              <dd className={styles.confirme}>{dossier.confirme ?? 'En attente de validation'}</dd>
            </div>
          </dl>
        </div>
        <div className={styles.qr}>
          <QRCodeSVG
            value={`${location.origin}/client/suivi/${dossier.code}`}
            size={108}
            fgColor="#0b2545"
            title={`Code QR du dossier ${dossier.code}`}
          />
          <p>{dossier.code}</p>
        </div>
      </Carte>

      <Carte className={styles.progression} titre={nouveau ? 'Étape 1/4 · 25 %' : 'Progression certifiée en 4 étapes'}>
        {nouveau && (
          <div className={styles.barre}>
            <span />
          </div>
        )}
        <ol className={styles.etapes}>
          {etapesPour(dossier.mode).map(([titre, texte, avant], i) => {
            const n = i + 1
            const enCours = dossier.statut === 'cours' && n === dossier.etape
            const validee = !enCours && n <= dossier.etape
            return (
              <li key={titre} className={enCours ? styles.enCours : validee ? styles.validee : ''}>
                <p className={styles.etat}>
                  <span>Étape {n}/4</span>
                  <b>{enCours ? 'En cours' : validee ? 'Validée' : 'À venir'}</b>
                </p>
                <h3>{titre}</h3>
                <p>{nouveau ? avant : texte}</p>
              </li>
            )
          })}
        </ol>
        <div className={styles.journal}>
          <h3>Journal des étapes communiquées</h3>
          <ul>
            {dossier.journal.map(({ date, etape, texte, photo }) => (
              <li key={date}>
                <div>
                  <p className={styles.meta}>
                    <span>{date}</span> · Étape {etape}
                  </p>
                  <p>{texte}</p>
                </div>
                {photo && <img src={photo} alt="Photo prise pendant l’intervention" />}
              </li>
            ))}
          </ul>
        </div>
      </Carte>

      {dossier.rapport && (
        <div className={styles.fin}>
          <Carte className={styles.rapport}>
            <div className={styles.titreRapport}>
              <h2>
                <FileText size={20} aria-hidden="true" />
                Rapport d’intervention validé
              </h2>
              <Bouton variante="contour" taille="large" onClick={() => print()}>
                <Printer size={16} aria-hidden="true" />
                Imprimer le reçu
              </Bouton>
            </div>
            <dl>
              {dossier.rapport.map(([nom, texte]) => (
                <div key={nom}>
                  <dt>{nom}</dt>
                  <dd>{texte}</dd>
                </div>
              ))}
            </dl>
          </Carte>
          <Evaluation dossier={dossier} estServeur={estServeur} />
        </div>
      )}
    </>
  )
}

function Evaluation({ dossier, estServeur }: { dossier: Dossier; estServeur: boolean }) {
  const note = useMagasin().avis[dossier.code]
  const [survol, setSurvol] = useState(0)

  function enregistrer(n: number) {
    noter(dossier.code, n)
    if (estServeur) {
      noterDossierServeur(dossier.code, n).catch(() => {
        // Note déjà enregistrée localement pour ce navigateur.
      })
    }
  }

  if (note)
    return (
      <Carte titre="Merci pour votre retour">
        <div className={styles.avis} role="status">
          <p className={styles.note}>
            <Etoiles note={note} /> {note}/5
          </p>
          <p>Votre note de {note}/5 a bien été enregistrée.</p>
        </div>
      </Carte>
    )

  return (
    <Carte titre="Votre évaluation qualité">
      <div className={styles.avis}>
        <p className={styles.note}>
          <span className={styles.choix} onMouseLeave={() => setSurvol(0)}>
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                aria-label={`Donner la note ${n} sur 5`}
                onMouseEnter={() => setSurvol(n)}
                onFocus={() => setSurvol(n)}
                onBlur={() => setSurvol(0)}
                onClick={() => enregistrer(n)}
              >
                <Star size={16} className={n <= (survol || 5) ? styles.pleine : styles.vide} />
              </button>
            ))}
          </span>
          {survol || 5}/5
        </p>
        <p>{dossier.avis}</p>
      </div>
    </Carte>
  )
}
