import { CircleCheck, CircleX, HandCoins, KeyRound, Trash2, MessageSquare, Pause, Phone, RotateCcw, Search, Send, UserCheck, Users } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Bouton, BoutonExterne } from '../../components/Bouton'
import { BadgeDispo, BadgePrestataire, FilMessages, PageConsole, Portrait, type Bulle } from '../../components/espaces'
import styles from '../../components/espaces.module.css'
import { useNotifier } from '../../components/Notifications'
import { Badge, Carte, Case, Champ, Encart, EtatVide, Filtres, Liste, Modale, Zone } from '../../components/ui'
import {
  autoriserCompte,
  changerPart,
  deciderPrestataire,
  lienWhatsappVers,
  preparerCandidature,
  supprimerPrestataire,
  useAdmin,
  type CompteGoogle,
} from '../../donnees/administration'
import { envoyerMessage, experience, type Prestataire } from '../../donnees/console'
import { heureMessage, useFilAdmin, useNonLusAdmin } from '../../donnees/messagerie'
import { serveurActif } from '../../serveur'
import { avisEquipe, type AvisEquipe } from '../../donnees/droits'
import { dateHeure } from '../../donnees/format'
import { EnTeteAdmin, useAction } from './commun'
import { AjoutTechnicien, FicheTechnicien } from './FicheTechnicien'

type Onglet = 'tous' | 'attente' | 'valide' | 'suspendu'

/** Figma : « Admin Prestataires » (1325:171829), ses quatre onglets et ses états après décision. */
export function Prestataires() {
  const { prestataires } = useAdmin()
  const nonLus = useNonLusAdmin()
  const [params, setParams] = useSearchParams()
  const onglet = (['attente', 'valide', 'suspendu'].find((o) => o === params.get('liste')) ?? 'tous') as Onglet
  const de = (o: Onglet) => prestataires.filter((p) => o === 'tous' || p.statut === o)
  const [recherche, setRecherche] = useState('')
  const mots = simplifier(recherche).split(/\s+/).filter(Boolean)
  const visibles = de(onglet).filter((p) => {
    if (!mots.length) return true
    const fiche = simplifier([p.nom, p.specialite, p.zones.join(' '), p.competences, p.telephone ?? ''].join(' '))
    const chiffres = fiche.replace(/\D/g, '')
    return mots.every((m) => fiche.includes(m) || (/^\d{3,}$/.test(m) && chiffres.includes(m)))
  })
  // La fiche s'ouvre en fenêtre ; ?profil= l'ouvre directement (lien des alertes).
  const ouvert = prestataires.find((p) => p.id === params.get('profil'))
  const avecListe = (suite: Record<string, string>) => setParams({ ...(onglet !== 'tous' && { liste: onglet }), ...suite }, { replace: true })

  return (
    <PageConsole>
      <EnTeteAdmin>Prestataires</EnTeteAdmin>
      {serveurActif && (
        <div className={styles.rangee}>
          <AjoutTechnicien />
        </div>
      )}
      <Filtres<Onglet>
        label="Filtrer les prestataires"
        options={[
          { valeur: 'tous', libelle: `Tous (${de('tous').length})` },
          { valeur: 'attente', libelle: `Candidatures (${de('attente').length})` },
          { valeur: 'valide', libelle: `Validés (${de('valide').length})` },
          { valeur: 'suspendu', libelle: `Suspendus (${de('suspendu').length})` },
        ]}
        valeur={onglet}
        onChange={(liste) => setParams(liste === 'tous' ? {} : { liste }, { replace: true })}
      />
      <Champ
        label="Rechercher un prestataire"
        masquerLabel
        type="search"
        icone={Search}
        autoComplete="off"
        placeholder="Rechercher par nom, spécialité, zone ou numéro…"
        value={recherche}
        onChange={(e) => setRecherche(e.target.value)}
      />
      {!visibles.length ? (
        <EtatVide icone={Users} titre={mots.length ? 'Aucun résultat' : 'Liste vide'}>
          {mots.length
            ? `Aucun prestataire ne correspond à « ${recherche.trim()} ». Vérifiez l’orthographe ou essayez un autre mot.`
            : onglet === 'suspendu'
              ? 'Aucun prestataire suspendu pour le moment.'
              : 'Aucun prestataire dans cette liste.'}
        </EtatVide>
      ) : (
        <>
          {mots.length > 0 && (
            <p className={styles.moyen} aria-live="polite">
              {visibles.length} prestataire{visibles.length > 1 ? 's' : ''} trouvé{visibles.length > 1 ? 's' : ''}
            </p>
          )}
          <div className={styles.annuaire}>
            {visibles.map((p) => (
              <button
                key={p.id}
                type="button"
                className={styles.selection}
                aria-haspopup="dialog"
                aria-pressed={p === ouvert}
                onClick={() => avecListe({ profil: p.id })}
              >
                <span className={styles.entre}>
                  <span className={styles.groupe}>
                    <Portrait photo={p.photo} nom={p.nom} />
                    <span className={styles.fort}>{p.nom}</span>
                  </span>
                  <BadgePrestataire statut={p.statut} />
                </span>
                <span>
                  {p.specialite} · {p.zone} · {experience(p)}
                </span>
                {Boolean(nonLus[p.id]) && (
                  <Badge ton="orange">
                    {nonLus[p.id]} message{nonLus[p.id] > 1 ? 's' : ''} non lu{nonLus[p.id] > 1 ? 's' : ''}
                  </Badge>
                )}
                <BadgeDispo dispo={p.dispo} />
              </button>
            ))}
          </div>
        </>
      )}
      {ouvert && (
        <Modale key={ouvert.id} large icone={UserCheck} titre="Fiche prestataire" onFermer={() => avecListe({})}>
          <Profil p={ouvert} onSupprime={() => avecListe({})} />
          {serveurActif && <FicheTechnicien p={ouvert} />}
          {ouvert.statut === 'valide' && <MessagerieDirecte p={ouvert} />}
        </Modale>
      )}
    </PageConsole>
  )
}

