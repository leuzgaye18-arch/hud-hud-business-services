import { AlertTriangle, CalendarClock, FileText, MessageCircle, PenLine, Printer, Receipt, Search, ShieldCheck, Star } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Bouton, BoutonExterne } from '../../components/Bouton'
import { Badge, Carte, Case, Champ, Encart, EnTetePage, Etoiles, Page, Zone } from '../../components/ui'
import { dateFr } from '../../donnees/dates'
import { dateLongue, fcfa } from '../../donnees/format'
import { deplacementDevis } from '../../donnees/deplacement'
import { tonDuGroupe } from '../../donnees/statuts'
import { contact, lienWhatsapp } from '../../mise-en-page/contact'
import { dossiers, libelleRemise, moyensRecu, phraseSignature, totalLignes, typesLigne, type Dossier, type LigneDevis, type ReponseDevis } from '../../donnees/dossiers'
import { noter, useMagasin } from '../../donnees/magasin'
import { choisirDevis, consulterDossier, ErreurEnvoi, inscrireAttentePiece, noterDossierServeur, repondreDevis, serveurActif, signalerGarantie } from '../../serveur'
import { ATELIER } from '../devis/services'
import { EchangesSuivi } from './EchangesSuivi'
import { ParcoursSuivi } from './ParcoursSuivi'
import { lignesRapport, type RapportClient } from '../../donnees/missionExterne'
import { useAppel } from '../../donnees/suiviMission'
import styles from './Suivi.module.css'

/** Les 4 étapes du suivi : seules les phrases changent selon la façon dont l'appareil arrive chez Hud Hud. */
function etapesPour(mode: Dossier['mode'] = 'sur_place', installation = false) {
  const priseEnCharge = {
    sur_place: ['Un technicien est affecté et se rend chez vous.', 'Un technicien sera affecté à votre dossier.'],
    livraison: ['Un livreur récupère votre appareil et l’apporte à l’atelier Hud Hud.', 'Un livreur passera récupérer votre appareil.'],
    depot: [`Votre appareil est attendu à l’atelier : ${ATELIER}.`, `Apportez votre appareil à l’atelier : ${ATELIER}.`],
  }[mode]
  const fin = { sur_place: 'Intervention terminée', livraison: 'Réparé et livré chez vous', depot: 'Prêt à récupérer à l’atelier' }[mode]
  return [
    ['Demande reçue', 'Votre dossier est enregistré et vérifié par la coordination Hud Hud.', 'Votre demande est enregistrée. Notre coordination va l’analyser.'],
    ['Prise en charge', ...priseEnCharge],
    installation
      ? ['Installation', 'Le technicien installe et configure votre matériel sur place.', 'L’installation démarrera après confirmation du tarif.']
      : ['Réparation ou maintenance', 'L’intervention technique et les tests qualité sont en cours d’exécution.', 'L’intervention démarrera après validation du devis.'],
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

  // Maquette V2 : un dossier ouvert prend tout l'en-tête (code, étape, appareil) ; la recherche revient avec « Suivi ».
  if (dossier)
    return (
      <Page>
        <EnTetePage
          fil={[{ libelle: 'Suivi', vers: '/client/suivi' }, { libelle: dossier.code }]}
          titre={dossier.objet}
          actions={
            <BoutonExterne variante="contour" href={lienWhatsapp(`Bonjour Hud Hud, au sujet du dossier ${dossier.code} : `)}>
              <MessageCircle size={16} aria-hidden="true" /> Écrire à l’équipe
            </BoutonExterne>
          }
        >
          <span className={styles.codeLigne}>
            <b className={styles.codeTexte}>{dossier.code}</b>
            <Badge ton={dossier.ton ?? tonDuGroupe[dossier.statut]}>{dossier.badge}</Badge>
            {dossier.retourGarantie && <Badge ton="orange">Retour garantie · sans frais</Badge>}
          </span>
          {dossier.lieu}
        </EnTetePage>
        <Detail dossier={dossier} estServeur={estServeur} />
      </Page>
    )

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
    </Page>
  )
}