/** Minuscules sans accents : « Sacré-Cœur » se trouve en tapant « sacre coeur ». */
const simplifier = (texte: string) =>
  texte
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[-–·,]/g, ' ')

/** « tel:+221773124510 » depuis « +221 77 312 45 10 ». */
const lienAppel = (telephone: string) => `tel:${telephone.replace(/[^\d+]/g, '')}`

const memeNumero = (a = '', b = '') => a.replace(/\D/g, '') === b.replace(/\D/g, '')

/** Connexion Google du prestataire : l'équipe relie le compte au profil validé qui porte le même numéro. */
function AccesGoogle({ p }: { p: Prestataire }) {
  const { comptes = [], role } = useAdmin()
  const gerant = role !== 'secretaire'
  const agir = useAction()
  const relie = comptes.find((c) => c.prestataire_id === p.id)
  const enAttente = comptes.filter((c) => !c.prestataire_id && c.role === 'prestataire' && memeNumero(c.telephone, p.telephone))
  if (!relie && (!enAttente.length || p.statut !== 'valide')) return null

  const lier = (c: CompteGoogle, oui: boolean) =>
    void agir(
      () => autoriserCompte(c, oui ? p.id : null),
      oui ? 'Accès autorisé' : 'Accès retiré',
      oui ? `${p.nom} peut se connecter avec ${c.courriel}.` : `${c.courriel} ne peut plus ouvrir l’espace prestataire.`,
    )

  return (
    <div className={styles.gris}>
      <p className={styles.avecIcone}>
        <KeyRound size={14} aria-hidden="true" />
        Connexion avec Google
      </p>
      {relie ? (
        <div className={styles.groupe}>
          <p>
            Autorisée pour <b>{relie.courriel}</b>
          </p>
          {gerant && (
            <Bouton variante="contour" taille="petit" onClick={() => lier(relie, false)}>
              Retirer l’accès
            </Bouton>
          )}
        </div>
      ) : (
        enAttente.map((c) => (
          <div key={c.id} className={styles.groupe}>
            <p>
              {c.nom} · <b>{c.courriel}</b> · même numéro ({c.telephone})
            </p>
            {gerant && (
              <Bouton variante="succes" taille="petit" onClick={() => lier(c, true)}>
                Autoriser ce compte
              </Bouton>
            )}
          </div>
        ))
      )}
      <p className={styles.petit}>
        {gerant
          ? 'Vérifiez par un appel que ce compte appartient bien au prestataire avant de l’autoriser.'
          : 'Le gérant autorise ou retire ce compte.'}
      </p>
    </div>
  )
}

const decisions = {
  valide: {
    icone: CircleCheck,
    verbe: 'Valider',
    bouton: 'Valider la candidature',
    texte: 'Le prestataire sera validé et pourra être proposé pour les missions de sa zone.',
    fait: 'est validé.',
  },
  refuse: {
    icone: CircleX,
    verbe: 'Refuser',
    bouton: 'Refuser la candidature',
    texte: 'La candidature sera refusée. Aucune mission ne sera affectée à ce candidat.',
    fait: 'est refusé.',
  },
  suspendu: {
    icone: Pause,
    verbe: 'Suspendre',
    bouton: 'Suspendre le prestataire',
    texte:
      'Le prestataire ne recevra plus de nouvelles missions et ne sera plus proposé dans l’affectation. Ses missions en cours restent visibles.',
    fait: 'est suspendu.',
  },
} as const
type Decision = keyof typeof decisions

function Profil({ p, onSupprime }: { p: Prestataire; onSupprime: () => void }) {
  const agir = useAction()
  const gerant = useAdmin().role !== 'secretaire'
  const [suppression, setSuppression] = useState(false)
  const [decision, setDecision] = useState<Decision | null>(null)
  const [motif, setMotif] = useState('')
  const choix = decision && decisions[decision]

  const appliquer = (statut: Prestataire['statut'], texte: string) => {
    void agir(() => deciderPrestataire(p, statut, motif.trim()), 'Décision enregistrée', texte)
    setDecision(null)
    setMotif('')
  }

  return (
    <Carte>
      <div className={styles.profil}>
        <Portrait photo={p.photo} nom={p.nom} taille={56} />
        <div>
          <div className={styles.groupe}>
            <h2 className={styles.h3}>{p.nom}</h2>
            <BadgePrestataire statut={p.statut} />
          </div>
          <p className={`${styles.petit} ${styles.avecIcone}`}>
            <Phone size={14} aria-hidden="true" />
            {p.telephone ? (
              <a href={lienAppel(p.telephone)} className={styles.numero}>
                {p.telephone}
              </a>
            ) : (
              'Coordonnées à vérifier'
            )}
            {p.adresse && ` · ${p.adresse}`}
          </p>
        </div>
      </div>
      <div className={styles.champs}>
        <div className={styles.gris}>
          <p>Spécialité & Compétences</p>
          <p>{p.competences}</p>
          <p className={styles.petit}>{p.appareils}</p>
        </div>
        <div className={styles.gris}>
          <p>Zones & Justificatifs</p>
          <p>{p.zones.join(', ')}</p>
          <p className={styles.petit}>{p.justificatifs}</p>
        </div>
      </div>
      {p.statut !== 'refuse' && p.telephone && <Contact p={p} telephone={p.telephone} />}
      {serveurActif && <AccesGoogle p={p} />}
      {(p.statut === 'valide' || p.statut === 'suspendu') && gerant && <PartTechnicien key={p.id} p={p} />}
      <AvisCandidature key={`avis-${p.id}`} p={p} />
      {!gerant && (
        <p className={`${styles.cadre} ${styles.petit}`}>Le gérant décide : valider, refuser, suspendre ou supprimer ce technicien.</p>
      )}
      {gerant && (
      <div className={`${styles.cadre} ${styles.groupe}`}>
        {p.statut === 'attente' && (
          <>
            <Bouton variante="succes" onClick={() => setDecision('valide')}>
              Valider la candidature
            </Bouton>
            <Bouton variante="contour" className={styles.danger} onClick={() => setDecision('refuse')}>
              Refuser la candidature
            </Bouton>
          </>
        )}
        {p.statut === 'valide' && (
          <Bouton variante="contour" className={styles.suspension} onClick={() => setDecision('suspendu')}>
            <Pause size={16} aria-hidden="true" />
            Suspendre
          </Bouton>
        )}
        {p.statut === 'suspendu' && (
          <Bouton variante="succes" onClick={() => appliquer('valide', `${p.nom} peut de nouveau recevoir des missions.`)}>
            <RotateCcw size={16} aria-hidden="true" />
            Réactiver
          </Bouton>
        )}
        {p.statut === 'refuse' && (
          <Bouton variante="contour" onClick={() => appliquer('attente', `La candidature de ${p.nom} est à examiner.`)}>
            <RotateCcw size={16} aria-hidden="true" />
            Réexaminer la candidature
          </Bouton>
        )}
      </div>
      )}
      {gerant && (
        <div className={styles.cadre}>
          <Bouton variante="contour" className={styles.danger} onClick={() => setSuppression(true)}>
            <Trash2 size={16} aria-hidden="true" />
            Supprimer définitivement
          </Bouton>
        </div>
      )}
      {suppression && <SuppressionPrestataire p={p} onFermer={() => setSuppression(false)} onSupprime={onSupprime} />}
      {choix && decision && (
        <Modale
          icone={choix.icone}
          titre={`${choix.verbe} ${p.nom} ?`}
          onFermer={() => setDecision(null)}
          actions={
            <>
              <Bouton variante="contour" onClick={() => setDecision(null)}>
                Annuler
              </Bouton>
              <Bouton variante={decision === 'valide' ? 'succes' : 'marine'} onClick={() => appliquer(decision, `${p.nom} ${choix.fait}`)}>
                {choix.bouton}
              </Bouton>
            </>
          }
        >
          <p>{choix.texte}</p>
          <Champ
            label="Motif de la décision (optionnel)"
            placeholder="Note interne d’évaluation ou motif de décision"
            value={motif}
            onChange={(e) => setMotif(e.target.value)}
          />
        </Modale>
      )}
    </Carte>
  )
}