function Detail({ dossier, estServeur }: { dossier: Dossier; estServeur: boolean }) {
  const nouveau = dossier.etape === 1 && !dossier.annule
  // Migration 0046 : le rapport du technicien, seulement une fois validé par l'équipe.
  const { donnees: rapportValide } = useAppel<RapportClient | null>('public', 'rapport_dossier', { p_code: dossier.code }, estServeur && dossier.statut === 'termine')
  const rapport = dossier.rapport ?? (estServeur && rapportValide ? lignesRapport(rapportValide) : undefined)
  const devisEnAttente = Boolean(dossier.reponseDevis && dossier.reponseDevis.reponse === null && dossier.statut !== 'termine' && !dossier.annule && !dossier.retourGarantie)
  const resume = (
      <Carte className={styles.resume} titre="Votre dossier">
        <div className={styles.informations}>
          {dossier.rdv && dossier.statut !== 'termine' && (
            <p className={styles.rdv}>
              <CalendarClock size={18} aria-hidden="true" />
              {dossier.mode === 'livraison' ? 'Passage du livreur' : 'Rendez-vous'} : <b>{dateFr(dossier.rdv)}</b>
            </p>
          )}
          <dl>
            {dossier.commande && (
              <div>
                <dt>Installation de la commande :</dt>
                <dd>
                  <Link to={`/client/commandes/${dossier.commande}`}>{dossier.commande}</Link>
                </dd>
              </div>
            )}
            <div>
              <dt>{dossier.commande ? 'Tarif :' : 'Devis estimatif :'}</dt>
              <dd>{dossier.devis}</dd>
            </div>
            <div>
              <dt>Montant confirmé :</dt>
              <dd className={dossier.annule && !dossier.confirme ? undefined : styles.confirme}>
                {dossier.confirme ?? (dossier.annule ? 'Aucun, demande annulée' : 'En attente de validation')}
              </dd>
            </div>
            {dossier.remise && !dossier.annule && (
              <div>
                <dt>{libelleRemise(dossier.remise)} :</dt>
                <dd className={styles.confirme}>
                  {dossier.confirme
                    ? `− ${fcfa(dossier.remise.montant)}`
                    : dossier.remise.type === 'pourcent'
                      ? `− ${dossier.remise.valeur} % sur le montant confirmé`
                      : `− ${fcfa((dossier.remise.valeur ?? 0) + dossier.remise.avoir)} sur le montant confirmé`}
                </dd>
              </div>
            )}
            {dossier.diagnostic && !dossier.retourGarantie && ((dossier.statut !== 'termine' && !dossier.annule) || dossier.diagnostic.du) && (
              <div>
                <dt>{deplacementDevis(dossier.lignes) > 0 ? 'Diagnostic et déplacement' : 'Diagnostic'} :</dt>
                <dd className={dossier.diagnostic.du && !dossier.diagnostic.regleLe && !dossier.diagnostic.offert ? styles.aRegler : undefined}>
                  {dossier.diagnostic.du && dossier.diagnostic.offert ? (
                    <span className={styles.phrase}>Offert par Hud Hud</span>
                  ) : (
                    <>
                      {fcfa(dossier.diagnostic.montant)}{' '}
                      <span className={styles.phrase}>
                        {!dossier.diagnostic.du
                          ? '· compris dans la réparation si vous acceptez le devis'
                          : dossier.diagnostic.regleLe
                            ? `· réglé le ${dateFr(dossier.diagnostic.regleLe)}`
                            : '· à régler (devis refusé) : espèces à l’atelier, Wave ou Orange Money'}
                      </span>
                    </>
                  )}
                </dd>
              </div>
            )}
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
  )
  return (
    <>
      {devisEnAttente && (
        <Encart ton="attente" rond={false} role="status">
          <AlertTriangle size={16} aria-hidden="true" />{' '}
          <b>Votre accord est attendu{dossier.devisValableJusqu ? ` avant le ${dateLongue(dossier.devisValableJusqu)}` : ''}.</b> Aucune
          réparation ne commence sans lui ; sans réponse à cette date, le devis expire.
        </Encart>
      )}

      <div className={styles.grilleSuivi}>
      <div className={styles.colonne}>
      <Carte
        className={styles.progression}
        titre={dossier.annule ? 'Demande annulée' : nouveau ? 'Suivi · étape 1 sur 4' : 'Suivi'}
      >
        {dossier.annule && (
          <p className={styles.annule}>
            Cette demande est annulée : aucune intervention n’aura lieu. Pour un nouveau besoin, faites une nouvelle demande ou écrivez à
            Hud Hud.
          </p>
        )}
        {nouveau && (
          <div className={styles.barre}>
            <span />
          </div>
        )}
        <ol className={styles.etapes} hidden={dossier.annule}>
          {etapesPour(dossier.mode, Boolean(dossier.commande)).map(([titre, texte, avant], i) => {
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

      {/* Note 0047 : compatibilité, validation des travaux, conversation à trois. */}
      {estServeur && <ParcoursSuivi key={`p-${dossier.code}`} code={dossier.code} />}

      {estServeur && !dossier.annule && <EchangesSuivi key={dossier.code} code={dossier.code} />}

      <AtelierSuivi dossier={dossier} estServeur={estServeur} />
      </div>

      <div className={styles.colonne}>
      {dossier.reponseDevis && dossier.statut !== 'termine' && !dossier.annule && !dossier.retourGarantie && (
        <DevisEnLigne key={dossier.code + dossier.reponseDevis.montant} dossier={dossier} devis={dossier.reponseDevis} estServeur={estServeur} />
      )}
      {resume}
      </div>
      </div>

      {dossier.statut === 'termine' && (
        <div className={styles.fin}>
          <div className={styles.colonne}>
            {rapport && (
              <Carte className={styles.rapport}>
                <div className={styles.titreRapport}>
                  <h2>
                    <FileText size={20} aria-hidden="true" />
                    Rapport d’intervention validé
                  </h2>
                  <Bouton variante="contour" taille="large" onClick={() => print()}>
                    <Printer size={16} aria-hidden="true" />
                    Imprimer le rapport
                  </Bouton>
                </div>
                <dl>
                  {rapport.map(([nom, texte]) => (
                    <div key={nom}>
                      <dt>{nom}</dt>
                      <dd>{texte}</dd>
                    </div>
                  ))}
                </dl>
              </Carte>
            )}
            {dossier.controle?.length ? (
              <Carte titre="Contrôle avant restitution">
                <ul className={styles.controle}>
                  {dossier.controle.map((c) => (
                    <li key={c.point} data-etat={c.etat}>
                      {c.etat === 'ok' ? '✔' : '–'} {c.point}
                      {c.etat === 'nv' && <span> : non vérifiable ({c.note})</span>}
                    </li>
                  ))}
                </ul>
              </Carte>
            ) : null}
            {dossier.signature && (
              <p className={styles.signature} role="status">
                <PenLine size={16} aria-hidden="true" /> Bon d’intervention · {phraseSignature(dossier.signature, (iso) => dateFr(iso))}
              </p>
            )}
            {dossier.recu && (
              <Carte titre="Reçu de paiement">
                <div className={styles.recu}>
                  <p>
                    <Receipt size={16} aria-hidden="true" /> {dossier.recu.numero} · Total payé{' '}
                    <b>{fcfa(dossier.recu.montant + (dossier.recu.fraisLivraison?.montant ?? 0))}</b>
                  </p>
                  <Bouton variante="contour" taille="large" to={`/client/recu/${dossier.code}`}>
                    Voir et imprimer le reçu
                  </Bouton>
                </div>
              </Carte>
            )}
            {dossier.garantie && <GarantieClient dossier={dossier} estServeur={estServeur} />}
          </div>
          <Evaluation dossier={dossier} estServeur={estServeur} />
        </div>
      )}
    </>
  )
}

/** Garantie de l'intervention, et signalement d'un problème tant qu'elle court (migration 0023). */
function GarantieClient({ dossier, estServeur }: { dossier: Dossier; estServeur: boolean }) {
  const naviguer = useNavigate()
  const g = dossier.garantie!
  const [ouvert, setOuvert] = useState(false)
  const [detail, setDetail] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState('')

  async function envoyer(e: FormEvent) {
    e.preventDefault()
    const texte = detail.trim()
    if (texte.length < 5) return setErreur('Décrivez le problème en quelques mots.')
    setErreur('')
    if (!estServeur) {
      // Démonstration : le message part par WhatsApp, déjà écrit.
      window.open(lienWhatsapp(`Bonjour Hud Hud, problème sous garantie sur le dossier ${dossier.code} : ${texte}`), '_blank', 'noopener')
      return setOuvert(false)
    }
    setEnvoi(true)
    try {
      const code = await signalerGarantie(dossier.code, texte)
      naviguer(`/client/suivi/${code}`)
    } catch (cause) {
      setErreur(cause instanceof ErreurEnvoi ? cause.message : 'Le signalement n’est pas parti. Vérifiez votre connexion et réessayez.')
      setEnvoi(false)
    }
  }

  return (
    <Carte titre="Garantie">
      <div className={styles.recu}>
        <p>
          <ShieldCheck size={16} aria-hidden="true" />
          {g.active ? (
            <>
              Garantie jusqu’au <b>{dateFr(g.jusquAu, false).replace(/^\w/, (c) => c.toLowerCase())}</b> ({g.mois} mois)
            </>
          ) : (
            <>Garantie terminée le {dateFr(g.jusquAu, false).replace(/^\w/, (c) => c.toLowerCase())}.</>
          )}
        </p>
        {g.active && dossier.retourOuvert && (
          <Bouton variante="contour" taille="large" to={`/client/suivi/${dossier.retourOuvert}`}>
            Suivre mon retour sous garantie ({dossier.retourOuvert})
          </Bouton>
        )}
        {g.active && !dossier.retourOuvert && !ouvert && (
          <Bouton variante="contour" taille="large" onClick={() => setOuvert(true)}>
            Signaler un problème sous garantie
          </Bouton>
        )}
        {g.active && !dossier.retourOuvert && ouvert && (
          <form className={styles.formAvis} onSubmit={envoyer} noValidate>
            <Zone
              label="Quel problème constatez-vous ?"
              rows={3}
              maxLength={800}
              placeholder="Le même souci est revenu, un nouveau symptôme…"
              value={detail}
              onChange={(e) => setDetail(e.target.value)}
            />
            <p className={styles.discret}>Sans frais : un nouveau dossier lié à cette intervention est créé et l’équipe est prévenue.</p>
            {erreur && (
              <p role="alert" className={styles.erreur}>
                {erreur}
              </p>
            )}
            <Bouton type="submit" taille="large" disabled={envoi}>
              {envoi ? 'Envoi…' : estServeur ? 'Envoyer le signalement' : 'Envoyer sur WhatsApp'}
            </Bouton>
          </form>
        )}
      </div>
    </Carte>
  )
}

function Evaluation({ dossier, estServeur }: { dossier: Dossier; estServeur: boolean }) {
  const note = useMagasin().avis[dossier.code]
  const [survol, setSurvol] = useState(0)
  const [choix, setChoix] = useState(0)
  const [commentaire, setCommentaire] = useState('')
  const [prenom, setPrenom] = useState('')
  const [accord, setAccord] = useState(false)
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState('')

  async function envoyer(e: FormEvent) {
    e.preventDefault()
    if (!choix) return setErreur('Choisissez une note de 1 à 5 étoiles.')
    setErreur('')
    if (estServeur) {
      setEnvoi(true)
      try {
        await noterDossierServeur(dossier.code, choix, commentaire.trim(), accord && Boolean(commentaire.trim()), prenom.trim())
      } catch {
        setEnvoi(false)
        return setErreur('Votre avis n’a pas pu être envoyé. Vérifiez votre connexion, puis réessayez.')
      }
      setEnvoi(false)
    }
    noter(dossier.code, choix)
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

  const affichee = survol || choix
  return (
    <Carte titre="Votre évaluation qualité">
      <form className={styles.formAvis} onSubmit={envoyer} noValidate>
        <p className={styles.note}>
          <span className={styles.choix} onMouseLeave={() => setSurvol(0)}>
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                aria-label={`Donner la note ${n} sur 5`}
                aria-pressed={n === choix}
                onMouseEnter={() => setSurvol(n)}
                onFocus={() => setSurvol(n)}
                onBlur={() => setSurvol(0)}
                onClick={() => setChoix(n)}
              >
                <Star size={20} className={n <= affichee ? styles.pleine : styles.vide} />
              </button>
            ))}
          </span>
          {affichee ? `${affichee}/5` : 'Touchez une étoile'}
        </p>
        <Zone
          label="Votre commentaire (facultatif)"
          rows={3}
          maxLength={500}
          placeholder="Ce qui vous a plu, ce que nous pouvons améliorer…"
          value={commentaire}
          onChange={(e) => setCommentaire(e.target.value)}
        />
        <Champ
          label="Prénom affiché avec l’avis (facultatif)"
          maxLength={40}
          autoComplete="given-name"
          value={prenom}
          onChange={(e) => setPrenom(e.target.value)}
        />
        <Case checked={accord} disabled={!commentaire.trim()} onChange={(e) => setAccord(e.target.checked)}>
          J’accepte que mon avis paraisse sur le site Hud Hud, avec mon prénom et mon quartier.
        </Case>
        {erreur && (
          <p role="alert" className={styles.erreur}>
            {erreur}
          </p>
        )}
        <Bouton type="submit" taille="large" disabled={envoi}>
          {envoi ? 'Envoi…' : 'Envoyer mon avis'}
        </Bouton>
      </form>
    </Carte>
  )
}

/** Migration 0028 : le client accepte ou refuse le prix confirmé ; en cas de refus, il peut demander à être rappelé. */
/** Migration 0029 : détail du prix (main-d'œuvre, pièces, déplacement), jamais les prix d'achat. */
/** Migration 0030 : acompte à régler ou reçu, appareil déposé (état, accessoires), pièce commandée. */
function AtelierSuivi({ dossier: d, estServeur }: { dossier: Dossier; estServeur: boolean }) {
  if (!d.acompte && !d.depot && !d.attentePiece && !d.restitution) return null
  const annule = Boolean(d.annule)
  const jour = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
  return (
    <Carte titre="À l’atelier">
      <div className={styles.atelier}>
        {d.acompte &&
          (d.acompte.le ? (
            <p className={styles.devisAccepte}>
              {annule ? 'Acompte de ' : 'Acompte reçu : '}
              <b>{fcfa(d.acompte.montant)}</b>
              {d.acompte.moyen && ` (${moyensRecu[d.acompte.moyen]})`} le {jour(d.acompte.le)}
              {annule ? ' : il vous est remboursé.' : '. Il sera déduit du total à payer.'}
            </p>
          ) : (
            <div className={styles.aPayer}>
              <p>
                <b>Acompte demandé : {fcfa(d.acompte.montant)}</b> (30 % du devis, déduits du total). La réparation commence dès sa réception.
              </p>
              <p>
                Réglez-le par Wave ou Orange Money au {contact.whatsapp}, ou en espèces à l’atelier. Envoyez-nous la capture du paiement sur
                WhatsApp avec votre code {d.code} : l’équipe confirme la réception ici.
              </p>
            </div>
          ))}
        {d.attentePiece &&
          (d.attentePiece.arrivee ? (
            <p className={styles.devisAccepte}>La pièce commandée est arrivée le {jour(d.attentePiece.arrivee)} : la réparation reprend.</p>
          ) : (
            <div className={styles.aPayer}>
              <p>Une pièce a été commandée pour votre appareil le {jour(d.attentePiece.depuis)}. Nous vous prévenons dès son arrivée.</p>
              {!annule && <PrevenirArrivee dossier={d} estServeur={estServeur} />}
            </div>
          ))}
        {d.restitution && (
          <p className={styles.devisAccepte}>
            Appareil rendu le {jour(d.restitution.le)}
            {d.restitution.refus ? '' : ` · bon de restitution signé${d.restitution.nom ? ` par ${d.restitution.nom}` : ''}`}. Accessoires rendus :{' '}
            {d.restitution.accessoires.length ? d.restitution.accessoires.join(', ') : 'aucun'}.
          </p>
        )}
        {d.depot && !d.restitution && (
          <div>
            <p>
              Appareil déposé le <b>{jour(d.depot.le)}</b>. État noté à l’arrivée : {d.depot.etat}
            </p>
            <p className={styles.discret}>
              Accessoires laissés : {d.depot.accessoires.length ? d.depot.accessoires.join(', ') : 'aucun'}. Présentez votre fiche de dépôt pour
              récupérer l’appareil.
            </p>
          </div>
        )}
      </div>
    </Carte>
  )
}

function DetailPrix({ lignes }: { lignes?: LigneDevis[] }) {
  if (!lignes?.length) return null
  return (
    <table className={styles.detailPrix}>
      <caption className="visuellement-cache">Détail du prix</caption>
      <tbody>
        {lignes.map((l, i) => (
          <tr key={i}>
            <th scope="row">
              {l.libelle}
              <span>{typesLigne[l.type]}</span>
            </th>
            <td>{fcfa(l.montant)}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <th scope="row">Total</th>
          <td>{fcfa(totalLignes(lignes))}</td>
        </tr>
      </tfoot>
    </table>
  )
}

/** Migration 0032 : inscription à la liste d'attente, le client est prévenu sur WhatsApp à l'arrivée de la pièce. */
function PrevenirArrivee({ dossier, estServeur }: { dossier: Dossier; estServeur: boolean }) {
  const [inscrit, setInscrit] = useState(dossier.listeAttente && !dossier.listeAttente.prevenu ? dossier.listeAttente.le : '')
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState('')
  async function inscrire() {
    setErreur('')
    if (estServeur) {
      setEnvoi(true)
      try {
        await inscrireAttentePiece(dossier.code)
      } catch (e) {
        setEnvoi(false)
        return setErreur(e instanceof ErreurEnvoi ? e.message : 'Votre demande n’est pas partie. Vérifiez votre connexion et réessayez.')
      }
      setEnvoi(false)
    }
    setInscrit(new Date().toISOString())
  }
  if (inscrit)
    return (
      <p className={styles.devisAccepte} role="status">
        Vous êtes sur la liste d’attente depuis le {dateFr(inscrit)} : nous vous écrivons sur WhatsApp dès que la pièce arrive.
      </p>
    )
  return (
    <>
      <Bouton variante="succes" disabled={envoi} onClick={() => void inscrire()}>
        Prévenez-moi sur WhatsApp dès l’arrivée
      </Bouton>
      {erreur && (
        <p className={styles.erreurDevis} role="alert">
          {erreur}
        </p>
      )}
    </>
  )
}

function DevisEnLigne({ dossier, devis, estServeur }: { dossier: Dossier; devis: ReponseDevis; estServeur: boolean }) {
  const [etat, setEtat] = useState(devis)
  // Migration 0031 : 2 ou 3 options ; choisir une option accepte le devis à ce prix.
  const options = dossier.devisOptions ?? []
  const [choix, setChoix] = useState(dossier.devisChoix)
  const [refus, setRefus] = useState(false)
  const [motif, setMotif] = useState('')
  const [rappel, setRappel] = useState(true)
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState('')
  // Migration 0032 : le diagnostic est compris dans le prix si le client accepte.
  const diagnostic = dossier.diagnostic
    ? deplacementDevis(dossier.lignes) > 0
      ? ` Le diagnostic et le déplacement (${fcfa(dossier.diagnostic.montant)}) sont compris dans ce prix.`
      : ` Le diagnostic (${fcfa(dossier.diagnostic.montant)}) est compris dans ce prix.`
    : ''

  async function repondre(reponse: 'acceptee' | 'refusee') {
    setErreur('')
    if (estServeur) {
      setEnvoi(true)
      try {
        await repondreDevis(dossier.code, reponse, reponse === 'refusee' ? motif.trim() : '', reponse === 'refusee' && rappel)
      } catch (e) {
        setEnvoi(false)
        return setErreur(e instanceof ErreurEnvoi ? e.message : 'Votre réponse n’est pas partie. Vérifiez votre connexion et réessayez.')
      }
      setEnvoi(false)
    }
    setEtat({ ...etat, reponse, le: new Date().toISOString(), rappel: reponse === 'refusee' && rappel })
  }

  async function choisir(n: number) {
    setErreur('')
    const o = options[n - 1]
    if (estServeur) {
      setEnvoi(true)
      try {
        await choisirDevis(dossier.code, n)
      } catch (e) {
        setEnvoi(false)
        return setErreur(e instanceof ErreurEnvoi ? e.message : 'Votre choix n’est pas parti. Vérifiez votre connexion et réessayez.')
      }
      setEnvoi(false)
    }
    setChoix(n)
    setEtat({ ...etat, montant: o.montant, lignes: o.lignes, reponse: 'acceptee', le: new Date().toISOString(), rappel: false })
  }

  if (etat.reponse)
    return (
      <Carte titre="Votre devis">
        <p className={etat.reponse === 'acceptee' ? styles.devisAccepte : styles.devisRefuse} role="status">
          {etat.reponse === 'acceptee'
            ? `Devis accepté${etat.le ? ` le ${dateFr(etat.le)}` : ''}${choix && options[choix - 1] ? ` · option « ${options[choix - 1].libelle} »` : ''} · ${fcfa(etat.montant)}. La réparation peut commencer.`
            : `Devis refusé${etat.le ? ` le ${dateFr(etat.le)}` : ''}.${etat.rappel ? ' Notre équipe vous rappelle pour en discuter.' : ''}`}
        </p>
        <DetailPrix lignes={etat.lignes ?? dossier.lignes} />
      </Carte>
    )

  // Migration 0037 : 15 jours pour répondre ; ensuite le prix doit être renvoyé par notre équipe.
  if (dossier.devisExpire)
    return (
      <Carte titre="Votre devis">
        <p className={styles.devisRefuse} role="status">
          Ce devis de {fcfa(etat.montant)} a expiré{dossier.devisValableJusqu ? ` le ${dateLongue(dossier.devisValableJusqu)}` : ''} : il ne peut plus être accepté en
          ligne. Écrivez-nous pour recevoir un prix à jour.
        </p>
        <div className={styles.boutonsDevis}>
          <BoutonExterne href={lienWhatsapp(`Bonjour Hud Hud, mon devis du dossier ${dossier.code} a expiré. Pouvez-vous me renvoyer un prix ?`)}>
            Demander un nouveau prix sur WhatsApp
          </BoutonExterne>
        </div>
      </Carte>
    )

  return (
    <Carte titre="Votre devis à valider">
      <div className={styles.devisEnLigne}>
        {dossier.devisValableJusqu && (
          <p className={styles.validite}>
            <CalendarClock size={16} aria-hidden="true" /> Valable jusqu’au <b>{dateLongue(dossier.devisValableJusqu)}</b>
          </p>
        )}
        {options.length ? (
          <>
            <p>
              Après examen de votre appareil, notre équipe vous propose {options.length} options. Choisissez celle qui vous convient
              {dossier.remise && ` (${libelleRemise(dossier.remise).toLowerCase()} déduit au paiement)`} : main-d’œuvre et pièces comprises,
              intervention garantie.
              {diagnostic}
            </p>
            <ul className={styles.optionsDevis}>
              {options.map((o, i) => (
                <li key={i}>
                  <span>Option {i + 1}</span>
                  <b>{o.libelle}</b>
                  <strong>{fcfa(o.montant)}</strong>
                  <DetailPrix lignes={o.lignes} />
                  {!refus && (
                    <Bouton variante="succes" disabled={envoi} onClick={() => void choisir(i + 1)}>
                      Je choisis cette option
                    </Bouton>
                  )}
                </li>
              ))}
            </ul>
          </>
        ) : (
          <>
            <p>
              Prix confirmé par notre équipe après examen de votre appareil : <b>{fcfa(etat.montant)}</b>
              {dossier.remise && ` (${libelleRemise(dossier.remise).toLowerCase()} déduit au paiement)`}. Main-d’œuvre et pièces comprises,
              intervention garantie.
              {diagnostic}
            </p>
            <DetailPrix lignes={etat.lignes ?? dossier.lignes} />
          </>
        )}
        {!refus && options.length ? (
          <div className={styles.boutonsDevis}>
            <Bouton variante="contour" taille="large" disabled={envoi} onClick={() => setRefus(true)}>
              Aucune option ne me convient
            </Bouton>
          </div>
        ) : !refus ? (
          <div className={styles.boutonsDevis}>
            <Bouton variante="succes" taille="large" disabled={envoi} onClick={() => void repondre('acceptee')}>
              J’accepte le devis
            </Bouton>
            <Bouton variante="contour" taille="large" disabled={envoi} onClick={() => setRefus(true)}>
              Je refuse
            </Bouton>
          </div>
        ) : (
          <>
            {dossier.diagnostic && (
              <p className={styles.aPayer}>
                <span>
                  Si vous refusez, seuls les frais de diagnostic (<b>{fcfa(dossier.diagnostic.montant)}</b>) restent à régler au moment de récupérer
                  votre appareil.
                </span>
              </p>
            )}
            <Zone
              label="Pourquoi refusez-vous ? (facultatif)"
              value={motif}
              maxLength={300}
              onChange={(e) => setMotif(e.target.value)}
              placeholder="Trop cher, je préfère attendre…"
            />
            <Case checked={rappel} onChange={(e) => setRappel(e.target.checked)}>
              Rappelez-moi pour en discuter
            </Case>
            <div className={styles.boutonsDevis}>
              <Bouton variante="marine" taille="large" disabled={envoi} onClick={() => void repondre('refusee')}>
                Envoyer mon refus
              </Bouton>
              <Bouton variante="contour" taille="large" disabled={envoi} onClick={() => setRefus(false)}>
                Retour
              </Bouton>
            </div>
          </>
        )}
        {erreur && (
          <p className={styles.erreurDevis} role="alert">
            {erreur}
          </p>
        )}
      </div>
    </Carte>
  )
}