/** Migration 0042 : avis de l'équipe sur le technicien ; la secrétaire prépare, le gérant décide. */
function AvisCandidature({ p }: { p: Prestataire }) {
  const agir = useAction()
  const [avis, setAvis] = useState<AvisEquipe | ''>(p.avisEquipe ?? '')
  const [note, setNote] = useState(p.noteEquipe ?? '')
  const change = avis !== (p.avisEquipe ?? '') || note.trim() !== (p.noteEquipe ?? '')
  return (
    <div className={styles.gris}>
      <div className={styles.groupe}>
        <p className={styles.fort}>Avis de l’équipe</p>
        {p.avisEquipe && <Badge ton={avisEquipe[p.avisEquipe].ton}>{avisEquipe[p.avisEquipe].nom}</Badge>}
      </div>
      {p.noteEquipe && <p>« {p.noteEquipe} »</p>}
      {p.noteEquipePar && (
        <p className={styles.petit}>
          Par {p.noteEquipePar}
          {p.noteEquipeLe && ` · ${dateHeure(p.noteEquipeLe)}`}
        </p>
      )}
      <div className={styles.champs}>
        <Liste label="Avis" value={avis} onChange={(e) => setAvis(e.target.value as AvisEquipe | '')}>
          <option value="">Pas d’avis</option>
          {(Object.keys(avisEquipe) as AvisEquipe[]).map((a) => (
            <option key={a} value={a}>
              {avisEquipe[a].nom}
            </option>
          ))}
        </Liste>
        <Zone label="Note pour le gérant" maxLength={500} rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Appel fait, justificatifs reçus, points à vérifier…" />
      </div>
      <Bouton
        variante="marine"
        taille="petit"
        disabled={!change}
        onClick={() => void agir(() => preparerCandidature(p, avis || null, note.trim()), 'Avis enregistré', `Le gérant le verra sur la fiche de ${p.nom}.`)}
      >
        Enregistrer l’avis
      </Bouton>
    </div>
  )
}

/** Migration 0023 : pourcentage des réparations encaissées qui revient au technicien. */
function PartTechnicien({ p }: { p: Prestataire }) {
  const agir = useAction()
  const actuel = p.part ?? 70
  const [valeur, setValeur] = useState(String(actuel))
  const [erreur, setErreur] = useState('')
  function enregistrer() {
    const n = Number(valeur)
    if (!/^\d{1,3}$/.test(valeur.trim()) || n > 100) return setErreur('Un nombre entre 0 et 100.')
    setErreur('')
    void agir(() => changerPart(p, n), 'Part enregistrée', `${p.nom} reçoit ${n} % des prochaines réparations encaissées.`)
  }
  return (
    <div className={styles.section}>
      <p className={`${styles.etiquette} ${styles.avecIcone}`}>
        <HandCoins size={16} aria-hidden="true" />
        Part du technicien : {actuel} % du prix payé, pièces déduites
      </p>
      <div className={styles.champs}>
        <Champ
          label="Pourcentage (%)"
          inputMode="numeric"
          maxLength={3}
          value={valeur}
          erreur={erreur}
          onChange={(e) => {
            setValeur(e.target.value)
            setErreur('')
          }}
        />
      </div>
      <p className={styles.discret}>S’applique aux prochains encaissements ; les parts déjà calculées ne changent pas.</p>
      <div className={styles.rangee}>
        <Bouton variante="marine" disabled={valeur.trim() === String(actuel)} onClick={enregistrer}>
          Enregistrer la part
        </Bouton>
        <Bouton variante="contour" to={`/admin/paiements?prestataire=${p.id}`}>
          Voir ses paiements
        </Bouton>
      </div>
    </div>
  )
}

/**
 * Joindre le prestataire : appel direct (s'il ne répond pas sur WhatsApp) et WhatsApp.
 * Sur WhatsApp, on le prévient des missions proposées. Le numéro du client n'est jamais écrit d'office.
 */
function Contact({ p, telephone }: { p: Prestataire; telephone: string }) {
  const missions = useAdmin().dossiers.filter((d) => d.prestataire === p.id && d.statut === 'sollicite')
  const prenom = p.nom.split(' ')[0]
  return (
    <div className={styles.groupe}>
      <BoutonExterne href={lienAppel(telephone)} target="_self" variante="marine" aria-label={`Appeler ${p.nom} au ${telephone}`}>
        <Phone size={16} aria-hidden="true" />
        Appeler
      </BoutonExterne>
      {serveurActif && <MessagesWhatsapp telephone={telephone} prenom={prenom} missions={missions} />}
    </div>
  )
}

function MessagesWhatsapp({
  telephone,
  prenom,
  missions,
}: {
  telephone: string
  prenom: string
  missions: ReturnType<typeof useAdmin>['dossiers']
}) {
  return (
    <>
      {missions.map((d) => (
        <BoutonExterne
          key={d.code}
          href={lienWhatsappVers(
            telephone,
            `Bonjour ${prenom}, Hud Hud vous propose une mission : ${d.service}, ${d.appareil}, ${d.zone} (dossier ${d.code}).${d.instructions ? ` Instructions : ${d.instructions}.` : ''} Pouvez-vous confirmer ?`,
          )}
        >
          Proposer la mission {d.code}
        </BoutonExterne>
      ))}
      {missions.length === 0 && (
        <BoutonExterne href={lienWhatsappVers(telephone, `Bonjour ${prenom}, ici Hud Hud Business Services.`)}>
          Écrire sur WhatsApp
        </BoutonExterne>
      )}
    </>
  )
}

/** Démonstration : fil de console.ts. Serveur : vrai fil (migration 0014), relu toutes les 15 secondes. */
function MessagerieDirecte({ p }: { p: Prestataire }) {
  const { messages } = useAdmin()
  const notifier = useNotifier()
  const [texte, setTexte] = useState('')
  const [code, setCode] = useState('')
  const [erreur, setErreur] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const reel = useFilAdmin(p.id, serveurActif)

  async function envoyer(e: FormEvent) {
    e.preventDefault()
    if (!texte.trim()) return
    if (serveurActif) {
      setEnvoi(true)
      const probleme = await reel.envoyer(texte.trim(), code.trim().toUpperCase())
      setEnvoi(false)
      if (probleme) return setErreur(probleme)
    } else {
      envoyerMessage({ prestataire: p.id, de: 'coordination', code: code.trim().toUpperCase() || undefined, texte: texte.trim() })
      notifier('Message envoyé', 'Votre message a bien été transmis.')
    }
    setTexte('')
  }

  const bulles: Bulle[] = serveurActif
    ? reel.messages.map((m) => ({
        cle: m.id,
        moi: m.de === 'coordination',
        qui: m.de === 'coordination' ? m.auteur || 'Coordination Hud Hud' : p.nom,
        code: m.code,
        quand: heureMessage(m.cree_le),
        texte: m.texte,
      }))
    : messages
        .filter((m) => m.prestataire === p.id)
        .map((m, i) => ({ cle: i, moi: m.de === 'coordination', qui: m.de === 'coordination' ? 'Coordination Hud Hud' : p.nom, code: m.code, texte: m.texte }))

  return (
    <Carte>
      <h2 className={`${styles.fort} ${styles.avecIcone}`}>
        <MessageSquare size={16} aria-hidden="true" />
        Messagerie directe avec {p.nom}
      </h2>
      {serveurActif && reel.etat === 'erreur' && (
        <Encart ton="erreur" rond={false}>
          Messages indisponibles pour le moment. Vérifiez votre connexion.
        </Encart>
      )}
      {serveurActif && reel.etat === 'chargement' ? (
        <p className={styles.moyen}>Chargement des messages…</p>
      ) : (
        <FilMessages bulles={bulles} vide="Aucun message pour le moment." />
      )}
      <form className={styles.envoi} data-code="compact" onSubmit={envoyer} noValidate>
        <Champ
          label="Code mission (facultatif)"
          masquerLabel
          autoComplete="off"
          placeholder="Code HH-2026-0040"
          value={code}
          onChange={(e) => {
            setCode(e.target.value)
            setErreur('')
          }}
        />
        <Champ
          label={`Instruction à ${p.nom}`}
          masquerLabel
          autoComplete="off"
          maxLength={2000}
          erreur={erreur}
          placeholder={`Envoyer une instruction à ${p.nom}...`}
          value={texte}
          onChange={(e) => {
            setTexte(e.target.value)
            setErreur('')
          }}
        />
        <Bouton type="submit" disabled={!texte.trim() || envoi}>
          <Send size={16} aria-hidden="true" />
          {envoi ? 'Envoi…' : 'Envoyer'}
        </Bouton>
      </form>
    </Carte>
  )
}

/**
 * Suppression définitive (migration 0019). Refusée tant qu'une mission du prestataire est ouverte ;
 * ses dossiers passés gardent son nom et leurs photos.
 */
function SuppressionPrestataire({ p, onFermer, onSupprime }: { p: Prestataire; onFermer: () => void; onSupprime: () => void }) {
  const notifier = useNotifier()
  const { dossiers } = useAdmin()
  const [compris, setCompris] = useState(false)
  const [envoi, setEnvoi] = useState(false)
  const ouvertes = dossiers.filter((d) => d.prestataire === p.id && d.statut !== 'terminee' && d.statut !== 'annulee')
  const passes = dossiers.filter((d) => d.prestataire === p.id).length - ouvertes.length

  async function supprimer() {
    setEnvoi(true)
    const probleme = await supprimerPrestataire(p)
    setEnvoi(false)
    if (probleme) return notifier('Suppression refusée', probleme, 'erreur')
    notifier('Prestataire supprimé', `${p.nom} a été supprimé définitivement.`)
    onFermer()
    onSupprime()
  }

  return (
    <Modale
      icone={Trash2}
      titre={`Supprimer définitivement ${p.nom} ?`}
      onFermer={onFermer}
      actions={
        <>
          <Bouton variante="contour" onClick={onFermer}>
            {ouvertes.length ? 'Fermer' : 'Annuler'}
          </Bouton>
          {!ouvertes.length && (
            <Bouton variante="marine" className={styles.boutonDanger} disabled={!compris} chargement={envoi} onClick={supprimer}>
              Supprimer définitivement
            </Bouton>
          )}
        </>
      }
    >
      {ouvertes.length > 0 ? (
        <Encart ton="erreur" rond={false}>
          {p.nom} a encore {ouvertes.length} mission{ouvertes.length > 1 ? 's' : ''} ouverte{ouvertes.length > 1 ? 's' : ''} (
          {ouvertes.map((d) => d.code).join(', ')}). Réaffectez-la ou annulez-la dans Supervision dossiers avant de le supprimer.
        </Encart>
      ) : (
        <>
          <p>Cette action est définitive :</p>
          <ul className={styles.puces}>
            <li>sa fiche et ses messages avec la coordination sont effacés ;</li>
            <li>son compte Google n’a plus accès à l’espace prestataire ;</li>
            <li>
              {passes > 0
                ? `ses ${passes} dossier${passes > 1 ? 's' : ''} passé${passes > 1 ? 's' : ''} gardent son nom et leurs photos, pour l’historique ;`
                : 'aucun dossier passé n’est concerné ;'}
            </li>
            <li>l’action est inscrite au journal.</li>
          </ul>
          <p className={styles.petit}>Pour l’écarter sans rien effacer, utilisez plutôt « Suspendre » ou « Refuser la candidature ».</p>
          <Case checked={compris} onChange={() => setCompris(!compris)}>
            Je comprends que cette suppression ne peut pas être annulée.
          </Case>
        </>
      )}
    </Modale>
  )
}
